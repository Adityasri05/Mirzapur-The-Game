import type { WeatherType } from '../types/game';
import { soundEngine } from './audio';

export interface WeatherSnapshot {
  current: WeatherType;
  rainIntensity: number; // 0..1
  stormIntensity: number; // 0..1
  fogDensity: number; // 0..1
  windStrength: number; // 0..1
  windDirX: number;
  windDirZ: number;
  wetness: number; // 0..1
  traction: number; // 0.46..1.0
  visibilityMeters: number; // ~68..900
  lightningFlash: number; // 0..1 instantaneous HDR flash
  lightningActive: boolean;
  lightningStrikeX: number;
  lightningStrikeZ: number;
  lightningSeed: number;
  phaseLabel: string;
}

interface WeatherTargetProfile {
  rain: number;
  storm: number;
  fog: number;
  wind: number;
  visibility: number;
  label: string;
}

const WEATHER_PROFILES: Record<WeatherType, WeatherTargetProfile> = {
  clear: {
    rain: 0.0,
    storm: 0.0,
    fog: 0.0,
    wind: 0.22,
    visibility: 920,
    label: 'Clear Skies',
  },
  haze: {
    rain: 0.0,
    storm: 0.0,
    fog: 0.42,
    wind: 0.28,
    visibility: 360,
    label: 'Warm Haze',
  },
  dust: {
    rain: 0.0,
    storm: 0.0,
    fog: 0.35,
    wind: 0.55,
    visibility: 420,
    label: 'Gusty Haze',
  },
  fog: {
    rain: 0.0,
    storm: 0.0,
    fog: 0.92,
    wind: 0.18,
    visibility: 105,
    label: 'Dense Ground Fog',
  },
  rain: {
    rain: 0.58,
    storm: 0.2,
    fog: 0.38,
    wind: 0.58,
    visibility: 270,
    label: 'Steady Rain',
  },
  monsoon: {
    rain: 1.0,
    storm: 1.0,
    fog: 0.72,
    wind: 1.0,
    visibility: 125,
    label: 'Monsoon Storm',
  },
};

/** Natural Mirzapur seasonal cycle sequence (no desert dust storms). */
const WEATHER_CYCLE: Array<{ weather: WeatherType; durationSec: number }> = [
  { weather: 'clear', durationSec: 85 },
  { weather: 'haze', durationSec: 55 },
  { weather: 'fog', durationSec: 50 },
  { weather: 'rain', durationSec: 60 },
  { weather: 'monsoon', durationSec: 75 },
  { weather: 'rain', durationSec: 45 },
  { weather: 'haze', durationSec: 45 },
];

class DynamicWeatherSystem {
  public autoCycleEnabled = true;

  public rainIntensity = 0;
  public stormIntensity = 0;
  public fogDensity = 0;
  public windStrength = 0.22;
  public windDirX = 0.84;
  public windDirZ = 0.54;
  public wetness = 0;
  public traction = 1.0;
  public visibilityMeters = 920;

  public lightningFlash = 0;
  public lightningActive = false;
  public lightningStrikeX = 60;
  public lightningStrikeZ = -80;
  public lightningSeed = 1;

  private currentWeather: WeatherType = 'clear';
  private cycleIdx = 0;
  private cycleElapsed = 0;
  private windAngle = 0.57;

  private nextStrikeTimer = 9.0;
  private flashPhaseTimer = 0;
  private doubleFlashPending = false;
  private thunderQueue: Array<{ delaySec: number; intensity: number; distNorm: number }> = [];

  getProfile(weather: WeatherType): WeatherTargetProfile {
    return WEATHER_PROFILES[weather] ?? WEATHER_PROFILES.clear;
  }

  setWeatherImmediate(weather: WeatherType) {
    this.currentWeather = weather;
    const p = this.getProfile(weather);
    this.rainIntensity = p.rain;
    this.stormIntensity = p.storm;
    this.fogDensity = p.fog;
    this.windStrength = p.wind;
    this.visibilityMeters = p.visibility;
    if (weather === 'monsoon') {
      this.wetness = Math.max(this.wetness, 0.72);
      this.nextStrikeTimer = 2.0;
    } else if (weather === 'rain') {
      this.wetness = Math.max(this.wetness, 0.4);
      this.nextStrikeTimer = 7.0;
    }
    this.recomputeTraction();
    const matchIdx = WEATHER_CYCLE.findIndex((c) => c.weather === weather);
    if (matchIdx >= 0) {
      this.cycleIdx = matchIdx;
      this.cycleElapsed = 0;
    }
  }

  /**
   * Manually triggers a dramatic nearby lightning strike (also invoked by the storm scheduler).
   */
  triggerLightningStrike(playerX: number, playerZ: number, isInterior = false) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 75 + Math.random() * 145;
    this.lightningStrikeX = playerX + Math.cos(angle) * dist;
    this.lightningStrikeZ = playerZ + Math.sin(angle) * dist;
    this.lightningSeed = Math.floor(Math.random() * 100000);
    this.lightningFlash = 1.0;
    this.lightningActive = true;
    this.flashPhaseTimer = 0.08 + Math.random() * 0.08;
    this.doubleFlashPending = Math.random() > 0.35;

    const distNorm = Math.max(0, Math.min(1, (dist - 70) / 160));
    // Realistic speed-of-sound delay scaled gently for responsive gameplay
    const thunderDelay = 0.18 + distNorm * 1.4;
    if (!isInterior) {
      this.thunderQueue.push({
        delaySec: thunderDelay,
        intensity: 0.72 + (1 - distNorm) * 0.38,
        distNorm,
      });
    } else {
      this.thunderQueue.push({
        delaySec: thunderDelay + 0.15,
        intensity: 0.28 + (1 - distNorm) * 0.18,
        distNorm: Math.min(1, distNorm + 0.35),
      });
    }
  }

  private recomputeTraction() {
    // Dry clear roads = 1.0, heavy soaking monsoon roads = ~0.48
    const wetPenalty = this.wetness * 0.36;
    const stormPenalty = this.stormIntensity * 0.14;
    const fogDampPenalty = this.fogDensity * 0.05 * (1 - this.wetness);
    this.traction = Math.max(0.46, Math.min(1.0, 1.0 - wetPenalty - stormPenalty - fogDampPenalty));
  }

  getRoadTraction(): number {
    return this.traction;
  }

  getSnapshot(): WeatherSnapshot {
    return {
      current: this.currentWeather,
      rainIntensity: this.rainIntensity,
      stormIntensity: this.stormIntensity,
      fogDensity: this.fogDensity,
      windStrength: this.windStrength,
      windDirX: this.windDirX,
      windDirZ: this.windDirZ,
      wetness: this.wetness,
      traction: this.traction,
      visibilityMeters: this.visibilityMeters,
      lightningFlash: this.lightningFlash,
      lightningActive: this.lightningActive,
      lightningStrikeX: this.lightningStrikeX,
      lightningStrikeZ: this.lightningStrikeZ,
      lightningSeed: this.lightningSeed,
      phaseLabel: this.getProfile(this.currentWeather).label,
    };
  }

  /**
   * Advances smooth weather transitions, surface wetness, wind gusts, lightning bolts,
   * and queued thunder claps. Call once per frame with clamped dt.
   */
  tick(
    rawDt: number,
    playerX: number,
    playerZ: number,
    storeWeather: WeatherType,
    isPlaying: boolean,
    isInterior: boolean,
    onAutoWeatherChange?: (next: WeatherType) => void,
  ) {
    const dt = Math.min(rawDt, 0.05);

    // Sync if user or save changed weather externally
    if (storeWeather !== this.currentWeather) {
      this.currentWeather = storeWeather;
      const idx = WEATHER_CYCLE.findIndex((c) => c.weather === storeWeather);
      if (idx >= 0) {
        this.cycleIdx = idx;
        this.cycleElapsed = 0;
      }
      if (storeWeather === 'monsoon') {
        this.nextStrikeTimer = Math.min(this.nextStrikeTimer, 2.2);
      }
    }

    // Automatic dynamic weather cycle progression while actively playing
    if (isPlaying && this.autoCycleEnabled && onAutoWeatherChange) {
      this.cycleElapsed += dt;
      const currentSlot = WEATHER_CYCLE[this.cycleIdx];
      if (this.cycleElapsed >= currentSlot.durationSec) {
        this.cycleElapsed = 0;
        this.cycleIdx = (this.cycleIdx + 1) % WEATHER_CYCLE.length;
        const nextWeather = WEATHER_CYCLE[this.cycleIdx].weather;
        this.currentWeather = nextWeather;
        onAutoWeatherChange(nextWeather);
      }
    }

    const target = this.getProfile(this.currentWeather);
    const blendFast = 1 - Math.exp(-0.55 * dt);
    const blendSlow = 1 - Math.exp(-0.32 * dt);

    this.rainIntensity += (target.rain - this.rainIntensity) * blendFast;
    this.stormIntensity += (target.storm - this.stormIntensity) * blendSlow;
    this.fogDensity += (target.fog - this.fogDensity) * blendSlow;
    this.windStrength += (target.wind - this.windStrength) * blendFast;
    this.visibilityMeters += (target.visibility - this.visibilityMeters) * blendSlow;

    // Slowly shifting wind direction with monsoon gusts
    this.windAngle += dt * (0.04 + this.stormIntensity * 0.09);
    const gust = 0.85 + 0.15 * Math.sin(this.windAngle * 4.7);
    this.windDirX = Math.cos(this.windAngle) * gust;
    this.windDirZ = Math.sin(this.windAngle) * gust;

    // Road wetness accumulates faster in downpours, evaporates slowly in clear weather
    if (this.rainIntensity > 0.08) {
      this.wetness = Math.min(1.0, this.wetness + this.rainIntensity * 0.085 * dt);
    } else {
      const dryRate = this.fogDensity > 0.4 ? 0.008 : 0.024;
      this.wetness = Math.max(0.0, this.wetness - dryRate * dt);
    }

    this.recomputeTraction();

    // Update active lightning flash flicker envelope
    if (this.lightningFlash > 0.002) {
      this.flashPhaseTimer -= dt;
      if (this.doubleFlashPending && this.flashPhaseTimer <= 0) {
        this.doubleFlashPending = false;
        this.lightningFlash = 0.86;
        this.flashPhaseTimer = 0.14;
      } else {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * (this.flashPhaseTimer > 0 ? 4.2 : 3.1));
      }
      if (this.lightningFlash < 0.08) {
        this.lightningActive = false;
      }
    } else {
      this.lightningFlash = 0;
      this.lightningActive = false;
    }

    // Schedule storm lightning strikes during monsoon (and rare distant strikes in steady rain)
    if (isPlaying && this.stormIntensity > 0.12) {
      this.nextStrikeTimer -= dt * (0.4 + this.stormIntensity * 0.9);
      if (this.nextStrikeTimer <= 0) {
        this.triggerLightningStrike(playerX, playerZ, isInterior);
        this.nextStrikeTimer =
          this.stormIntensity > 0.65
            ? 4.2 + Math.random() * 6.5
            : 14.0 + Math.random() * 14.0;
      }
    }

    // Fire delayed thunder audio claps
    for (let i = this.thunderQueue.length - 1; i >= 0; i--) {
      this.thunderQueue[i].delaySec -= dt;
      if (this.thunderQueue[i].delaySec <= 0) {
        const evt = this.thunderQueue[i];
        soundEngine.playThunder(evt.intensity, evt.distNorm);
        this.thunderQueue.splice(i, 1);
      }
    }
  }
}

export const weatherSystem = new DynamicWeatherSystem();
