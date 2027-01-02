import {soundEngine} from '../../systems/audio';
import {obscured} from '../../world/occlusion';
import {CharacterMesh} from './CharacterMesh';
import { memo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { VehicleMesh, type VehicleRigHandle } from './VehicleMesh';
import { GROUPS_VEHICLE, getVehicleCompoundColliders } from '../../engine/physicsGroups';
import { ROAD_JUNCTIONS } from '../../world/roadNetwork';
import {
  TRAFFIC_POOL_SIZE,
  getTrafficSignalPhase,
  trafficEngine,
} from '../../systems/trafficAi';
import type { VehicleDriverDescriptor } from '../../systems/vehicleOccupancy';
import { liveWorld } from '../../systems/liveWorld';
import { useGameStore } from '../../store/useGameStore';
import type { TimeOfDay, VehicleCategory } from '../../types/game';

const _upAxis = new THREE.Vector3(0, 1, 0);
const _kinQuat = new THREE.Quaternion();

interface PoolVisualMeta {
  active: boolean;
  category: VehicleCategory;
  color: string;
  variant: 'standard' | 'police' | 'cargo' | 'taxi';
  driver: VehicleDriverDescriptor | null;
  farLod: boolean;
  riderPose?:'knockdown'|'recover'|'mount';
}

// Three traverses invisible children during matrix propagation. Skip only
// the visual subtree, never Rapier, and refresh every part on re-entry.
function trafficMatrixUpdate(this:THREE.Group,force?:boolean){
  if(!this.visible){
    this.matrixWorldNeedsUpdate=true;
    return;
  }
  THREE.Group.prototype.updateMatrixWorld.call(this,force);
}

const TrafficSlot=memo(function TrafficSlot({idx,meta,rbRefs,slotRefs,rigRefs}:{
  idx:number;meta:PoolVisualMeta;
  rbRefs:{current:(RapierRigidBody|null)[]};
  slotRefs:{current:(THREE.Group|null)[]};
  rigRefs:{current:(VehicleRigHandle|null)[]};
 }){
  const frame=useRef<THREE.Group>(null);
  useFrame((_,delta)=>{
    if(!frame.current)return;
    const current=frame.current.rotation.z;
    if(!meta.riderPose&&current===0)return;
    const roll=THREE.MathUtils.damp(current,meta.riderPose==='knockdown'?-1.16:0,8,Math.min(.05,delta));
    frame.current.rotation.z=Math.abs(roll)<.001?0:roll;
    frame.current.position.y=-.15*roll;
  });
  return (
        <RigidBody
          key={`traffic_slot_${idx}`}
          ref={(el) => {
            rbRefs.current[idx] = el;
          }}
          type="kinematicPosition"
          colliders={false}
          collisionGroups={GROUPS_VEHICLE}
          position={[0, -80, 0]}
        >
          {getVehicleCompoundColliders(meta.category).map((col, cIdx) => (
            <CuboidCollider
              key={`tc_${idx}_${cIdx}`}
              args={col.halfExtents}
              position={col.offset}
            />
          ))}
          <group
            ref={(el) => {
              slotRefs.current[idx] = el;
              if(el)el.updateMatrixWorld=trafficMatrixUpdate;
            }}
            visible={meta.active}
          >
            {meta.active&&meta.driver&&meta.riderPose&&<group position={[1.06,0,0]}>
              <CharacterMesh {...meta.driver} mode={meta.riderPose} shadowsEnabled={false}/>
            </group>}
            <group ref={frame}>
            {meta.active && <VehicleMesh
              ref={(el) => {
                rigRefs.current[idx] = el;
              }}
              category={meta.category}
              color={meta.color}
              variant={meta.variant}
              shadowsEnabled={false}
              lodTier={meta.farLod ? 'low' : 'high'}
              showDriver={!meta.riderPose}
              driver={meta.driver}
              driverLod={meta.farLod ? 'driver_low' : 'mid'}
            />}
            </group>
          </group>
        </RigidBody>
  );
});
const trafficView=new THREE.Frustum(), cameraClip=new THREE.Matrix4();
const vehicleBox=new THREE.Box3();
const SIGNAL_JUNCTIONS = ROAD_JUNCTIONS.filter((j) => j.hasSignal);

const poleMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', metalness: 0.7, roughness: 0.45 });
const headMat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.6 });
const redOnMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ff2b2b', emissiveIntensity: 2.8 });
const yellowOnMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#ffbe33', emissiveIntensity: 2.4 });
const greenOnMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22e564', emissiveIntensity: 2.6 });
const lampOffMat = new THREE.MeshStandardMaterial({ color: '#2c2f33', roughness: 0.8 });

const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 5.2, 6);
const headGeo = new THREE.BoxGeometry(0.46, 1.25, 0.36);
const bulbGeo = new THREE.SphereGeometry(0.12, 8, 8);

/**
 * Pooled moving traffic renderer + visual junction signal lights.
 * Every active moving vehicle mounts its allocated driver inside VehicleMesh
 * (using lightweight driver_low LOD silhouette beyond 36m for Intel iGPU efficiency).
 */
export function TrafficSystem({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const phase = useGameStore((s) => s.phase);
  const lightsOn = timeOfDay === 'dusk' || timeOfDay === 'night';

  const rbRefs = useRef<Array<RapierRigidBody | null>>(new Array(TRAFFIC_POOL_SIZE).fill(null));
  const slotRefs = useRef<Array<THREE.Group | null>>(new Array(TRAFFIC_POOL_SIZE).fill(null));
  const rigRefs = useRef<Array<VehicleRigHandle | null>>(new Array(TRAFFIC_POOL_SIZE).fill(null));
  const prevYawsRef = useRef<Float32Array>(new Float32Array(TRAFFIC_POOL_SIZE));
  const ewBulbRefs = useRef<Array<THREE.Mesh | null>>([]);
  const nsBulbRefs = useRef<Array<THREE.Mesh | null>>([]);
  const ewYellowRefs = useRef<Array<THREE.Mesh | null>>([]);
  const nsYellowRefs = useRef<Array<THREE.Mesh | null>>([]);
  const ewGreenRefs = useRef<Array<THREE.Mesh | null>>([]);
  const nsGreenRefs = useRef<Array<THREE.Mesh | null>>([]);

  const [metas, setMetas] = useState<PoolVisualMeta[]>(() =>
    trafficEngine.pool.map((a) => ({
      active: false,
      category: a.category,
      color: a.color,
      variant: a.variant,
      driver: a.driver,
      farLod: false,
    })),
  );
  const currentSlots = useRef(metas);
  const sounded=useRef(new Uint8Array(TRAFFIC_POOL_SIZE));


  useFrame(({ clock,camera,scene }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (phase === 'playing' || phase === 'dialogue' || phase === 'briefing') {
      trafficEngine.step(dt, liveWorld.playerPos.x, liveWorld.playerPos.z);
    }

    const px = liveWorld.playerPos.x;
    const pz = liveWorld.playerPos.z;
    const t = clock.getElapsedTime();
    let changes:PoolVisualMeta[]|undefined;
    let activeColliders = 0;
    camera.updateMatrixWorld();
    trafficView.setFromProjectionMatrix(cameraClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));

    for (let i = 0; i < TRAFFIC_POOL_SIZE; i++) {
      const a = trafficEngine.pool[i];
      const grp = slotRefs.current[i];
      const rb = rbRefs.current[i];
      const dist = a.active ? Math.hypot(a.x - px, a.z - pz) : Infinity;
      if(!a.active||a.stuckTimer<1)sounded.current[i]=0;
      if(phase==='playing'&&dist>1&&dist<24&&a.stoppedReason==='obstacle'&&a.stuckTimer>2.4&&!sounded.current[i]){
        sounded.current[i]=1;
        const pan=((a.x-px)*camera.matrixWorld.elements[0]+(a.z-pz)*camera.matrixWorld.elements[2])/dist;
        soundEngine.playHorn(a.category,dist,pan);
      }
      const old=currentSlots.current[i];
      const riderPose=!a.riderFall?undefined:a.riderFall>1.38?'knockdown':a.riderFall>.63?'recover':'mount';
      const active=a.active&&dist<88;
      const farLod=active&&dist>(old.farLod?38:41);

      if (rb?.isValid()) {
        if(rb.isEnabled()!==active){
          if(active) rb.setTranslation({x:a.x,y:0,z:a.z},true);
          rb.setEnabled(active);
        }
        if (active) {
          rb.userData = a.id;
          rb.setNextKinematicTranslation({ x: a.x, y: 0, z: a.z });
          _kinQuat.setFromAxisAngle(_upAxis, a.yaw);
          rb.setNextKinematicRotation(_kinQuat);
          activeColliders++;

        }
      }

      if (grp) {
        const inRange = a.active && dist < 88;
        // Keep simulation and contacts live behind buildings. Include the
        // entire vehicle, its rider and the interpolated physics position.
        const pad=a.category==='truck'?7:4.5;
        vehicleBox.min.set(a.x-pad,-.6,a.z-pad);
        vehicleBox.max.set(a.x+pad,4.8,a.z+pad);
        grp.visible = inRange && (!!scene.userData.hasRiverReflection ||
          (trafficView.intersectsBox(vehicleBox) && !obscured(camera.position,vehicleBox)));
        if (inRange) {
          let dyaw = a.yaw - prevYawsRef.current[i];
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          prevYawsRef.current[i] = a.yaw;
          const steerEst = THREE.MathUtils.clamp(dyaw / Math.max(0.01, dt) * 0.25, -0.35, 0.35);

          const rig = rigRefs.current[i];
          if (rig && grp.visible) {
            rig.setState(
              a.speed,
              a.wheelSpin,
              steerEst,
              a.stoppedReason !== 'none' || a.speed < 0.8 || a.pullOverTimer > 0,
              lightsOn,
              t,
            );
          }
        }
      }
      if(old.active!==active||active&&(old.riderPose!==riderPose||old.category!==a.category||old.variant!==a.variant||
        old.driver?.id!==a.driver?.id||old.color!==a.color||old.farLod!==farLod)){
        changes??=currentSlots.current.slice();
        changes[i]={active,category:a.category,color:a.color,variant:a.variant,driver:a.driver,farLod,riderPose};
      }
    }
    liveWorld.contactStats.trafficCollidersActive=activeColliders;
    if(changes){
      currentSlots.current=changes;
      setMetas(changes);
    }

    // Update intersection traffic light bulbs directly from deterministic signal phase
    const sp = getTrafficSignalPhase(trafficEngine.simTime);
    const ewRed = sp === 'ns_green' || sp === 'ns_yellow' ? redOnMat : lampOffMat;
    const ewYel = sp === 'ew_yellow' ? yellowOnMat : lampOffMat;
    const ewGrn = sp === 'ew_green' ? greenOnMat : lampOffMat;
    const nsRed = sp === 'ew_green' || sp === 'ew_yellow' ? redOnMat : lampOffMat;
    const nsYel = sp === 'ns_yellow' ? yellowOnMat : lampOffMat;
    const nsGrn = sp === 'ns_green' ? greenOnMat : lampOffMat;

    for (let i = 0; i < SIGNAL_JUNCTIONS.length; i++) {
      if (ewBulbRefs.current[i]) ewBulbRefs.current[i]!.material = ewRed;
      if (ewYellowRefs.current[i]) ewYellowRefs.current[i]!.material = ewYel;
      if (ewGreenRefs.current[i]) ewGreenRefs.current[i]!.material = ewGrn;
      if (nsBulbRefs.current[i]) nsBulbRefs.current[i]!.material = nsRed;
      if (nsYellowRefs.current[i]) nsYellowRefs.current[i]!.material = nsYel;
      if (nsGreenRefs.current[i]) nsGreenRefs.current[i]!.material = nsGrn;
    }
  });

  return (
    <group name="traffic_simulation_system">
      {metas.map((meta, idx) => (
        <TrafficSlot key={idx} idx={idx} meta={meta} rbRefs={rbRefs} slotRefs={slotRefs} rigRefs={rigRefs}/>
      ))}

      {SIGNAL_JUNCTIONS.map((j, idx) => (
        <group key={j.id} position={[j.x + 8.5, 0, j.z + 8.5]}>
          <mesh geometry={poleGeo} material={poleMat} position={[0, 2.6, 0]} />
          <mesh geometry={headGeo} material={headMat} position={[0, 5.1, 0]} />
          <mesh
            ref={(el) => {
              ewBulbRefs.current[idx] = el;
            }}
            geometry={bulbGeo}
            material={redOnMat}
            position={[0.25, 5.45, 0]}
          />
          <mesh
            ref={(el) => {
              ewYellowRefs.current[idx] = el;
            }}
            geometry={bulbGeo}
            material={lampOffMat}
            position={[0.25, 5.1, 0]}
          />
          <mesh
            ref={(el) => {
              ewGreenRefs.current[idx] = el;
            }}
            geometry={bulbGeo}
            material={lampOffMat}
            position={[0.25, 4.75, 0]}
          />
          <mesh
            ref={(el) => {
              nsBulbRefs.current[idx] = el;
            }}
            geometry={bulbGeo}
            material={lampOffMat}
            position={[0, 5.45, 0.2]}
          />
          <mesh
            ref={(el) => {
              nsYellowRefs.current[idx] = el;
            }}
            geometry={bulbGeo}
            material={lampOffMat}
            position={[0, 5.1, 0.2]}
          />
          <mesh
            ref={(el) => {
              nsGreenRefs.current[idx] = el;
            }}
            geometry={bulbGeo}
            material={greenOnMat}
            position={[0, 4.75, 0.2]}
          />
        </group>
      ))}
    </group>
  );
}
