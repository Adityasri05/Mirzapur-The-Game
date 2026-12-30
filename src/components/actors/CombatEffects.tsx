import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveWorld } from '../../systems/liveWorld';

const MAX_TRACERS = 6;

/**
 * Lightweight muzzle flash light and pooled bullet tracer lines for player & enemy gunfire.
 */
export function CombatEffects() {
  const flashRef = useRef<THREE.PointLight>(null);
  const flashMeshRef = useRef<THREE.Mesh>(null);
  const lineRefs = useRef<Array<THREE.Mesh | null>>(new Array(MAX_TRACERS).fill(null));
  const _start = useMemo(() => new THREE.Vector3(), []);
  const _end = useMemo(() => new THREE.Vector3(), []);
  const _mid = useMemo(() => new THREE.Vector3(), []);
  const _dir = useMemo(() => new THREE.Vector3(), []);
  const _up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const _quat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(() => {
    const now = performance.now() * 0.001;
    const mf = liveWorld.muzzleFlash;
    const showFlash = mf.active && now < mf.expiresAt;
    if (flashRef.current) {
      flashRef.current.visible = showFlash;
      if (showFlash) flashRef.current.position.set(mf.x, mf.y, mf.z);
    }
    if (flashMeshRef.current) {
      flashMeshRef.current.visible = showFlash;
      if (showFlash) flashMeshRef.current.position.set(mf.x, mf.y, mf.z);
    }

    // Prune expired tracers
    for (let i = liveWorld.tracers.length - 1; i >= 0; i--) {
      if (now >= liveWorld.tracers[i].expiresAt) {
        liveWorld.tracers.splice(i, 1);
      }
    }

    for (let i = 0; i < MAX_TRACERS; i++) {
      const m = lineRefs.current[i];
      if (!m) continue;
      const tr = liveWorld.tracers[i];
      if (!tr) {
        m.visible = false;
        continue;
      }
      _start.set(tr.x1, tr.y1, tr.z1);
      _end.set(tr.x2, tr.y2, tr.z2);
      _dir.subVectors(_end, _start);
      const len = _dir.length();
      if (len < 0.05) {
        m.visible = false;
        continue;
      }
      _mid.addVectors(_start, _end).multiplyScalar(0.5);
      _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);
      m.position.copy(_mid);
      m.quaternion.copy(_quat);
      m.scale.set(1, len, 1);
      m.visible = true;
    }
  });

  return (
    <group name="combat_fx">
      <pointLight ref={flashRef} visible={false} color="#ffd37d" intensity={22} distance={10} decay={2} />
      <mesh ref={flashMeshRef} visible={false}>
        <sphereGeometry args={[0.14, 6, 6]} />
        <meshBasicMaterial color="#fff0b8" />
      </mesh>
      {Array.from({ length: MAX_TRACERS }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            lineRefs.current[i] = el;
          }}
          visible={false}
        >
          <cylinderGeometry args={[0.022, 0.022, 1, 5]} />
          <meshBasicMaterial color="#ffe49e" transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}
