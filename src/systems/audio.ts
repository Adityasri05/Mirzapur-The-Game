import {motors,horn,motorCycle} from './motorSound';
import type {VehicleCategory} from '../types/game';
/**
 * Procedural Web Audio synthesizer for Mirzapur.
 * Zero external audio files — generates engine rumble, footsteps, jump/land,
 * dialogue ticks, UI confirms, and mission fanfares dynamically.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private vehicleBus: GainNode|null=null;
  private roadGain: GainNode|null=null;
  private roadFilter: BiquadFilterNode|null=null;
  private vehicleLevel=.8;
  private running=false;
  private nextHorn=0;
  private nextTraffic=0;
  setVehicleLevel(level:number){
    this.vehicleLevel=Math.min(1,Math.max(level,0));
    if(this.vehicleBus&&this.ctx)this.vehicleBus.gain.setTargetAtTime(this.vehicleLevel,this.ctx.currentTime,.03);
  }
  private engineOsc: OscillatorNode | null = null;
  private exhaust:AudioBufferSourceNode|null=null;
  private exhaustCategory?:VehicleCategory;
  private exhaustCycles=new Map<VehicleCategory,AudioBuffer>();
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;

  private muted = false;
  private volume = 0.65;
  private lastStepTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
      this.vehicleBus=this.ctx.createGain();
      this.vehicleBus.gain.value=this.vehicleLevel;
      this.vehicleBus.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  setSettings(muted: boolean, volume: number) {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  unlock() {
    this.ensureContext();
  }

  animalCall(kind:import('../world/fauna').Species, proximity:number) {
    if(this.muted || !this.ctx || !this.masterGain)return;
    const ctx=this.ctx;
    const [pitch,end,duration,repeats]={
      tiger:[115,46,1.05,1],lion:[83,38,1.35,1],hyena:[340,178,.18,4],
      deer:[510,342,.38,1],zebra:[530,144,.3,2],dog:[220,94,.22,2],
      cow:[159,83,1.42,1],buffalo:[103,55,1.15,1],cat:[620,331,.56,1],bird:[2150,3550,.092,3],
    }[kind];
    for(let i=0;i<repeats;i++){
      const start=ctx.currentTime+i*(duration+.052);
      const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      osc.type=kind==='bird'?'sine':kind==='cat'?'triangle':'sawtooth';
      osc.frequency.setValueAtTime(pitch*.75,start);
      osc.frequency.linearRampToValueAtTime(pitch*(1+.06*i),start+duration*.25);
      osc.frequency.exponentialRampToValueAtTime(end,start+duration);
      filter.type='lowpass';filter.frequency.value=pitch*3;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.linearRampToValueAtTime(.11*proximity,start+.025);
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      if(this.noiseBuffer && (kind==='lion'||kind==='tiger'||kind==='dog')){
        const noise=ctx.createBufferSource();noise.buffer=this.noiseBuffer;noise.loop=true;
        noise.connect(filter);noise.start(start);noise.stop(start+duration);
      }
      osc.connect(filter).connect(gain).connect(this.masterGain);
      osc.start(start);osc.stop(start+duration);
    }
  }

  playFootstep(sprinting: boolean) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const minInterval = sprinting ? 0.27 : 0.42;
    if (now - this.lastStepTime < minInterval) return;
    this.lastStepTime = now;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = sprinting ? 540 + Math.random() * 140 : 420 + Math.random() * 90;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    const peak = sprinting ? 0.14 : 0.085;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + 0.1);
  }

  playJump() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.12);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playLand() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playImpact(strength = 0.6) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.28, 0.24 * strength), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playBikeMount(mounting: boolean) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(mounting ? 58 : 88, now);
    osc.frequency.exponentialRampToValueAtTime(mounting ? 135 : 44, now + (mounting ? 0.26 : 0.18));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  updateEngine(
    active: boolean,
    speedAbs: number,
    accelerating: boolean,
    category:VehicleCategory='motorcycle',
    maxSpeed = 19, braking=false, loose=false, electric=false,
  ) {
    if (!active || this.muted) {
      this.running=false;
      if (this.engineGain && this.ctx) {
        this.roadGain?.gain.setTargetAtTime(0,this.ctx.currentTime,.05);
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.engineOsc) {
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 280;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;

      const mechanical=ctx.createGain();mechanical.gain.value=.24;
      this.engineOsc.connect(mechanical).connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.vehicleBus!);
      const noise=ctx.createBufferSource();
      noise.buffer=this.noiseBuffer;noise.loop=true;
      this.roadFilter=ctx.createBiquadFilter();this.roadFilter.type='bandpass';
      this.roadGain=ctx.createGain();this.roadGain.gain.value=0;
      noise.connect(this.roadFilter).connect(this.roadGain).connect(this.vehicleBus!);
      noise.start();
      this.engineOsc.start();

    }

    const now = ctx.currentTime;
    const normSpeed = Math.min(1, speedAbs / Math.max(8, maxSpeed));
    const spec=motors[category];
    if(electric) {
      if(this.exhaustCategory) {
        this.exhaust?.stop();
        this.exhaust?.disconnect();
        this.exhaustCategory=undefined;
      }
      this.running=true;
      this.engineOsc.type='sine';
      this.engineOsc.frequency.setTargetAtTime(110+560*normSpeed,now,.07);
      this.engineFilter?.frequency.setTargetAtTime(1000,now,.05);
      this.engineGain?.gain.setTargetAtTime(Math.min(1,normSpeed*18)*(accelerating?.15:.065),now,.055);
      this.roadGain?.gain.setTargetAtTime(.03*Math.sqrt(normSpeed)*(braking?3:loose?1.9:1),now,.06);
      this.roadFilter?.frequency.setTargetAtTime(300+700*normSpeed,now,.05);
      return;
    }
    if(this.exhaustCategory!==category){
      this.exhaust?.stop();
      this.exhaust?.disconnect();
      let cycle=this.exhaustCycles.get(category);
      if(!cycle){cycle=motorCycle(ctx,category);this.exhaustCycles.set(category,cycle)}
      this.exhaust=ctx.createBufferSource();
      this.exhaust.buffer=cycle;this.exhaust.loop=true;
      this.exhaust.connect(this.engineFilter!);
      this.exhaust.start();this.exhaustCategory=category;
    }
    const base=spec.idle,span=spec.rise,filtBase=spec.cut,filtSpan=spec.cut*1.95;
    const volBase=spec.wave==='square'?.09:.12;
    if(this.engineOsc.type!==spec.wave)this.engineOsc.type=spec.wave;
    if(!this.running){
      this.running=true;
      const starter=ctx.createOscillator(),amp=ctx.createGain();
      starter.type='triangle';
      starter.frequency.setValueAtTime(base*.72,now);
      starter.frequency.exponentialRampToValueAtTime(base*2.4,now+.13);
      starter.frequency.exponentialRampToValueAtTime(base,now+.38);
      amp.gain.setValueAtTime(.001,now);
      amp.gain.linearRampToValueAtTime(.11,now+.08);
      amp.gain.exponentialRampToValueAtTime(.001,now+.39);
      starter.connect(amp).connect(this.vehicleBus!);starter.start(now);starter.stop(now+.4);
    }
    this.roadFilter?.frequency.setTargetAtTime(braking?1850:loose?490:890+normSpeed*430,now,.06);
    this.roadGain?.gain.setTargetAtTime(spec.road*Math.sqrt(normSpeed)*(braking?3.3:loose?1.9:1),now,.06);
    // Smooth the rise in revs between shifts. A closed throttle softens the engine.
    const rpm=category==='scooter'?Math.sqrt(normSpeed):normSpeed*(1-.13*Math.tanh((normSpeed-.32)*34)-.1*Math.tanh((normSpeed-.63)*32));
    const baseFreq = base + rpm * span + (accelerating ? 10 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.exhaust?.playbackRate.setTargetAtTime(Math.min(3.7,baseFreq/base),now,accelerating?.08:.18);
    this.engineFilter?.frequency.setTargetAtTime(filtBase + normSpeed * filtSpan + (accelerating ? 130 : 0), now, 0.07);
    this.engineGain?.gain.setTargetAtTime(volBase + normSpeed * (accelerating ? 0.065 : 0.026), now, 0.07);
  }

  playHorn(category:VehicleCategory, distance=0,pan=0) {
    if(this.muted||!this.vehicleLevel||distance>26)return;
    const ctx=distance>0?this.ctx:this.ensureContext();
    if(!ctx||!this.vehicleBus||ctx.state==='closed')return;
    if(distance>0){
      if(ctx.currentTime<this.nextTraffic||ctx.state!=='running')return;
      this.nextTraffic=ctx.currentTime+5;
    }else{
      if(ctx.currentTime<this.nextHorn)return;
      this.nextHorn=ctx.currentTime+motors[category].duration+.07;
      this.nextTraffic=ctx.currentTime+2;
    }
    horn(ctx,this.vehicleBus,category,distance>0?.4*(1-distance/26)**2:1,pan);
  }

  playUiConfirm() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playDialogueChime() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playMissionComplete() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [293.66, 369.99, 440, 587.33]; // D major cinematic brass chord arp
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.13, now + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.58);
    });
  }
  updateAmbience(
    weather: 'clear' | 'haze' | 'dust' | 'fog' | 'rain' | 'monsoon',
    isInterior: boolean,
    timeOfDay: 'day' | 'dusk' | 'night',
  ) {
    if (this.muted || typeof window === 'undefined') {
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      }
      return;
    }
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    if (!this.ambientSource) {
      this.ambientSource = ctx.createBufferSource();
      this.ambientSource.buffer = this.noiseBuffer;
      this.ambientSource.loop = true;

      this.ambientFilter = ctx.createBiquadFilter();
      this.ambientFilter.type = 'lowpass';
      this.ambientFilter.frequency.value = 320;

      this.ambientGain = ctx.createGain();
      this.ambientGain.gain.value = 0;

      this.ambientSource.connect(this.ambientFilter);
      this.ambientFilter.connect(this.ambientGain);
      this.ambientGain.connect(this.masterGain);
      this.ambientSource.start();
    }

    const now = ctx.currentTime;
    let freq = 260;
    let targetGain = timeOfDay === 'night' ? 0.018 : 0.025;
    if (weather === 'monsoon') {
      freq = 1850;
      targetGain = 0.14;
    } else if (weather === 'rain') {
      freq = 1250;
      targetGain = 0.085;
    } else if (weather === 'fog') {
      freq = 210;
      targetGain = 0.024;
    } else if (weather === 'dust') {
      freq = 540;
      targetGain = 0.06;
    } else if (weather === 'haze') {
      freq = 320;
      targetGain = 0.032;
    }
    if (isInterior) {
      freq = Math.min(freq, 220);
      targetGain *= 0.35;
    }
    this.ambientFilter?.frequency.setTargetAtTime(freq, now, 0.35);
    this.ambientGain?.gain.setTargetAtTime(targetGain, now, 0.35);
  }

  playThunder(intensity = 0.85, distanceNorm = 0.4) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Synthesize a 2.8s rolling thunder noise burst
    const dur = 2.4 + distanceNorm * 1.4;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Soft brown-noise rumble blended with sharper initial crack
      last = (last + 0.08 * white) / 1.08;
      const t = i / len;
      const env =
        Math.pow(1 - t, 1.8) * (0.72 + 0.28 * Math.sin(t * 28.0 + distanceNorm * 6.0));
      data[i] = (last * 2.8 + (t < 0.08 ? white * 0.45 : 0)) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const startCut = Math.max(220, 980 - distanceNorm * 640);
    filter.frequency.setValueAtTime(startCut, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);

    const gain = ctx.createGain();
    const peak = Math.min(0.42, 0.32 * intensity);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.05);

    // Subtle sub-bass boom on close strikes
    if (distanceNorm < 0.6) {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(62, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.9);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.exponentialRampToValueAtTime(0.22 * (1 - distanceNorm * 0.6), now + 0.05);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      sub.connect(subGain);
      subGain.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 1.0);
    }
  }

  playMeleeSwing() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  playMeleeHit(heavy = false) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 120 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.1);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.24 : 0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playGunshot(heavy = false) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(heavy ? 1400 : 2100, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.34 : 0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.23);
  }

  playReload() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [320, 480].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.055, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.06);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.07);
    });
  }

  playBlock() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDodge() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.15);
  }
}

export const soundEngine = new SoundEngine();
