import type { DistrictId, VehicleCategory } from '../types/game';
import { ROAD_JUNCTIONS, ROAD_LINES, isPointInWater } from '../world/roadNetwork';
import { worldSpatialGrid } from '../world/spatialHash';
import { getDistrictAt } from '../world/worldConfig';
import { VEHICLE_SPECS } from '../data/vehicles';
import { liveWorld } from './liveWorld';
import {
  canVehicleMove,
  pickDriverAppearance,
  type VehicleDriverDescriptor,
} from './vehicleOccupancy';

/**
 * Pure TypeScript Road-Network Traffic AI & Signal Engine (Milestone 3B).
 * Uses zero React/Rapier allocations:
 * - Pooled fixed-capacity traffic slots (18 max active)
 * - Left-hand lane offsets along every ROAD_LINES segment
 * - Deterministic EW/NS traffic signal phases at all signalized junctions
 * - Following-distance braking behind other traffic vehicles & player vehicle
 * - Building & water avoidance + automatic stall recovery
 * - Distance-based spawn/despawn ring around the player
 */

export const TRAFFIC_POOL_SIZE = 22;
export const TRAFFIC_DESPAWN_RADIUS = 124;
export const TRAFFIC_SPAWN_MIN = 48;
export const TRAFFIC_SPAWN_MAX = 105;
export const SIGNAL_CYCLE_SEC = 22; // 9s EW green, 2s yellow, 9s NS green, 2s yellow

export type SignalPhase = 'ew_green' | 'ew_yellow' | 'ns_green' | 'ns_yellow';

export interface TrafficLaneDef {
  id: string;
  roadId: string;
  orientation: 'ew' | 'ns';
  dir: 1 | -1; // +1 moves east/south, -1 moves west/north
  fixedCoord: number; // z for ew, x for ns (includes lane offset)
  from: number;
  to: number;
  speedLimit: number;
  local: boolean;
}

export interface TrafficAgent {
  id: string;
  active: boolean;
  laneIndex: number;
  posCoord: number; // x for ew, z for ns
  x: number;
  z: number;
  yaw: number;
  speed: number;
  targetSpeed: number;
  category: VehicleCategory;
  color: string;
  variant: 'standard' | 'police' | 'cargo' | 'taxi';
  stoppedReason: 'none' | 'signal' | 'obstacle';
  stuckTimer: number;
  wheelSpin: number;
  driver: VehicleDriverDescriptor | null;
  pullOverTimer: number;
  riderFall?:number;
}

function buildTrafficLanes(): TrafficLaneDef[] {
  const lanes: TrafficLaneDef[] = [];
  for (const r of ROAD_LINES) {
    const local = r.tier==='lane';
    // Keep foot alleys clear. Use only long links with room for two opposing riders.
    if(local && (r.width<4.6 || r.to-r.from<150))continue;
    const laneOffset = local ? 1.15 : r.tier === 'highway' ? 3.2 : 2.15;
    const baseSpeed = local ? 4.2 :
      r.tier === 'highway' ? 14.5 : r.tier === 'arterial' ? 10.2 : 8.2;

    if (r.orientation === 'ew') {
      // India left-hand rule: eastbound (+X) uses north lane (z - offset), westbound (-X) uses south lane (z + offset)
      lanes.push({
        id: `${r.id}_e`,
        roadId: r.id,
        orientation: 'ew',
        dir: 1,
        fixedCoord: r.coord - laneOffset,
        from: r.from + 12,
        to: r.to - 12,
        speedLimit: baseSpeed, local,
      });
      lanes.push({
        id: `${r.id}_w`,
        roadId: r.id,
        orientation: 'ew',
        dir: -1,
        fixedCoord: r.coord + laneOffset,
        from: r.from + 12,
        to: r.to - 12,
        speedLimit: baseSpeed, local,
      });
    } else {
      // Southbound (+Z) uses east lane (x + offset), northbound (-Z) uses west lane (x - offset)
      lanes.push({
        id: `${r.id}_s`,
        roadId: r.id,
        orientation: 'ns',
        dir: 1,
        fixedCoord: r.coord + laneOffset,
        from: r.from + 12,
        to: r.to - 12,
        speedLimit: baseSpeed, local,
      });
      lanes.push({
        id: `${r.id}_n`,
        roadId: r.id,
        orientation: 'ns',
        dir: -1,
        fixedCoord: r.coord - laneOffset,
        from: r.from + 12,
        to: r.to - 12,
        speedLimit: baseSpeed, local,
      });
    }
  }
  return lanes;
}

export const TRAFFIC_LANES = buildTrafficLanes();

export function getTrafficSignalPhase(simTimeSec: number): SignalPhase {
  const t = ((simTimeSec % SIGNAL_CYCLE_SEC) + SIGNAL_CYCLE_SEC) % SIGNAL_CYCLE_SEC;
  if (t < 9) return 'ew_green';
  if (t < 11) return 'ew_yellow';
  if (t < 20) return 'ns_green';
  return 'ns_yellow';
}

function laneYaw(orientation: 'ew' | 'ns', dir: 1 | -1): number {
  // Forward vector in our scene is (-sin(yaw), -cos(yaw))
  if (orientation === 'ew') return dir === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
  return dir === 1 ? Math.PI : 0;
}

function pickDistrictVehicle(district: DistrictId, seed: number): {
  category: VehicleCategory;
  color: string;
  variant: 'standard' | 'police' | 'cargo' | 'taxi';
} {
  const r = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
  let cat: VehicleCategory = 'sedan';
  if (district === 'highway_corridor') {
    cat = r < 0.28 ? 'truck' : r < 0.5 ? 'suv' : r < 0.72 ? 'sedan' : r < 0.82 ? 'pickup' : r < 0.88 ? 'auto' : 'motorcycle';
  } else if (district === 'industrial_yards') {
    cat = r < 0.42 ? 'truck' : r < 0.61 ? 'pickup' : r < 0.74 ? 'auto' : 'motorcycle';
  } else if (district === 'admin_thana') {
    cat = r < 0.34 ? 'jeep' : r < 0.62 ? 'sedan' : r < 0.70 ? 'suv' : 'motorcycle';
  } else if (district === 'tripathi_estate') {
    cat = r < 0.45 ? 'suv' : r < 0.66 ? 'sedan' : r < 0.79 ? 'jeep' : 'motorcycle';
  } else if (district === 'rural_farmland' || district === 'riverfront_outskirts') {
    cat = r < 0.26 ? 'pickup' : r < 0.70 ? 'motorcycle' : r < 0.84 ? 'jeep' : 'scooter';
  } else if (district === 'main_chowk') {
    cat = r < 0.48 ? 'motorcycle' : r < 0.69 ? 'scooter' : r < 0.89 ? 'auto' : 'sedan';
  } else {
    // Residential streets
    cat = r < 0.20 ? 'auto' : r < 0.40 ? 'scooter' : r < 0.80 ? 'motorcycle' : r < 0.88 ? 'sedan' : 'suv';
  }
  const spec = VEHICLE_SPECS[cat];
  const color = spec.defaultColors[Math.floor(seed) % spec.defaultColors.length];
  const variant =
    cat === 'jeep' && district === 'admin_thana'
      ? 'police'
      : cat === 'truck'
        ? 'cargo'
        : cat === 'auto'
          ? 'taxi'
          : 'standard';
  return { category: cat, color, variant };
}

export class TrafficSimulationEngine {
  readonly pool: TrafficAgent[] = [];
  simTime = 0;
  private spawnCounter = 1;
  private recoveryCount = 0;
  private collisionCount = 0;

  constructor(size = TRAFFIC_POOL_SIZE) {
    for (let i = 0; i < size; i++) {
      this.pool.push({
        id: `traffic_${i}`,
        active: false,
        laneIndex: 0,
        posCoord: 0,
        x: 0,
        z: 0,
        yaw: 0,
        speed: 0,
        targetSpeed: 8,
        category: 'sedan',
        color: '#e5e0d5',
        variant: 'standard',
        stoppedReason: 'none',
        stuckTimer: 0,
        wheelSpin: 0,
        driver: null,
        pullOverTimer: 0,
      });
    }
  }

  reset(): void {
    this.spawnCounter = 1;
    this.simTime = 0;
    this.recoveryCount = 0;
    this.collisionCount = 0;
    for (const a of this.pool) {
      a.active = false;
      a.speed = 0;
      a.stoppedReason = 'none';
      a.stuckTimer = 0;
      a.driver = null;
      a.pullOverTimer = 0;
    }
    this.syncLive();
  }

  private trySpawnOne(playerX: number, playerZ: number): void {
    const slot = this.pool.find((a) => !a.active);
    if (!slot) return;

    // Pick a lane near the player
    const candidateLanes: Array<{ idx: number; lane: TrafficLaneDef }> = [];
    for (let i = 0; i < TRAFFIC_LANES.length; i++) {
      const l = TRAFFIC_LANES[i];
      const d =
        l.orientation === 'ew'
          ? Math.abs(playerZ - l.fixedCoord)
          : Math.abs(playerX - l.fixedCoord);
      if (d <= TRAFFIC_SPAWN_MAX) candidateLanes.push({ idx: i, lane: l });
    }
    if (candidateLanes.length === 0) return;

    // Keep most arrivals on the streets the player can see.
    const nearby = candidateLanes.filter(({ lane }) =>
      Math.abs((lane.orientation === 'ew' ? playerZ : playerX) - lane.fixedCoord) < 40,
    );
    const seed = this.spawnCounter++;
    const local = nearby.length > 0 && seed % 5 !== 0;
    const choices = local ? nearby : candidateLanes;
    const turn = local ? seed - Math.floor(seed / 5) - 1 : Math.floor(seed / 5);
    const picked = choices[turn % choices.length];
    const lane = picked.lane;
    // Vary spacing independently from lane direction, always entering upstream.
    const band = Math.floor(turn / choices.length) % 4;
    const offset = TRAFFIC_SPAWN_MIN + band * 14;
    const sign = -lane.dir;
    const alongBase = lane.orientation === 'ew' ? playerX : playerZ;
    let posCoord = alongBase + sign * offset;
    if (posCoord <= lane.from + 8 || posCoord >= lane.to - 8) {
      posCoord = alongBase - sign * offset;
    }
    if (posCoord <= lane.from + 8 || posCoord >= lane.to - 8) return;

    const x = lane.orientation === 'ew' ? posCoord : lane.fixedCoord;
    const z = lane.orientation === 'ew' ? lane.fixedCoord : posCoord;

    // Ensure safe spawn: outside buildings, water, and away from player/other traffic
    if (worldSpatialGrid.queryPoint(x, z, 2.2) || isPointInWater(x, z, 3.0)) return;
    if (Math.hypot(x - playerX, z - playerZ) < 34) return;
    for (const o of this.pool) {
      if (o.active && Math.hypot(o.x - x, o.z - z) < (o.laneIndex === picked.idx ? 12 : 4)) return;
    }

    const district = getDistrictAt(x, z);
    let chosen = pickDistrictVehicle(district, seed);
    // Freight lanes start in the yards but run straight through the bazaar.
    // Select local traffic upstream so no moving model pops out at the junction.
    const crossesChowk=Math.abs(lane.fixedCoord)<120&&lane.from<120&&lane.to> -120;
    if (crossesChowk && (chosen.category==='truck'||chosen.category==='pickup')) {
      chosen=pickDistrictVehicle('main_chowk',seed);
    }
    if (lane.roadId==='ew_main_spine' && x>-32 && x<30) return;
    // Keep the opening view of the clock tower clear of the blue sedan pair.
    if (this.simTime < 25 && lane.roadId === 'ew_main_spine' && Math.abs(playerX)<45 &&
        Math.abs(playerZ)<35 && chosen.category === 'sedan') {
      chosen = {category:'motorcycle',color:'#783723',variant:'standard'};
    }
    if(lane.local){
      chosen={category:seed%3?'scooter':'motorcycle',color:chosen.color,variant:'standard'};
    }
    slot.active = true;
    slot.laneIndex = picked.idx;
    slot.posCoord = posCoord;
    slot.x = x;
    slot.z = z;
    slot.yaw = laneYaw(lane.orientation, lane.dir);
    const pace = 0.85 + 0.15 * Math.abs(Math.sin(seed * 1.73));
    slot.speed = lane.speedLimit * 0.65 * pace;
    slot.targetSpeed = lane.speedLimit * pace * (chosen.category === 'truck' ? 0.78 : chosen.category === 'auto' ? 0.72 : 1.0);
    slot.category = chosen.category;
    slot.color = chosen.color;
    slot.variant = chosen.variant;
    slot.stoppedReason = 'none';
    slot.stuckTimer = 0;
    slot.wheelSpin = 0;
    slot.pullOverTimer = 0;
    slot.riderFall=0;
    slot.driver = pickDriverAppearance(seed * 31 + chosen.category.length, chosen.category, {
      id: `${slot.id}_drv_${seed}`,
      isPolice: chosen.variant === 'police',
    });
  }

  private signalSpeedLimit(agent: TrafficAgent, lane: TrafficLaneDef, sig: SignalPhase, dt: number): number {
    const ew = lane.orientation === 'ew';
    if (ew ? sig === 'ew_green' : sig === 'ns_green') return Infinity;
    const halfLength = VEHICLE_SPECS[agent.category].length / 2;
    const yellow = sig === (ew ? 'ew_yellow' : 'ns_yellow');
    let limit = Infinity;
    for (const j of ROAD_JUNCTIONS) {
      if (!j.hasSignal) continue;
      const lateral = ew ? agent.z - j.z : agent.x - j.x;
      if (Math.abs(lateral) > (ew ? j.sizeZ : j.sizeX) / 2) continue;
      const ahead = (ew ? j.x - agent.x : j.z - agent.z) * lane.dir;
      const line = (ew ? j.sizeX : j.sizeZ) / 2 + .55;
      const remaining = ahead - line - halfLength - .35;
      // Clear the intersection if already committed when the signal changes.
      if (remaining > 85 || remaining < -.01 || (yellow && remaining < agent.speed ** 2 / 16)) continue;
      // Reserve one integration step before braking and never cross the line.
      const brake = 6;
      const safe = Math.sqrt((brake*dt)**2 + 2*brake*Math.max(0,remaining)) - brake*dt;
      limit = Math.min(limit, remaining < .01 ? 0 : safe);
    }
    return limit;
  }

  private checkObstacleAhead(
    agent: TrafficAgent,
    lane: TrafficLaneDef,
    playerX: number,
    playerZ: number,
  ): boolean {
    const fx = lane.orientation === 'ew' ? lane.dir : 0;
    const fz = lane.orientation === 'ns' ? lane.dir : 0;
    const ownLength = VEHICLE_SPECS[agent.category].length;

    // Check other traffic vehicles ahead in same lane
    for (let i = 0; i < this.pool.length; i++) {
      const other = this.pool[i];
      if (!other.active || other.id === agent.id) continue;
      const dx = other.x - agent.x;
      const dz = other.z - agent.z;
      const along = dx * fx + dz * fz;
      const lateral = Math.abs(dx * -fz + dz * fx);
      const safeGap = lane === TRAFFIC_LANES[other.laneIndex]
        ? (ownLength + VEHICLE_SPECS[other.category].length) / 2 + 1.6 +
          Math.max(0, agent.speed ** 2 - other.speed ** 2) / 24 + agent.speed * .22
        : ownLength * .65 + 7.5;
      if (along > 0.5 && along < safeGap && lateral < 2.15) {
        return true;
      }
    }

    // Check player or player vehicle ahead in path (match real vehicle lane width so sidewalks remain clear)
    const spec = VEHICLE_SPECS[agent.category];
    const pdx = playerX - agent.x;
    const pdz = playerZ - agent.z;
    const pAlong = pdx * fx + pdz * fz;
    const pLat = Math.abs(pdx * -fz + pdz * fx);
    const pReach = liveWorld.inVehicle ? ownLength * .65 + 8.3 : spec.length * 0.55 + 4.8;
    const pHalfLat = liveWorld.inVehicle ? 2.25 : spec.width * 0.5 + 0.52;
    if (pAlong > 0.5 && pAlong < pReach && pLat < pHalfLat) {
      return true;
    }

    if(lane.local){
      for(const id in liveWorld.npcs){
        const person=liveWorld.npcs[id];
        if(!person.visible)continue;
        const dx=person.x-agent.x,dz=person.z-agent.z;
        const ahead=dx*fx+dz*fz;
        if(ahead>0 && ahead<4.5 && Math.abs(dx*fz-dz*fx)<1.1)return true;
      }
    }

    // Check static building colliders slightly ahead
    const probeX = agent.x + fx * (VEHICLE_SPECS[agent.category].length * 0.6 + 2.5);
    const probeZ = agent.z + fz * (VEHICLE_SPECS[agent.category].length * 0.6 + 2.5);
    if (worldSpatialGrid.queryPoint(probeX, probeZ, 0.85)) {
      this.collisionCount++;
      return true;
    }

    return false;
  }

  knockOffRider(id:string,speed:number){
    if(speed<3.55)return;
    const a=this.pool.find(v=>v.active&&v.id===id);
    if(!a||!a.driver||a.riderFall||!(a.category==='motorcycle'||a.category==='scooter'))return;
    a.riderFall=2.8;
    a.speed=0;
    a.stoppedReason='obstacle';
  }

  step(rawDt: number, playerX: number, playerZ: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.simTime += dt;
    const sig = getTrafficSignalPhase(this.simTime);

    let activeCount = 0;
    let stoppedSignal = 0;
    let stoppedObstacle = 0;

    for (let i = 0; i < this.pool.length; i++) {
      const a = this.pool[i];
      if (!a.active) continue;

      const lane = TRAFFIC_LANES[a.laneIndex];
      const distPlayer = Math.hypot(a.x - playerX, a.z - playerZ);

      // Despawn when beyond streaming ring or end of road segment
      if (distPlayer > TRAFFIC_DESPAWN_RADIUS || a.posCoord < lane.from || a.posCoord > lane.to) {
        a.active = false;
        a.driver = null;
        a.speed = 0;
        continue;
      }

      // Driver occupancy invariant: a traffic vehicle may NEVER move without an allocated driver
      if (!canVehicleMove(a.driver)) {
        a.speed = 0;
        a.stoppedReason = 'obstacle';
        activeCount++;
        continue;
      }

      if(a.riderFall){
        a.riderFall=Math.max(0,a.riderFall-dt);
        a.speed=0;
        a.stoppedReason='obstacle';
        activeCount++;
        continue;
      }
      if (a.pullOverTimer > 0) {
        a.pullOverTimer = Math.max(0, a.pullOverTimer - dt);
        a.stoppedReason = 'obstacle';
        a.speed = Math.max(0, a.speed - 18.0 * dt);
        stoppedObstacle++;
      } else {
        const limit = this.signalSpeedLimit(a, lane, sig, dt);
        const blocked = this.checkObstacleAhead(a, lane, playerX, playerZ);

        if (limit < Math.min(a.targetSpeed, a.speed + 5.8 * dt) && (!blocked || limit <= Math.max(0, a.speed - 14 * dt))) {
          a.stoppedReason = 'signal';
          a.speed = limit;
          stoppedSignal++;
        } else if (blocked) {
          a.stoppedReason = 'obstacle';
          a.speed = Math.max(0, a.speed - 14.0 * dt);
          stoppedObstacle++;
        } else {
          a.stoppedReason = 'none';
          a.speed = Math.min(a.targetSpeed, a.speed + 5.8 * dt);
        }
      }

      const delta = a.speed * dt * lane.dir;
      const nextCoord = a.posCoord + delta;
      const nx = lane.orientation === 'ew' ? nextCoord : lane.fixedCoord;
      const nz = lane.orientation === 'ew' ? lane.fixedCoord : nextCoord;

      if (!isPointInWater(nx, nz, 1.5)) {
        a.posCoord = nextCoord;
        a.x = nx;
        a.z = nz;
      } else {
        a.active = false;
        a.driver = null;
        a.speed = 0;
        continue;
      }

      a.wheelSpin += (a.speed / Math.max(0.2, VEHICLE_SPECS[a.category].wheelRadius)) * dt;

      // Stall recovery if blocked outside a red light for > 9 seconds
      // A red phase lasts longer than the recovery timeout. Preserve queued
      // vehicles behind the lead driver until their lane gets a green.
      const queued = a.stoppedReason === 'obstacle' && a.speed < .25 &&
        Number.isFinite(this.signalSpeedLimit(a,lane,sig,dt));
      if (!queued && a.stoppedReason === 'obstacle' && a.speed < 0.25) {
        a.stuckTimer += dt;
        if (a.stuckTimer > 9.0) {
          a.active = false;
          a.driver = null;
          a.speed = 0;
          this.recoveryCount++;
          continue;
        }
      } else {
        a.stuckTimer = 0;
      }

      activeCount++;
    }

    // Refill pooled slots gently up to target density
    if (activeCount < this.pool.length) {
      this.trySpawnOne(playerX, playerZ);
    }

    this.syncLive(stoppedSignal, stoppedObstacle);
  }

  private syncLive(stoppedSignal = 0, stoppedObstacle = 0): void {
    const out = liveWorld.trafficPositions;
    out.length = 0;
    let activeCount = 0;
    let driverCount = 0;
    let movingNoDriver = 0;
    for (let i = 0; i < this.pool.length; i++) {
      const a = this.pool[i];
      if (!a.active) continue;
      activeCount++;
      if (a.driver) driverCount++;
      if (a.speed > 0.1 && !a.driver) movingNoDriver++;
      out.push({
        id: a.id,
        x: a.x,
        z: a.z,
        yaw: a.yaw,
        category: a.category,
        color: a.color,
        stopped: a.speed < 0.6,
      });
    }
    liveWorld.trafficStats.activeTrafficCount = activeCount;
    liveWorld.trafficStats.pooledTrafficTotal = this.pool.length;
    liveWorld.trafficStats.stoppedAtSignalCount = stoppedSignal;
    liveWorld.trafficStats.stoppedForObstacleCount = stoppedObstacle;
    liveWorld.trafficStats.recoveryCount = this.recoveryCount;
    liveWorld.trafficStats.collisionCount = this.collisionCount;
    liveWorld.trafficStats.activeDriverCount = driverCount;
    liveWorld.trafficStats.movingWithoutDriverCount = movingNoDriver;
  }
}

export const trafficEngine = new TrafficSimulationEngine();
