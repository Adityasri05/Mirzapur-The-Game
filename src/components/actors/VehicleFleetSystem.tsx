import {isPointOnRoad as onStreet} from '../../world/roadNetwork';
import {trafficEngine} from '../../systems/trafficAi';
import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { CoefficientCombineRule } from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { VehicleMesh, type VehicleRigHandle } from './VehicleMesh';
import { pickDriverAppearance, type VehicleDriverDescriptor } from '../../systems/vehicleOccupancy';
import { CHARACTER_PROFILES } from '../../data/characters';
import {
  INITIAL_FLEET_VEHICLES,
  VEHICLE_SPECS,
  computeGearLabel,
  createInitialFleetMap,
} from '../../data/vehicles';
import {
  cameraObstacleDistance,
} from '../../data/worldLayout';
import { immersionAt } from '../../world/roadNetwork';
import { useGameStore } from '../../store/useGameStore';
import { MISSIONS } from '../../data/missions';
import { evaluatePassiveStep } from '../../systems/missionEngine';
import { liveWorld } from '../../systems/liveWorld';
import { inputManager } from '../../systems/input';
import { soundEngine } from '../../systems/audio';
import { npcSimEngine } from '../../systems/npcAi';
import { crimeSystem } from '../../systems/crimeSystem';
import { isHumanArtTourActive } from '../../systems/humanArtTour';
import { weatherSystem } from '../../systems/weatherSystem';
import { GROUPS_VEHICLE, getVehicleCompoundColliders } from '../../engine/physicsGroups';
import {
  evaluateDismountSafety,
  findSafeVehicleExitPos,
} from '../../systems/vehicleRegistry';
import type { TimeOfDay, VehicleCategory } from '../../types/game';

const _camDesired = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _kinQuat = new THREE.Quaternion();

const PARKED_CULL_DIST = 135;
const PARKED_PHYS_DIST = 78;
const NEARBY_VEH_RADIUS = 40;
const BIKE_CAMERA_YAW_RESPONSE = 4.5;
const BIKE_CAMERA_MAX_YAW_LAG = THREE.MathUtils.degToRad(18);

interface VehicleFleetSystemProps {
  shadowsEnabled: boolean;
  timeOfDay: TimeOfDay;
}

interface ActiveVehicleMeta {
  id: string;
  label: string;
  category: VehicleCategory;
  color: string;
  accentColor?: string;
  variant?: 'standard' | 'police' | 'cargo' | 'taxi';
  initialPos: { x: number; y: number; z: number };
  initialYaw: number;
}

function setRbCollidersEnabled(rb: RapierRigidBody, enabled: boolean) {
  if (typeof rb.numColliders !== 'function') return;
  const n = rb.numColliders();
  for (let i = 0; i < n; i++) {
    const collider = rb.collider(i);
    if (collider?.isValid() && collider.isEnabled() !== enabled) collider.setEnabled(enabled);
  }
}

/**
 * Renders every non-active parked fleet vehicle AND previously claimed ambient/police
 * vehicles with solid Rapier kinematic compound colliders within 78m so the player
 * never walks through parked cars, bikes, autos, or trucks.
 */
function ParkedFleetLayer({
  shadowsEnabled,
  timeOfDay,
  activeVehicleId,
  inVehicle,
}: {
  shadowsEnabled: boolean;
  timeOfDay: TimeOfDay;
  activeVehicleId: string | null;
  inVehicle: boolean;
}) {
  const rbRefs = useRef<Record<string, RapierRigidBody | null>>({});
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const accRef = useRef(0);
  const [vehicleIds, setVehicleIds] = useState<string[]>(() =>
    INITIAL_FLEET_VEHICLES.filter((v) =>
      Math.hypot(v.position.x - liveWorld.playerPos.x, v.position.z - liveWorld.playerPos.z) <= PARKED_CULL_DIST,
    ).map((v) => v.id),
  );
  const parkedState = useRef(new WeakMap<RapierRigidBody, {
    x: number; y: number; z: number; yaw: number; collide: boolean;
  }>());
  const nearbyIds = useRef<string[]>([]);
  const knownSigRef = useRef<string | null>(null);

  useFrame((_, rawDelta) => {
    if (Object.keys(liveWorld.vehicles).length === 0) {
      Object.assign(liveWorld.vehicles, createInitialFleetMap());
    }

    const keys = Object.keys(liveWorld.vehicles);

    const dt = Math.min(rawDelta, 0.05);
    accRef.current += dt;
    if (accRef.current < 0.08) return;
    accRef.current = 0;

    const px = liveWorld.playerPos.x;
    const pz = liveWorld.playerPos.z;
    let nearbyCount = 0;
    let parkedColliders = 0;
    const visibleIds = nearbyIds.current;
    visibleIds.length = 0;

    for (let i = 0; i < keys.length; i++) {
      const vid = keys[i];
      const lv = liveWorld.vehicles[vid];
      if (!lv) continue;

      const dist = Math.hypot(lv.x - px, lv.z - pz);
      if (dist <= NEARBY_VEH_RADIUS) nearbyCount++;

      const isDriven = inVehicle && activeVehicleId === vid;
      const shouldShow = !isDriven && dist <= PARKED_CULL_DIST;
      const shouldCollide = !isDriven && dist <= PARKED_PHYS_DIST;
      lv.visible = !isDriven;
      // Preload outside the existing draw radius so crossing it is seamless.
      if (dist <= PARKED_CULL_DIST + 15) visibleIds.push(vid);

      const rb = rbRefs.current[vid];
      // Rapier may release the handle before React clears the callback ref.
      if (rb && !rb.isValid()) {
        delete rbRefs.current[vid];
        parkedState.current.delete(rb);
      } else if (rb) {
        const prev = parkedState.current.get(rb);
        const y = shouldShow ? lv.y : -80;
        const x = shouldShow ? lv.x : 0;
        const z = shouldShow ? lv.z : 0;
        const yaw = shouldShow ? lv.yaw : 0;
        if (!prev || prev.x !== x || prev.y !== y || prev.z !== z || prev.yaw !== yaw ||
            prev.collide !== shouldCollide) {
          // A parked vehicle is stationary between mount and dismount events.
          rb.setTranslation({ x, y, z }, true);
          rb.setRotation(_kinQuat.setFromAxisAngle(_upAxis, yaw), true);
          setRbCollidersEnabled(rb, shouldCollide);
          parkedState.current.set(rb, { x, y, z, yaw, collide: shouldCollide });
        }
        if (shouldCollide) parkedColliders++;
      }

      const grp = groupRefs.current[vid];
      if (grp) {
        grp.visible = shouldShow;
      }
    }

    const sig = visibleIds.join(',');
    if (sig !== knownSigRef.current) {
      knownSigRef.current = sig;
      setVehicleIds(visibleIds.slice());
    }
    liveWorld.contactStats.parkedCollidersActive = parkedColliders;

    for (let i = 0; i < liveWorld.trafficPositions.length; i++) {
      const t = liveWorld.trafficPositions[i];
      if (Math.hypot(t.x - px, t.z - pz) <= NEARBY_VEH_RADIUS) {
        nearbyCount++;
      }
    }
    liveWorld.trafficStats.nearbyVehicleCount = nearbyCount;
  });

  const lightsOn = timeOfDay === 'dusk' || timeOfDay === 'night';
  void lightsOn;

  return (
    <group name="parked_vehicle_fleet">
      {vehicleIds.map((vid) => {
        if (inVehicle && vid === activeVehicleId) return null;
        const lv = liveWorld.vehicles[vid];
        const def = INITIAL_FLEET_VEHICLES.find((f) => f.id === vid);
        const category = lv?.category ?? def?.category ?? 'sedan';
        const color = lv?.color ?? def?.color ?? '#355166';
        const accentColor = lv?.accentColor ?? def?.accentColor;
        const variant = lv?.variant ?? def?.variant ?? 'standard';
        const initX = lv ? lv.x : (def?.position.x ?? 0);
        const initY = lv ? lv.y : (def?.position.y ?? 0);
        const initZ = lv ? lv.z : (def?.position.z ?? 0);
        const initYaw = lv ? lv.yaw : (def?.yaw ?? 0);

        return (
          <RigidBody
            key={vid}
            ref={(el) => {
              rbRefs.current[vid] = el;
            }}
            type="kinematicPosition"
            colliders={false}
            collisionGroups={GROUPS_VEHICLE}
            position={[initX, initY, initZ]}
            rotation={[0, initYaw, 0]}
          >
            {getVehicleCompoundColliders(category).map((col, cIdx) => (
              <CuboidCollider
                key={`pc_${vid}_${cIdx}`}
                args={col.halfExtents}
                position={col.offset}
              />
            ))}
            <group
              visible={false}
              ref={(el) => {
                groupRefs.current[vid] = el;
              }}
            >
              <VehicleMesh
                bikeId={vid}
                category={category}
                color={color}
                accentColor={accentColor}
                variant={variant}
                shadowsEnabled={shadowsEnabled}
                driver={null}
              />
            </group>
          </RigidBody>
        );
      })}
    </group>
  );
}

/**
 * Single dynamic Rapier RigidBody (CCD + compound colliders) mounted for whichever
 * vehicle the player currently drives (parked fleet, hijacked ambient traffic, or seized police jeep).
 */
function ActiveVehicleRig({
  headlight,
  vehicleMeta,
  shadowsEnabled,
  timeOfDay,
}: {
  headlight: React.RefObject<THREE.PointLight | null>;
  vehicleMeta: ActiveVehicleMeta;
  shadowsEnabled: boolean;
  timeOfDay: TimeOfDay;
}) {
  const { camera } = useThree();
  const bodyRef = useRef<RapierRigidBody>(null);
  const chassisRef = useRef<THREE.Group>(null);
  const visualHolderRef = useRef<THREE.Group>(null);

  const liveInit = liveWorld.vehicles[vehicleMeta.id];
  const spec = VEHICLE_SPECS[liveInit?.category ?? vehicleMeta.category];
  const phys = spec.physics;
  const halfY = spec.colliderHalfExtents[1];

  const startX = liveInit ? liveInit.x : vehicleMeta.initialPos.x;
  const startY = liveInit ? liveInit.y : vehicleMeta.initialPos.y;
  const startZ = liveInit ? liveInit.z : vehicleMeta.initialPos.z;
  const startYaw = liveInit ? liveInit.yaw : vehicleMeta.initialYaw;

  const yawRef = useRef(startYaw);
  const chaseYawRef = useRef(startYaw);
  const speedRef = useRef(0);
  const velXRef = useRef(0);
  const velZRef = useRef(0);
  const rigRef = useRef<VehicleRigHandle | null>(null);
  const wheelSpinRef = useRef(0);
  const bouncePhaseRef = useRef(0);
  const pitchRef = useRef(0);
  const prevSpeedRef = useRef(0);
  const brakingRef = useRef(false);
  const steerRef = useRef(0);
  const leanRef = useRef(0);
  const doorTimerRef = useRef(0.55); // Brief RHD driver door swing on mount
  const healthRef = useRef(liveInit ? liveInit.health : spec.maxHealth);
  const engineOnRef = useRef((liveInit ? liveInit.health : spec.maxHealth) > 0);
  const previousGroundSpeed = useRef(0);
  const lastCollisionTime = useRef(0);
  const lastNpcStrikeMap = useRef<Record<string, number>>({});

  const phase = useGameStore((s) => s.phase);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const activeCharacterId = useGameStore((s) => s.activeCharacterId);
  const profile = CHARACTER_PROFILES[activeCharacterId];
  const weather = useGameStore((s) => s.weather);
  const lightsOn =
    timeOfDay === 'dusk' ||
    timeOfDay === 'night' ||
    weather === 'rain' ||
    weather === 'monsoon' ||
    weather === 'fog';

  useEffect(() => {
    liveWorld.activeVehicleId = vehicleMeta.id;
    liveWorld.activeVehicleCategory = spec.category;
    liveWorld.activeVehicleHealth = healthRef.current;
    liveWorld.activeVehicleMaxHealth = spec.maxHealth;
    liveWorld.activeEngineOn = engineOnRef.current;
    doorTimerRef.current = 0.55;
  }, [vehicleMeta.id, spec.category, spec.maxHealth]);

  const applyDamage = (amount: number, posX: number, posZ: number, now: number) => {
    if (now - lastCollisionTime.current < 0.28) return;
    lastCollisionTime.current = now;
    healthRef.current = Math.max(0, Math.round(healthRef.current - amount));
    liveWorld.activeVehicleHealth = healthRef.current;
    if (liveWorld.vehicles[vehicleMeta.id]) {
      liveWorld.vehicles[vehicleMeta.id].health = healthRef.current;
    }
    soundEngine.playImpact(Math.min(1, amount / 18));
    liveWorld.cameraShake = Math.min(0.45, 0.14 + amount * 0.015);
    liveWorld.trafficStats.collisionCount += 1;
    npcSimEngine.triggerDisturbance(posX, posZ, 22, 'noise', 5.0);
    if (healthRef.current <= 0 && engineOnRef.current) {
      engineOnRef.current = false;
      liveWorld.activeEngineOn = false;
      useGameStore.getState().pushToast(`${vehicleMeta.label} engine stalled from damage.`, 'danger');
    }
  };

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const body = bodyRef.current;
    if (!body?.isValid()) return;
    const now = clock.getElapsedTime();

    if (doorTimerRef.current > 0) {
      doorTimerRef.current = Math.max(0, doorTimerRef.current - dt);
    }

    // One-shot teleport (Continue / Dev Teleport / Claimed vehicle sync)
    if (liveWorld.pendingBikeTeleport) {
      const { pos, yaw } = liveWorld.pendingBikeTeleport;
      body.setTranslation({ x: pos.x, y: pos.y + halfY, z: pos.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      yawRef.current = yaw;
      chaseYawRef.current = yaw;
      speedRef.current = 0;
      velXRef.current = 0;
      velZRef.current = 0;
      steerRef.current = 0;
      leanRef.current = 0;
      previousGroundSpeed.current = 0;
      liveWorld.pendingBikeTeleport = null;
    }

    const pos = body.translation();
    const vel = body.linvel();
    if (pos.y < -6) {
      body.setTranslation({ x: pos.x, y: halfY + 0.12, z: pos.z }, true);
      body.setLinvel({ x: vel.x, y: 0, z: vel.z }, true);
      return;
    }
    let accelerating = false;
    let brakingNow = false;

    const stSnap = useGameStore.getState();
    const uiBlocked = stSnap.mapOpen || stSnap.journalOpen;

    if (phase === 'playing' && !uiBlocked) {
      // Passive mission progression & timer while driving
      const activeStep = MISSIONS[stSnap.activeMissionId]?.steps.find(
        (s) => s.id === stSnap.missionStepId,
      );
      if (activeStep && stSnap.activeMissionId !== 'freeroam') {
        if (typeof activeStep.timeLimitSec === 'number' && activeStep.timeLimitSec > 0) {
          stSnap.tickMissionTimer(dt);
        }
        const latest = useGameStore.getState();
        const evalRes = evaluatePassiveStep(activeStep, {
          playerX: pos.x,
          playerZ: pos.z,
          inVehicle: true,
          wantedLevel: latest.wantedLevel,
          stepProgress: latest.stepProgress,
          stepTimerSec: latest.stepTimerSec,
          choices: latest.choices,
        });
        if (evalRes.failed && evalRes.failReason) {
          latest.failMission(evalRes.failReason);
        } else if (evalRes.completed && activeStep.id !== 'complete') {
          latest.advanceMissionStep(activeStep.nextStepId ?? 'complete');
        }
      }

      if (inputManager.consumePress('KeyV')) {
        useGameStore.getState().toggleCameraMode();
      }

      if (inputManager.consumePress('KeyG')) {
        if (!engineOnRef.current && healthRef.current <= 0) {
          useGameStore.getState().pushToast('Engine damaged — find another vehicle.', 'danger');
        } else {
          engineOnRef.current = !engineOnRef.current;
          liveWorld.activeEngineOn = engineOnRef.current;
          if(!engineOnRef.current)soundEngine.playBikeMount(false);
          useGameStore
            .getState()
            .pushToast(engineOnRef.current ? 'Engine started.' : 'Engine stopped.', 'info');
        }
      }

      if (inputManager.consumePress('KeyH')) {
        soundEngine.playHorn(spec.category);
        npcSimEngine.triggerDisturbance(pos.x, pos.z, 18, 'noise', 3.0);
      }

      // Speed-checked & collision-tested safe dismount (F)
      if (inputManager.consumePress('KeyF')) {
        const absSpd = Math.abs(speedRef.current);
        const safety = evaluateDismountSafety(absSpd);
        if (!safety.allowed) {
          // Strongly brake first so mid-motion dismount never teleports into walls/air
          speedRef.current *= Math.max(0, 1 - dt * 10);
          useGameStore.getState().pushToast(safety.message ?? 'Slow down to exit.', 'info');
        } else {
          const safe = findSafeVehicleExitPos(
            pos.x,
            pos.z,
            yawRef.current,
            spec.category,
            vehicleMeta.id,
          );
          if(!safe){
            useGameStore.getState().pushToast('No clear exit. Move to an open spot and press F again.', 'info');
            return;
          }

          if (liveWorld.vehicles[vehicleMeta.id]) {
            const lv = liveWorld.vehicles[vehicleMeta.id];
            lv.x = pos.x;
            lv.y = Math.max(0, pos.y - halfY);
            lv.z = pos.z;
            lv.yaw = yawRef.current;
            lv.health = healthRef.current;
            lv.speed = 0;
            lv.visible = true;
          }

          if (safety.tumbleOnExit) {
            liveWorld.playerStumbleTimer = 0.55;
            liveWorld.playerKnockback.x = -Math.sin(yawRef.current) * 2.8;
            liveWorld.playerKnockback.z = -Math.cos(yawRef.current) * 2.8;
          }

          liveWorld.pendingPlayerTeleport = {
            pos: { x: safe.x, y: 0, z: safe.z },
            yaw: yawRef.current,
          };
          liveWorld.cameraPitch = 0.2;
          soundEngine.updateEngine(false, 0, false, spec.category, phys.maxForwardSpeed);
          useGameStore.getState().setInVehicle(false);
          return;
        }
      }

      const throttle = inputManager.isHeld('KeyW', 'ArrowUp') && engineOnRef.current;
      const brakeRev = inputManager.isHeld('KeyS', 'ArrowDown');
      const steerLeft = inputManager.isHeld('KeyA', 'ArrowLeft');
      const steerRight = inputManager.isHeld('KeyD', 'ArrowRight');
      const handbrake = inputManager.isHeld('Space');
      accelerating = throttle;
      brakingNow = handbrake || (brakeRev && speedRef.current > 0.35);

      const traction = weatherSystem.getRoadTraction();
      const effGrip = phys.grip * traction;
      const brakeGripMul = 0.44 + 0.56 * traction;
      const accelGripMul = 0.72 + 0.28 * traction;

      let speed = speedRef.current;
      if (handbrake) {
        speed = THREE.MathUtils.lerp(
          speed,
          0,
          1 - Math.exp(-phys.handbrakeDecel * brakeGripMul * dt),
        );
      } else if (throttle) {
        speed += phys.acceleration * accelGripMul * dt;
      } else if (brakeRev) {
        if (speed > 0.5) {
          speed -= phys.braking * brakeGripMul * dt;
        } else if (engineOnRef.current) {
          speed -= phys.acceleration * 0.48 * accelGripMul * dt;
        } else {
          speed = THREE.MathUtils.lerp(
            speed,
            0,
            1 - Math.exp(-phys.braking * 0.5 * brakeGripMul * dt),
          );
        }
      } else {
        speed = THREE.MathUtils.lerp(speed, 0, 1 - Math.exp(-phys.coastDrag * dt));
      }
      speed = THREE.MathUtils.clamp(speed, phys.maxReverseSpeed, phys.maxForwardSpeed);

      // Wall/building/vehicle collision response via velocity delta
      const actualHoriz = Math.hypot(vel.x, vel.z);
      // Compare measured motion on successive steps. Requested speed leads the
      // chassis on acceleration and cannot establish that an impact occurred.
      const incoming = previousGroundSpeed.current;
      const lostSpeed = incoming - actualHoriz;
      previousGroundSpeed.current = actualHoriz;
      if (!brakingNow && lostSpeed > 4.2 && actualHoriz < Math.abs(speed) * 0.42) {
        const dmg = Math.max(4, Math.min(28, lostSpeed * 1.65));
        applyDamage(dmg, pos.x, pos.z, now);
        speed *= 0.22;
      }

      const myRad = Math.max(spec.width * 0.5, spec.length * 0.36);
      let nextX = pos.x;
      let nextZ = pos.z;
      let bounced = false;

      if (Math.abs(speed) > 0.4) {
        for (const vid in liveWorld.vehicles) {
          if (vid === vehicleMeta.id) continue;
          const ov = liveWorld.vehicles[vid];
          if (!ov.visible) continue;
          const oSpec = VEHICLE_SPECS[ov.category];
          const minDist = myRad + Math.max(oSpec.width * 0.5, oSpec.length * 0.34);
          const dx = pos.x - ov.x;
          const dz = pos.z - ov.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001 && d < minDist) {
            const push = minDist - d + 0.02;
            nextX += (dx / d) * push;
            nextZ += (dz / d) * push;
            if (Math.abs(speed) > 3.2) {
              applyDamage(Math.min(20, Math.abs(speed) * 1.05), pos.x, pos.z, now);
            }
            speed *= -0.18;
            bounced = true;
            break;
          }
        }

        if (!bounced) {
          for (let i = 0; i < liveWorld.trafficPositions.length; i++) {
            const tv = liveWorld.trafficPositions[i];
            const tSpec = VEHICLE_SPECS[tv.category];
            const minDist = myRad + Math.max(tSpec.width * 0.5, tSpec.length * 0.34);
            const dx = pos.x - tv.x;
            const dz = pos.z - tv.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.001 && d < minDist) {
              const push = minDist - d + 0.05;
              nextX += (dx / d) * push;
              nextZ += (dz / d) * push;
              if (Math.abs(speed) > 2.8) {
                applyDamage(Math.min(24, Math.abs(speed) * 1.25), pos.x, pos.z, now);
                if (Math.abs(speed) > 6.0) {
                  crimeSystem.reportCrime('vehicle_ram', pos.x, pos.z, npcSimEngine.getWitnessCandidates());
                }
              }
              trafficEngine.knockOffRider(tv.id,Math.abs(speed));
              speed *= -0.22;
              bounced = true;
              break;
            }
          }
        }

        // Real proportional vehicle-vs-NPC impact contacts (stumble / knockdown + stand-up recover)
        if (Math.abs(speed) > 2.2) {
          for (let i = 0; i < npcSimEngine.records.length; i++) {
            const rec = npcSimEngine.records[i];
            if (!rec.visible || rec.defeated || rec.zone !== 'active') continue;
            const d = Math.hypot(rec.x - pos.x, rec.z - pos.z);
            if (d < myRad + 0.42) {
              const lastHit = lastNpcStrikeMap.current[rec.def.id] ?? -99;
              if (now - lastHit > 0.65) {
                lastNpcStrikeMap.current[rec.def.id] = now;
                const impact = npcSimEngine.applyPhysicalImpactToNpc(
                  rec.def.id,
                  Math.abs(speed),
                  pos.x,
                  pos.z,
                  phys.mass,
                );
                if (impact.reacted) {
                  npcSimEngine.provoke(rec);
                  soundEngine.playMeleeHit(impact.kind === 'knockdown');
                  liveWorld.cameraShake = Math.min(0.28, liveWorld.cameraShake + 0.09);
                  speed *= 0.86;
                  if (impact.kind === 'knockdown') {
                    crimeSystem.reportCrime('assault', pos.x, pos.z, npcSimEngine.getWitnessCandidates());
                  }
                }
              }
            }
          }
        }
      }

      // A violent impact throws a two-wheeler rider clear. Place the rider on
      // a collision-checked side and hand control back through the normal fall.
      if (phys.isTwoWheeler && !brakingNow && incoming > 7 &&
          (bounced || (lostSpeed > 5 && actualHoriz < incoming * 0.45))) {
        const safe = findSafeVehicleExitPos(pos.x, pos.z, yawRef.current, spec.category, vehicleMeta.id);
        if(!safe){
          body.setLinvel({x:0,y:0,z:0},true);
          liveWorld.bikeSpeed=0;
          return;
        }
        const parked = liveWorld.vehicles[vehicleMeta.id];
        if (parked) Object.assign(parked, { x: pos.x, y: Math.max(0, pos.y - halfY), z: pos.z,
          yaw: yawRef.current, speed: 0, health: healthRef.current, visible: true });
        const yaw = Math.atan2(safe.x - pos.x, safe.z - pos.z);
        liveWorld.pendingPlayerTeleport = { pos: { x: safe.x, y: 0, z: safe.z }, yaw };
        liveWorld.playerKnockback.x = Math.sin(yaw) * 3.5;
        liveWorld.playerKnockback.z = Math.cos(yaw) * 3.5;
        liveWorld.playerKnockdownTimer = 0.95;
        liveWorld.playerImpactLeanTimer = liveWorld.playerRecoverTimer = 0;
        liveWorld.cameraShake = 0.32;
        liveWorld.bikeSpeed = 0;
        soundEngine.updateEngine(false, 0, false, spec.category, phys.maxForwardSpeed);
        stSnap.setInVehicle(false);
        stSnap.damagePlayer(Math.min(14, Math.round(incoming * 0.65)));
        return;
      }

      if (immersionAt(nextX, nextZ) > 0) {
        const backX = pos.x + Math.sin(yawRef.current) * 0.9;
        const backZ = pos.z + Math.cos(yawRef.current) * 0.9;
        body.setTranslation({ x: backX, y: pos.y, z: backZ }, true);
        speed *= -0.15;
      } else if (bounced) {
        body.setTranslation({ x: nextX, y: pos.y, z: nextZ }, true);
      }

      speedRef.current = speed;

      const targetSteer = (steerLeft ? 1 : 0) - (steerRight ? 1 : 0);
      steerRef.current = THREE.MathUtils.lerp(
        steerRef.current,
        targetSteer,
        1 - Math.exp(-(phys.isTwoWheeler ? 10 : 7.5) * dt),
      );
      const turnFactor = Math.min(1, Math.abs(speed) / (phys.isTwoWheeler ? 3.5 : 4.2));
      const revSign = speed >= -0.05 ? 1 : -1;
      const steerTractionMul = handbrake ? 1.18 : 0.72 + 0.28 * traction;
      const turnRate =
        phys.steeringRate *
        steerTractionMul *
        (1 - Math.min(0.48, Math.abs(speed) / phys.turnSpeedFalloff));

      const hydroplane =
        weatherSystem.wetness > 0.55 && Math.abs(speed) > 10.5
          ? Math.sin(now * 9.3 + yawRef.current) * (weatherSystem.wetness - 0.5) * 0.14
          : 0;
      yawRef.current += (steerRef.current * turnRate * turnFactor * revSign + hydroplane) * dt;

      const leanBySpeed = phys.isTwoWheeler
        ? THREE.MathUtils.smoothstep(Math.abs(speed), 2, 13)
        : Math.min(1, Math.abs(speed) / 11);
      const targetLean = steerRef.current * leanBySpeed * phys.leanAngle * revSign;
      leanRef.current = THREE.MathUtils.lerp(leanRef.current, targetLean, 1 - Math.exp(-8 * dt));

      const desiredVx = -Math.sin(yawRef.current) * speed;
      const desiredVz = -Math.cos(yawRef.current) * speed;
      const slipRate = handbrake ? 1.9 + effGrip * 2.1 : 2.2 + effGrip * 9.5;
      const velBlend = 1 - Math.exp(-slipRate * dt);
      velXRef.current = THREE.MathUtils.lerp(velXRef.current, desiredVx, velBlend);
      velZRef.current = THREE.MathUtils.lerp(velZRef.current, desiredVz, velBlend);
      if (bounced) {
        velXRef.current = desiredVx;
        velZRef.current = desiredVz;
      }
      body.setLinvel({ x: velXRef.current, y: vel.y, z: velZRef.current }, true);

      soundEngine.updateEngine(
        engineOnRef.current,
        Math.abs(speed),
        throttle,
        spec.category,
        phys.maxForwardSpeed, brakingNow, !onStreet(pos.x,pos.z,1),
      );

      const { dy } = inputManager.consumeMouseDelta();
      if (dy !== 0) {
        const s = useGameStore.getState().settings;
        const yDir = s.invertY ? -1 : 1;
        liveWorld.cameraPitch = THREE.MathUtils.clamp(
          liveWorld.cameraPitch + dy * 0.0022 * s.cameraSensitivity * yDir,
          -0.08,
          0.55,
        );
      }

      liveWorld.cameraShake = Math.max(0, liveWorld.cameraShake - dt * 1.4);
      const shakeOffset =
        liveWorld.cameraShake > 0 ? (Math.random() - 0.5) * liveWorld.cameraShake * 0.35 : 0;

      const artTourActive = isHumanArtTourActive();
      if (artTourActive || cameraMode === 'first-person') {
        chaseYawRef.current = yawRef.current;
      }

      if (artTourActive) {
        // Yield camera cleanly to F2 Human Art Tour studio preview
      } else if (cameraMode === 'first-person') {
        const eye = spec.firstPersonEye;
        const sinY = Math.sin(yawRef.current);
        const cosY = Math.cos(yawRef.current);
        const ex = pos.x + cosY * eye.x + sinY * eye.z;
        const ey = Math.max(0.95, pos.y - halfY + eye.y);
        const ez = pos.z - sinY * eye.x + cosY * eye.z;
        camera.position.set(ex + shakeOffset, ey + shakeOffset * 0.4, ez);
        _lookAt.set(ex - sinY * 16, ey - 0.35, ez - cosY * 16);
        camera.lookAt(_lookAt);
        const pCam = camera as THREE.PerspectiveCamera;
        const targetFov = 70 + Math.min(14, Math.abs(speed) * 0.6);
        if (Math.abs(pCam.fov - targetFov) > 0.15) {
          pCam.fov = THREE.MathUtils.lerp(pCam.fov, targetFov, dt * 6);
          pCam.updateProjectionMatrix();
        }
      } else {
        const yaw = yawRef.current;
        if (phys.isTwoWheeler) {
          // Follow the shortest arc and limit lag during sustained turns.
          const yawError = THREE.MathUtils.euclideanModulo(yaw - chaseYawRef.current + Math.PI, 2 * Math.PI) - Math.PI;
          const remainingError = yawError * Math.exp(-BIKE_CAMERA_YAW_RESPONSE * dt);
          chaseYawRef.current = yaw - THREE.MathUtils.clamp(
            remainingError,
            -BIKE_CAMERA_MAX_YAW_LAG,
            BIKE_CAMERA_MAX_YAW_LAG,
          );
        }
        const cameraYaw = phys.isTwoWheeler ? chaseYawRef.current : yaw;
        const sinY = Math.sin(cameraYaw);
        const cosY = Math.cos(cameraYaw);
        const dist = spec.cameraDist + Math.min(1.6, Math.abs(speed) * 0.06);
        const pivotY = pos.y - halfY + Math.min(1.8, spec.height * 0.72);
        const desX = pos.x + sinY * dist;
        const desY = pivotY + spec.cameraHeight + Math.sin(liveWorld.cameraPitch) * 1.25;
        const desZ = pos.z + cosY * dist;

        const clearT = cameraObstacleDistance(pos.x, pivotY, pos.z, desX, desY, desZ, 0.48);
        const safeT = Math.max(0.32, clearT * 0.95);
        _camDesired.set(
          THREE.MathUtils.lerp(pos.x, desX, safeT) + shakeOffset,
          THREE.MathUtils.lerp(pivotY, desY, safeT),
          THREE.MathUtils.lerp(pos.z, desZ, safeT) + shakeOffset,
        );
        const lookLead = phys.isTwoWheeler ? 0 : steerRef.current * Math.min(1.8, Math.abs(speed) * 0.14);
        camera.position.lerp(_camDesired, 1 - Math.exp(-8.8 * dt));
        camera.lookAt(
          pos.x - sinY * 2.6 - cosY * lookLead,
          pos.y - halfY + Math.min(1.4, spec.height * 0.55),
          pos.z - cosY * 2.6 + sinY * lookLead,
        );
        const pCam = camera as THREE.PerspectiveCamera;
        const targetFov = 60 + Math.min(13, Math.abs(speed) * 0.62);
        if (Math.abs(pCam.fov - targetFov) > 0.15) {
          pCam.fov = THREE.MathUtils.lerp(pCam.fov, targetFov, dt * 5.2);
          pCam.updateProjectionMatrix();
        }
      }
    } else {
      speedRef.current = THREE.MathUtils.lerp(speedRef.current, 0, 1 - Math.exp(-8 * dt));
      body.setLinvel({ x: 0, y: vel.y, z: 0 }, true);
      soundEngine.updateEngine(false, 0, false, spec.category, phys.maxForwardSpeed);
    }

    brakingRef.current = brakingNow;
    const curSpeed = speedRef.current;
    const accel = (curSpeed - prevSpeedRef.current) / Math.max(0.008, dt);
    prevSpeedRef.current = curSpeed;
    wheelSpinRef.current += (curSpeed / Math.max(0.2, spec.wheelRadius)) * dt;
    const absSpeed = Math.abs(curSpeed);
    bouncePhaseRef.current += dt * (4.5 + absSpeed * 0.85);

    const targetPitch = THREE.MathUtils.clamp(accel * 0.0042, -0.062, 0.052);
    pitchRef.current = THREE.MathUtils.lerp(pitchRef.current, targetPitch, 1 - Math.exp(-10.5 * dt));

    const doorOpenAmount = doorTimerRef.current > 0 ? Math.sin((doorTimerRef.current / 0.55) * Math.PI) : 0;

    rigRef.current?.setState(
      curSpeed,
      wheelSpinRef.current,
      steerRef.current * (phys.isTwoWheeler ? 0.44 : 0.48),
      brakingNow,
      lightsOn || engineOnRef.current,
      now,
      accel,
      leanRef.current,
      doorOpenAmount,
    );

    if (chassisRef.current) {
      // Rotate the physical footprint with the vehicle, including long trucks.
      body.setRotation(_kinQuat.setFromAxisAngle(_upAxis, yawRef.current), true);
      chassisRef.current.rotation.z = leanRef.current;
    }

    const groundY = Math.max(0, pos.y - halfY);
    if (liveWorld.vehicles[vehicleMeta.id]) {
      const lv = liveWorld.vehicles[vehicleMeta.id];
      lv.x = pos.x;
      lv.y = groundY;
      lv.z = pos.z;
      lv.yaw = yawRef.current;
      lv.speed = speedRef.current;
      lv.health = healthRef.current;
    }

    const light = headlight.current;
    if (light) {
      const reach = spec.length * 0.55 + 0.5;
      light.position.set(pos.x - Math.sin(yawRef.current) * reach,
        groundY + Math.min(1.4, spec.height * 0.65), pos.z - Math.cos(yawRef.current) * reach);
      light.intensity = lightsOn ? 24 : engineOnRef.current ? 4 : 0;
      light.distance = lightsOn ? 22 : 10;
    }
    liveWorld.bikePos.x = pos.x;
    liveWorld.bikePos.y = groundY;
    liveWorld.bikePos.z = pos.z;
    liveWorld.bikeYaw = yawRef.current;
    liveWorld.bikeSpeed = speedRef.current;
    liveWorld.bikeSpeedKmh = Math.round(Math.abs(speedRef.current) * 3.6);
    liveWorld.bikeGear = computeGearLabel(spec.category, speedRef.current);
    liveWorld.bikeSteer = steerRef.current;
    liveWorld.bikeLean = leanRef.current;
    liveWorld.activeVehicleId = vehicleMeta.id;
    liveWorld.activeVehicleCategory = spec.category;
    liveWorld.activeVehicleHealth = healthRef.current;
    liveWorld.activeVehicleMaxHealth = spec.maxHealth;
    liveWorld.activeEngineOn = engineOnRef.current;
    void accelerating;
    void visualHolderRef;
  });

  const showDriver = cameraMode === 'third-person';
  const playerDriver: VehicleDriverDescriptor = {
    id: `player_${activeCharacterId}`,
    shirtColor: profile.shirtColor,
    pantsColor: profile.pantsColor,
    skinColor: profile.skinColor,
    hairColor: profile.hairColor,
    accentColor: profile.accentColor,
    outfitStyle: profile.outfitStyle,
    appearance: {
      ...profile.appearance,
      headgear: phys.isTwoWheeler ? 'helmet' : (profile.appearance?.headgear ?? 'none'),
    },
  };

  return (
    <RigidBody
      ref={bodyRef}
      position={[startX, startY + halfY, startZ]}
      rotation={[0, startYaw, 0]}
      colliders={false}
      collisionGroups={GROUPS_VEHICLE}
      ccd
      enabledRotations={[false, false, false]}
      mass={phys.mass}
      linearDamping={0.25}
      friction={0.14}
      frictionCombineRule={CoefficientCombineRule.Min}
    >
      {getVehicleCompoundColliders(spec.category).map((col, idx) => (
        <CuboidCollider
          key={`avc_${idx}`}
          args={col.halfExtents}
          position={[col.offset[0], col.offset[1] - halfY, col.offset[2]]}
        />
      ))}
      <group ref={chassisRef} position={[0, -halfY, 0]}>
        <group ref={visualHolderRef}>
          <VehicleMesh
            ref={rigRef}
            bikeId={vehicleMeta.id}
            category={spec.category}
            color={liveInit?.color ?? vehicleMeta.color}
            accentColor={liveInit?.accentColor ?? vehicleMeta.accentColor}
            variant={liveInit?.variant ?? vehicleMeta.variant}
            shadowsEnabled={shadowsEnabled}
            driver={playerDriver}
            showDriver={showDriver}
            driverLod="full"
          />
        </group>

      </group>
    </RigidBody>
  );
}

/**
 * Complete open-world vehicle fleet + claimed ambient/police vehicle manager.
 * Renders solid kinematic compound colliders on parked/claimed vehicles and mounts
 * a single dynamic CCD Rapier RigidBody for whichever vehicle the player currently drives.
 */
const LAB_SEDAN_COLLIDERS = getVehicleCompoundColliders('sedan');
const _labDriver = pickDriverAppearance('lab_sim_sedan', 'sedan', {
  id: 'lab_sim_driver',
});

/**
 * Transient, non-saving kinematic Rapier vehicle used exclusively by F2 Collision Lab
 * to test stationary player / NPC impact at calibrated slow vs medium speeds.
 */
function LabSimVehicleRig({ shadowsEnabled }: { shadowsEnabled: boolean }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const groupRef = useRef<THREE.Group>(null);
  const rigRef = useRef<VehicleRigHandle | null>(null);
  const wheelSpinRef = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const sv = liveWorld.collisionLab.simVehicle;
    const rb = rbRef.current;
    const grp = groupRef.current;
    if (rb?.isValid()) {
      if (sv.active) {
        rb.setNextKinematicTranslation({ x: sv.x, y: 0, z: sv.z });
        _kinQuat.setFromAxisAngle(_upAxis, sv.yaw);
        rb.setNextKinematicRotation(_kinQuat);
        setRbCollidersEnabled(rb, true);
      } else {
        rb.setNextKinematicTranslation({ x: 0, y: -80, z: 0 });
        setRbCollidersEnabled(rb, false);
      }
    }
    if (grp) {
      grp.visible = sv.active;
      if (sv.active) {
        wheelSpinRef.current += (sv.speed / Math.max(0.2, VEHICLE_SPECS[sv.category].wheelRadius)) * dt;
        rigRef.current?.setState(
          sv.speed,
          wheelSpinRef.current,
          0,
          sv.hitTriggered || sv.speed < 0.5,
          true,
          clock.getElapsedTime(),
        );
      }
    }
  });

  return (
    <RigidBody
      ref={rbRef}
      type="kinematicPosition"
      colliders={false}
      collisionGroups={GROUPS_VEHICLE}
      position={[0, -80, 0]}
    >
      {LAB_SEDAN_COLLIDERS.map((col, idx) => (
        <CuboidCollider
          key={`lab_col_${idx}`}
          args={col.halfExtents}
          position={col.offset}
        />
      ))}
      <group ref={groupRef} visible={false}>
        <VehicleMesh
          ref={rigRef}
          category="sedan"
          color="#7c2b26"
          shadowsEnabled={shadowsEnabled}
          driver={_labDriver}
          driverLod="full"
        />
      </group>
    </RigidBody>
  );
}

export function VehicleFleetSystem({ shadowsEnabled, timeOfDay }: VehicleFleetSystemProps) {
  const inVehicle = useGameStore((s) => s.inVehicle);
  const activeVehicleId = useGameStore((s) => s.activeVehicleId);

  useEffect(() => {
    if (Object.keys(liveWorld.vehicles).length === 0) {
      Object.assign(liveWorld.vehicles, createInitialFleetMap());
    }
  }, []);

  // Keep the shader light count stable when mounting or dismounting.
  const headlight = useRef<THREE.PointLight>(null);
  useFrame(() => {
    if (!inVehicle && headlight.current) headlight.current.intensity = 0;
  });

  let activeMeta: ActiveVehicleMeta | null = null;
  if (inVehicle && activeVehicleId) {
    const lv = liveWorld.vehicles[activeVehicleId];
    const def = INITIAL_FLEET_VEHICLES.find((v) => v.id === activeVehicleId);
    if (lv) {
      activeMeta = {
        id: lv.id,
        label: lv.label,
        category: lv.category,
        color: lv.color,
        accentColor: lv.accentColor ?? def?.accentColor,
        variant: lv.variant ?? def?.variant,
        initialPos: { x: lv.x, y: lv.y, z: lv.z },
        initialYaw: lv.yaw,
      };
    } else if (def) {
      activeMeta = {
        id: def.id,
        label: def.label,
        category: def.category,
        color: def.color,
        accentColor: def.accentColor,
        variant: def.variant,
        initialPos: def.position,
        initialYaw: def.yaw,
      };
    }
  }

  return (
    <group name="vehicle_fleet_system">
      <pointLight ref={headlight} color="#ffdfa0" intensity={0} distance={10} decay={2} />
      <ParkedFleetLayer
        shadowsEnabled={shadowsEnabled}
        timeOfDay={timeOfDay}
        activeVehicleId={activeVehicleId}
        inVehicle={inVehicle}
      />
      <LabSimVehicleRig shadowsEnabled={shadowsEnabled} />
      {inVehicle && activeMeta && (
        <ActiveVehicleRig
          key={activeMeta.id}
          headlight={headlight}
          vehicleMeta={activeMeta}
          shadowsEnabled={shadowsEnabled}
          timeOfDay={timeOfDay}
        />
      )}
    </group>
  );
}
