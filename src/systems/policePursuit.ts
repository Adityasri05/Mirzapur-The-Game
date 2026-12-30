import { ROAD_JUNCTIONS, ROAD_LINES, isPointInWater } from '../world/roadNetwork';
import { worldSpatialGrid } from '../world/spatialHash';
import { getWantedResponseConfig } from './crimeSystem';
import { liveWorld } from './liveWorld';
import {
  canVehicleMove,
  pickDriverAppearance,
  type VehicleDriverDescriptor,
} from './vehicleOccupancy';

/**
 * Pure TypeScript Advanced Police Pursuit & Roadblock Engine (Milestone 4).
 * Zero Rapier bodies: uses a fixed 4-jeep pursuit pool and up to 3 roadblocks
 * placed deterministically on valid Purvanchal road junctions for optimal Intel iGPU performance.
 */

export const MAX_PURSUIT_VEHICLES = 4;
export const MAX_ROADBLOCKS = 3;

export interface PoliceUnitState {
  id: string;
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  sirenOn: boolean;
  stuckTimer: number;
  wheelSpin: number;
  driver: VehicleDriverDescriptor | null;
  pullOverTimer: number;
}

export interface RoadblockState {
  id: string;
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  orientation: 'ew' | 'ns';
  width: number;
}

function shortestYaw(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class PolicePursuitEngine {
  readonly units: PoliceUnitState[] = [];
  readonly roadblocks: RoadblockState[] = [];
  private simTime = 0;

  constructor() {
    for (let i = 0; i < MAX_PURSUIT_VEHICLES; i++) {
      this.units.push({
        id: `police_unit_${i}`,
        active: false,
        x: 0,
        z: 0,
        yaw: 0,
        speed: 0,
        sirenOn: false,
        stuckTimer: 0,
        wheelSpin: 0,
        driver: null,
        pullOverTimer: 0,
      });
    }
    for (let i = 0; i < MAX_ROADBLOCKS; i++) {
      this.roadblocks.push({
        id: `roadblock_${i}`,
        active: false,
        x: 0,
        z: 0,
        yaw: 0,
        orientation: 'ew',
        width: 10,
      });
    }
  }

  reset(): void {
    this.simTime = 0;
    for (const u of this.units) {
      u.active = false;
      u.speed = 0;
      u.sirenOn = false;
      u.stuckTimer = 0;
      u.wheelSpin = 0;
      u.driver = null;
      u.pullOverTimer = 0;
    }
    for (const rb of this.roadblocks) {
      rb.active = false;
    }
    this.syncLive();
  }

  private spawnUnitNear(slot: PoliceUnitState, index: number, targetX: number, targetZ: number): void {
    const baseAngle = (index * Math.PI * 0.5) + 0.45;
    for (let ring = 0; ring < 5; ring++) {
      const dist = 56 + ring * 14;
      const sx = targetX + Math.cos(baseAngle + ring * 0.3) * dist;
      const sz = targetZ + Math.sin(baseAngle + ring * 0.3) * dist;
      if (!worldSpatialGrid.queryPoint(sx, sz, 2.2) && !isPointInWater(sx, sz, 3.0)) {
        slot.active = true;
        slot.x = sx;
        slot.z = sz;
        slot.yaw = Math.atan2(-(targetX - sx), -(targetZ - sz));
        slot.speed = 8.0;
        slot.sirenOn = true;
        slot.stuckTimer = 0;
        slot.driver = pickDriverAppearance(`police_${index}_${Math.floor(this.simTime)}`, 'jeep', {
          isPolice: true,
          id: `${slot.id}_officer`,
        });
        return;
      }
    }
    // Safe fallback along main arterial road
    slot.active = true;
    slot.x = targetX + 64 * (index % 2 === 0 ? 1 : -1);
    slot.z = 0;
    slot.yaw = Math.atan2(-(targetX - slot.x), -(targetZ - slot.z));
    slot.speed = 8.0;
    slot.sirenOn = true;
    slot.stuckTimer = 0;
    slot.driver = pickDriverAppearance(`police_fb_${index}`, 'jeep', {
      isPolice: true,
      id: `${slot.id}_officer`,
    });
  }

  private updateRoadblocks(targetCount: number, playerX: number, playerZ: number): void {
    if (targetCount <= 0) {
      for (const rb of this.roadblocks) rb.active = false;
      return;
    }

    // Choose nearest signalized/major road junctions between 38m and 260m from player
    const candidates = ROAD_JUNCTIONS
      .map((j) => ({ j, d: Math.hypot(j.x - playerX, j.z - playerZ) }))
      .filter((item) => item.d >= 36 && item.d <= 280)
      .sort((a, b) => a.d - b.d);

    for (let i = 0; i < MAX_ROADBLOCKS; i++) {
      const rb = this.roadblocks[i];
      if (i >= targetCount || i >= candidates.length) {
        rb.active = false;
        continue;
      }
      const j = candidates[i].j;
      // Place barricade slightly outside junction center along an arterial road edge
      const nearEw = ROAD_LINES.find((r) => r.orientation === 'ew' && Math.abs(r.coord - j.z) < 4);
      const orientation: 'ew' | 'ns' = nearEw ? 'ew' : 'ns';
      const offsetX = orientation === 'ew' ? (playerX < j.x ? -11 : 11) : 0;
      const offsetZ = orientation === 'ns' ? (playerZ < j.z ? -11 : 11) : 0;
      const rx = j.x + offsetX;
      const rz = j.z + offsetZ;
      if (!worldSpatialGrid.queryPoint(rx, rz, 1.5) && !isPointInWater(rx, rz, 2.0)) {
        rb.active = true;
        rb.x = rx;
        rb.z = rz;
        rb.orientation = orientation;
        rb.yaw = orientation === 'ew' ? Math.PI * 0.5 : 0;
        rb.width = 9.5;
      } else {
        rb.active = false;
      }
    }
  }

  step(
    rawDt: number,
    wantedLevel: number,
    phase: 'calm' | 'investigating' | 'pursuing' | 'searching' | 'roadblock',
    playerX: number,
    playerZ: number,
    lastKnownPos: { x: number; z: number } | null,
  ): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.simTime += dt;
    const cfg = getWantedResponseConfig(wantedLevel);

    const targetX = lastKnownPos?.x ?? playerX;
    const targetZ = lastKnownPos?.z ?? playerZ;

    // Activate/deactivate pooled police pursuit jeeps according to wanted level
    for (let i = 0; i < MAX_PURSUIT_VEHICLES; i++) {
      const u = this.units[i];
      if (i < cfg.pursuitVehicles && wantedLevel > 0) {
        if (!u.active) {
          this.spawnUnitNear(u, i, targetX, targetZ);
        }
      } else {
        u.active = false;
        u.sirenOn = false;
        u.speed = 0;
        u.driver = null;
        continue;
      }

      // Driver occupancy invariant: pursuit jeep cannot move without its uniformed officer driver
      if (!canVehicleMove(u.driver)) {
        u.speed = 0;
        continue;
      }

      // Searching circles gently around last known coordinates; pursuing drives directly toward player
      const goalX =
        phase === 'searching'
          ? targetX + Math.cos(this.simTime * 0.55 + i * 1.6) * 20
          : targetX + (i % 2 === 0 ? 4.2 : -4.2);
      const goalZ =
        phase === 'searching'
          ? targetZ + Math.sin(this.simTime * 0.55 + i * 1.6) * 20
          : targetZ + (i < 2 ? 4.2 : -4.2);

      const dx = goalX - u.x;
      const dz = goalZ - u.z;
      const dist = Math.hypot(dx, dz);

      if (u.pullOverTimer > 0) {
        u.pullOverTimer = Math.max(0, u.pullOverTimer - dt);
        u.speed = Math.max(0, u.speed - 18.0 * dt);
      } else {
        const desiredSpeed =
          dist < 7.5
            ? 0
            : phase === 'searching'
              ? 8.5
              : 12.5 + wantedLevel * 1.4;
        u.speed = u.speed + (desiredSpeed - u.speed) * Math.min(1, dt * 3.2);
      }

      const targetYaw = Math.atan2(-dx, -dz);
      u.yaw += shortestYaw(u.yaw, targetYaw) * Math.min(1, dt * 3.4);

      const nx = u.x - Math.sin(u.yaw) * u.speed * dt;
      const nz = u.z - Math.cos(u.yaw) * u.speed * dt;

      if (!worldSpatialGrid.queryPoint(nx, nz, 1.55) && !isPointInWater(nx, nz, 2.0)) {
        u.x = nx;
        u.z = nz;
        u.stuckTimer = 0;
      } else {
        // Gentle lateral slide around building corners
        const slideX = u.x + Math.cos(u.yaw) * 4.5 * dt;
        const slideZ = u.z - Math.sin(u.yaw) * 4.5 * dt;
        if (!worldSpatialGrid.queryPoint(slideX, slideZ, 1.4) && !isPointInWater(slideX, slideZ, 2.0)) {
          u.x = slideX;
          u.z = slideZ;
        } else {
          u.speed *= 0.2;
          u.stuckTimer += dt;
        }
        if (u.stuckTimer > 4.5) {
          this.spawnUnitNear(u, i, targetX, targetZ);
        }
      }

      // Reposition if hopelessly far behind player
      if (Math.hypot(u.x - playerX, u.z - playerZ) > 220) {
        this.spawnUnitNear(u, i, targetX, targetZ);
      }
      u.wheelSpin += (u.speed / 0.4) * dt;
      u.sirenOn = true;
    }

    this.updateRoadblocks(cfg.roadblocks, playerX, playerZ);
    this.syncLive();
  }

  getPoliceVehicleObservers(): Array<{ x: number; z: number; range: number; canArrest: boolean }> {
    const out: Array<{ x: number; z: number; range: number; canArrest: boolean }> = [];
    for (const u of this.units) {
      if (!u.active) continue;
      out.push({ x: u.x, z: u.z, range: 36, canArrest: u.speed < 2.2 });
    }
    return out;
  }

  syncLive(): void {
    const unitsOut = liveWorld.policeUnits;
    unitsOut.length = 0;
    let activeUnits = 0;
    for (const u of this.units) {
      if (!u.active) continue;
      activeUnits++;
      unitsOut.push({
        id: u.id,
        active: true,
        x: u.x,
        z: u.z,
        yaw: u.yaw,
        speed: u.speed,
        sirenOn: u.sirenOn,
      });
    }

    const rbsOut = liveWorld.roadblocks;
    rbsOut.length = 0;
    let activeRbs = 0;
    for (const rb of this.roadblocks) {
      if (!rb.active) continue;
      activeRbs++;
      rbsOut.push({ ...rb });
    }

    liveWorld.policeStats.activePursuitVehicles = activeUnits;
    liveWorld.policeStats.activeRoadblocks = activeRbs;
  }
}

export const policePursuitEngine = new PolicePursuitEngine();
