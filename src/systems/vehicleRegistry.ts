import {worldSpatialGrid} from '../world/spatialHash';
import {insideVehicle,blockedByCraft,vehicleProps} from '../world/transportBodies';
import { VEHICLE_SPECS } from '../data/vehicles';
import { isPointInsideBuilding } from '../data/worldLayout';
import { isPointInWater } from '../world/roadNetwork';
import type { VehicleCategory } from '../types/game';
import { liveWorld } from './liveWorld';
import { npcSimEngine } from './npcAi';
import { policePursuitEngine } from './policePursuit';
import { trafficEngine } from './trafficAi';
import { VEHICLE_SEAT_ANCHORS } from './vehicleSeatAnchors';
import type { VehicleDriverDescriptor } from './vehicleOccupancy';

export type VehicleSpawnSource = 'fleet' | 'traffic' | 'police';

export interface DrivableVehicleCandidate {
  id: string;
  source: VehicleSpawnSource;
  label: string;
  category: VehicleCategory;
  color: string;
  accentColor?: string;
  variant?: 'standard' | 'police' | 'cargo' | 'taxi';
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  health: number;
  fuel: number;
  occupied: boolean;
  driver: VehicleDriverDescriptor | null;
  distance: number;
  promptLabel: string;
}

export interface ClaimVehicleResult {
  status: 'claimed' | 'pulling_over' | 'blocked' | 'not_found';
  vehicleId: string;
  category?: VehicleCategory;
  label?: string;
  message?: string;
  ejectedDriverId?: string | null;
  entrySidePos?: { x: number; z: number };
}

export interface DismountSafetyResult {
  allowed: boolean;
  mustBrake: boolean;
  tumbleOnExit: boolean;
  message?: string;
}

export const SAFE_HIJACK_SPEED_MS = 5.6;
export const SAFE_EXIT_MAX_SPEED_MS = 6.5;
export const TUMBLE_EXIT_MIN_SPEED_MS = 2.6;

/**
 * Returns the canonical driver-side entry/exit offset in world coordinates:
 * - RHD 4-wheelers (`sedan`, `suv`, `jeep`, `pickup`, `truck`): right side (+X local)
 * - Two/Three-wheelers (`motorcycle`, `scooter`, `auto`): left side (-X local)
 */
export function getVehicleEntrySidePos(
  vx: number,
  vz: number,
  yaw: number,
  category: VehicleCategory,
): { x: number; z: number } {
  const anchor = VEHICLE_SEAT_ANCHORS[category];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  return {
    x: vx + cosY * anchor.exitSideX,
    z: vz - sinY * anchor.exitSideX,
  };
}

/**
 * Scans ALL drivable spawn paths in one unified proximity query:
 * 1) Parked open-world & claimed vehicles (`liveWorld.vehicles`)
 * 2) Moving ambient road traffic (`trafficEngine.pool`)
 * 3) Police pursuit patrol jeeps (`policePursuitEngine.units`)
 */
export function findNearestDrivableVehicle(
  px: number,
  pz: number,
  reachBonus = 0,
): DrivableVehicleCandidate | null {
  let best: DrivableVehicleCandidate | null = null;
  let bestDist = Infinity;

  // 1. Parked fleet + previously claimed vehicles
  for (const vid in liveWorld.vehicles) {
    const v = liveWorld.vehicles[vid];
    if (!v.visible) continue;
    const spec = VEHICLE_SPECS[v.category];
    const reach = Math.max(3.4, spec.width * 0.5 + 2.45) + reachBonus;
    const d = Math.hypot(px - v.x, pz - v.z);
    if (d < reach && d < bestDist && Math.abs(liveWorld.playerPos.y-v.y)<1.8 &&
        worldSpatialGrid.raycastSegment(px,1,pz,v.x,1,v.z,.18)===1) {
      bestDist = d;
      best = {
        id: v.id,
        source: 'fleet',
        label: v.label,
        category: v.category,
        color: v.color,
        accentColor: v.accentColor,
        variant: v.variant,
        x: v.x,
        y: v.y,
        z: v.z,
        yaw: v.yaw,
        speed: v.speed,
        health: v.health,
        fuel: v.fuel,
        occupied: false,
        driver: null,
        distance: d,
        promptLabel: spec.physics.isTwoWheeler ? `Ride ${v.label}` : `Drive ${v.label}`,
      };
    }
  }

  // 2. Ambient moving road traffic across all 8 vehicle classes
  for (let i = 0; i < trafficEngine.pool.length; i++) {
    const a = trafficEngine.pool[i];
    if (!a.active) continue;
    const spec = VEHICLE_SPECS[a.category];
    const reach = Math.max(3.8, spec.length * 0.45 + 2.2) + reachBonus;
    const d = Math.hypot(px - a.x, pz - a.z);
    if (d < reach && d < bestDist && Math.abs(liveWorld.playerPos.y-0)<1.8 &&
        worldSpatialGrid.raycastSegment(px,1,pz,a.x,1,a.z,.18)===1) {
      bestDist = d;
      const movingFast = Math.abs(a.speed) > SAFE_HIJACK_SPEED_MS;
      const actionVerb = movingFast
        ? 'Stop & Take'
        : a.driver
          ? spec.physics.isTwoWheeler
            ? 'Take'
            : 'Take'
          : spec.physics.isTwoWheeler
            ? 'Ride'
            : 'Drive';
      best = {
        id: a.id,
        source: 'traffic',
        label: spec.displayName,
        category: a.category,
        color: a.color,
        accentColor: a.category === 'auto' ? '#d9a441' : undefined,
        variant: a.variant,
        x: a.x,
        y: 0,
        z: a.z,
        yaw: a.yaw,
        speed: a.speed,
        health: spec.maxHealth,
        fuel: 100,
        occupied: Boolean(a.driver),
        driver: a.driver,
        distance: d,
        promptLabel: `${actionVerb} ${spec.displayName}`,
      };
    }
  }

  // 3. Active Police pursuit jeeps
  for (let i = 0; i < policePursuitEngine.units.length; i++) {
    const u = policePursuitEngine.units[i];
    if (!u.active) continue;
    const spec = VEHICLE_SPECS.jeep;
    const reach = Math.max(4.0, spec.length * 0.45 + 2.2) + reachBonus;
    const d = Math.hypot(px - u.x, pz - u.z);
    if (d < reach && d < bestDist && Math.abs(liveWorld.playerPos.y-0)<1.8 &&
        worldSpatialGrid.raycastSegment(px,1,pz,u.x,1,u.z,.18)===1) {
      bestDist = d;
      const movingFast = Math.abs(u.speed) > SAFE_HIJACK_SPEED_MS;
      best = {
        id: u.id,
        source: 'police',
        label: 'Police Patrol Jeep',
        category: 'jeep',
        color: '#f0ede4',
        accentColor: '#1e3552',
        variant: 'police',
        x: u.x,
        y: 0,
        z: u.z,
        yaw: u.yaw,
        speed: u.speed,
        health: spec.maxHealth,
        fuel: 100,
        occupied: Boolean(u.driver),
        driver: u.driver,
        distance: d,
        promptLabel: movingFast ? 'Stop & Take Police Jeep' : 'Take Police Jeep',
      };
    }
  }

  return best;
}

/**
 * Collision-tested safe ground exit solver:
 * Checks driver entry/exit side first, opposite side, rear, front, and diagonal offsets
 * against buildings, water, other vehicles, moving traffic, and nearby NPCs.
 */
export function findSafeVehicleExitPos(
  vx: number,
  vz: number,
  yaw: number,
  category: VehicleCategory,
  excludeVehicleId: string,
): { x: number; z: number } | null {
  const spec = VEHICLE_SPECS[category];
  const anchor = VEHICLE_SEAT_ANCHORS[category];
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const sideMag = Math.max(Math.abs(anchor.exitSideX), spec.width * 0.5 + 1.05);
  const sideSign = anchor.exitSideX >= 0 ? 1 : -1;
  const endMag = spec.length * 0.5 + 1.15;

  const candidates = [
    // Primary side (driver side: RHD +X for 4W, -X for 2W/auto)
    { x: vx + cosY * sideMag * sideSign, z: vz - sinY * sideMag * sideSign },
    // Opposite side
    { x: vx - cosY * sideMag * sideSign, z: vz + sinY * sideMag * sideSign },
    // Rear & Front
    { x: vx + sinY * endMag, z: vz + cosY * endMag },
    { x: vx - sinY * endMag, z: vz - cosY * endMag },
    // Wider side clearance if tucked tight next to wall
    { x: vx + cosY * (sideMag + 0.9) * sideSign, z: vz - sinY * (sideMag + 0.9) * sideSign },
    { x: vx - cosY * (sideMag + 0.9) * sideSign, z: vz + sinY * (sideMag + 0.9) * sideSign },
  ];

  const isBlocked = (cx: number, cz: number): boolean => {
    if(worldSpatialGrid.raycastSegment(vx,1,vz,cx,1,cz,.35)<1 || blockedByCraft(cx,cz))return true;
    for(const prop of vehicleProps)if(insideVehicle(cx,cz,prop))return true;
    for(const r of npcSimEngine.records)if(r.visible && !r.defeated && Math.hypot(cx-r.x,cz-r.z)<.86)return true;
    if (isPointInsideBuilding(cx, cz, 0.62)) return true;
    if (isPointInWater(cx, cz, 0.85)) return true;
    for (const vid in liveWorld.vehicles) {
      if (vid === excludeVehicleId) continue;
      const ov = liveWorld.vehicles[vid];
      if (!ov.visible) continue;
      if (insideVehicle(cx,cz,ov)) return true;
    }
    for (let i = 0; i < trafficEngine.pool.length; i++) {
      const tv = trafficEngine.pool[i];
      if (!tv.active) continue;
      if (insideVehicle(cx,cz,tv)) return true;
    }
    for (let i = 0; i < policePursuitEngine.units.length; i++) {
      const pu = policePursuitEngine.units[i];
      if (!pu.active) continue;
      if (Math.hypot(pu.x - cx, pu.z - cz) < 1.55) return true;
    }
    return false;
  };

  const found = candidates.find((c) => !isBlocked(c.x, c.z));
  return found ?? null;
}

/**
 * Evaluates whether exiting the active vehicle at its current speed is safe.
 */
export function evaluateDismountSafety(absSpeedMs: number): DismountSafetyResult {
  if (absSpeedMs > SAFE_EXIT_MAX_SPEED_MS) {
    return {
      allowed: false,
      mustBrake: true,
      tumbleOnExit: false,
      message: 'Slowing vehicle — press F below 23 km/h to exit safely.',
    };
  }
  if (absSpeedMs > TUMBLE_EXIT_MIN_SPEED_MS) {
    return {
      allowed: true,
      mustBrake: false,
      tumbleOnExit: true,
    };
  }
  return {
    allowed: true,
    mustBrake: false,
    tumbleOnExit: false,
  };
}

function spawnRoadsideEjectedDriver(
  sourceId: string,
  vx: number,
  vz: number,
  yaw: number,
  category: VehicleCategory,
  driver: VehicleDriverDescriptor,
): string {
  const exitPos = getVehicleEntrySidePos(vx, vz, yaw, category);
  const dx = exitPos.x - vx;
  const dz = exitPos.z - vz;
  const len = Math.max(0.01, Math.hypot(dx, dz));
  const id = `ejected_${sourceId}_${Date.now()}`;
  // Cap pool cleanly to 8 roadside NPCs
  if (liveWorld.ejectedDrivers.length >= 8) {
    liveWorld.ejectedDrivers.shift();
  }
  liveWorld.ejectedDrivers.push({
    id,
    x: exitPos.x,
    z: exitPos.z,
    yaw: Math.atan2(-(dx / len), -(dz / len)),
    vx: (dx / len) * 2.2,
    vz: (dz / len) * 2.2,
    age: 0,
    duration: 9.0,
    shirtColor: driver.shirtColor,
    pantsColor: driver.pantsColor,
    skinColor: driver.skinColor,
    hairColor: driver.hairColor,
    accentColor: driver.accentColor,
    outfitStyle: driver.outfitStyle,
    appearance: driver.appearance,
    flee: true,
  });
  return id;
}

/**
 * Claims ANY spawned vehicle (`fleet`, `traffic`, `police`) for the player once:
 * - Respects moving speed (requests ambient/police driver to pull over first if moving fast)
 * - Releases the existing driver cleanly onto safe roadside ground with zero duplication
 * - Preserves original mission/fleet vehicle identities
 * - Transfers transform, color, category & variant into the single ActiveVehicleRig slot
 */
export function claimDrivableVehicle(
  candidate: DrivableVehicleCandidate,
  opts?: { forceStop?: boolean },
): ClaimVehicleResult {
  const entrySidePos = getVehicleEntrySidePos(
    candidate.x,
    candidate.z,
    candidate.yaw,
    candidate.category,
  );

  // 1. Parked / Fleet vehicle: immediate clean claim
  if (candidate.source === 'fleet') {
    const lv = liveWorld.vehicles[candidate.id];
    if (!lv) {
      return { status: 'not_found', vehicleId: candidate.id };
    }
    const spec = VEHICLE_SPECS[lv.category];
    lv.visible = false;
    liveWorld.activeVehicleId = lv.id;
    liveWorld.activeVehicleCategory = lv.category;
    liveWorld.activeVehicleHealth = lv.health;
    liveWorld.activeVehicleMaxHealth = spec.maxHealth;
    liveWorld.activeEngineOn = lv.health > 0;
    liveWorld.bikePos.x = lv.x;
    liveWorld.bikePos.y = lv.y;
    liveWorld.bikePos.z = lv.z;
    liveWorld.bikeYaw = lv.yaw;
    liveWorld.pendingBikeTeleport = {
      pos: { x: lv.x, y: lv.y, z: lv.z },
      yaw: lv.yaw,
    };
    return {
      status: 'claimed',
      vehicleId: lv.id,
      category: lv.category,
      label: lv.label,
      ejectedDriverId: null,
      entrySidePos,
    };
  }

  // 2. Ambient traffic vehicle
  if (candidate.source === 'traffic') {
    const agent = trafficEngine.pool.find((a) => a.id === candidate.id);
    if (!agent || !agent.active) {
      return { status: 'not_found', vehicleId: candidate.id };
    }
    if (Math.abs(agent.speed) > SAFE_HIJACK_SPEED_MS && !opts?.forceStop) {
      agent.pullOverTimer = 4.5;
      return {
        status: 'pulling_over',
        vehicleId: agent.id,
        category: agent.category,
        label: candidate.label,
        message: 'Signalled driver to pull over — press F once slowed.',
      };
    }

    const oldDriver = agent.driver;
    const ejectedId = oldDriver
      ? spawnRoadsideEjectedDriver(agent.id, agent.x, agent.z, agent.yaw, agent.category, oldDriver)
      : null;

    // Release driver and remove from AI traffic pool so zero duplicate exists
    const vx = agent.x;
    const vz = agent.z;
    const vyaw = agent.yaw;
    const cat = agent.category;
    const col = agent.color;
    const variant = agent.variant;
    const spec = VEHICLE_SPECS[cat];

    agent.active = false;
    agent.driver = null;
    agent.speed = 0;
    agent.pullOverTimer = 0;

    // Register cleanly into liveWorld.vehicles so ActiveVehicleRig & ParkedFleetLayer manage it identically
    liveWorld.vehicles[candidate.id] = {
      id: candidate.id,
      label: spec.displayName,
      category: cat,
      color: col,
      accentColor: cat === 'auto' ? '#d9a441' : undefined,
      variant,
      x: vx,
      y: 0,
      z: vz,
      yaw: vyaw,
      health: spec.maxHealth,
      fuel: 100,
      speed: 0,
      visible: false,
    };
    liveWorld.activeVehicleId = candidate.id;
    liveWorld.activeVehicleCategory = cat;
    liveWorld.activeVehicleHealth = spec.maxHealth;
    liveWorld.activeVehicleMaxHealth = spec.maxHealth;
    liveWorld.activeEngineOn = true;
    liveWorld.bikePos.x = vx;
    liveWorld.bikePos.y = 0;
    liveWorld.bikePos.z = vz;
    liveWorld.bikeYaw = vyaw;
    liveWorld.pendingBikeTeleport = { pos: { x: vx, y: 0, z: vz }, yaw: vyaw };

    npcSimEngine.triggerDisturbance(vx, vz, 20, 'confrontation', 4.5);

    return {
      status: 'claimed',
      vehicleId: candidate.id,
      category: cat,
      label: spec.displayName,
      ejectedDriverId: ejectedId,
      entrySidePos,
    };
  }

  // 3. Police pursuit jeep
  const unit = policePursuitEngine.units.find((u) => u.id === candidate.id);
  if (!unit || !unit.active) {
    return { status: 'not_found', vehicleId: candidate.id };
  }
  if (Math.abs(unit.speed) > SAFE_HIJACK_SPEED_MS && !opts?.forceStop) {
    unit.pullOverTimer = 4.5;
    return {
      status: 'pulling_over',
      vehicleId: unit.id,
      category: 'jeep',
      label: 'Police Patrol Jeep',
      message: 'Pursuit jeep braking — press F once slowed to seize.',
    };
  }

  const oldDriver = unit.driver;
  const ejectedId = oldDriver
    ? spawnRoadsideEjectedDriver(unit.id, unit.x, unit.z, unit.yaw, 'jeep', oldDriver)
    : null;

  const vx = unit.x;
  const vz = unit.z;
  const vyaw = unit.yaw;
  const spec = VEHICLE_SPECS.jeep;

  unit.active = false;
  unit.driver = null;
  unit.speed = 0;
  unit.sirenOn = false;
  unit.pullOverTimer = 0;

  liveWorld.vehicles[candidate.id] = {
    id: candidate.id,
    label: 'Police Patrol Jeep',
    category: 'jeep',
    color: '#f0ede4',
    accentColor: '#1e3552',
    variant: 'police',
    x: vx,
    y: 0,
    z: vz,
    yaw: vyaw,
    health: spec.maxHealth,
    fuel: 100,
    speed: 0,
    visible: false,
  };
  liveWorld.activeVehicleId = candidate.id;
  liveWorld.activeVehicleCategory = 'jeep';
  liveWorld.activeVehicleHealth = spec.maxHealth;
  liveWorld.activeVehicleMaxHealth = spec.maxHealth;
  liveWorld.activeEngineOn = true;
  liveWorld.bikePos.x = vx;
  liveWorld.bikePos.y = 0;
  liveWorld.bikePos.z = vz;
  liveWorld.bikeYaw = vyaw;
  liveWorld.pendingBikeTeleport = { pos: { x: vx, y: 0, z: vz }, yaw: vyaw };

  npcSimEngine.triggerDisturbance(vx, vz, 26, 'confrontation', 5.0);

  return {
    status: 'claimed',
    vehicleId: candidate.id,
    category: 'jeep',
    label: 'Police Patrol Jeep',
    ejectedDriverId: ejectedId,
    entrySidePos,
  };
}
