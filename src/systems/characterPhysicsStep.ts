import {
  BUILDING_COLLIDERS,
  isPointInsideBuilding,
} from '../data/worldLayout';
import { STREET_OBSTACLE_COLLIDERS } from '../data/streetObstacles';
import { VEHICLE_SPECS } from '../data/vehicles';
import { EXTERIOR_SEAT_FURNITURE, type SeatFurnitureKind } from './seatRegistry';
import { worldSpatialGrid } from '../world/spatialHash';
import { computeContactReaction, type ContactReactionKind } from '../engine/physicsGroups';
import { liveWorld, type CollisionDiagState } from './liveWorld';
import { trafficEngine } from './trafficAi';
import { policePursuitEngine } from './policePursuit';
import { npcSimEngine } from './npcAi';
import {
  createPoseBuffer,
  resolveTargetPose,
  type CharacterAnimMode,
} from './characterPose';
import type { BuildingCollider, VehicleCategory } from '../types/game';

export const PLAYER_CAPSULE_RADIUS = 0.35;
export const PLAYER_CONTACT_RADIUS = 0.46;
export const PLAYER_MASS_KG = 72;

export interface Obb2DContact {
  hit: boolean;
  dist: number;
  penetration: number;
  normalX: number;
  normalZ: number;
  closestX: number;
  closestZ: number;
}

/**
 * Exact 2D Oriented Bounding Box vs Circle closest-point solver in Three.js Y-up space.
 * Local X = cos(yaw), local Z = (-sin(yaw), cos(yaw)) matching Object3D.rotation.y.
 */
export function testCircleVsObb2D(
  px: number,
  pz: number,
  radius: number,
  cx: number,
  cz: number,
  yaw: number,
  halfW: number,
  halfD: number,
): Obb2DContact {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const dx = px - cx;
  const dz = pz - cz;

  // World -> local (inverse of Ry(yaw))
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const clampedX = Math.max(-halfW, Math.min(halfW, lx));
  const clampedZ = Math.max(-halfD, Math.min(halfD, lz));

  let dirLx = lx - clampedX;
  let dirLz = lz - clampedZ;
  let dist = Math.hypot(dirLx, dirLz);

  if (dist < 1e-5) {
    // Center is strictly inside OBB: resolve outward along shallowest face
    const penX = halfW - Math.abs(lx);
    const penZ = halfD - Math.abs(lz);
    if (penX < penZ) {
      dirLx = lx >= 0 ? 1 : -1;
      dirLz = 0;
      dist = -penX;
    } else {
      dirLx = 0;
      dirLz = lz >= 0 ? 1 : -1;
      dist = -penZ;
    }
    const nx = dirLx * cos + dirLz * sin;
    const nz = -dirLx * sin + dirLz * cos;
    return {
      hit: true,
      dist: 0,
      penetration: radius - dist,
      normalX: nx,
      normalZ: nz,
      closestX: cx + clampedX * cos + clampedZ * sin,
      closestZ: cz - clampedX * sin + clampedZ * cos,
    };
  }

  dirLx /= dist;
  dirLz /= dist;
  const nx = dirLx * cos + dirLz * sin;
  const nz = -dirLx * sin + dirLz * cos;
  const closestX = cx + clampedX * cos + clampedZ * sin;
  const closestZ = cz - clampedX * sin + clampedZ * cos;

  return {
    hit: dist <= radius,
    dist,
    penetration: Math.max(0, radius - dist),
    normalX: nx,
    normalZ: nz,
    closestX,
    closestZ,
  };
}

function getSeatHalfExtents(kind: SeatFurnitureKind): [number, number] {
  switch (kind) {
    case 'charpai':
      return [0.94, 0.44];
    case 'bench':
      return [0.84, 0.28];
    case 'tea_bench':
      return [0.89, 0.22];
    case 'stool':
      return [0.23, 0.23];
    case 'chair':
    default:
      return [0.26, 0.25];
  }
}

export interface PlayerMotionTracker {
  prevPosX: number;
  prevPosZ: number;
  preStepVx: number;
  preStepVz: number;
  pendingKnockdownSec: number;
  pendingStumbleSec: number;
  pendingRecoverSec: number;
  pairCooldowns: Record<string, number>;
  simClockSec: number;
  initialized: boolean;
}

export function createPlayerMotionTracker(): PlayerMotionTracker {
  return {
    prevPosX: liveWorld.playerPos.x,
    prevPosZ: liveWorld.playerPos.z,
    preStepVx: 0,
    preStepVz: 0,
    pendingKnockdownSec: 0,
    pendingStumbleSec: 0,
    pendingRecoverSec: 0,
    pairCooldowns: {},
    simClockSec: 0,
    initialized: false,
  };
}

export interface PlayerMotionInput {
  moveDirX: number;
  moveDirZ: number;
  sprinting: boolean;
  blocking: boolean;
  dodging: boolean;
  dodgeDirX: number;
  dodgeDirZ: number;
  isGrounded: boolean;
  jumpRequested: boolean;
  inInterior: boolean;
  extraBuildings?: BuildingCollider[];
}

export interface ComputedPlayerVelocity {
  vx: number;
  vy: number;
  vz: number;
  targetSpeed: number;
  inputLocked: boolean;
  shouldJump: boolean;
  preContactVx: number;
  preContactVz: number;
}

/**
 * Advances knockdown / lean / recover timers cleanly and computes desired linear velocity
 * while preserving the pre-step incoming velocity before Rapier clamps velocity to 0 on contact.
 */
export function advancePlayerTimersAndVelocity(
  tracker: PlayerMotionTracker,
  dt: number,
  curVx: number,
  curVy: number,
  curVz: number,
  input: PlayerMotionInput,
  coyoteValid: boolean,
  jumpBuffered: boolean,
): ComputedPlayerVelocity {
  tracker.simClockSec += dt;
  const nowSec = tracker.simClockSec;

  if (liveWorld.playerStumbleTimer > 0) {
    liveWorld.playerStumbleTimer = Math.max(0, liveWorld.playerStumbleTimer - dt);
  }

  if (liveWorld.playerImpactLeanTimer > 0) {
    liveWorld.playerImpactLeanTimer = Math.max(0, liveWorld.playerImpactLeanTimer - dt);
    if (liveWorld.playerImpactLeanTimer <= 0 && tracker.pendingKnockdownSec > 0) {
      liveWorld.playerKnockdownTimer = tracker.pendingKnockdownSec;
      tracker.pendingKnockdownSec = 0;
      liveWorld.collisionDiag.fallStartedAt = Math.round(nowSec * 100) / 100;
    }
  } else if (liveWorld.playerKnockdownTimer > 0) {
    liveWorld.playerKnockdownTimer = Math.max(0, liveWorld.playerKnockdownTimer - dt);
    if (liveWorld.playerKnockdownTimer <= 0) {
      liveWorld.playerRecoverTimer = Math.max(0.68, tracker.pendingRecoverSec || 0.68);
      tracker.pendingRecoverSec = 0;
      liveWorld.collisionDiag.recoverStartedAt = Math.round(nowSec * 100) / 100;
    }
  } else if (liveWorld.playerRecoverTimer > 0) {
    liveWorld.playerRecoverTimer = Math.max(0, liveWorld.playerRecoverTimer - dt);
    if (liveWorld.playerRecoverTimer <= 0) {
      liveWorld.collisionDiag.restoredAt = Math.round(nowSec * 100) / 100;
    }
  }

  const inputLocked =
    liveWorld.playerImpactLeanTimer > 0.015 ||
    liveWorld.playerKnockdownTimer > 0.015 ||
    liveWorld.playerRecoverTimer > 0.015;
  liveWorld.collisionDiag.inputLocked = inputLocked;

  const kbX = liveWorld.playerKnockback.x;
  const kbZ = liveWorld.playerKnockback.z;
  liveWorld.playerKnockback.x *= Math.exp(-5.5 * dt);
  liveWorld.playerKnockback.z *= Math.exp(-5.5 * dt);

  let nextVx = curVx;
  let nextVy = curVy;
  let nextVz = curVz;
  let targetSpeed = 0;
  let shouldJump = false;

  const hasMove = Math.hypot(input.moveDirX, input.moveDirZ) > 0.001;

  if (inputLocked) {
    nextVx = kbX;
    nextVz = kbZ;
    targetSpeed = Math.hypot(kbX, kbZ);
  } else if (input.dodging) {
    nextVx = input.dodgeDirX * 11.2;
    nextVz = input.dodgeDirZ * 11.2;
    targetSpeed = 11.2;
  } else if (hasMove) {
    const invLen = 1 / Math.hypot(input.moveDirX, input.moveDirZ);
    const dx = input.moveDirX * invLen;
    const dz = input.moveDirZ * invLen;
    const stumbleFactor = liveWorld.playerStumbleTimer > 0 ? 0.56 : 1;
    const desiredSpeed = (input.blocking ? 2.4 : input.sprinting ? 7.8 : 4.3) * stumbleFactor;
    const desiredVx = dx * desiredSpeed + kbX;
    const desiredVz = dz * desiredSpeed + kbZ;
    const accelRate = input.isGrounded ? 11.5 : 4.2;
    const blend = 1 - Math.exp(-accelRate * dt);
    nextVx = curVx + (desiredVx - curVx) * blend;
    nextVz = curVz + (desiredVz - curVz) * blend;
    targetSpeed = Math.hypot(nextVx, nextVz);

    if (jumpBuffered && coyoteValid) {
      nextVy = 6.4;
      shouldJump = true;
    }
  } else {
    const decelRate = input.isGrounded ? 15.0 : 3.6;
    const blend = 1 - Math.exp(-decelRate * dt);
    nextVx = curVx + (kbX - curVx) * blend;
    nextVz = curVz + (kbZ - curVz) * blend;
    targetSpeed = Math.hypot(nextVx, nextVz);

    if (jumpBuffered && coyoteValid) {
      nextVy = 6.4;
      shouldJump = true;
    }
  }

  // Capture incoming pre-contact velocity BEFORE Rapier steps/clamps velocity to 0 (framerate-independent 20Hz-144Hz)
  const prevMag = Math.hypot(tracker.preStepVx, tracker.preStepVz);
  const curMag = Math.hypot(curVx, curVz);
  const nextMag = Math.hypot(nextVx, nextVz);
  if (!inputLocked) {
    if (prevMag > 1.8 && curMag < prevMag * 0.55 && nextMag < prevMag * 0.72) {
      const hold = Math.exp(-2.8 * dt);
      tracker.preStepVx *= hold;
      tracker.preStepVz *= hold;
    } else if (nextMag >= prevMag * 0.5) {
      tracker.preStepVx = nextVx;
      tracker.preStepVz = nextVz;
    } else {
      const decay = Math.exp(-6.0 * dt);
      tracker.preStepVx = tracker.preStepVx * decay + nextVx * (1 - decay);
      tracker.preStepVz = tracker.preStepVz * decay + nextVz * (1 - decay);
    }
  }

  return {
    vx: nextVx,
    vy: nextVy,
    vz: nextVz,
    targetSpeed,
    inputLocked,
    shouldJump,
    preContactVx: tracker.preStepVx,
    preContactVz: tracker.preStepVz,
  };
}

export interface ObstacleContactEvent {
  source: string;
  bodyType: 'dynamic' | 'kinematicPosition' | 'fixed';
  reaction: ContactReactionKind;
  preContactSpeed: number;
  normalClosingSpeed: number;
  pushVx: number;
  pushVz: number;
  severity: number;
  npcHitId?: string;
}

/**
 * Evaluates player contacts against ALL solid world geometry, parked fleet (8 classes),
 * moving & stopped traffic, police pursuit & roadblocks, street obstacles, furniture,
 * and active NPCs using OBB vs capsule closest-point contact and incoming pre-step velocity.
 */
export function evaluateAndApplyPlayerContacts(
  tracker: PlayerMotionTracker,
  posX: number,
  posZ: number,
  preStepVx: number,
  preStepVz: number,
  inInterior: boolean,
  onSoundAndDamage?: (reaction: ContactReactionKind, severity: number) => void,
): ObstacleContactEvent | null {
  const nowSec = tracker.simClockSec;
  const incapacitated =
    liveWorld.playerImpactLeanTimer > 0.015 ||
    liveWorld.playerKnockdownTimer > 0.015 ||
    liveWorld.playerRecoverTimer > 0.015;

  if (!tracker.initialized) {
    tracker.prevPosX = posX;
    tracker.prevPosZ = posZ;
    tracker.initialized = true;
  }

  if (inInterior || incapacitated) {
    tracker.prevPosX = posX;
    tracker.prevPosZ = posZ;
    return null;
  }

  let bestEvent: ObstacleContactEvent | null = null;
  let bestEffectiveScore = 0;

  const evalCandidate = (
    pairKey: string,
    sourceLabel: string,
    bodyType: 'dynamic' | 'kinematicPosition' | 'fixed',
    hit: Obb2DContact,
    objVx: number,
    objVz: number,
    isMovingVehicle: boolean,
    hitterMassKg: number,
    npcHitId?: string,
  ) => {
    if (!hit.hit) return;
    const lastHit = tracker.pairCooldowns[pairKey] ?? -99;
    if (nowSec - lastHit < 0.72) return;
    // Do not repeatedly knock someone down while they hold forward against a wall.
    if (!isMovingVehicle && nowSec - lastHit < 2.65) return;

    // Inward closing speed of player relative to obstacle outward normal (normal points obstacle -> player)
    const relVx = objVx - preStepVx;
    const relVz = objVz - preStepVz;
    const normalClosing = relVx * hit.normalX + relVz * hit.normalZ;
    const objSpeed = Math.hypot(objVx, objVz);
    const playerPreSpeed = Math.hypot(preStepVx, preStepVz);

    // Side-swipe allowance for fast moving vehicles clipping laterally past player
    const closingSpeed = isMovingVehicle
      ? Math.max(normalClosing, objSpeed * 0.62)
      : normalClosing;

    if (closingSpeed < 1.2) return;

    // Only moving vehicles bring multi-ton vehicle momentum; stationary walls/parked cars scale at 1.0 (72kg eq)
    const effectiveMass = isMovingVehicle ? hitterMassKg : PLAYER_MASS_KG;
    // A direct run into an immovable surface stops the whole body. A grazing
    // contact should still slide, and brushing a pedestrian should only stagger.
    const hardStop = !isMovingVehicle && closingSpeed >= 3.55 &&
      closingSpeed >= playerPreSpeed * 0.7;
    const reactionRes = computeContactReaction(hardStop ? Math.max(5.8, closingSpeed) : closingSpeed,
      effectiveMass, PLAYER_MASS_KG);
    if (reactionRes.kind === 'none') return;

    const score =
      (reactionRes.kind === 'knockdown' ? 100 : 10) + reactionRes.severity + (isMovingVehicle ? 5 : 0);
    if (score > bestEffectiveScore) {
      bestEffectiveScore = score;
      bestEvent = {
        source: sourceLabel,
        bodyType,
        reaction: reactionRes.kind,
        preContactSpeed: isMovingVehicle ? Math.max(playerPreSpeed, objSpeed) : playerPreSpeed,
        normalClosingSpeed: closingSpeed,
        pushVx: hit.normalX * reactionRes.pushSpeedMs * 1.45,
        pushVz: hit.normalZ * reactionRes.pushSpeedMs * 1.45,
        severity: reactionRes.severity,
        npcHitId,
      };
      (bestEvent as ObstacleContactEvent & { _pairKey?: string })._pairKey = pairKey;
    }
  };

  // 1. F2 Collision Lab simulated approaching vehicle
  const simVeh = liveWorld.collisionLab.simVehicle;
  if (simVeh.active) {
    const spec = VEHICLE_SPECS[simVeh.category];
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      simVeh.x,
      simVeh.z,
      simVeh.yaw,
      spec.width * 0.5,
      spec.length * 0.5,
    );
    const vx = -Math.sin(simVeh.yaw) * simVeh.speed;
    const vz = -Math.cos(simVeh.yaw) * simVeh.speed;
    evalCandidate(
      `lab_${simVeh.id}`,
      `lab_vehicle:${simVeh.category}`,
      'kinematicPosition',
      hit,
      vx,
      vz,
      Math.abs(simVeh.speed) >= 1.5,
      spec.physics.mass,
    );
  }

  // 2. Ambient Traffic Pool (moving AND stopped across all 8 vehicle classes)
  for (let i = 0; i < trafficEngine.pool.length; i++) {
    const tv = trafficEngine.pool[i];
    if (!tv.active) continue;
    const spec = VEHICLE_SPECS[tv.category];
    if (Math.abs(posX - tv.x) > spec.length && Math.abs(posZ - tv.z) > spec.length) continue;
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      tv.x,
      tv.z,
      tv.yaw,
      spec.width * 0.5,
      spec.length * 0.5,
    );
    const vx = -Math.sin(tv.yaw) * tv.speed;
    const vz = -Math.cos(tv.yaw) * tv.speed;
    evalCandidate(
      `traffic_${tv.id}`,
      `traffic:${tv.category}`,
      'kinematicPosition',
      hit,
      vx,
      vz,
      Math.abs(tv.speed) >= 1.5,
      spec.physics.mass,
    );
  }

  // 3. Police Pursuit Jeeps & Roadblock Barricades
  for (let i = 0; i < policePursuitEngine.units.length; i++) {
    const pu = policePursuitEngine.units[i];
    if (!pu.active) continue;
    const spec = VEHICLE_SPECS.jeep;
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      pu.x,
      pu.z,
      pu.yaw,
      spec.width * 0.5,
      spec.length * 0.5,
    );
    const vx = -Math.sin(pu.yaw) * pu.speed;
    const vz = -Math.cos(pu.yaw) * pu.speed;
    evalCandidate(
      `police_${pu.id}`,
      `police:${pu.id}`,
      'kinematicPosition',
      hit,
      vx,
      vz,
      Math.abs(pu.speed) >= 1.5,
      spec.physics.mass,
    );
  }

  for (let i = 0; i < policePursuitEngine.roadblocks.length; i++) {
    const rb = policePursuitEngine.roadblocks[i];
    if (!rb.active) continue;
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      rb.x,
      rb.z,
      rb.yaw,
      4.25,
      0.38,
    );
    evalCandidate(`rb_${rb.id}`, `roadblock:${rb.id}`, 'kinematicPosition', hit, 0, 0, false, PLAYER_MASS_KG);
  }

  // 4. Parked Fleet & Previously Claimed Vehicles (ALL 8 classes)
  for (const vid in liveWorld.vehicles) {
    const lv = liveWorld.vehicles[vid];
    if (!lv.visible) continue;
    const spec = VEHICLE_SPECS[lv.category];
    if (Math.abs(posX - lv.x) > spec.length && Math.abs(posZ - lv.z) > spec.length) continue;
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      lv.x,
      lv.z,
      lv.yaw,
      spec.width * 0.5,
      spec.length * 0.5,
    );
    evalCandidate(
      `fleet_${vid}`,
      `parked_fleet:${vid}(${lv.category})`,
      'kinematicPosition',
      hit,
      0,
      0,
      false,
      PLAYER_MASS_KG,
    );
  }

  // 5. Buildings & Compound Walls (spatial grid includes BUILDING_COLLIDERS + streamed chunks)
  const nearbyBuildings = worldSpatialGrid.queryAABB(posX - 2.5, posZ - 2.5, posX + 2.5, posZ + 2.5);
  for (let i = 0; i < nearbyBuildings.length; i++) {
    const b = nearbyBuildings[i];
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      b.x,
      b.z,
      0,
      b.width * 0.5,
      b.depth * 0.5,
    );
    evalCandidate(`bldg_${b.id}`, `building:${b.id}`, 'fixed', hit, 0, 0, false, PLAYER_MASS_KG);
  }

  // 6. Street Obstacles (Chowk guardrails, vendor carts, poles, parked prop bikes, bollards, matka stand)
  for (let i = 0; i < STREET_OBSTACLE_COLLIDERS.length; i++) {
    const ob = STREET_OBSTACLE_COLLIDERS[i];
    if (Math.abs(posX - ob.x) > 3.2 || Math.abs(posZ - ob.z) > 3.2) continue;
    const hit = testCircleVsObb2D(
      posX,
      posZ,
      PLAYER_CONTACT_RADIUS,
      ob.x,
      ob.z,
      ob.yaw,
      ob.halfW,
      ob.halfD,
    );
    evalCandidate(`prop_${ob.id}`, `street_prop:${ob.id}`, 'fixed', hit, 0, 0, false, PLAYER_MASS_KG);
  }

  // 7. Exterior Seating Furniture (charpais, benches, tea benches, stools, chairs)
  for (let i = 0; i < EXTERIOR_SEAT_FURNITURE.length; i++) {
    const f = EXTERIOR_SEAT_FURNITURE[i];
    if (Math.abs(posX - f.x) > 2.5 || Math.abs(posZ - f.z) > 2.5) continue;
    const [hw, hd] = getSeatHalfExtents(f.kind);
    const hit = testCircleVsObb2D(posX, posZ, PLAYER_CONTACT_RADIUS, f.x, f.z, f.yaw, hw, hd);
    evalCandidate(`seat_${f.id}`, `furniture:${f.id}`, 'fixed', hit, 0, 0, false, PLAYER_MASS_KG);
  }

  // 8. Active Open-World NPCs (shoulder bump / sprint knockdown)
  for (let i = 0; i < npcSimEngine.records.length; i++) {
    const rec = npcSimEngine.records[i];
    if (!rec.visible || rec.defeated || rec.zone !== 'active' || rec.knockdownTimer > 0.05) continue;
    const dx = posX - rec.x;
    const dz = posZ - rec.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.84) {
      if (-(preStepVx*dx+preStepVz*dz)>d*.65) npcSimEngine.provoke(rec);
      const hit: Obb2DContact = {
        hit: true,
        dist: d,
        penetration: Math.max(0, 0.84 - d),
        normalX: d > 0.001 ? dx / d : 0,
        normalZ: d > 0.001 ? dz / d : 1,
        closestX: rec.x,
        closestZ: rec.z,
      };
      evalCandidate(
        `npc_${rec.def.id}`,
        `npc:${rec.def.id}`,
        'kinematicPosition',
        hit,
        0,
        0,
        false,
        PLAYER_MASS_KG,
        rec.def.id,
      );
    }
  }

  tracker.prevPosX = posX;
  tracker.prevPosZ = posZ;

  const chosen = bestEvent as (ObstacleContactEvent & { _pairKey?: string }) | null;
  if (!chosen) return null;

  if (chosen._pairKey) {
    tracker.pairCooldowns[chosen._pairKey] = nowSec;
  }

  // Apply reaction & update shared liveWorld state + collision diagnostics
  liveWorld.contactStats.playerContacts += 1;
  liveWorld.collisionDiag.source = chosen.source;
  liveWorld.collisionDiag.bodyType = chosen.bodyType;
  liveWorld.collisionDiag.preContactSpeed = Math.round(chosen.preContactSpeed * 100) / 100;
  liveWorld.collisionDiag.normalClosingSpeed = Math.round(chosen.normalClosingSpeed * 100) / 100;
  liveWorld.collisionDiag.eventCount += 1;
  liveWorld.collisionDiag.reaction = chosen.reaction;
  liveWorld.collisionDiag.lastHitAt = Math.round(nowSec * 100) / 100;

  if(chosen._pairKey?.startsWith('traffic_')&&chosen.reaction==='knockdown'){
    trafficEngine.knockOffRider(chosen._pairKey.slice(8),chosen.preContactSpeed);
  }
  if (chosen.npcHitId) {
    const npcSpeed=chosen.reaction==='knockdown'?Math.max(5.8,chosen.normalClosingSpeed):chosen.normalClosingSpeed;
    npcSimEngine.applyPhysicalImpactToNpc(chosen.npcHitId,npcSpeed,posX,posZ,PLAYER_MASS_KG);
  }

  liveWorld.playerKnockback.x = chosen.pushVx;
  liveWorld.playerKnockback.z = chosen.pushVz;

  if (chosen.reaction === 'knockdown') {
    tracker.preStepVx = tracker.preStepVz = 0;
    liveWorld.playerImpactLeanTimer = 0.12;
    tracker.pendingKnockdownSec = 0.95;
    tracker.pendingRecoverSec = 0.68;
    liveWorld.playerStumbleTimer = 0;
    liveWorld.contactStats.knockdownsTriggered += 1;
    if (liveWorld.collisionLab.activeScenario && liveWorld.collisionLab.autoMove.stopOnContact) {
      liveWorld.collisionLab.autoMove.active = false;
    }
    if (liveWorld.collisionLab.simVehicle.active) {
      liveWorld.collisionLab.simVehicle.hitTriggered = true;
    }
  } else if (chosen.reaction === 'stumble') {
    liveWorld.playerStumbleTimer = Math.max(liveWorld.playerStumbleTimer, 0.42);
    liveWorld.contactStats.stumblesTriggered += 1;
    if (liveWorld.collisionLab.activeScenario === 'walk_auto') {
      liveWorld.collisionLab.autoMove.active = false;
    }
    if (liveWorld.collisionLab.simVehicle.active) {
      liveWorld.collisionLab.simVehicle.hitTriggered = true;
    }
  }

  onSoundAndDamage?.(chosen.reaction, chosen.severity);
  return chosen;
}

const _vehNpcPairCooldowns: Record<string, number> = {};

/**
 * Checks moving ambient traffic, police pursuit jeeps, and F2 Lab vehicle against active NPCs.
 * Cleanly releases reserved furniture seats and triggers stumble / knockdown -> recover.
 */
export function stepVehicleNpcContacts(nowSec: number): number {
  let hits = 0;

  const checkVehicle = (
    vehId: string,
    vx: number,
    vz: number,
    yaw: number,
    speed: number,
    category: VehicleCategory,
  ) => {
    const absSpd = Math.abs(speed);
    if (absSpd < 1.8) return;
    const spec = VEHICLE_SPECS[category];
    const halfW = spec.width * 0.5;
    const halfL = spec.length * 0.5;
    const velX = -Math.sin(yaw) * speed;
    const velZ = -Math.cos(yaw) * speed;

    for (let i = 0; i < npcSimEngine.records.length; i++) {
      const rec = npcSimEngine.records[i];
      if (!rec.visible || rec.defeated || rec.zone === 'culled' || rec.knockdownTimer > 0.1) continue;
      if (Math.abs(rec.x - vx) > halfL + 1.0 || Math.abs(rec.z - vz) > halfL + 1.0) continue;

      const pairKey = `${vehId}_${rec.def.id}`;
      if (nowSec - (_vehNpcPairCooldowns[pairKey] ?? -99) < 0.85) continue;

      const hit = testCircleVsObb2D(rec.x, rec.z, 0.42, vx, vz, yaw, halfW, halfL);
      if (!hit.hit) continue;

      const closing = Math.max(velX * hit.normalX + velZ * hit.normalZ, absSpd * 0.72);
      if (closing < 1.8) continue;

      const res = npcSimEngine.applyPhysicalImpactToNpc(rec.def.id, closing, vx, vz, spec.physics.mass);
      if (res.reacted) {
        _vehNpcPairCooldowns[pairKey] = nowSec;
        hits++;
        if (liveWorld.collisionLab.simVehicle.active && vehId === liveWorld.collisionLab.simVehicle.id) {
          liveWorld.collisionLab.simVehicle.hitTriggered = true;
          liveWorld.collisionDiag.source = `veh->npc:${rec.def.id}`;
          liveWorld.collisionDiag.bodyType = 'kinematicPosition';
          liveWorld.collisionDiag.preContactSpeed = Math.round(absSpd * 100) / 100;
          liveWorld.collisionDiag.normalClosingSpeed = Math.round(closing * 100) / 100;
          liveWorld.collisionDiag.eventCount += 1;
          liveWorld.collisionDiag.reaction = res.kind;
          liveWorld.collisionDiag.poseMode = res.kind === 'knockdown' ? 'knockdown' : 'hit_react';
          liveWorld.collisionDiag.torsoTiltDeg = res.kind === 'knockdown' ? 86 : 19;
          liveWorld.collisionDiag.lastHitAt = Math.round(nowSec * 100) / 100;
        }
      }
    }
  };

  if (liveWorld.collisionLab.simVehicle.active) {
    const sv = liveWorld.collisionLab.simVehicle;
    checkVehicle(sv.id, sv.x, sv.z, sv.yaw, sv.speed, sv.category);
  }

  for (let i = 0; i < trafficEngine.pool.length; i++) {
    const tv = trafficEngine.pool[i];
    if (!tv.active) continue;
    checkVehicle(tv.id, tv.x, tv.z, tv.yaw, tv.speed, tv.category);
  }

  for (let i = 0; i < policePursuitEngine.units.length; i++) {
    const pu = policePursuitEngine.units[i];
    if (!pu.active) continue;
    checkVehicle(pu.id, pu.x, pu.z, pu.yaw, pu.speed, 'jeep');
  }

  return hits;
}

const _diagPoseBuf = createPoseBuffer();

/**
 * Resolves the authoritative live character animation mode and computes exact torso tilt angle (deg)
 * for diagnostics, F2 Collision Lab, and automated tests.
 */
export function resolvePlayerAnimModeAndTilt(
  moveSpeed: number,
  isGrounded: boolean,
  velY: number,
  dodging: boolean,
  blocking: boolean,
  attackTimer: number,
  hitReactTimer: number,
  landTimer: number,
  timeSec: number,
): { mode: CharacterAnimMode; torsoTiltDeg: number } {
  const mode: CharacterAnimMode =
    liveWorld.playerImpactLeanTimer > 0.015
      ? 'hit_react'
      : liveWorld.playerKnockdownTimer > 0.015
        ? 'knockdown'
        : liveWorld.playerRecoverTimer > 0.015
          ? 'recover'
          : dodging
            ? 'dodge'
            : liveWorld.playerStumbleTimer > 0.015 || hitReactTimer > 0
              ? 'hit_react'
              : attackTimer > 0
                ? 'attack'
                : blocking
                  ? 'block'
                  : !isGrounded
                    ? velY > 2.8
                      ? 'jump_takeoff'
                      : 'jump_airborne'
                    : landTimer > 0
                      ? 'jump_land'
                      : moveSpeed > 7.4
                        ? 'sprint'
                        : moveSpeed > 5.4
                          ? 'run'
                          : moveSpeed > 0.45
                            ? 'walk'
                            : 'idle';

  resolveTargetPose(_diagPoseBuf, mode, timeSec, moveSpeed);
  const torsoTiltDeg = Math.round((Math.abs(_diagPoseBuf.bodyRotX + _diagPoseBuf.torsoRotX) * 180) / Math.PI);
  liveWorld.collisionDiag.poseMode = mode;
  liveWorld.collisionDiag.torsoTiltDeg = torsoTiltDeg;
  return { mode, torsoTiltDeg };
}

/**
 * Steps transient F2 Collision Lab simulated vehicle (strictly non-saving).
 */
export function stepCollisionLab(dt: number): void {
  const lab = liveWorld.collisionLab;
  if (!lab.activeScenario) return;
  lab.elapsedSec += dt;

  const sv = lab.simVehicle;
  if (sv.active) {
    if (sv.hitTriggered) {
      sv.postHitTimer += dt;
      sv.speed = Math.max(0, sv.speed - 22.0 * dt);
      if (sv.postHitTimer > 1.1 && sv.speed < 0.05) {
        sv.speed = 0;
      }
    } else {
      sv.speed = sv.speed + (sv.targetSpeed - sv.speed) * Math.min(1, dt * 8.0);
    }

    sv.x -= Math.sin(sv.yaw) * sv.speed * dt;
    sv.z -= Math.cos(sv.yaw) * sv.speed * dt;

    if (lab.elapsedSec > sv.maxRunSec || isPointInsideBuilding(sv.x, sv.z, 0.4)) {
      sv.speed = 0;
    }
  }
}

export function clearCollisionLab(restorePlayer?: (pos: { x: number; y: number; z: number }, yaw: number) => void): void {
  const lab = liveWorld.collisionLab;
  if (lab.restorePos && restorePlayer) {
    restorePlayer(lab.restorePos, lab.restoreYaw);
  }
  lab.activeScenario = null;
  lab.elapsedSec = 0;
  lab.restorePos = null;
  lab.autoMove.active = false;
  lab.simVehicle.active = false;
  lab.simVehicle.speed = 0;
  lab.simVehicle.hitTriggered = false;
  lab.simVehicle.postHitTimer = 0;
  lab.npcTargetId = null;

  for (const k in _vehNpcPairCooldowns) {
    delete _vehNpcPairCooldowns[k];
  }

  liveWorld.playerImpactLeanTimer = 0;
  liveWorld.playerKnockdownTimer = 0;
  liveWorld.playerRecoverTimer = 0;
  liveWorld.playerStumbleTimer = 0;
  liveWorld.playerKnockback.x = 0;
  liveWorld.playerKnockback.z = 0;
  liveWorld.collisionDiag.inputLocked = false;
  liveWorld.collisionDiag.poseMode = 'idle';
  liveWorld.collisionDiag.torsoTiltDeg = 0;
}

export function resetCollisionDiagnostics(): void {
  for (const k in _vehNpcPairCooldowns) {
    delete _vehNpcPairCooldowns[k];
  }
  const d: CollisionDiagState = liveWorld.collisionDiag;
  d.source = 'none';
  d.bodyType = 'none';
  d.preContactSpeed = 0;
  d.normalClosingSpeed = 0;
  d.eventCount = 0;
  d.rapierEventCount = 0;
  d.reaction = 'none';
  d.poseMode = 'idle';
  d.torsoTiltDeg = 0;
  d.inputLocked = false;
  d.lastHitAt = null;
  d.fallStartedAt = null;
  d.recoverStartedAt = null;
  d.restoredAt = null;
}

export function getAllStaticCollidersCount(): number {
  return BUILDING_COLLIDERS.length + STREET_OBSTACLE_COLLIDERS.length + EXTERIOR_SEAT_FURNITURE.length;
}
