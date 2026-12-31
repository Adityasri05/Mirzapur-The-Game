import {batchScenery} from '../../engine/batchScenery';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { seatRegistry, type SeatFurnitureDef, type SeatFurnitureKind } from '../../systems/seatRegistry';
import { GROUPS_WORLD } from '../../engine/physicsGroups';
import { liveWorld } from '../../systems/liveWorld';
import { getSharedStandardMaterial } from '../../engine/materialRegistry';
import { useGameModel } from '../../engine/modelAssets';

function seatColliderHalfExtents(kind: SeatFurnitureKind, seatHeight: number): [number, number, number] {
  const halfH = Math.max(0.24, seatHeight * 0.55);
  switch (kind) {
    case 'charpai':
      return [0.94, halfH, 0.44];
    case 'bench':
      return [0.84, halfH + 0.14, 0.28];
    case 'tea_bench':
      return [0.89, halfH, 0.22];
    case 'stool':
      return [0.23, halfH, 0.23];
    case 'chair':
    default:
      return [0.26, halfH + 0.14, 0.25];
  }
}

let _sharedGeo: {
  box: THREE.BoxGeometry;
  cyl8: THREE.CylinderGeometry;
  legTurned: THREE.LatheGeometry;
  roundTop: THREE.CylinderGeometry;
} | null = null;

function getFurnitureGeos() {
  if (_sharedGeo) return _sharedGeo;
  const legPts = [
    new THREE.Vector2(0.022, 0),
    new THREE.Vector2(0.032, 0.08),
    new THREE.Vector2(0.024, 0.16),
    new THREE.Vector2(0.038, 0.28),
    new THREE.Vector2(0.036, 0.44),
  ];
  _sharedGeo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
    legTurned: new THREE.LatheGeometry(legPts, 8),
    roundTop: new THREE.CylinderGeometry(0.22, 0.20, 0.05, 12),
  };
  return _sharedGeo;
}

/**
 * Single sculpted procedural seat furniture item aligned to local frame:
 *   y = 0         -> floor contact
 *   y = seatHeight -> exact top of cushion/rope/plank where actor hips rest
 *   -Z            -> front (direction seated character faces & knees extend)
 *   +Z            -> backrest side
 */
function SeatFurnitureMesh({
  def,
  shadowsEnabled,
}: {
  def: SeatFurnitureDef;
  shadowsEnabled: boolean;
}) {
  const geo = useMemo(() => getFurnitureGeos(), []);
  const woodColor = def.woodColor ?? '#68472d';
  const accentColor = def.accentColor ?? '#c39a62';
  const sh = def.seatHeight;
  const stoolAsset = useGameModel('stool', def.kind === 'stool');
  const stool = useMemo(() => stoolAsset?.scene.clone(true), [stoolAsset]);

  const woodMat = getSharedStandardMaterial({ color: woodColor, roughness: 0.84, metalness: 0.02 });
  const darkWoodMat = getSharedStandardMaterial({ color: '#452e1d', roughness: 0.88, metalness: 0.02 });
  const ironMat = getSharedStandardMaterial({ color: '#2b3036', roughness: 0.48, metalness: 0.7 });
  const ropeMat = getSharedStandardMaterial({ color: accentColor, roughness: 0.96, metalness: 0.0 });

  if (def.kind === 'charpai') {
    const length = 1.88;
    const width = 0.88;
    const frameH = 0.065;
    const legH = sh - frameH * 0.5;
    const railY = sh - frameH * 0.5;
    return (
      <group position={[def.x, def.y, def.z]} rotation={[0, def.yaw, 0]}>
        {/* 4 turned wooden legs */}
        {[
          [-length * 0.45, -width * 0.43],
          [length * 0.45, -width * 0.43],
          [-length * 0.45, width * 0.43],
          [length * 0.45, width * 0.43],
        ].map(([lx, lz], idx) => (
          <mesh
            key={idx}
            geometry={geo.legTurned}
            material={darkWoodMat}
            position={[lx, 0, lz]}
            scale={[1, legH / 0.44, 1]}
            castShadow={shadowsEnabled}
            receiveShadow
          />
        ))}
        {/* Perimeter wooden frame rails */}
        <mesh geometry={geo.box} material={woodMat} position={[0, railY, -width * 0.44]} scale={[length, frameH, 0.065]} castShadow={shadowsEnabled} receiveShadow />
        <mesh geometry={geo.box} material={woodMat} position={[0, railY, width * 0.44]} scale={[length, frameH, 0.065]} castShadow={shadowsEnabled} receiveShadow />
        <mesh geometry={geo.box} material={woodMat} position={[-length * 0.47, railY, 0]} scale={[0.065, frameH, width]} castShadow={shadowsEnabled} />
        <mesh geometry={geo.box} material={woodMat} position={[length * 0.47, railY, 0]} scale={[0.065, frameH, width]} castShadow={shadowsEnabled} />
        {/* Woven jute rope mattress surface (top flush at seatHeight) */}
        <mesh geometry={geo.box} material={ropeMat} position={[0, sh - 0.022, 0]} scale={[length - 0.12, 0.044, width - 0.12]} receiveShadow />
        {/* Subtle cross-weave bands */}
        {[-0.6, -0.2, 0.2, 0.6].map((rx) => (
          <mesh key={rx} geometry={geo.box} material={woodMat} position={[rx, sh - 0.002, 0]} scale={[0.035, 0.008, width - 0.14]} />
        ))}
      </group>
    );
  }

  if (def.kind === 'bench') {
    const length = 1.68;
    const depth = 0.48;
    return (
      <group position={[def.x, def.y, def.z]} rotation={[0, def.yaw, 0]}>
        {/* Cast-iron side frames & cross brace */}
        {[-0.66, 0.66].map((lx) => (
          <group key={lx} position={[lx, 0, 0]}>
            <mesh geometry={geo.box} material={ironMat} position={[0, sh * 0.5, -0.18]} scale={[0.055, sh, 0.06]} castShadow={shadowsEnabled} />
            <mesh geometry={geo.box} material={ironMat} position={[0, sh * 0.5, 0.18]} scale={[0.055, sh, 0.06]} castShadow={shadowsEnabled} />
            <mesh geometry={geo.box} material={ironMat} position={[0, 0.14, 0]} scale={[0.04, 0.04, depth * 0.78]} />
            <mesh geometry={geo.box} material={ironMat} position={[0, sh - 0.03, 0]} scale={[0.055, 0.045, depth]} />
            {/* Backrest uprights at +Z */}
            <mesh geometry={geo.box} material={ironMat} position={[0, sh + 0.21, 0.22]} rotation={[-0.14, 0, 0]} scale={[0.048, 0.44, 0.048]} />
            {/* Armrest */}
            <mesh geometry={geo.box} material={ironMat} position={[0, sh + 0.20, 0.02]} scale={[0.045, 0.038, 0.36]} />
          </group>
        ))}
        {/* Slatted seat planks (top flush at seatHeight) */}
        {[-0.15, 0, 0.15].map((pz) => (
          <mesh key={pz} geometry={geo.box} material={woodMat} position={[0, sh - 0.022, pz]} scale={[length, 0.044, 0.13]} castShadow={shadowsEnabled} receiveShadow />
        ))}
        {/* Slatted backrest at +Z so seated NPC faces -Z */}
        {[sh + 0.16, sh + 0.31].map((py, idx) => (
          <mesh key={idx} geometry={geo.box} material={woodMat} position={[0, py, 0.23 + idx * 0.02]} rotation={[-0.14, 0, 0]} scale={[length, 0.11, 0.036]} castShadow={shadowsEnabled} />
        ))}
      </group>
    );
  }

  if (def.kind === 'tea_bench') {
    const length = 1.78;
    const depth = 0.40;
    return (
      <group position={[def.x, def.y, def.z]} rotation={[0, def.yaw, 0]}>
        {/* Rustic wooden slab top flush at seatHeight */}
        <mesh geometry={geo.box} material={woodMat} position={[0, sh - 0.026, 0]} scale={[length, 0.052, depth]} castShadow={shadowsEnabled} receiveShadow />
        {/* Under-apron & sturdy legs */}
        <mesh geometry={geo.box} material={darkWoodMat} position={[0, sh - 0.08, 0]} scale={[length - 0.24, 0.06, 0.06]} />
        {[-0.68, 0.68].map((lx) => (
          <group key={lx} position={[lx, 0, 0]}>
            <mesh geometry={geo.box} material={darkWoodMat} position={[0, (sh - 0.04) * 0.5, -0.14]} scale={[0.065, sh - 0.04, 0.065]} castShadow={shadowsEnabled} />
            <mesh geometry={geo.box} material={darkWoodMat} position={[0, (sh - 0.04) * 0.5, 0.14]} scale={[0.065, sh - 0.04, 0.065]} castShadow={shadowsEnabled} />
            <mesh geometry={geo.box} material={darkWoodMat} position={[0, 0.14, 0]} scale={[0.05, 0.045, 0.28]} />
          </group>
        ))}
      </group>
    );
  }

  if (def.kind === 'stool') {
    if (stool) {
      return <group position={[def.x, def.y, def.z]} rotation={[0, def.yaw, 0]}>
        <primitive object={stool} scale={[1, sh / 0.502, 1]} />
      </group>;
    }
    const topMat = getSharedStandardMaterial({ color: accentColor, roughness: 0.52, metalness: 0.18 });
    return (
      <group position={[def.x, def.y, def.z]} rotation={[0, def.yaw, 0]}>
        <mesh geometry={geo.roundTop} material={topMat} position={[0, sh - 0.025, 0]} castShadow={shadowsEnabled} receiveShadow />
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2 + Math.PI * 0.25;
          return (
            <mesh
              key={i}
              geometry={geo.cyl8}
              material={ironMat}
              position={[Math.cos(a) * 0.14, (sh - 0.03) * 0.5, Math.sin(a) * 0.14]}
              rotation={[Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]}
              scale={[0.018, sh - 0.02, 0.018]}
              castShadow={shadowsEnabled}
            />
          );
        })}
        {/* Foot ring */}
        <mesh geometry={geo.cyl8} material={ironMat} position={[0, 0.15, 0]} scale={[0.165, 0.02, 0.165]} />
      </group>
    );
  }

  // 'chair'
  return (
    <group position={[def.x, def.y, def.z]} rotation={[0, def.yaw, 0]}>
      <mesh geometry={geo.box} material={woodMat} position={[0, sh - 0.022, 0]} scale={[0.48, 0.044, 0.46]} castShadow={shadowsEnabled} receiveShadow />
      {[
        [-0.20, -0.19],
        [0.20, -0.19],
        [-0.20, 0.19],
        [0.20, 0.19],
      ].map(([lx, lz], i) => (
        <mesh key={i} geometry={geo.box} material={darkWoodMat} position={[lx, (sh - 0.02) * 0.5, lz]} scale={[0.048, sh - 0.02, 0.048]} castShadow={shadowsEnabled} />
      ))}
      {/* Backrest posts & slat at +Z */}
      <mesh geometry={geo.box} material={darkWoodMat} position={[-0.20, sh + 0.21, 0.21]} scale={[0.042, 0.44, 0.042]} />
      <mesh geometry={geo.box} material={darkWoodMat} position={[0.20, sh + 0.21, 0.21]} scale={[0.042, 0.44, 0.042]} />
      <mesh geometry={geo.box} material={woodMat} position={[0, sh + 0.28, 0.21]} scale={[0.44, 0.24, 0.036]} castShadow={shadowsEnabled} />
    </group>
  );
}

/**
 * Renders real procedural seating furniture from seatRegistry within draw radius of the player.
 * Distance culling keeps draw calls lean on Intel integrated GPUs.
 */
export function SeatingProps({ shadowsEnabled = true }: { shadowsEnabled?: boolean }) {
  const [visibleList, setVisibleList] = useState<SeatFurnitureDef[]>(() =>
    seatRegistry.getExteriorFurnitureInRange(liveWorld.playerPos.x, liveWorld.playerPos.z, 105),
  );
  const accRef = useRef(0);
  const seats=useRef<THREE.Group>(null);
  useLayoutEffect(()=>{
    if(seats.current)return batchScenery(seats.current,24);
  },[visibleList,shadowsEnabled]);
  const lastKeyRef = useRef('');

  useFrame((_, rawDelta) => {
    accRef.current += Math.min(rawDelta, 0.1);
    if (accRef.current < 0.75) return;
    accRef.current = 0;

    const list = seatRegistry.getExteriorFurnitureInRange(
      liveWorld.playerPos.x,
      liveWorld.playerPos.z,
      105,
    );
    const key = list.map((f) => f.id).join('|');
    if (key !== lastKeyRef.current) {
      lastKeyRef.current = key;
      setVisibleList(list);
    }
  });

  return (
    <group name="mirzapur_seating_furniture">
      <group ref={seats}>
        {visibleList.filter(f=>f.kind!=='stool').map(f=>
          <SeatFurnitureMesh key={f.id} def={f} shadowsEnabled={shadowsEnabled}/>)}
      </group>
      {visibleList.map((f) => {
        const [hw, hh, hd] = seatColliderHalfExtents(f.kind, f.seatHeight);
        return (
          <group key={f.id}>
            <RigidBody
              type="fixed"
              colliders={false}
              collisionGroups={GROUPS_WORLD}
              position={[f.x, f.y, f.z]}
              rotation={[0, f.yaw, 0]}
            >
              <CuboidCollider args={[hw, hh, hd]} position={[0, hh, 0]} />
            </RigidBody>
            {f.kind==='stool'&&<SeatFurnitureMesh def={f} shadowsEnabled={shadowsEnabled} />}
          </group>
        );
      })}
    </group>
  );
}
