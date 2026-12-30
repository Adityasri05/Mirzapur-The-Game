import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { VehicleMesh, type VehicleRigHandle } from './VehicleMesh';
import { GROUPS_VEHICLE, GROUPS_WORLD, getVehicleCompoundColliders } from '../../engine/physicsGroups';
import { MAX_PURSUIT_VEHICLES, MAX_ROADBLOCKS, policePursuitEngine } from '../../systems/policePursuit';
import { pickDriverAppearance } from '../../systems/vehicleOccupancy';
import { liveWorld } from '../../systems/liveWorld';

const barMatWhite = new THREE.MeshStandardMaterial({ color: '#ede7dc', roughness: 0.7 });
const barMatOrange = new THREE.MeshStandardMaterial({ color: '#d95b26', roughness: 0.65 });
const barMatDark = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.75 });

const barGeo = new THREE.BoxGeometry(2.6, 0.9, 0.32);
const legGeo = new THREE.BoxGeometry(0.16, 0.95, 0.65);
const coneGeo = new THREE.ConeGeometry(0.24, 0.65, 6);

const _upAxis = new THREE.Vector3(0, 1, 0);
const _kinQuat = new THREE.Quaternion();
const JEEP_COLLIDERS = getVehicleCompoundColliders('jeep');

/**
 * Pooled police pursuit jeeps + roadblock barricades for Wanted Levels 2-5.
 * Every pursuit jeep carries a visible uniformed police officer inside the hollow cabin,
 * spinning wheels, headlights, animated strobes, and solid Rapier compound colliders.
 */
export function PolicePursuitSystem() {
  const unitRbRefs = useRef<Array<RapierRigidBody | null>>(new Array(MAX_PURSUIT_VEHICLES).fill(null));
  const unitRefs = useRef<Array<THREE.Group | null>>(new Array(MAX_PURSUIT_VEHICLES).fill(null));
  const rigRefs = useRef<Array<VehicleRigHandle | null>>(new Array(MAX_PURSUIT_VEHICLES).fill(null));
  const rbBarRefs = useRef<Array<RapierRigidBody | null>>(new Array(MAX_ROADBLOCKS).fill(null));
  const rbRefs = useRef<Array<THREE.Group | null>>(new Array(MAX_ROADBLOCKS).fill(null));

  const officerDrivers = useMemo(
    () =>
      Array.from({ length: MAX_PURSUIT_VEHICLES }, (_, i) =>
        pickDriverAppearance(`police_unit_${i}`, 'jeep', {
          isPolice: true,
          id: `police_unit_${i}_officer`,
        }),
      ),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    for (let i = 0; i < MAX_PURSUIT_VEHICLES; i++) {
      const u = policePursuitEngine.units[i];
      const grp = unitRefs.current[i];
      const rb = unitRbRefs.current[i];
      if (rb?.isValid()) {
        if (u.active) {
          rb.setNextKinematicTranslation({ x: u.x, y: 0, z: u.z });
          _kinQuat.setFromAxisAngle(_upAxis, u.yaw);
          rb.setNextKinematicRotation(_kinQuat);
        } else {
          rb.setNextKinematicTranslation({ x: 0, y: -80, z: 0 });
        }
      }
      if (!grp) continue;
      grp.visible = u.active;
      if (u.active) {
        rigRefs.current[i]?.setState(
          u.speed,
          u.wheelSpin,
          0,
          u.speed < 0.8 || u.pullOverTimer > 0,
          true,
          t + i * 0.7,
        );
      }
    }

    for (let i = 0; i < MAX_ROADBLOCKS; i++) {
      const rb = policePursuitEngine.roadblocks[i];
      const grp = rbRefs.current[i];
      const phys = rbBarRefs.current[i];
      if (phys?.isValid()) {
        if (rb.active) {
          phys.setNextKinematicTranslation({ x: rb.x, y: 0, z: rb.z });
          _kinQuat.setFromAxisAngle(_upAxis, rb.yaw);
          phys.setNextKinematicRotation(_kinQuat);
        } else {
          phys.setNextKinematicTranslation({ x: 0, y: -80, z: 0 });
        }
      }
      if (!grp) continue;
      grp.visible = rb.active;
    }

    void liveWorld.policeUnits;
  });

  return (
    <group name="police_pursuit_system">
      {Array.from({ length: MAX_PURSUIT_VEHICLES }).map((_, i) => (
        <RigidBody
          key={`pursuit_jeep_${i}`}
          ref={(el) => {
            unitRbRefs.current[i] = el;
          }}
          type="kinematicPosition"
          colliders={false}
          collisionGroups={GROUPS_VEHICLE}
          position={[0, -80, 0]}
        >
          {JEEP_COLLIDERS.map((col, cIdx) => (
            <CuboidCollider
              key={`pj_${i}_${cIdx}`}
              args={col.halfExtents}
              position={col.offset}
            />
          ))}
          <group
            ref={(el) => {
              unitRefs.current[i] = el;
            }}
            visible={false}
          >
            <VehicleMesh
              ref={(el) => {
                rigRefs.current[i] = el;
              }}
              category="jeep"
              color="#f0ede4"
              accentColor="#1e3552"
              variant="police"
              shadowsEnabled={false}
              driver={officerDrivers[i]}
              driverLod="mid"
            />
          </group>
        </RigidBody>
      ))}

      {Array.from({ length: MAX_ROADBLOCKS }).map((_, i) => (
        <RigidBody
          key={`roadblock_${i}`}
          ref={(el) => {
            rbBarRefs.current[i] = el;
          }}
          type="kinematicPosition"
          colliders={false}
          collisionGroups={GROUPS_WORLD}
          position={[0, -80, 0]}
        >
          <CuboidCollider args={[4.2, 0.55, 0.35]} position={[0, 0.55, 0]} />
          <group
            ref={(el) => {
              rbRefs.current[i] = el;
            }}
            visible={false}
          >
            {[-2.8, 0, 2.8].map((ox, j) => (
              <group key={j} position={[ox, 0, 0]}>
                <mesh
                  geometry={barGeo}
                  material={j % 2 === 0 ? barMatOrange : barMatWhite}
                  position={[0, 0.72, 0]}
                />
                <mesh geometry={legGeo} material={barMatDark} position={[-1.05, 0.45, 0]} />
                <mesh geometry={legGeo} material={barMatDark} position={[1.05, 0.45, 0]} />
              </group>
            ))}
            {[-4.4, 4.4].map((cx) => (
              <mesh key={cx} geometry={coneGeo} material={barMatOrange} position={[cx, 0.32, 0.6]} />
            ))}
          </group>
        </RigidBody>
      ))}
    </group>
  );
}
