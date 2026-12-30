import type {
  CrimeEvidence,
  CrimeKind,
  CrimeSaveState,
  DistrictId,
  GangFaction,
  PolicePhase,
} from '../types/game';
import { getDistrictAt } from '../world/worldConfig';
import { worldSpatialGrid } from '../world/spatialHash';
import { liveWorld } from './liveWorld';

/**
 * Pure TypeScript Crime, Witness Reporting, Evidence, Reputation & 5-Star Police Escalation Engine.
 * Decoupled from React/Three.js so it can be unit-tested cleanly in Node.
 */

export const WANTED_HEAT_THRESHOLDS = [0, 35, 110, 210, 330, 440] as const;
export const MAX_WANTED_HEAT = 500;
export const MAX_EVIDENCE_LOG = 12;

export interface WantedResponseConfig {
  level: number;
  patrolOfficers: number;
  pursuitVehicles: number;
  roadblocks: number;
  searchDurationSec: number;
  lethalForce: boolean;
}

export function getWantedResponseConfig(level: number): WantedResponseConfig {
  const lvl = Math.max(0, Math.min(5, Math.floor(level)));
  switch (lvl) {
    case 1:
      return { level: 1, patrolOfficers: 1, pursuitVehicles: 0, roadblocks: 0, searchDurationSec: 16, lethalForce: false };
    case 2:
      return { level: 2, patrolOfficers: 2, pursuitVehicles: 1, roadblocks: 0, searchDurationSec: 20, lethalForce: false };
    case 3:
      return { level: 3, patrolOfficers: 3, pursuitVehicles: 2, roadblocks: 1, searchDurationSec: 24, lethalForce: true };
    case 4:
      return { level: 4, patrolOfficers: 4, pursuitVehicles: 3, roadblocks: 2, searchDurationSec: 29, lethalForce: true };
    case 5:
      return { level: 5, patrolOfficers: 5, pursuitVehicles: 4, roadblocks: 3, searchDurationSec: 34, lethalForce: true };
    default:
      return { level: 0, patrolOfficers: 0, pursuitVehicles: 0, roadblocks: 0, searchDurationSec: 0, lethalForce: false };
  }
}

export function heatToWantedLevel(heat: number): number {
  let lvl = 0;
  for (let i = 1; i <= 5; i++) {
    if (heat >= WANTED_HEAT_THRESHOLDS[i]) lvl = i;
  }
  return lvl;
}

const CRIME_HEAT_MAP: Record<CrimeKind, { heat: number; suspicion: number; hostility: number; radius: number }> = {
  weapon_brandish: { heat: 12, suspicion: 22, hostility: 4, radius: 18 },
  trespass: { heat: 20, suspicion: 30, hostility: 8, radius: 18 },
  vehicle_ram: { heat: 42, suspicion: 45, hostility: 12, radius: 30 },
  assault: { heat: 55, suspicion: 55, hostility: 16, radius: 28 },
  gunshot: { heat: 82, suspicion: 75, hostility: 22, radius: 58 },
  resisting_arrest: { heat: 68, suspicion: 60, hostility: 15, radius: 32 },
};

export interface WitnessCandidate {
  id: string;
  x: number;
  z: number;
  isPolice: boolean;
  isCivilian: boolean;
  visible: boolean;
}

export interface CrimeReportResult {
  detected: boolean;
  directPoliceWitness: boolean;
  civilianWitnessId?: string;
  wantedLevelBefore: number;
  wantedLevelAfter: number;
  evidenceId?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export class CrimeReputationEngine {
  wantedHeat = 0;
  wantedLevel = 0;
  suspicion = 0;
  phase: PolicePhase = 'calm';
  lastKnownPos: { x: number; z: number } | null = null;
  searchTimerSec = 0;
  arrestProgress = 0;
  totalCrimes = 0;
  arrests = 0;
  escapes = 0;

  evidence: CrimeEvidence[] = [];
  districtHostility: Partial<Record<DistrictId, number>> = {};
  gangReputation: Record<GangFaction, number> = {
    tripathi: 0,
    shukla: 0,
    local_bazaar: 10,
    police: 0,
    civilian: 10,
  };

  private evSeq = 1;
  private onWantedChange: ((lvl: number) => void) | null = null;
  private onArrest: ((fine: number) => void) | null = null;
  private onEscape: (() => void) | null = null;

  bindCallbacks(cbs: {
    onWantedChange?: (lvl: number) => void;
    onArrest?: (fine: number) => void;
    onEscape?: () => void;
  }): void {
    this.onWantedChange = cbs.onWantedChange ?? null;
    this.onArrest = cbs.onArrest ?? null;
    this.onEscape = cbs.onEscape ?? null;
  }

  reset(): void {
    this.wantedHeat = 0;
    this.wantedLevel = 0;
    this.suspicion = 0;
    this.phase = 'calm';
    this.lastKnownPos = null;
    this.searchTimerSec = 0;
    this.arrestProgress = 0;
    this.totalCrimes = 0;
    this.arrests = 0;
    this.escapes = 0;
    this.evidence.length = 0;
    this.districtHostility = {};
    this.gangReputation = {
      tripathi: 0,
      shukla: 0,
      local_bazaar: 10,
      police: 0,
      civilian: 10,
    };
    this.syncLive(0, 0);
  }

  clearWanted(): void {
    const prev = this.wantedLevel;
    this.wantedHeat = 0;
    this.wantedLevel = 0;
    this.suspicion = 0;
    this.phase = 'calm';
    this.lastKnownPos = null;
    this.searchTimerSec = 0;
    this.arrestProgress = 0;
    if (prev !== 0) this.onWantedChange?.(0);
    this.syncLive(0, 0);
  }

  /**
   * Escalate wanted level directly (e.g. dev tool or story mission trigger).
   */
  forceWantedLevel(level: number, x: number, z: number): void {
    const clamped = Math.max(0, Math.min(5, Math.floor(level)));
    const prev = this.wantedLevel;
    this.wantedLevel = clamped;
    this.wantedHeat = clamped === 0 ? 0 : WANTED_HEAT_THRESHOLDS[clamped] + 15;
    if (clamped > 0) {
      this.suspicion = Math.max(this.suspicion, 50 + clamped * 10);
      this.lastKnownPos = { x, z };
      this.searchTimerSec = getWantedResponseConfig(clamped).searchDurationSec;
      this.phase = clamped >= 3 ? 'roadblock' : 'pursuing';
    } else {
      this.phase = 'calm';
      this.lastKnownPos = null;
      this.searchTimerSec = 0;
      this.arrestProgress = 0;
    }
    if (prev !== clamped) this.onWantedChange?.(clamped);
    this.syncLive(x, z);
  }

  adjustGangReputation(faction: GangFaction, delta: number): void {
    this.gangReputation[faction] = clamp((this.gangReputation[faction] ?? 0) + delta, -100, 100);
  }

  getDistrictHostility(districtId: DistrictId): number {
    return this.districtHostility[districtId] ?? 0;
  }

  adjustDistrictHostility(districtId: DistrictId, delta: number): void {
    const next = clamp((this.districtHostility[districtId] ?? 0) + delta, 0, 100);
    this.districtHostility[districtId] = next;
  }

  /**
   * Evaluates a gameplay crime event against actual nearby police officers and civilian witnesses.
   * Uses spatial hash line-of-sight checks so unseen acts in alleys may leave evidence without instant pursuit.
   */
  reportCrime(
    kind: CrimeKind,
    x: number,
    z: number,
    witnesses: WitnessCandidate[],
    options?: { forceDetected?: boolean; severityMult?: number; nowSec?: number },
  ): CrimeReportResult {
    const cfg = CRIME_HEAT_MAP[kind];
    const sevMult = options?.severityMult ?? 1.0;
    const districtId = getDistrictAt(x, z);
    const nowSec = options?.nowSec ?? performance.now() * 0.001;
    const wantedBefore = this.wantedLevel;

    let directPoliceWitness = false;
    let civilianWitnessId: string | undefined;

    for (let i = 0; i < witnesses.length; i++) {
      const w = witnesses[i];
      if (!w.visible) continue;
      const dist = Math.hypot(w.x - x, w.z - z);
      const hearRadius = kind === 'gunshot' ? cfg.radius : cfg.radius * 0.72;
      if (dist > cfg.radius) continue;

      const los = worldSpatialGrid.raycastSegment(w.x, 1.4, w.z, x, 1.2, z, 0.28);
      const canSeeOrHear = los > 0.78 || dist <= (kind === 'gunshot' ? hearRadius : 12);
      if (!canSeeOrHear) continue;

      if (w.isPolice) {
        directPoliceWitness = true;
        break;
      }
      if (w.isCivilian && !civilianWitnessId) {
        civilianWitnessId = w.id;
      }
    }

    const detected = Boolean(options?.forceDetected || directPoliceWitness || civilianWitnessId);
    const ev: CrimeEvidence = {
      id: `ev_${this.evSeq++}`,
      kind,
      x,
      z,
      districtId,
      severity: Math.round(cfg.heat * sevMult),
      witnessNpcId: civilianWitnessId,
      timestamp: nowSec,
      investigated: false,
    };
    this.evidence.unshift(ev);
    if (this.evidence.length > MAX_EVIDENCE_LOG) this.evidence.pop();
    this.totalCrimes += 1;

    if (!detected) {
      // Unwitnessed crime still leaves evidence & nudges local suspicion/hostility subtly
      this.suspicion = clamp(this.suspicion + cfg.suspicion * 0.35 * sevMult, 0, 100);
      this.adjustDistrictHostility(districtId, cfg.hostility * 0.35 * sevMult);
      if (this.phase === 'calm' && this.suspicion >= 28) {
        this.phase = 'investigating';
        this.lastKnownPos = { x, z };
      }
      this.syncLive(x, z);
      return {
        detected: false,
        directPoliceWitness: false,
        wantedLevelBefore: wantedBefore,
        wantedLevelAfter: this.wantedLevel,
        evidenceId: ev.id,
      };
    }

    // Witnessed crime raises heat dynamically based on whether police saw it directly
    const witnessFactor = directPoliceWitness ? 1.0 : 0.72;
    this.wantedHeat = clamp(this.wantedHeat + cfg.heat * sevMult * witnessFactor, 0, MAX_WANTED_HEAT);
    this.suspicion = clamp(this.suspicion + cfg.suspicion * sevMult, 0, 100);
    this.wantedLevel = Math.max(this.wantedLevel, heatToWantedLevel(this.wantedHeat));
    this.adjustDistrictHostility(districtId, cfg.hostility * sevMult);
    this.adjustGangReputation('police', -Math.round(4 * sevMult));
    if (kind === 'assault' || kind === 'gunshot' || kind === 'vehicle_ram') {
      this.adjustGangReputation('civilian', -Math.round(5 * sevMult));
    }

    this.lastKnownPos = { x, z };
    if (this.wantedLevel > 0) {
      this.searchTimerSec = getWantedResponseConfig(this.wantedLevel).searchDurationSec;
      this.phase = this.wantedLevel >= 3 ? 'roadblock' : 'pursuing';
    } else if (this.suspicion >= 22) {
      this.phase = 'investigating';
    }

    if (this.wantedLevel !== wantedBefore) {
      this.onWantedChange?.(this.wantedLevel);
    }

    this.syncLive(x, z);
    return {
      detected: true,
      directPoliceWitness,
      civilianWitnessId,
      wantedLevelBefore: wantedBefore,
      wantedLevelAfter: this.wantedLevel,
      evidenceId: ev.id,
    };
  }

  recordNpcAttack(faction: GangFaction, x: number, z: number, defeated: boolean): void {
    const districtId = getDistrictAt(x, z);
    const repHit = defeated ? 14 : 6;
    if (faction === 'tripathi') {
      this.adjustGangReputation('tripathi', -repHit);
      this.adjustGangReputation('shukla', Math.round(repHit * 0.35));
    } else if (faction === 'shukla') {
      this.adjustGangReputation('shukla', -repHit);
      this.adjustGangReputation('tripathi', Math.round(repHit * 0.35));
    } else if (faction === 'police') {
      this.adjustGangReputation('police', -repHit * 1.4);
      this.adjustDistrictHostility(districtId, defeated ? 24 : 12);
    } else {
      this.adjustGangReputation(faction, -repHit);
      this.adjustDistrictHostility(districtId, defeated ? 14 : 6);
    }
  }

  /**
   * Advances police detection, search/escape timer, arrest capture, and calm decay.
   */
  step(
    rawDt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    inVehicle: boolean,
    policeObservers: Array<{ x: number; z: number; range: number; canArrest?: boolean }>,
  ): { arrested: boolean; escaped: boolean } {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    let arrested = false;
    let escaped = false;

    if (this.wantedLevel > 0) {
      let seenByPolice = false;
      let nearestArrestDist = Infinity;

      for (let i = 0; i < policeObservers.length; i++) {
        const obs = policeObservers[i];
        const dist = Math.hypot(obs.x - playerX, obs.z - playerZ);
        if (obs.canArrest !== false && dist < nearestArrestDist) {
          nearestArrestDist = dist;
        }
        if (dist <= obs.range) {
          const clear = worldSpatialGrid.raycastSegment(obs.x, 1.5, obs.z, playerX, 1.2, playerZ, 0.25);
          if (clear > 0.78 || dist < 9.5) {
            seenByPolice = true;
          }
        }
      }

      const cfg = getWantedResponseConfig(this.wantedLevel);
      if (seenByPolice) {
        this.lastKnownPos = { x: playerX, z: playerZ };
        this.searchTimerSec = cfg.searchDurationSec;
        this.phase = this.wantedLevel >= 3 ? 'roadblock' : 'pursuing';
      } else {
        this.phase = 'searching';
        this.searchTimerSec = Math.max(0, this.searchTimerSec - dt);
        if (this.searchTimerSec <= 0) {
          // Player successfully escaped detection!
          this.escapes += 1;
          escaped = true;
          const prev = this.wantedLevel;
          this.wantedLevel = 0;
          this.wantedHeat = Math.max(0, Math.round(this.wantedHeat * 0.2));
          this.suspicion = Math.max(0, Math.round(this.suspicion * 0.25));
          this.phase = 'calm';
          this.lastKnownPos = null;
          this.arrestProgress = 0;
          if (prev !== 0) this.onWantedChange?.(0);
          this.onEscape?.();
        }
      }

      // Mark crime scenes investigated when a police officer walks near
      for (let i = 0; i < this.evidence.length; i++) {
        const ev = this.evidence[i];
        if (ev.investigated) continue;
        for (let j = 0; j < policeObservers.length; j++) {
          const o = policeObservers[j];
          if (Math.hypot(o.x - ev.x, o.z - ev.z) < 7.5) {
            ev.investigated = true;
            break;
          }
        }
      }

      // Arrest mechanic: close officer when on foot or nearly stopped vehicle
      const slowEnough = !inVehicle || Math.abs(playerSpeed) < 1.3;
      if (!escaped && slowEnough && nearestArrestDist < 2.65) {
        this.arrestProgress = clamp(this.arrestProgress + dt * 0.42, 0, 1);
        if (this.arrestProgress >= 1) {
          arrested = true;
          const fine = 150 + this.wantedLevel * 120;
          this.arrests += 1;
          this.clearWanted();
          this.onArrest?.(fine);
        }
      } else {
        this.arrestProgress = Math.max(0, this.arrestProgress - dt * 0.35);
      }
    } else {
      // Gentle ambient decay when calm
      this.arrestProgress = 0;
      this.suspicion = Math.max(0, this.suspicion - dt * 1.15);
      this.wantedHeat = Math.max(0, this.wantedHeat - dt * 0.6);
      if (this.phase === 'investigating' && this.suspicion < 10) {
        this.phase = 'calm';
        this.lastKnownPos = null;
      }
      for (const key of Object.keys(this.districtHostility) as DistrictId[]) {
        const cur = this.districtHostility[key] ?? 0;
        if (cur > 0) this.districtHostility[key] = Math.max(0, cur - dt * 0.15);
      }
    }

    this.syncLive(playerX, playerZ);
    return { arrested, escaped };
  }

  toSaveState(): CrimeSaveState {
    return {
      suspicion: Math.round(this.suspicion * 10) / 10,
      wantedHeat: Math.round(this.wantedHeat * 10) / 10,
      districtHostility: { ...this.districtHostility },
      gangReputation: { ...this.gangReputation },
      totalCrimes: this.totalCrimes,
      arrests: this.arrests,
      escapes: this.escapes,
    };
  }

  loadSaveState(saved: CrimeSaveState | undefined, wantedLevelFallback = 0): void {
    this.reset();
    if (saved) {
      this.suspicion = clamp(Number(saved.suspicion) || 0, 0, 100);
      this.wantedHeat = clamp(Number(saved.wantedHeat) || 0, 0, MAX_WANTED_HEAT);
      this.wantedLevel = Math.max(wantedLevelFallback, heatToWantedLevel(this.wantedHeat));
      this.totalCrimes = Math.max(0, Math.floor(saved.totalCrimes || 0));
      this.arrests = Math.max(0, Math.floor(saved.arrests || 0));
      this.escapes = Math.max(0, Math.floor(saved.escapes || 0));
      if (saved.districtHostility) {
        for (const [k, v] of Object.entries(saved.districtHostility)) {
          this.districtHostility[k as DistrictId] = clamp(Number(v) || 0, 0, 100);
        }
      }
      if (saved.gangReputation) {
        for (const [k, v] of Object.entries(saved.gangReputation)) {
          this.gangReputation[k as GangFaction] = clamp(Number(v) || 0, -100, 100);
        }
      }
    } else if (wantedLevelFallback > 0) {
      this.wantedLevel = clamp(wantedLevelFallback, 0, 5);
      this.wantedHeat = WANTED_HEAT_THRESHOLDS[this.wantedLevel];
    }
    if (this.wantedLevel > 0) {
      this.phase = this.wantedLevel >= 3 ? 'roadblock' : 'pursuing';
      this.searchTimerSec = getWantedResponseConfig(this.wantedLevel).searchDurationSec;
    }
    this.syncLive(liveWorld.playerPos.x, liveWorld.playerPos.z);
  }

  syncLive(playerX: number, playerZ: number): void {
    const districtId = getDistrictAt(playerX, playerZ);
    liveWorld.policeStats.wantedLevel = this.wantedLevel;
    liveWorld.policeStats.wantedHeat = Math.round(this.wantedHeat);
    liveWorld.policeStats.suspicion = Math.round(this.suspicion);
    liveWorld.policeStats.phase = this.phase;
    liveWorld.policeStats.searchTimerSec = Math.round(this.searchTimerSec * 10) / 10;
    liveWorld.policeStats.arrestProgress = Math.round(this.arrestProgress * 100) / 100;
    liveWorld.policeStats.evidenceCount = this.evidence.length;
    liveWorld.policeStats.totalCrimes = this.totalCrimes;
    liveWorld.policeStats.arrests = this.arrests;
    liveWorld.policeStats.escapes = this.escapes;
    liveWorld.policeStats.districtHostility = Math.round(this.districtHostility[districtId] ?? 0);
    liveWorld.policeStats.tripathiRep = Math.round(this.gangReputation.tripathi ?? 0);
    liveWorld.policeStats.shuklaRep = Math.round(this.gangReputation.shukla ?? 0);
  }
}

export const crimeSystem = new CrimeReputationEngine();
