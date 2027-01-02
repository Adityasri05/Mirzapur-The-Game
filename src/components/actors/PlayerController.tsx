import {travelStep} from '../../systems/travel';
import {transit,family} from '../../world/transit';
import {homeTarget,useStation} from '../../systems/household';
import {nearbyHome} from '../../world/homeDoors';
import { immersionAt } from '../../world/roadNetwork';
import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { CharacterMesh, type CharacterAnimMode, type CharacterAnimState } from './CharacterMesh';
import { CHARACTER_PROFILES, NPC_ROSTER } from '../../data/characters';
import { GROUPS_PLAYER } from '../../engine/physicsGroups';
import {
  INITIAL_PLAYER_SPAWN,
  cameraObstacleDistance,
} from '../../data/worldLayout';
import {
  INTERIOR_PORTALS,
  INTERIORS,
  findNearestPortal,
} from '../../data/interiors';
import { useGameStore } from '../../store/useGameStore';
import { liveWorld } from '../../systems/liveWorld';
import {
  advancePlayerTimersAndVelocity,
  createPlayerMotionTracker,
  evaluateAndApplyPlayerContacts,
  resolvePlayerAnimModeAndTilt,
  stepCollisionLab,
} from '../../systems/characterPhysicsStep';
import { inputManager } from '../../systems/input';
import { soundEngine } from '../../systems/audio';
import { combatSystem } from '../../systems/combatSystem';
import { crimeSystem } from '../../systems/crimeSystem';
import { npcSimEngine } from '../../systems/npcAi';
import { isHumanArtTourActive } from '../../systems/humanArtTour';
import {
  claimDrivableVehicle,
  findNearestDrivableVehicle,
} from '../../systems/vehicleRegistry';
import { WEAPON_ORDER, WEAPON_SPECS } from '../../data/weapons';
import { MISSIONS } from '../../data/missions';
import { OPEN_WORLD_ACTIVITIES } from '../../data/activities';
import { evaluatePassiveStep } from '../../systems/missionEngine';
import type { WeaponId } from '../../types/game';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

interface PlayerControllerProps {
  shadowsEnabled: boolean;
}

export function PlayerController({ shadowsEnabled }: PlayerControllerProps) {
  const { camera } = useThree();
  const bodyRef = useRef<RapierRigidBody>(null);
  const ripple = useRef<THREE.Mesh>(null);
  const visualRef = useRef<THREE.Group>(null);
  const animModeRef = useRef<CharacterAnimMode>('idle');
  const animStateRef = useRef<CharacterAnimState>({ mode: 'idle', lod: 'full', speed: 0 });
  const wasGroundedRef = useRef(true);
  const landTimerRef = useRef(0);
  const hitReactTimerRef = useRef(0);
  const motionTrackerRef = useRef(createPlayerMotionTracker());
  const simClockRef = useRef(0);
  const [equippedWeapon, setEquippedWeapon] = useState<WeaponId>(() => combatSystem.equippedId);
  const attackAnimTimer = useRef(0);
  const dodgeDirRef = useRef({ x: 0, z: -1 });

  const coyoteTimer = useRef(0);
  const jumpBufferTimer = useRef(0);
  const wasGrounded = useRef(true);
  const lastInteractScan = useRef(0);

  const phase = useGameStore((s) => s.phase);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const inVehicle = useGameStore((s) => s.inVehicle);
  const activeCharacterId = useGameStore((s) => s.activeCharacterId);
  const settings = useGameStore((s) => s.settings);

  const profile = CHARACTER_PROFILES[activeCharacterId];

  useEffect(() => {
    transit.ride="";
    inputManager.init();
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const body = bodyRef.current;
    if (!body?.isValid()) return;

    simClockRef.current += dt;

    if(travelStep(Math.min(rawDelta,.15),body,camera,visualRef.current))return;
    // Handle one-shot teleport from New Game / Continue / Restart / F2 Collision Lab
    if (liveWorld.pendingPlayerTeleport) {
      const { pos, yaw } = liveWorld.pendingPlayerTeleport;
      body.setTranslation({ x: pos.x, y: pos.y + 0.92, z: pos.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      motionTrackerRef.current.prevPosX = pos.x;
      motionTrackerRef.current.prevPosZ = pos.z;
      motionTrackerRef.current.preStepVx = 0;
      motionTrackerRef.current.preStepVz = 0;
      liveWorld.playerYaw = yaw;
      liveWorld.cameraYaw = yaw;
      liveWorld.pendingPlayerTeleport = null;
    }

    // While riding the motorcycle, park the on-foot capsule safely off-stage so it never collides with the bike
    if (inVehicle) {
      body.setGravityScale(0, true);
      body.setTranslation({ x: 0, y: -25, z: 0 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      liveWorld.playerPos.x = liveWorld.bikePos.x;
      liveWorld.playerPos.y = liveWorld.bikePos.y;
      liveWorld.playerPos.z = liveWorld.bikePos.z;
      liveWorld.playerYaw = liveWorld.bikeYaw;
      return;
    } else {
      body.setGravityScale(1, true);
    }

    const pos = body.translation();
    const vel = body.linvel();
    if (pos.y < -6) {
      body.setTranslation({ x: pos.x, y: 0.95, z: pos.z }, true);
      body.setLinvel({ x: vel.x, y: 0, z: vel.z }, true);
      return;
    }
    const groundY = pos.y - 0.85;
    const isGrounded = (groundY <= 0.14 || Math.hypot(pos.x,pos.z)>1100 || (Math.abs(pos.x-665)<101 && Math.abs(pos.z+500)<29)) && Math.abs(vel.y) < 1.8;

    const storeSnap = useGameStore.getState();
    const uiBlocked = storeSnap.mapOpen || storeSnap.journalOpen;

    // Handle camera mouse look during active play
    if (phase === 'playing' && !uiBlocked) {
      const { dx, dy } = inputManager.consumeMouseDelta();
      const sens = 0.0028 * settings.cameraSensitivity;
      if (dx !== 0 || dy !== 0) {
        liveWorld.cameraYaw -= dx * sens;
        const yDir = settings.invertY ? -1 : 1;
        const minPitch = cameraMode === 'first-person' ? -0.68 : -0.18;
        const maxPitch = cameraMode === 'first-person' ? 0.85 : 0.78;
        liveWorld.cameraPitch = THREE.MathUtils.clamp(
          liveWorld.cameraPitch + dy * sens * yDir,
          minPitch,
          maxPitch,
        );
      }

      // Keyboard camera-mode toggle (V)
      if (inputManager.consumePress('KeyV')) {
        useGameStore.getState().toggleCameraMode();
      }
    } else {
      inputManager.consumeMouseDelta();
    }

    // Update timers for crisp jump feel
    if (isGrounded) {
      coyoteTimer.current = 0.14;
      if (!wasGrounded.current && vel.y < -2.2) {
        soundEngine.playLand();
      }
    } else {
      coyoteTimer.current = Math.max(0, coyoteTimer.current - dt);
    }
    wasGrounded.current = isGrounded;
    liveWorld.playerGrounded = isGrounded;

    const depth = storeSnap.activeInteriorId ? 0 : immersionAt(pos.x,pos.z);
    const afloat = depth > .35 && pos.y < 1.15;
    let moveSpeed = 0;

    if (phase === 'playing' && !uiBlocked) {
      stepCollisionLab(dt);

      const labAuto = liveWorld.collisionLab.autoMove;
      const kbForward =
        (inputManager.isHeld('KeyW', 'ArrowUp') ? 1 : 0) -
        (inputManager.isHeld('KeyS', 'ArrowDown') ? 1 : 0);
      const kbSide =
        (inputManager.isHeld('KeyD', 'ArrowRight') ? 1 : 0) -
        (inputManager.isHeld('KeyA', 'ArrowLeft') ? 1 : 0);
      const kbSprint = inputManager.isHeld('ShiftLeft', 'ShiftRight');

      // Queue jump press for jump buffering
      if (inputManager.consumePress('Space')) {
        jumpBufferTimer.current = 0.14;
      } else {
        jumpBufferTimer.current = Math.max(0, jumpBufferTimer.current - dt);
      }

      _forward.set(-Math.sin(liveWorld.cameraYaw), 0, -Math.cos(liveWorld.cameraYaw));
      _right.set(Math.cos(liveWorld.cameraYaw), 0, -Math.sin(liveWorld.cameraYaw));

      _move.set(0, 0, 0);
      if (labAuto.active && Math.abs(kbForward) < 0.01 && Math.abs(kbSide) < 0.01) {
        _move.set(labAuto.dirX, 0, labAuto.dirZ);
      } else {
        if (Math.abs(kbForward) > 0.01 || Math.abs(kbSide) > 0.01) {
          // Manual input immediately cancels scripted lab walk
          labAuto.active = false;
        }
        _move.addScaledVector(_forward, kbForward);
        _move.addScaledVector(_right, kbSide);
      }
      const sprinting = labAuto.active ? labAuto.sprint : kbSprint;

      const preIncapacitated =
        liveWorld.playerImpactLeanTimer > 0.015 ||
        liveWorld.playerKnockdownTimer > 0.015 ||
        liveWorld.playerRecoverTimer > 0.015;

      // ---------------- COMBAT INPUTS (Milestone 4) ----------------
      const combatStep = combatSystem.step(dt);
      if (combatStep.reloadCompleted) {
        soundEngine.playReload();
        useGameStore.getState().pushToast(`${WEAPON_SPECS[combatStep.reloadCompleted].shortName} reloaded.`, 'info');
      }
      if (attackAnimTimer.current > 0) attackAnimTimer.current = Math.max(0, attackAnimTimer.current - dt);

      // Weapon switching (1..5 or Q)
      let switchedWeapon = false;
      const numKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
      for (let wi = 0; wi < numKeys.length; wi++) {
        if (inputManager.consumePress(numKeys[wi])) {
          const nextId = WEAPON_ORDER[wi];
          if (combatSystem.switchWeapon(nextId)) {
            setEquippedWeapon(nextId);
            switchedWeapon = true;
            useGameStore.getState().pushToast(`Equipped ${WEAPON_SPECS[nextId].name}`, 'info');
          }
        }
      }
      if (!switchedWeapon && inputManager.consumePress('KeyQ')) {
        const nextId = combatSystem.cycleWeapon(1);
        setEquippedWeapon(nextId);
        useGameStore.getState().pushToast(`Equipped ${WEAPON_SPECS[nextId].name}`, 'info');
      }
      if (combatSystem.equippedId !== equippedWeapon) {
        setEquippedWeapon(combatSystem.equippedId);
      }

      if (!preIncapacitated && !afloat) {
        // Reload (R)
        if (inputManager.consumePress('KeyR')) {
          if (combatSystem.startReload()) {
            soundEngine.playReload();
          }
        }

        // Block (K)
        const isBlocking = inputManager.isHeld('KeyK');
        combatSystem.setBlocking(isBlocking);

        // Dodge (C)
        if (inputManager.consumePress('KeyC')) {
          if (combatSystem.triggerDodge().started) {
            soundEngine.playDodge();
            const hasMove = _move.lengthSq() > 0.001;
            dodgeDirRef.current = hasMove
              ? { x: _move.x / Math.hypot(_move.x, _move.z), z: _move.z / Math.hypot(_move.x, _move.z) }
              : { x: -Math.sin(liveWorld.playerYaw), z: -Math.cos(liveWorld.playerYaw) };
          }
        }

        // Attack (J)
        if (!useGameStore.getState().activeInteriorId && inputManager.consumePress('KeyJ')) {
          const targets = npcSimEngine.records.map((r) => ({
            id: r.def.id,
            x: r.x,
            y: r.y,
            z: r.z,
            visible: r.visible,
            defeated: r.defeated,
          }));
          const outcome = combatSystem.performAttack(pos.x, Math.max(0, pos.y - 0.85), pos.z, liveWorld.playerYaw, targets);
          if (outcome.performed) {
            attackAnimTimer.current = outcome.isFirearm ? 0.2 : 0.34;
            const nowSec = performance.now() * 0.001;
            if (outcome.isFirearm) {
              soundEngine.playGunshot(outcome.weaponId === 'country_pistol');
              liveWorld.cameraShake = Math.min(0.32, liveWorld.cameraShake + 0.1);
              liveWorld.muzzleFlash = {
                active: true,
                x: pos.x - Math.sin(liveWorld.playerYaw) * 0.85,
                y: Math.max(0, pos.y - 0.85) + 1.32,
                z: pos.z - Math.cos(liveWorld.playerYaw) * 0.85,
                expiresAt: nowSec + 0.08,
              };
              if (outcome.rayEnd) {
                liveWorld.tracers.push({
                  x1: liveWorld.muzzleFlash.x,
                  y1: liveWorld.muzzleFlash.y,
                  z1: liveWorld.muzzleFlash.z,
                  x2: outcome.rayEnd.x,
                  y2: outcome.rayEnd.y,
                  z2: outcome.rayEnd.z,
                  color: '#ffe49e',
                  expiresAt: nowSec + 0.1,
                });
              }
              npcSimEngine.triggerDisturbance(pos.x, pos.z, outcome.noiseRadius, 'confrontation', 8.0, nowSec);
              crimeSystem.reportCrime('gunshot', pos.x, pos.z, npcSimEngine.getWitnessCandidates(), { nowSec });
            } else {
              soundEngine.playMeleeSwing();
              if (outcome.hitIds.length > 0) {
                npcSimEngine.triggerDisturbance(pos.x, pos.z, outcome.noiseRadius + 10, 'confrontation', 6.5, nowSec);
                crimeSystem.reportCrime('assault', pos.x, pos.z, npcSimEngine.getWitnessCandidates(), { nowSec });
              }
            }

            for (const hitId of outcome.hitIds) {
              const spec = WEAPON_SPECS[outcome.weaponId];
              const res = npcSimEngine.applyDamageToNpc(hitId, outcome.damageDealt, pos.x, pos.z, spec.knockback);
              if (res.hit) {
                soundEngine.playMeleeHit(outcome.isFirearm || outcome.comboStep === 3);
                liveWorld.cameraShake = Math.min(0.28, liveWorld.cameraShake + 0.08);
                if (res.faction) {
                  crimeSystem.recordNpcAttack(res.faction, pos.x, pos.z, res.defeated);
                }
                if (res.defeated) {
                  const stNow = useGameStore.getState();
                  const mStep = MISSIONS[stNow.activeMissionId]?.steps.find(
                    (s) => s.id === stNow.missionStepId,
                  );
                  if (
                    mStep?.objectiveType === 'defeat' &&
                    (!mStep.targetFaction || mStep.targetFaction === res.faction)
                  ) {
                    stNow.advanceStepProgress(1);
                  }
                  stNow.pushToast('Target neutralized.', 'gold');
                } else if (res.surrendered) {
                  useGameStore.getState().pushToast('Enemy surrendered.', 'info');
                }
              }
            }
          } else if (outcome.reason === 'empty') {
            useGameStore.getState().pushToast('Reloading...', 'info');
          }
        }
      } else {
        combatSystem.setBlocking(false);
        jumpBufferTimer.current = 0;
      }

      // Shared authoritative motion step, pre-contact velocity tracker & solid contact resolver
      const computed = advancePlayerTimersAndVelocity(
        motionTrackerRef.current,
        dt,
        vel.x,
        vel.y,
        vel.z,
        {
          moveDirX: _move.x,
          moveDirZ: _move.z,
          sprinting,
          blocking: combatSystem.blocking,
          dodging: combatSystem.dodging,
          dodgeDirX: dodgeDirRef.current.x,
          dodgeDirZ: dodgeDirRef.current.z,
          isGrounded,
          jumpRequested: !afloat && jumpBufferTimer.current > 0,
          inInterior: Boolean(storeSnap.activeInteriorId),
        },
        coyoteTimer.current > 0,
        !afloat && jumpBufferTimer.current > 0,
      );

      if (depth && !computed.inputLocked) {
        const speed = Math.hypot(computed.vx,computed.vz);
        const ratio = 1 - depth * (1 - Math.min(1,(sprinting ? 2.85 : 1.75)/Math.max(.01,speed)));
        computed.vx *= ratio;
        computed.vz *= ratio;
        computed.targetSpeed *= ratio;
        motionTrackerRef.current.preStepVx = computed.vx;
        motionTrackerRef.current.preStepVz = computed.vz;
      }
      if (computed.shouldJump) {
        jumpBufferTimer.current = 0;
        coyoteTimer.current = 0;
        soundEngine.playJump();
      }

      body.setLinvel({ x: computed.vx, y: computed.vy, z: computed.vz }, true);
      moveSpeed = computed.targetSpeed;

      if (!computed.inputLocked && _move.lengthSq() > 0.001) {
        const desiredYaw = Math.atan2(-_move.x, -_move.z);
        let diff = desiredYaw - liveWorld.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        liveWorld.playerYaw += diff * (1 - Math.exp(-14 * dt));

        if (isGrounded) {
          soundEngine.playFootstep(sprinting);
        }
      }

      // Evaluate ALL solid obstacles (parked 8-class fleet, moving/stopped traffic, police/roadblocks,
      // buildings, street guardrails/carts/poles/prop bikes, furniture, NPCs, lab vehicle)
      const impact = evaluateAndApplyPlayerContacts(
        motionTrackerRef.current,
        pos.x,
        pos.z,
        computed.preContactVx,
        computed.preContactVz,
        Boolean(storeSnap.activeInteriorId),
        (reaction, severity) => {
          if (reaction === 'knockdown') soundEngine.playMeleeHit(true);
          liveWorld.cameraShake = Math.min(0.42, (reaction === 'knockdown' ? 0.16 : 0.07) + severity * 0.22);
          const bruise = reaction === 'knockdown' ? Math.max(2, Math.round(severity * 10)) : 0;
          if (bruise > 0) useGameStore.getState().damagePlayer(bruise);
        },
      );

      if (impact) {
        const fallen = impact.reaction === 'knockdown';
        body.setLinvel({ x: impact.pushVx, y: fallen ? 1.15 : vel.y, z: impact.pushVz }, true);
        if (fallen) liveWorld.playerYaw = Math.atan2(impact.pushVx, impact.pushVz);
      }

      // First-person facing follows camera yaw directly
      if (cameraMode === 'first-person') {
        liveWorld.playerYaw = liveWorld.cameraYaw;
      }

      // Interact scan & key handlers (E = Talk / Enter / Exit Door, F = Mount Bike)
      const activeInteriorId = useGameStore.getState().activeInteriorId;
      lastInteractScan.current += dt;
      if (lastInteractScan.current >= 0.08) {
        lastInteractScan.current = 0;
        let bestTarget: ReturnType<typeof useGameStore.getState>['interactionTarget'] = null;

        if (activeInteriorId) {
          const interior = INTERIORS[activeInteriorId];
          const exitDist = Math.hypot(
            pos.x - interior.exitDoorPos.x,
            pos.z - interior.exitDoorPos.z,
          );
          if (exitDist < 2.9) {
            bestTarget = {
              type: 'exit_door',
              id: interior.id,
              label: `Exit ${interior.name}`,
              keyHint: 'E',
              distance: exitDist,
            };
          }
          if(activeInteriorId==='player_home')bestTarget=homeTarget(pos.x,pos.z)??bestTarget;
          // Allow talking to interior NPCs (Kaleen, Inspector Maurya, Ustad Salim, Chacha Ramu, Maqbool, Steward)
          for (const npc of interior.npcs) {
            if (!npc.dialogueId) continue;
            const d = Math.hypot(pos.x - npc.x, pos.z - npc.z);
            if (d < 3.4 && (!bestTarget || d < bestTarget.distance)) {
              bestTarget = {
                type: 'npc',
                id: npc.id,
                label: `Talk to ${npc.name}`,
                keyHint: 'E',
                distance: d,
              };
            }
          }
        } else {
          // Check enterable building doors first
          const door = findNearestPortal(pos.x, pos.z, 3.6)??nearbyHome(pos.x,pos.z);
          if (door) {
            bestTarget = {
              type: 'door',
              id: door.id,
              label: door.interiorId==="indigo_home"||door.interiorId==="courtyard_home"?"Knock • "+family(door.exitPos.x,door.exitPos.z).surname+" family":door.label,
              keyHint: 'E',
              distance: Math.hypot(pos.x - door.doorPos.x, pos.z - door.doorPos.z),
            };
          }

          // Check nearest drivable vehicle across ALL 8 classes & ALL spawn routes (fleet, traffic, police)
          const vehCand = findNearestDrivableVehicle(pos.x, pos.z);
          if (vehCand && (!bestTarget || vehCand.distance < bestTarget.distance)) {
            bestTarget = {
              type: 'vehicle',
              id: vehCand.id,
              label: vehCand.promptLabel,
              keyHint: 'F',
              distance: vehCand.distance,
              vehicleCategory: vehCand.category,
            };
          }

          const stM = useGameStore.getState();
          const activeStep = MISSIONS[stM.activeMissionId]?.steps.find(
            (s) => s.id === stM.missionStepId,
          );
          // Keep an in-range mission contact selectable even in a crowd.
          const contact=activeStep?.targetNpcId;
          for (const npc of NPC_ROSTER) {
            if (!npc.interactable || !npc.dialogueId) continue;
            const live = liveWorld.npcs[npc.id];
            if(live && (!live.visible || live.hostile))continue;
            const nx = live ? live.x : npc.position.x;
            const nz = live ? live.z : npc.position.z;
            const d = Math.hypot(pos.x - nx, pos.z - nz);
            // Retain the shown contact across one small walking step at the edge of range.
            const range=npc.id===contact && stM.interactionTarget?.id===contact ? 3.75 : 3.3;
            if (d < range && (npc.id===contact || !bestTarget || d < bestTarget.distance - 0.15)) {
              bestTarget = {
                type: 'npc',
                id: npc.id,
                label: npc.talkPrompt ?? `Talk to ${npc.name}`,
                keyHint: 'E',
                distance: d,
              };
              if(npc.id===contact)break;
            }
          }

          // Check active mission collect / investigate spot
          if (
            activeStep &&
            activeStep.markerPos &&
            (activeStep.objectiveType === 'collect' || activeStep.objectiveType === 'investigate')
          ) {
            const d = Math.hypot(pos.x - activeStep.markerPos.x, pos.z - activeStep.markerPos.z);
            const reach = Math.max(3.6, activeStep.triggerRadius ?? 4.0);
            if (d < reach && (!bestTarget || d < bestTarget.distance)) {
              bestTarget = {
                type: 'objective',
                id: activeStep.id,
                label:
                  activeStep.itemLabel ??
                  (activeStep.objectiveType === 'collect'
                    ? `Collect ${activeStep.markerLabel ?? 'Item'}`
                    : `Inspect ${activeStep.markerLabel ?? 'Clue'}`),
                keyHint: 'E',
                distance: d,
              };
            }
          }

          // Check unlocked open-world optional activity spots
          for (const act of OPEN_WORLD_ACTIVITIES) {
            if (!stM.unlockedActivities.includes(act.id)) continue;
            const d = Math.hypot(pos.x - act.pos.x, pos.z - act.pos.z);
            if (d < 3.4 && (!bestTarget || d < bestTarget.distance - 0.1)) {
              bestTarget = {
                type: 'activity',
                id: act.id,
                label:
                  act.cost > 0
                    ? `${act.shortLabel} (₹${act.cost})`
                    : act.rewardMoney > 0
                      ? `${act.shortLabel} (+₹${act.rewardMoney})`
                      : act.shortLabel,
                keyHint: 'E',
                distance: d,
              };
            }
          }
        }

        useGameStore.getState().setInteractionTarget(bestTarget);
      }

      // Passive mission step checks (reach, drive, deliver, escape_police, survive, protect, timed fail)
      {
        const stM = useGameStore.getState();
        const activeStep = MISSIONS[stM.activeMissionId]?.steps.find(
          (s) => s.id === stM.missionStepId,
        );
        if (activeStep && stM.activeMissionId !== 'freeroam') {
          if (typeof activeStep.timeLimitSec === 'number' && activeStep.timeLimitSec > 0) {
            stM.tickMissionTimer(dt);
          }
          if (
            (activeStep.objectiveType === 'survive' || activeStep.objectiveType === 'protect') &&
            typeof activeStep.durationSec === 'number' &&
            activeStep.durationSec > 0
          ) {
            const nearZone =
              !activeStep.markerPos ||
              Math.hypot(pos.x - activeStep.markerPos.x, pos.z - activeStep.markerPos.z) <=
                (activeStep.triggerRadius ?? 18);
            if (nearZone) {
              stM.advanceStepProgress(dt);
            }
          }
          const latest = useGameStore.getState();
          const evalRes = evaluatePassiveStep(activeStep, {
            playerX: pos.x,
            playerZ: pos.z,
            inVehicle: false,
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
      }

      if (inputManager.consumePress('KeyE')) {
        const tgt = useGameStore.getState().interactionTarget;
        if (activeInteriorId==='player_home' && tgt?.id.startsWith('home:')) {
          useStation(tgt.id,pos.x,pos.z);
        } else if (tgt?.type === 'exit_door') {
          useGameStore.getState().exitInterior();
        } else if (tgt?.type === 'door') {
          const portal = INTERIOR_PORTALS.find((p) => p.id === tgt.id)??nearbyHome(pos.x,pos.z);
          if (portal && portal.id===tgt.id) {
            useGameStore
              .getState()
              .enterInterior(portal.interiorId, portal.exitPos, portal.exitYaw);
          }
        } else if (tgt?.type === 'objective') {
          soundEngine.playUiConfirm();
          useGameStore.getState().advanceStepProgress(1);
        } else if (tgt?.type === 'activity') {
          useGameStore.getState().completeActivity(tgt.id as typeof OPEN_WORLD_ACTIVITIES[number]['id']);
        } else if (tgt && tgt.type === 'npc') {
          if (activeInteriorId) {
            const intNpc = INTERIORS[activeInteriorId].npcs.find((n) => n.id === tgt.id);
            if (intNpc?.dialogueId) {
              liveWorld.npcs[intNpc.id] = {
                id: intNpc.id,
                x: intNpc.x,
                y: 0,
                z: intNpc.z,
                yaw: intNpc.rotY,
                moving: false,
                behavior: 'talk',
                zone: 'active',
                visible: true,
                alertTimer: 0,
              };
              useGameStore.getState().openDialogue(intNpc.id, intNpc.dialogueId);
            }
          } else {
            const def = NPC_ROSTER.find((n) => n.id === tgt.id);
            if (def?.dialogueId) {
              useGameStore.getState().openDialogue(def.id, def.dialogueId);
            }
          }
        }
      }

      if (!activeInteriorId && inputManager.consumePress('KeyF')) {
        const cand = findNearestDrivableVehicle(pos.x, pos.z, 0.35);
        if (cand) {
          const claim = claimDrivableVehicle(cand);
          if (claim.status === 'pulling_over') {
            useGameStore.getState().pushToast(claim.message ?? 'Driver pulling over...', 'info');
          } else if (claim.status === 'claimed') {
            useGameStore.getState().setInVehicle(true, claim.vehicleId);
            useGameStore.getState().setInteractionTarget(null);
            if (claim.ejectedDriverId) {
              useGameStore.getState().pushToast(`Claimed ${claim.label ?? 'vehicle'}!`, 'gold');
            }
          }
        }
      }
    } else {
      body.setLinvel({ x: 0, y: vel.y, z: 0 }, true);
      inputManager.clearPressedQueue();
    }

    // Write live coordinates for minimap, NPCs, and save system
    liveWorld.playerPos.x = pos.x;
    liveWorld.playerPos.y = Math.max(0, pos.y - 0.85);
    liveWorld.playerPos.z = pos.z;
    liveWorld.playerSpeed = moveSpeed;

    // Sync visual character mesh rotation
    if (ripple.current) {
      ripple.current.visible = afloat;
      if (afloat) {
        const phase = (simClockRef.current * (moveSpeed > .1 ? 1.4 : .7)) % 1;
        ripple.current.position.y = .033 - pos.y;
        ripple.current.scale.setScalar(.29+.66*phase);
        (ripple.current.material as THREE.MeshBasicMaterial).opacity = .42*(1-phase);
      }
    }
    if (visualRef.current) {
      visualRef.current.rotation.y = liveWorld.playerYaw;
      // Keep the physical capsule on the river bed and immerse the animated rig.
      visualRef.current.position.y = -.8 - depth * (1.22 + .036 * Math.sin(simClockRef.current * 4));
    }

    // Track jump landing & incoming damage hit_react timers
    if (!wasGroundedRef.current && isGrounded) {
      landTimerRef.current = 0.16;
    }
    wasGroundedRef.current = isGrounded;
    if (landTimerRef.current > 0) landTimerRef.current = Math.max(0, landTimerRef.current - dt);
    if (Math.hypot(liveWorld.playerKnockback.x, liveWorld.playerKnockback.z) > 1.2) {
      hitReactTimerRef.current = 0.22;
    }
    if (hitReactTimerRef.current > 0) hitReactTimerRef.current = Math.max(0, hitReactTimerRef.current - dt);

    // Zero-re-render animation state selection (blended smoothly by CharacterMesh via MathUtils.damp)
    const { mode: nextAnim } = resolvePlayerAnimModeAndTilt(
      moveSpeed,
      isGrounded,
      vel.y,
      combatSystem.dodging,
      combatSystem.blocking,
      attackAnimTimer.current,
      hitReactTimerRef.current,
      landTimerRef.current,
      simClockRef.current,
    );
    const pose = phase==='dead'?'knockdown':afloat ? (moveSpeed > .14 ? 'swim' : 'tread') : nextAnim;
    animModeRef.current = pose;
    animStateRef.current.mode = pose;
    animStateRef.current.lod = 'full';
    animStateRef.current.speed = moveSpeed;

    // Update active camera during playing / briefing / dialogue (unless F2 Human Art Tour controls camera)
    if (
      !isHumanArtTourActive() &&
      (phase === 'playing' ||
        phase === 'briefing' ||
        phase === 'dialogue' ||
        phase === 'paused' || phase === 'dead' ||
        phase === 'missionComplete' ||
        phase === 'missionFailed')
    ) {
      if (phase === 'dialogue' && liveWorld.talkingNpcId) {
        // Subtle cinematic over-the-shoulder framing toward talking NPC
        const npc = liveWorld.npcs[liveWorld.talkingNpcId];
        if (npc) {
          const mx = (pos.x + npc.x) * 0.5;
          const mz = (pos.z + npc.z) * 0.5;
          const dx = npc.x - pos.x;
          const dz = npc.z - pos.z;
          const dist = Math.max(0.1, Math.hypot(dx, dz));
          const sideX = -dz / dist;
          const sideZ = dx / dist;
          _camDesired.set(
            mx + sideX * 2.8 - (dx / dist) * 1.4,
            1.75,
            mz + sideZ * 2.8 - (dz / dist) * 1.4,
          );
          _lookAt.set(mx, 1.38, mz);
          camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
          camera.lookAt(_lookAt);
        }
      } else if (cameraMode === 'first-person') {
        const eyeY = pos.y + 0.72 - depth * 1.16;
        const headBob = animModeRef.current === 'run' || animModeRef.current === 'walk'
          ? Math.sin(performance.now() * 0.011) * 0.03
          : 0;
        camera.position.set(pos.x, eyeY + headBob, pos.z);
        _lookAt.set(
          pos.x - Math.sin(liveWorld.cameraYaw) * Math.cos(liveWorld.cameraPitch) * 10,
          eyeY + Math.sin(liveWorld.cameraPitch) * 10,
          pos.z - Math.cos(liveWorld.cameraYaw) * Math.cos(liveWorld.cameraPitch) * 10,
        );
        camera.lookAt(_lookAt);
        const pCam = camera as THREE.PerspectiveCamera;
        const target1PFov = animModeRef.current === 'run' ? 76 : 72;
        if (Math.abs(pCam.fov - target1PFov) > 0.15) {
          pCam.fov = THREE.MathUtils.lerp(pCam.fov, target1PFov, dt * 7.5);
          pCam.updateProjectionMatrix();
        }
      } else {
        // Collision-aware over-the-shoulder chase camera (right shoulder offset)
        const curInteriorId = useGameStore.getState().activeInteriorId;
        const dist = curInteriorId ? 3.8 : 5.3;
        const shoulder = curInteriorId ? 0.38 : 0.58;
        const pivotY = pos.y + 0.78;
        const rightX = Math.cos(liveWorld.cameraYaw);
        const rightZ = -Math.sin(liveWorld.cameraYaw);
        const anchorX = pos.x + rightX * shoulder;
        const anchorZ = pos.z + rightZ * shoulder;
        _camTarget.set(anchorX, pivotY, anchorZ);

        const horiz = dist * Math.cos(liveWorld.cameraPitch);
        let desiredX = anchorX + Math.sin(liveWorld.cameraYaw) * horiz;
        let desiredY = Math.max(1.05, pivotY + Math.sin(liveWorld.cameraPitch) * dist + 0.98);
        let desiredZ = anchorZ + Math.cos(liveWorld.cameraYaw) * horiz;

        if (curInteriorId) {
          const intDef = INTERIORS[curInteriorId];
          desiredX = THREE.MathUtils.clamp(desiredX, -intDef.width * 0.5 + 0.8, intDef.width * 0.5 - 0.8);
          desiredZ = THREE.MathUtils.clamp(desiredZ, -intDef.depth * 0.5 + 0.8, intDef.depth * 0.5 - 0.8);
          desiredY = Math.min(desiredY, intDef.height - 0.55);
          _camDesired.set(desiredX, desiredY, desiredZ);
        } else {
          // Raycast from player spine center so even the shoulder anchor cannot enter a wall
          const clearFrac = cameraObstacleDistance(
            pos.x,
            pivotY,
            pos.z,
            desiredX,
            desiredY,
            desiredZ,
            0.42,
          );
          const safeT = Math.max(0.28, clearFrac * 0.96);
          _camDesired.set(
            THREE.MathUtils.lerp(pos.x, desiredX, safeT),
            THREE.MathUtils.lerp(pivotY, desiredY, safeT),
            THREE.MathUtils.lerp(pos.z, desiredZ, safeT),
          );
        }

        if (camera.position.distanceToSquared(_camDesired) > 144) camera.position.copy(_camDesired);
        else camera.position.lerp(_camDesired, 1 - Math.exp(-10.5 * dt));
        camera.lookAt(
          pos.x + rightX * (shoulder * 0.45),
          pivotY + 0.22,
          pos.z + rightZ * (shoulder * 0.45),
        );

        const pCam = camera as THREE.PerspectiveCamera;
        const targetFov = animModeRef.current === 'run' ? 64.5 : 60;
        if (Math.abs(pCam.fov - targetFov) > 0.15) {
          pCam.fov = THREE.MathUtils.lerp(pCam.fov, targetFov, dt * 7);
          pCam.updateProjectionMatrix();
        }
      }
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      position={[
        INITIAL_PLAYER_SPAWN.pos.x,
        INITIAL_PLAYER_SPAWN.pos.y + 0.92,
        INITIAL_PLAYER_SPAWN.pos.z,
      ]}
      colliders={false}
      collisionGroups={GROUPS_PLAYER}
      ccd
      enabledRotations={[false, false, false]}
      mass={72}
      linearDamping={0.4}
      friction={0.1}
      onCollisionEnter={(payload) => {
        // Ignore ground contact; log real Rapier contact events on obstacles, vehicles & NPCs
        const other = payload.other.rigidBody;
        if (other && !other.isValid()) return;
        const otherPos = other?.translation();
        if (otherPos && otherPos.y < -0.25) return;
        liveWorld.contactStats.rapierEventsReceived += 1;
        liveWorld.collisionDiag.rapierEventCount += 1;
      }}
    >
      <mesh ref={ripple} visible={false} rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[.94,1,36]}/>
        <meshBasicMaterial color="#d4f7ed" transparent depthWrite={false}/>
      </mesh>
      <CapsuleCollider args={[0.45, 0.35]} position={[0, 0, 0]} />
      <group
        ref={visualRef}
        position={[0, -0.8, 0]}
        visible={!inVehicle && cameraMode !== 'first-person'}
      >
        <CharacterMesh
          playerCharacter
          shirtColor={profile.shirtColor}
          pantsColor={profile.pantsColor}
          skinColor={profile.skinColor}
          hairColor={profile.hairColor}
          accentColor={profile.accentColor}
          outfitStyle={profile.outfitStyle}
          appearance={profile.appearance}
          weaponId={equippedWeapon}
          mode="idle"
          animStateRef={animStateRef}
          shadowsEnabled={shadowsEnabled}
        />
      </group>
    </RigidBody>
  );
}
