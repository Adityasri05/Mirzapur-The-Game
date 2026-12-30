import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MISSIONS } from '../../data/missions';
import { useGameStore } from '../../store/useGameStore';
import { liveWorld } from '../../systems/liveWorld';
import type { MissionObjectiveType } from '../../types/game';

function getBeaconColors(type?: MissionObjectiveType): { main: string; emissive: string } {
  switch (type) {
    case 'collect':
    case 'investigate':
      return { main: '#5ec2b7', emissive: '#228b80' };
    case 'defeat':
    case 'survive':
    case 'protect':
      return { main: '#e05347', emissive: '#a82218' };
    case 'deliver':
    case 'drive':
    case 'follow':
      return { main: '#34d399', emissive: '#0f9468' };
    case 'timed':
      return { main: '#f59e0b', emissive: '#c26b0a' };
    case 'escape_police':
      return { main: '#60a5fa', emissive: '#2563eb' };
    default:
      return { main: '#f2b84b', emissive: '#e0941b' };
  }
}

/**
 * Diegetic 3D world beacon marking the active mission objective, color-coded by objective type.
 */
export function MissionMarker() {
  const diamondRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const phase = useGameStore((s) => s.phase);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const missionStepId = useGameStore((s) => s.missionStepId);

  const step = MISSIONS[activeMissionId]?.steps.find((s) => s.id === missionStepId);
  const target = step?.markerPos;
  const colors = getBeaconColors(step?.objectiveType);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (diamondRef.current) {
      diamondRef.current.rotation.y = t * 1.8;
      diamondRef.current.position.y = 3.1 + Math.sin(t * 2.8) * 0.25;
    }
    if (ringRef.current) {
      const s = 1 + Math.sin(t * 2.2) * 0.08;
      ringRef.current.scale.set(s, s, 1);
    }
    liveWorld.activeMarkerPos = target ? { ...target } : null;
  });

  if (!target || phase === 'title') return null;

  return (
    <group position={[target.x, 0, target.z]}>
      {/* Ground halo ring */}
      <mesh ref={ringRef} position={[0, 0.06, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <ringGeometry args={[1.05, 1.38, 28]} />
        <meshBasicMaterial color={colors.main} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      {/* Subtle vertical light pillar */}
      <mesh position={[0, 2.8, 0]}>
        <cylinderGeometry args={[0.14, 0.85, 5.6, 12, 1, true]} />
        <meshBasicMaterial
          color={colors.main}
          transparent
          opacity={0.18}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Floating diamond beacon */}
      <mesh ref={diamondRef} position={[0, 3.1, 0]}>
        <octahedronGeometry args={[0.38, 0]} />
        <meshStandardMaterial
          color={colors.main}
          emissive={colors.emissive}
          emissiveIntensity={1.4}
          metalness={0.7}
          roughness={0.22}
        />
      </mesh>
    </group>
  );
}
