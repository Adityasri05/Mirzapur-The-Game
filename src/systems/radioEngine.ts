import {
  RADIO_STATIONS,
  RADIO_STATION_ORDER,
  getRadioStation,
  type RadioStationDef,
  type RadioStationId,
  type RadioTrack,
} from '../data/radioStations';

const RADIO_PREF_KEY = 'mirzapur_radio_pref_v1';

export interface RadioSnapshot {
  stationId: RadioStationId;
  station: RadioStationDef;
  track: RadioTrack | null;
  trackIndex: number;
  isPlaying: boolean;
  tuning: boolean;
  volume: number;
  talkLine: string;
  energyLevel: number; // 0..1 visual equalizer pulse
}

export class RadioEngine {
  stationId: RadioStationId = 'lok_fm';
  private lastActiveStationId: RadioStationId = 'lok_fm';
  volume = 0.52;
  private trackIndex = 0;
  private trackElapsedSec = 0;
  private stepAccumSec = 0;
  private stepCursor = 0;
  private tuningTimer = 0;
  private energyLevel = 0;

  // External playback gate (radio plays automatically when driving a vehicle)
  private recording: HTMLAudioElement|null=null;
  private failedTrack='';
  private stopRecording(){
    this.recording?.pause();
    this.recording=null;
    this.failedTrack='';
  }
  private inVehicle = false;
  private gamePlaying = false;
  private engineOn = true;
  private masterMuted = false;
  private masterVolume = 0.65;

  // Web Audio graph (browser only)
  private ctx: AudioContext | null = null;
  private busGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    this.loadPreferences();
  }

  private loadPreferences(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(RADIO_PREF_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { stationId?: string; volume?: number };
      if (parsed.stationId && RADIO_STATION_ORDER.includes(parsed.stationId as RadioStationId)) {
        this.stationId = parsed.stationId as RadioStationId;
        if (this.stationId !== 'off') this.lastActiveStationId = this.stationId;
      }
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        this.volume = Math.max(0.1, Math.min(1, parsed.volume));
      }
    } catch {
      // Ignore malformed preferences
    }
  }

  private savePreferences(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(
        RADIO_PREF_KEY,
        JSON.stringify({ stationId: this.stationId, volume: this.volume }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  isAudible(): boolean {
    return (
      this.inVehicle &&
      this.gamePlaying &&
      this.engineOn &&
      !this.masterMuted &&
      this.stationId !== 'off'
    );
  }

  getCurrentStation(): RadioStationDef {
    return getRadioStation(this.stationId);
  }

  getCurrentTrack(): RadioTrack | null {
    const st = this.getCurrentStation();
    if (!st.tracks.length) return null;
    return st.tracks[this.trackIndex % st.tracks.length];
  }

  getCurrentTalkLine(): string {
    const track = this.getCurrentTrack();
    if (!track || !track.talkLines || track.talkLines.length === 0) return '';
    const lineDur = Math.max(4, track.durationSec / track.talkLines.length);
    const idx = Math.floor(this.trackElapsedSec / lineDur) % track.talkLines.length;
    return track.talkLines[idx] ?? '';
  }

  setStation(id: RadioStationId): void {
    if (!RADIO_STATION_ORDER.includes(id) || id === this.stationId) return;
    this.stopRecording();
    this.stationId = id;
    if (id !== 'off') {
      this.lastActiveStationId = id;
      this.tuningTimer = 0.42;
      this.trackIndex = 0;
      this.trackElapsedSec = 0;
      this.stepCursor = 0;
      this.stepAccumSec = 0;
      if (this.isAudible()) this.playTuningStatic();
    } else {
      this.tuningTimer = 0;
      this.silenceDrone();
    }
    this.savePreferences();
  }

  cycleStation(delta: 1 | -1 = 1): RadioStationId {
    const idx = RADIO_STATION_ORDER.indexOf(this.stationId);
    const nextIdx = (idx + delta + RADIO_STATION_ORDER.length) % RADIO_STATION_ORDER.length;
    const nextId = RADIO_STATION_ORDER[nextIdx];
    this.setStation(nextId);
    return nextId;
  }

  togglePower(): RadioStationId {
    if (this.stationId === 'off') {
      this.setStation(this.lastActiveStationId === 'off' ? 'lok_fm' : this.lastActiveStationId);
    } else {
      this.setStation('off');
    }
    return this.stationId;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0.05, Math.min(1, vol));
    this.updateBusGain();
    this.savePreferences();
  }

  syncContext(state: {
    inVehicle: boolean;
    gamePlaying: boolean;
    engineOn: boolean;
    masterMuted: boolean;
    masterVolume: number;
  }): void {
    const wasAudible = this.isAudible();
    this.inVehicle = state.inVehicle;
    this.gamePlaying = state.gamePlaying;
    this.engineOn = state.engineOn;
    this.masterMuted = state.masterMuted;
    this.masterVolume = Math.max(0, Math.min(1, state.masterVolume));

    const nowAudible = this.isAudible();
    if (!nowAudible) {
      this.recording?.pause();
      if (wasAudible) this.silenceDrone();
      this.energyLevel *= 0.85;
      return;
    }

    this.ensureAudio();
    this.updateBusGain();
    if (!wasAudible && nowAudible) {
      this.tuningTimer = 0.25;
      this.playTuningStatic();
    }
  }

  /**
   * Advances track progress, talk lines, tuning static, and procedural audio synthesis.
   */
  step(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.1);
    if (!this.isAudible()) {
      this.energyLevel = Math.max(0, this.energyLevel - dt * 3);
      return;
    }

    const track = this.getCurrentTrack();
    if (!track) return;

    if (this.tuningTimer > 0) {
      this.tuningTimer = Math.max(0, this.tuningTimer - dt);
      this.energyLevel = 0.2 + Math.random() * 0.25;
      return;
    }

    if(track.audioUrl && track.id!==this.failedTrack && typeof Audio!=='undefined'){
      if(!this.recording){
        this.silenceDrone();
        this.recording=new Audio(track.audioUrl);
      }
      const audio=this.recording;
      audio.volume=this.volume*this.masterVolume;
      if(!audio.ended){
        if(audio.paused)void audio.play().catch(err=>{
          if(this.recording===audio && err.name!=='AbortError')this.failedTrack=track.id;
        });
        this.trackElapsedSec=audio.currentTime;
        this.energyLevel=.45+.16*Math.sin(audio.currentTime*10);
        return;
      }
      this.trackElapsedSec=track.durationSec;
    }
    this.trackElapsedSec += dt;
    if (this.trackElapsedSec >= track.durationSec) {
      const station = this.getCurrentStation();
      this.stopRecording();
      this.trackIndex = (this.trackIndex + 1) % Math.max(1, station.tracks.length);
      this.trackElapsedSec = 0;
      this.stepCursor = 0;
      this.stepAccumSec = 0;
      return;
    }

    // Gentle decay for UI equalizer bar energy
    this.energyLevel = Math.max(0.12, this.energyLevel - dt * 1.9);

    const eighthDur = 60 / Math.max(50, track.bpm) / 2;
    this.stepAccumSec += dt;
    if (this.stepAccumSec >= eighthDur) {
      this.stepAccumSec -= eighthDur;
      this.triggerMusicalStep(track, this.stepCursor);
      this.stepCursor = (this.stepCursor + 1) % Math.max(1, track.melody.length);
    }

    this.updateDrone(track.rootHz, track.kind === 'talk' ? 0.022 : 0.036);
  }

  getSnapshot(): RadioSnapshot {
    return {
      stationId: this.stationId,
      station: this.getCurrentStation(),
      track: this.getCurrentTrack(),
      trackIndex: this.trackIndex,
      isPlaying: this.isAudible(),
      tuning: this.tuningTimer > 0,
      volume: this.volume,
      talkLine: this.getCurrentTalkLine(),
      energyLevel: this.energyLevel,
    };
  }

  private ensureAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.busGain = this.ctx.createGain();
      this.busGain.gain.value = 0;
      this.busGain.connect(this.ctx.destination);

      // Soft radio warm bandpass filter simulated through noise buffer creation
      const len = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private updateBusGain(): void {
    if (!this.busGain || !this.ctx) return;
    const target = this.isAudible() ? this.volume * this.masterVolume * 0.48 : 0;
    this.busGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  private silenceDrone(): void {
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    if (this.busGain && this.ctx) {
      this.busGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  private updateDrone(rootHz: number, targetGain: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.busGain) return;
    if (!this.droneOscA || !this.droneOscB || !this.droneGain) {
      this.droneOscA = ctx.createOscillator();
      this.droneOscA.type = 'sawtooth';
      this.droneOscB = ctx.createOscillator();
      this.droneOscB.type = 'triangle';

      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 420;

      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0;

      this.droneOscA.connect(filt);
      this.droneOscB.connect(filt);
      filt.connect(this.droneGain);
      this.droneGain.connect(this.busGain);
      this.droneOscA.start();
      this.droneOscB.start();
    }
    const now = ctx.currentTime;
    this.droneOscA.frequency.setTargetAtTime(rootHz * 0.5, now, 0.2);
    this.droneOscB.frequency.setTargetAtTime(rootHz * 0.75, now, 0.2); // Tanpura Pa fifth
    this.droneGain.gain.setTargetAtTime(targetGain, now, 0.25);
  }

  private playTuningStatic(): void {
    const ctx = this.ensureAudio();
    if (!ctx || !this.busGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1650, now);
    filt.frequency.exponentialRampToValueAtTime(880, now + 0.24);
    filt.Q.value = 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.busGain);
    src.start(now);
    src.stop(now + 0.28);
  }

  private triggerMusicalStep(track: RadioTrack, step: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.busGain) return;
    const now = ctx.currentTime;

    // 1. Dholak percussion pattern
    const taalChar = track.taal[step % track.taal.length];
    if (taalChar === 'D' || taalChar === 'B') {
      // Bass dholak "ge"
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, now);
      osc.frequency.exponentialRampToValueAtTime(56, now + 0.14);
      const g = ctx.createGain();
      const peak = track.kind === 'talk' ? 0.08 : 0.22;
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.busGain);
      osc.start(now);
      osc.stop(now + 0.17);
      this.energyLevel = Math.min(1, this.energyLevel + 0.45);
    }
    if ((taalChar === 'T' || taalChar === 'B') && this.noiseBuffer) {
      // Treble dholak "na/ta" snap
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1350;
      filt.Q.value = 2.8;
      const g = ctx.createGain();
      const peak = track.kind === 'talk' ? 0.05 : 0.12;
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.busGain);
      src.start(now);
      src.stop(now + 0.08);
      this.energyLevel = Math.min(1, this.energyLevel + 0.25);
    }

    // 2. Folk lead melody (bansuri / harmonium / ektara / soft talk bed)
    const noteIdx = track.melody[step % track.melody.length];
    if (noteIdx >= 0 && noteIdx < track.scaleRatios.length) {
      const freq = track.rootHz * 2 * track.scaleRatios[noteIdx];
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      let dur = 0.34;
      let peak = 0.13;

      if (track.instrument === 'bansuri') {
        osc.type = 'sine';
        filt.type = 'lowpass';
        filt.frequency.value = 1600;
        dur = 0.42;
        peak = 0.16;
      } else if (track.instrument === 'harmonium') {
        osc.type = 'sawtooth';
        filt.type = 'bandpass';
        filt.frequency.value = freq * 1.4;
        filt.Q.value = 1.8;
        dur = 0.3;
        peak = 0.09;
      } else if (track.instrument === 'ektara') {
        osc.type = 'triangle';
        filt.type = 'lowpass';
        filt.frequency.value = 1900;
        dur = 0.28;
        peak = 0.14;
      } else {
        // Gentle background bed under RJ talk segments
        osc.type = 'triangle';
        filt.type = 'lowpass';
        filt.frequency.value = 720;
        dur = 0.46;
        peak = 0.045;
      }

      osc.frequency.setValueAtTime(freq, now);
      // Slight Indian folk gamak/glide
      if (track.instrument === 'bansuri' || track.instrument === 'ektara') {
        osc.frequency.exponentialRampToValueAtTime(freq * 1.012, now + dur * 0.4);
        osc.frequency.exponentialRampToValueAtTime(freq, now + dur);
      }

      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filt);
      filt.connect(g);
      g.connect(this.busGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
      this.energyLevel = Math.min(1, this.energyLevel + 0.35);
    }

    // 3. Soft atmospheric radio chatter pulse on talk stations (non-intrusive AM cadence)
    if (track.kind === 'talk' && Math.random() < 0.55) {
      const formant = ctx.createOscillator();
      formant.type = 'triangle';
      const baseSpeechHz = 185 + Math.random() * 145;
      formant.frequency.setValueAtTime(baseSpeechHz, now);
      formant.frequency.exponentialRampToValueAtTime(baseSpeechHz * (0.85 + Math.random() * 0.35), now + 0.12);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 640 + Math.random() * 520;
      bp.Q.value = 3.2;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.exponentialRampToValueAtTime(0.045, now + 0.025);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      formant.connect(bp);
      bp.connect(sg);
      sg.connect(this.busGain);
      formant.start(now);
      formant.stop(now + 0.14);
      this.energyLevel = Math.min(1, this.energyLevel + 0.32);
    }
  }
}

export const radioEngine = new RadioEngine();
export { RADIO_STATIONS };
