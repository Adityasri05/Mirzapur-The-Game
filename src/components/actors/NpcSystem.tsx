import {obscured,mayCastShadow} from '../../world/occlusion';
import { memo,useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { OPEN_WORLD_NPCS } from '../../data/npcPopulation';
import { useGameStore } from '../../store/useGameStore';
import { GROUPS_NPC } from '../../engine/physicsGroups';
import { isPointInsideBuilding } from '../../data/worldLayout';
import { liveWorld } from '../../systems/liveWorld';
import { npcSimEngine, type EnemyStrikeEvent } from '../../systems/npcAi';
import { stepVehicleNpcContacts } from '../../systems/characterPhysicsStep';
import { crimeSystem } from '../../systems/crimeSystem';
import { policePursuitEngine } from '../../systems/policePursuit';
import { combatSystem } from '../../systems/combatSystem';
import { soundEngine } from '../../systems/audio';
import {
  CharacterMesh,
  type CharacterAnimLod,
  type CharacterAnimMode,
  type CharacterAnimState,
} from './CharacterMesh';

function mapBehaviorToAnim(
  behavior: string,
  moving: boolean,
  hitStunTimer: number,
  knockdownTimer: number,
  recoverTimer: number,
  sitTransitionTimer: number,
  seatAnchorId: string | null,
): CharacterAnimMode {
  if (knockdownTimer > 0.02) return 'knockdown';
  if (recoverTimer > 0.02) return 'recover';
  if (hitStunTimer > 0.02) return 'hit_react';
  if (behavior === 'surrender') return 'surrender';
  if (behavior === 'cover') return 'cover';
  if (behavior === 'combat' || behavior === 'arrest') return 'combat';
  if (behavior === 'search') return 'search';
  if (behavior === 'flee') return 'flee';
  if (behavior === 'alert') return moving ? 'walk' : 'alert';
  if (moving || behavior === 'walk' || behavior === 'patrol') return moving ? 'walk' : 'idle';
  if (behavior === 'sit' && seatAnchorId) return sitTransitionTimer > 0 ? 'sit_down' : 'sit';
  if (behavior === 'work') return 'work';
  if (behavior === 'talk') return 'talk';
  return sitTransitionTimer > 0 ? 'stand_up' : 'idle';
}

const EJECTED_DRIVER_SLOTS = 8;

const hpBgMat = new THREE.MeshBasicMaterial({ color: '#141210', depthTest: false });
const hpRedMat = new THREE.MeshBasicMaterial({ color: '#ef4444', depthTest: false });
const hpGoldMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', depthTest: false });
const hpBgGeo = new THREE.PlaneGeometry(0.68, 0.085);
const hpFillGeo = new THREE.PlaneGeometry(0.62, 0.05);

// Keep existing Rapier bodies and rig refs stable when another pedestrian
// changes zone, enters a vehicle, or switches weapons.
const Pedestrian=memo(function Pedestrian({npc,idx,isActive,shadowsEnabled,weapon,detail,animRef,rbRefs,groupRefs,hpGroupRefs,hpFillRefs}:{
  npc:typeof OPEN_WORLD_NPCS[number];idx:number;isActive:boolean;shadowsEnabled:boolean;
  detail:CharacterAnimLod;
  weapon:import('../../types/game').WeaponId|undefined;
  animRef:{current:CharacterAnimState};
  rbRefs:{current:Record<string,RapierRigidBody|null>};
  groupRefs:{current:Record<string,THREE.Group|null>};
  hpGroupRefs:{current:Record<string,THREE.Group|null>};
  hpFillRefs:{current:Record<string,THREE.Mesh|null>};
}){
  return (
    <RigidBody
      key={npc.id}
      ref={(el) => {
        rbRefs.current[npc.id] = el;
      }}
      type="kinematicPosition"
      colliders={false}
      collisionGroups={GROUPS_NPC}
      position={[0, -80, 0]}
    >
      <CapsuleCollider args={[0.42, 0.34]} position={[0, 0.85, 0]} />
      <group
        ref={(el) => {
          groupRefs.current[npc.id] = el;
        }}
        rotation={[0, npc.rotationY, 0]}
        visible={false}
      >
        <CharacterMesh
          shirtColor={npc.shirtColor}
          pantsColor={npc.pantsColor}
          skinColor={npc.skinColor}
          hairColor={npc.hairColor}
          accentColor={npc.accentColor}
          outfitStyle={npc.outfitStyle}
          appearance={npc.appearance}
          weaponId={weapon}
          mode="idle"
          lodTier={detail}
          shadowsEnabled={shadowsEnabled && isActive}
          showContactShadow={isActive}
          animate
          animStateRef={animRef}
          phaseOffset={idx * 1.15}
        />
        <group
          ref={(el) => {
            hpGroupRefs.current[npc.id] = el;
          }}
          position={[0, 2.08, 0]}
          visible={false}
        >
          <mesh geometry={hpBgGeo} material={hpBgMat} renderOrder={10} />
          <mesh
            ref={(el) => {
              hpFillRefs.current[npc.id] = el;
            }}
            geometry={hpFillGeo}
            material={hpRedMat}
            position={[0, 0, 0.01]}
            renderOrder={11}
          />
        </group>
      </group>
    </RigidBody>
  );
});

/**
 * Centralized, distance-culled NPC, Gang Warfare & Police AI Simulation System (Milestone 3A + 4).
 */
export function NpcSystem({ shadowsEnabled }: { shadowsEnabled: boolean }) {
  const rbRefs = useRef<Record<string, RapierRigidBody | null>>({});
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const hpGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const hpFillRefs = useRef<Record<string, THREE.Mesh | null>>({});
  const ejectedGroupRefs = useRef<Array<THREE.Group | null>>(new Array(EJECTED_DRIVER_SLOTS).fill(null));
  const ejectedAnimRefs = useRef<Array<{ current: CharacterAnimState }>>(
    Array.from({ length: EJECTED_DRIVER_SLOTS }, () => ({ current: { mode: 'flee', lod: 'mid', speed: 4.5 } })),
  );
  const animStateRefs = useRef<Record<string, { current: CharacterAnimState }>>({});
  if (Object.keys(animStateRefs.current).length === 0) {
    for (let i = 0; i < OPEN_WORLD_NPCS.length; i++) {
      animStateRefs.current[OPEN_WORLD_NPCS[i].id] = { current: { mode: 'idle', lod: 'static' } };
    }
  }
  const view=useRef(new THREE.Frustum());
  const projection=useRef(new THREE.Matrix4());
  const bodyBox=useRef(new THREE.Box3());
  const visibleRef = useRef<Record<string, boolean>>({});
  const geometryLod=useRef<Record<string,CharacterAnimLod>>({});
  const zoneStateRef = useRef<Record<string, boolean>>({});
  const weaponStateRef = useRef<Record<string, string>>({});
  const ejectedSigRef = useRef('');

  const [, setRenderTick] = useState(0);

  useFrame(({ camera,scene }, rawDelta) => {
    camera.updateMatrixWorld();
    view.current.setFromProjectionMatrix(projection.current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const dt = Math.min(rawDelta, 0.05);
    const st = useGameStore.getState();
    const gameHour = st.gameClock.hour;
    const wantedLevel = crimeSystem.wantedLevel;
    const px = liveWorld.playerPos.x;
    const pz = liveWorld.playerPos.z;
    const talkingId = liveWorld.talkingNpcId;
    const nowSec = performance.now() * 0.001;

    const handleEnemyStrike = (ev: EnemyStrikeEvent) => {
      if (st.phase !== 'playing') return;
      if (ev.isRanged) {
        soundEngine.playGunshot(false);
        liveWorld.tracers.push({
          x1: ev.fromX,
          y1: 1.32,
          z1: ev.fromZ,
          x2: px,
          y2: 1.15,
          z2: pz,
          color: '#ffd37d',
          expiresAt: nowSec + 0.12,
        });
      } else {
        soundEngine.playMeleeSwing();
      }
      const res = combatSystem.applyEnemyAttackToPlayer(ev.damage, ev.fromX, ev.fromZ, px, pz);
      if (res.evaded) {
        st.pushToast('Dodged!', 'info');
        return;
      }
      if (res.blocked) {
        soundEngine.playBlock();
      } else {
        soundEngine.playMeleeHit(ev.isRanged);
        liveWorld.cameraShake = Math.min(0.38, liveWorld.cameraShake + 0.16);
      }
      liveWorld.playerKnockback.x += res.knockbackX;
      liveWorld.playerKnockback.z += res.knockbackZ;
      st.damagePlayer(res.damageApplied);
    };

    if (st.phase !== 'paused') {
      // Single centralized AI tick across the resident roster
      npcSimEngine.step(
        dt,
        gameHour,
        wantedLevel,
        px,
        pz,
        talkingId,
        nowSec,
        handleEnemyStrike,
      );

      // Update advanced police pursuit jeeps + roadblocks + crime/arrest/escape loop
      policePursuitEngine.step(
        dt,
        crimeSystem.wantedLevel,
        crimeSystem.phase,
        px,
        pz,
        crimeSystem.lastKnownPos,
      );

      // Moving traffic / police / lab vehicle vs active NPC proportional contacts
      stepVehicleNpcContacts(nowSec);

      const observers = [
        ...npcSimEngine.getPoliceObservers(),
        ...policePursuitEngine.getPoliceVehicleObservers(),
      ];
      const playerSpeed = st.inVehicle ? Math.abs(liveWorld.bikeSpeed) : liveWorld.playerSpeed;
      const { arrested, escaped } = crimeSystem.step(dt, px, pz, playerSpeed, st.inVehicle, observers);

      if (arrested) {
        const fine = Math.min(st.money, 150 + Math.max(1, st.wantedLevel) * 100);
        useGameStore.getState().handlePlayerArrest(fine);
      } else if (escaped) {
        st.pushToast('Police lost your trail — wanted level cleared.', 'success');
      }

      // Sync Zustand wanted level cleanly when it shifts dynamically
      if (st.wantedLevel !== crimeSystem.wantedLevel) {
        useGameStore.setState({ wantedLevel: crimeSystem.wantedLevel });
      }
    }

    let needsReactSync = false;
    let activeColliders = 0;

    for (let i = 0; i < npcSimEngine.records.length; i++) {
      const rec = npcSimEngine.records[i];
      if (visibleRef.current[rec.def.id] !== rec.visible) {
        visibleRef.current[rec.def.id] = rec.visible;
        needsReactSync = true;
      }
      // No mounted refs or animation bindings to refresh for an offscreen resident.
      if (!rec.visible && !rbRefs.current[rec.def.id]) continue;
      const isShown = rec.visible && !rec.defeated;
      const colliderActive = isShown && rec.distSqToPlayer < 55 * 55 && rec.knockdownTimer <= 0.05;

      const rb = rbRefs.current[rec.def.id];
      if (rb?.isValid()) {
        // The visible rig is parented to this body, even during falls and distant LOD.
        // Disable only the capsule so visual motion keeps following the simulation.
        const capsule = rb.numColliders() ? rb.collider(0) : undefined;
        if (capsule && capsule.isEnabled() !== colliderActive) capsule.setEnabled(colliderActive);
        if (isShown) {
          if (rb.userData !== rec) {
            rb.setTranslation({x:rec.x,y:rec.y,z:rec.z},true);
            rb.userData = rec;
          }
          rb.setNextKinematicTranslation({x:rec.x,y:rec.y,z:rec.z});
          if (colliderActive) activeColliders++;
        }
      }

      const grp = groupRefs.current[rec.def.id];
      if (grp) {
        bodyBox.current.min.set(rec.x-1.6,rec.y-.4,rec.z-1.6);
        bodyBox.current.max.set(rec.x+1.6,rec.y+2.8,rec.z+1.6);
        const shadow=shadowsEnabled&&zoneStateRef.current[rec.def.id]&&mayCastShadow(bodyBox.current);
        grp.visible = rec.visible && (scene.userData.hasRiverReflection||shadow||
          (view.current.intersectsBox(bodyBox.current)&&!obscured(camera.position,bodyBox.current)));
        if (rec.visible) {
          grp.rotation.y = rec.yaw;
          grp.position.set(0, 0, 0);
        }
      }

      // Floating mini health bar ONLY for damaged/hostile NPCs within 24m
      const hpGrp = hpGroupRefs.current[rec.def.id];
      if (hpGrp) {
        const showHp =
          rec.visible &&
          !rec.defeated &&
          rec.distSqToPlayer < 24 * 24 &&
          (rec.hostile || rec.health < rec.maxHealth || (rec.faction === 'police' && wantedLevel > 0));
        hpGrp.visible = showHp;
        if (showHp) {
          hpGrp.quaternion.copy(camera.quaternion);
          const fill = hpFillRefs.current[rec.def.id];
          if (fill) {
            const pct = Math.max(0.02, rec.health / Math.max(1, rec.maxHealth));
            fill.scale.x = pct;
            fill.position.x = -(0.62 * (1 - pct)) * 0.5;
            fill.material = rec.surrendered ? hpGoldMat : hpRedMat;
          }
        }
      }

      const nextAnim = rec.swing>0 && !rec.hitStunTimer && !rec.knockdownTimer && !rec.recoverTimer ? 'attack' : mapBehaviorToAnim(
        rec.behavior,
        rec.moving,
        rec.hitStunTimer,
        rec.knockdownTimer,
        rec.recoverTimer,
        rec.sitTransitionTimer,
        rec.seatAnchorId,
      );
      // Hysteresis keeps the shared procedural bodies from rebinding on every step.
      const was=geometryLod.current[rec.def.id];
      const nextLod: CharacterAnimLod =
        !rec.visible || rec.distSqToPlayer > (was==='static'?55:59)**2
          ? 'static'
          : rec.distSqToPlayer > (was==='full'?26:24)**2
            ? 'mid'
            : 'full';
      if(was!==nextLod){
        geometryLod.current[rec.def.id]=nextLod;
        if(rec.visible && rec.def.appearance?.gender==='female')needsReactSync=true;
      }
      const stRef = animStateRefs.current[rec.def.id];
      if (stRef) {
        stRef.current.mode = nextAnim;
        stRef.current.lod = nextLod;
        stRef.current.seatHeight = rec.seatHeight ?? 0.44;
        stRef.current.speed = rec.moving ? (rec.behavior === 'flee' ? 3.25 : rec.behavior==='combat' ? 3.2 : rec.def.walkSpeed ?? 1.45) : 0;
      }

      const isActiveZone = rec.zone === 'active';
      if (zoneStateRef.current[rec.def.id] !== isActiveZone) {
        zoneStateRef.current[rec.def.id] = isActiveZone;
        needsReactSync = true;
      }

      const nextWeapon = rec.retaliation ? 'fists' : rec.hostile || rec.faction === 'police' ? rec.weaponId : 'fists';
      if (weaponStateRef.current[rec.def.id] !== nextWeapon) {
        weaponStateRef.current[rec.def.id] = nextWeapon;
        needsReactSync = true;
      }
    }

    liveWorld.contactStats.npcCollidersActive = activeColliders;

    // Step and update roadside ejected drivers from vehicle hijackings (max 8 slots)
    let ejSig = '';
    if (st.phase !== 'paused') {
      for (let i = liveWorld.ejectedDrivers.length - 1; i >= 0; i--) {
        const ej = liveWorld.ejectedDrivers[i];
        ej.age += dt;
        if (ej.age >= ej.duration) {
          liveWorld.ejectedDrivers.splice(i, 1);
          continue;
        }
        const nx = ej.x + ej.vx * dt;
        const nz = ej.z + ej.vz * dt;
        if (!isPointInsideBuilding(nx, nz, 0.45)) {
          ej.x = nx;
          ej.z = nz;
        } else {
          ej.vx = -ej.vx;
          ej.vz = -ej.vz;
          ej.yaw = Math.atan2(-ej.vx, -ej.vz);
        }
      }
    }
    for (let i = 0; i < EJECTED_DRIVER_SLOTS; i++) {
      const ej = liveWorld.ejectedDrivers[i];
      const grp = ejectedGroupRefs.current[i];
      if (grp) {
        grp.visible = Boolean(ej);
        if (ej) {
          grp.position.set(ej.x, 0, ej.z);
          grp.rotation.y = ej.yaw;
          ejectedAnimRefs.current[i].current.mode = ej.age < 0.45 ? 'hit_react' : 'flee';
          ejectedAnimRefs.current[i].current.speed = 4.6;
        }
      }
      ejSig += ej ? `${ej.id},` : '_';
    }
    if (ejSig !== ejectedSigRef.current) {
      ejectedSigRef.current = ejSig;
      needsReactSync = true;
    }

    if (needsReactSync) {
      setRenderTick((v) => v + 1);
    }
  });

  return (
    <group name="open_world_npc_system">
      {OPEN_WORLD_NPCS.map((npc, idx) => {
        const rec = npcSimEngine.byId.get(npc.id);
        if (!visibleRef.current[npc.id]) return null;
        const animRef = animStateRefs.current[npc.id];
        const isActive = zoneStateRef.current[npc.id] ?? false;
        const weapon = rec?.hostile || rec?.faction === 'police' ? rec?.weaponId : 'fists';
        return <Pedestrian key={npc.id} npc={npc} idx={idx} isActive={isActive} shadowsEnabled={shadowsEnabled}
          detail={geometryLod.current[npc.id]??'mid'} weapon={weapon} animRef={animRef} rbRefs={rbRefs} groupRefs={groupRefs}
          hpGroupRefs={hpGroupRefs} hpFillRefs={hpFillRefs}/>;
      })}

      {/* Roadside fleeing drivers cleanly released when hijacking occupied vehicles */}
      {Array.from({ length: EJECTED_DRIVER_SLOTS }).map((_, idx) => {
        const ej = liveWorld.ejectedDrivers[idx];
        return (
          <group
            key={`ejected_driver_slot_${idx}`}
            ref={(el) => {
              ejectedGroupRefs.current[idx] = el;
            }}
            visible={Boolean(ej)}
            position={ej ? [ej.x, 0, ej.z] : [0, -80, 0]}
          >
            {ej && (
              <CharacterMesh
                shirtColor={ej.shirtColor}
                pantsColor={ej.pantsColor}
                skinColor={ej.skinColor}
                hairColor={ej.hairColor}
                accentColor={ej.accentColor}
                outfitStyle={ej.outfitStyle}
                appearance={ej.appearance}
                mode="flee"
                shadowsEnabled={false}
                showContactShadow
                animate
                animStateRef={ejectedAnimRefs.current[idx]}
              />
            )}
          </group>
        );
      })}
    </group>
  );
}
