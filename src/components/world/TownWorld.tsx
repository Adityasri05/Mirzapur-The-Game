import { batchScenery } from '../../engine/batchScenery';
import { useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import {
  BUILDING_COLLIDERS,
  PARKING_ZONES,
  ROAD_SEGMENTS,
  WORLD_BOUNDS,
  groundHeightAt,
} from '../../data/worldLayout';
import { STREET_OBSTACLE_COLLIDERS } from '../../data/streetObstacles';
import { GROUPS_WORLD } from '../../engine/physicsGroups';
import {
  getCobblePavingTexture,
  getDustyGroundTexture,
  getGrassLawnTexture,
  getMultiLaneAsphaltTexture,
  getPavingTexture,
  getSidewalkTexture,
} from '../../systems/textures';
import {
  ensureAoUv,
  getAsphaltPbrMaps,
  getGrassPbrMaps,
  getPlasterPbrMaps,
  getSidewalkPbrMaps,
} from '../../systems/pbrMaps';
import { ATMOSPHERE_PALETTE, SHARED_NORMAL_SCALES } from '../../engine/rendererConfig';
import {
  applyRoadWetnessShader,
  getSharedStandardMaterial,
  getSharedUnitGeo,
} from '../../engine/materialRegistry';
import { BuildingModels } from './BuildingModels';
import { AmbientProps } from './AmbientProps';
import { AtmosphereDetails } from './AtmosphereDetails';
import { WetRoadPuddles } from './PlanarWater';
import { HindiSignboard } from './NorthIndianFacadeKit';
import type { HindiSignSpec } from '../../systems/environmentArt';
import type { TimeOfDay } from '../../types/game';

const GHANTA_GHAR_SIGN: HindiSignSpec = {
  id: 'mirzapur_ghanta_ghar_plaque',
  districtId: 'main_chowk',
  hindi: 'घंटा घर चौक',
  subline: 'MIRZAPUR · EST. 1894',
  detail: 'चौक बाज़ार • मुख्य मार्ग',
  bg: '#2b1d14',
  ink: '#f5dfaa',
  accent: '#d9a441',
  style: 'board',
};

const ASPHALT_WEAR_PATCHES: ReadonlyArray<{ x: number; z: number; w: number; d: number; rot: number; dark: boolean }> = [
  { x: -16.5, z: -2.2, w: 3.4, d: 1.8, rot: 0.06, dark: true },
  { x: -4.2, z: 2.6, w: 2.8, d: 1.5, rot: -0.05, dark: false },
  { x: 6.4, z: -3.1, w: 3.1, d: 1.6, rot: 0.04, dark: true },
  { x: 26.8, z: 2.4, w: 3.6, d: 1.7, rot: -0.07, dark: true },
  { x: 39.2, z: -2.4, w: 2.9, d: 1.5, rot: 0.08, dark: false },
  { x: 15.6, z: -16.5, w: 1.8, d: 3.2, rot: 0.03, dark: true },
  { x: 20.4, z: 14.5, w: 1.7, d: 2.9, rot: -0.04, dark: false },
];

function GhantaGharMonument({
  shadowsEnabled,
  timeOfDay,
  pavingMat,
}: {
  shadowsEnabled: boolean;
  timeOfDay: TimeOfDay;
  pavingMat: THREE.Material;
}) {
  const box = getSharedUnitGeo('box');
  const cyl8 = getSharedUnitGeo('cyl8');
  const cyl12 = getSharedUnitGeo('cyl12');
  const cone8 = getSharedUnitGeo('cone8');
  const sphere8 = getSharedUnitGeo('sphere8');

  const sandstoneMat = getSharedStandardMaterial({ color: '#c49668', roughness: 0.88 });
  const sandstoneTrimMat = getSharedStandardMaterial({ color: '#9c6e46', roughness: 0.85 });
  const darkArchMat = getSharedStandardMaterial({ color: '#3b2c22', roughness: 0.92 });
  const ironRailMat = getSharedStandardMaterial({ color: '#272b30', metalness: 0.72, roughness: 0.42 });
  const brassMat = getSharedStandardMaterial({ color: '#cfa03c', metalness: 0.76, roughness: 0.3 });
  const lampOn = timeOfDay === 'night' || timeOfDay === 'dusk';
  const dialMat = getSharedStandardMaterial({
    color: '#f5ead2',
    emissive: lampOn ? '#ffd789' : '#e0c692',
    emissiveIntensity: lampOn ? 1.35 : 0.14,
    roughness: 0.35,
  });
  const handMat = getSharedStandardMaterial({ color: '#1b1d20', roughness: 0.5 });

  return (
    <group name="mirzapur_ghanta_ghar" position={[4.6, 0, 14.8]}>
      {/* Raised octagonal-cornered stone plaza */}
      <mesh geometry={box} material={pavingMat} position={[0, 0.04, 0]} scale={[5.9, 0.08, 5.9]} receiveShadow />
      <mesh geometry={box} material={sandstoneTrimMat} position={[0, 0.18, 0]} scale={[4.3, 0.32, 4.3]} castShadow={shadowsEnabled} receiveShadow />
      {/* Stone entry steps on North & West plaza sides */}
      <mesh geometry={box} material={sandstoneTrimMat} position={[0, 0.08, -2.5]} scale={[2.2, 0.16, 0.75]} receiveShadow />
      <mesh geometry={box} material={sandstoneTrimMat} position={[-2.5, 0.08, 0]} scale={[0.75, 0.16, 2.2]} receiveShadow />

      {/* Ornamental perimeter iron railings on plaza corners */}
      {[
        [-2.4, -2.4],
        [2.4, -2.4],
        [-2.4, 2.4],
        [2.4, 2.4],
      ].map(([px, pz], idx) => (
        <group key={`gg_post_${idx}`} position={[px, 0, pz]}>
          <mesh geometry={cyl8} material={ironRailMat} position={[0, 0.45, 0]} scale={[0.06, 0.85, 0.06]} />
          <mesh geometry={sphere8} material={brassMat} position={[0, 0.92, 0]} scale={[0.09, 0.09, 0.09]} />
        </group>
      ))}

      {/* Lower sandstone base shaft (y: 0.34 .. 4.94) */}
      <mesh geometry={box} material={sandstoneMat} position={[0, 2.64, 0]} scale={[3.2, 4.6, 3.2]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={sandstoneTrimMat} position={[0, 4.98, 0]} scale={[3.58, 0.28, 3.58]} castShadow={shadowsEnabled} />
      {/* Corner pilasters & recessed dark arched niches on all 4 facades */}
      {[0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5].map((rot, idx) => (
        <group key={`gg_face_${idx}`} rotation={[0, rot, 0]}>
          <mesh geometry={box} material={darkArchMat} position={[0, 2.1, 1.56]} scale={[1.28, 2.2, 0.14]} />
          <mesh geometry={box} material={sandstoneTrimMat} position={[-1.42, 2.65, 1.56]} scale={[0.42, 4.5, 0.18]} />
          <mesh geometry={box} material={sandstoneTrimMat} position={[1.42, 2.65, 1.56]} scale={[0.42, 4.5, 0.18]} />
        </group>
      ))}

      {/* Hindi & English brass plaque on North road-facing facade & West Spawn-facing facade */}
      <HindiSignboard spec={GHANTA_GHAR_SIGN} position={[0, 4.15, -1.66]} rotationY={Math.PI} width={2.35} height={0.72} />
      <HindiSignboard spec={GHANTA_GHAR_SIGN} position={[-1.66, 4.15, 0]} rotationY={-Math.PI * 0.5} width={2.35} height={0.72} />

      {/* Middle clock stage (y: 5.12 .. 8.52) */}
      <mesh geometry={box} material={sandstoneMat} position={[0, 6.82, 0]} scale={[2.55, 3.4, 2.55]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={sandstoneTrimMat} position={[0, 8.58, 0]} scale={[2.92, 0.26, 2.92]} castShadow={shadowsEnabled} />

      {/* Four illuminated brass-rimmed clock dials (N/S/E/W) */}
      {[0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5].map((rot, idx) => (
        <group key={`gg_clock_${idx}`} rotation={[0, rot, 0]}>
          <group position={[0, 6.95, 1.32]}>
            <mesh geometry={cyl12} material={brassMat} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.78, 0.1, 0.78]} />
            <mesh geometry={cyl12} material={dialMat} position={[0, 0, 0.03]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.68, 0.08, 0.68]} />
            <mesh geometry={box} material={handMat} position={[0, 0.18, 0.08]} scale={[0.05, 0.36, 0.03]} />
            <mesh geometry={box} material={handMat} position={[0.14, 0, 0.08]} scale={[0.28, 0.045, 0.03]} />
          </group>
        </group>
      ))}

      {/* Upper Chhatri cupola pavilion & brass finial spire (y: 8.7 .. 11.6) */}
      {[
        [-0.86, -0.86],
        [0.86, -0.86],
        [-0.86, 0.86],
        [0.86, 0.86],
      ].map(([cx, cz], idx) => (
        <mesh key={`gg_chhatri_col_${idx}`} geometry={cyl8} material={sandstoneTrimMat} position={[cx, 9.45, cz]} scale={[0.14, 1.5, 0.14]} />
      ))}
      <mesh geometry={cyl12} material={sandstoneMat} position={[0, 10.22, 0]} scale={[1.38, 0.24, 1.38]} />
      <mesh geometry={sphere8} material={sandstoneTrimMat} position={[0, 10.48, 0]} scale={[1.18, 0.76, 1.18]} castShadow={shadowsEnabled} />
      <mesh geometry={cone8} material={brassMat} position={[0, 11.24, 0]} scale={[0.16, 0.72, 0.16]} />
      <mesh geometry={sphere8} material={brassMat} position={[0, 11.62, 0]} scale={[0.11, 0.11, 0.11]} />
    </group>
  );
}

interface TownWorldProps {
  shadowsEnabled: boolean;
  timeOfDay: TimeOfDay;
}

export function TownWorld({ shadowsEnabled, timeOfDay }: TownWorldProps) {
  const groundTex = useMemo(() => getDustyGroundTexture(), []);
  const mainRoadTex = useMemo(() => getMultiLaneAsphaltTexture(10, 1), []);
  const crossRoadTex = useMemo(() => getMultiLaneAsphaltTexture(7, 1), []);
  const sidewalkTex = useMemo(() => getSidewalkTexture(12, 1), []);
  const grassTex = useMemo(() => getGrassLawnTexture(6, 6), []);
  const pavingTex = useMemo(() => getPavingTexture(4, 2), []);
  const cobbleTex = useMemo(() => getCobblePavingTexture(8, 2), []);

  // Paired procedural PBR maps (Normal + Roughness + AO)
  const mainRoadPbr = useMemo(() => getAsphaltPbrMaps(10, 1), []);
  const crossRoadPbr = useMemo(() => getAsphaltPbrMaps(7, 1), []);
  const asphaltPatchPbr = useMemo(() => getAsphaltPbrMaps(2, 2), []);
  const sidewalkPbr = useMemo(() => getSidewalkPbrMaps(12, 1), []);
  const grassPbr = useMemo(() => getGrassPbrMaps(6, 6), []);
  const groundPbr = useMemo(() => getPlasterPbrMaps(12, 12), []);
  const pavingPbr = useMemo(() => getSidewalkPbrMaps(4, 2), []);

  // Shared AO-ready unit plane geometry (uv1 copied from uv for Three.js r151+ aoMap)
  const unitPlaneGeo = useMemo(() => ensureAoUv(new THREE.PlaneGeometry(1, 1)), []);
  const unitBoxGeo = getSharedUnitGeo('box');

  // Flat urban ground plane extending cleanly to outer streamed district tiles
  const terrainGeo = useMemo(() => {
    const size = WORLD_BOUNDS.terrainSize;
    const segs = 24;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI * 0.5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, groundHeightAt(x, z));
    }
    geo.computeVertexNormals();
    return ensureAoUv(geo);
  }, []);

  const mats = useMemo(() => {
    const grass = new THREE.MeshStandardMaterial({
      map: grassTex,
      normalMap: grassPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s060,
      roughnessMap: grassPbr.roughnessMap,
      aoMap: grassPbr.aoMap,
      aoMapIntensity: 0.85,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const sidewalk = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      normalMap: sidewalkPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s075,
      roughnessMap: sidewalkPbr.roughnessMap,
      aoMap: sidewalkPbr.aoMap,
      aoMapIntensity: 0.95,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const paving = new THREE.MeshStandardMaterial({
      map: pavingTex,
      normalMap: pavingPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s070,
      roughnessMap: pavingPbr.roughnessMap,
      aoMap: pavingPbr.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
    });
    const parking = new THREE.MeshStandardMaterial({
      color: '#444a50',
      normalMap: asphaltPatchPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s055,
      roughnessMap: asphaltPatchPbr.roughnessMap,
      aoMap: asphaltPatchPbr.aoMap,
      aoMapIntensity: 0.8,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    applyRoadWetnessShader(parking);
    const mainRoad = new THREE.MeshStandardMaterial({
      map: mainRoadTex,
      normalMap: mainRoadPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s075,
      roughnessMap: mainRoadPbr.roughnessMap,
      aoMap: mainRoadPbr.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    applyRoadWetnessShader(mainRoad);
    const crossRoad = new THREE.MeshStandardMaterial({
      map: crossRoadTex,
      normalMap: crossRoadPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s075,
      roughnessMap: crossRoadPbr.roughnessMap,
      aoMap: crossRoadPbr.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    applyRoadWetnessShader(crossRoad);
    const cobble = new THREE.MeshStandardMaterial({
      map: cobbleTex,
      normalMap: pavingPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s075,
      roughnessMap: pavingPbr.roughnessMap,
      aoMap: pavingPbr.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    return {
      grass,
      sidewalk,
      paving,
      parking,
      mainRoad,
      crossRoad,
      cobble,
      dustShoulder: getSharedStandardMaterial({
        color: '#a39278',
        roughness: 0.96,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      drainGrate: getSharedStandardMaterial({
        color: '#2c3034',
        metalness: 0.62,
        roughness: 0.52,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      crosswalk: getSharedStandardMaterial({
        color: '#d8d6ce',
        roughness: 0.82,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      kerbDark: getSharedStandardMaterial({
        color: '#2c2f33',
        roughness: 0.84,
      }),
      kerbYellow: getSharedStandardMaterial({
        color: '#c99c32',
        roughness: 0.78,
      }),
      rumbleYellow: getSharedStandardMaterial({
        color: '#d8aa38',
        roughness: 0.74,
        polygonOffset: true,
        polygonOffsetFactor: -5,
      }),
      stallLine: getSharedStandardMaterial({
        color: '#e0c26b',
        roughness: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      wearDark: new THREE.MeshStandardMaterial({
        color: '#25292d',
        normalMap: asphaltPatchPbr.normalMap,
        normalScale: SHARED_NORMAL_SCALES.s075,
        roughnessMap: asphaltPatchPbr.roughnessMap,
        roughness: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      wearWarm: new THREE.MeshStandardMaterial({
        color: '#48453f',
        normalMap: asphaltPatchPbr.normalMap,
        normalScale: SHARED_NORMAL_SCALES.s060,
        roughnessMap: asphaltPatchPbr.roughnessMap,
        roughness: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    };
  }, [
    grassTex,
    grassPbr,
    sidewalkTex,
    sidewalkPbr,
    pavingTex,
    pavingPbr,
    asphaltPatchPbr,
    mainRoadTex,
    mainRoadPbr,
    crossRoadTex,
    crossRoadPbr,
    cobbleTex,
  ]);

  useEffect(() => {
    return () => {
      terrainGeo.dispose();
      unitPlaneGeo.dispose();
      mats.grass.dispose();
      mats.sidewalk.dispose();
      mats.paving.dispose();
      mats.parking.dispose();
      mats.mainRoad.dispose();
      mats.crossRoad.dispose();
      mats.cobble.dispose();
      mats.wearDark.dispose();
      mats.wearWarm.dispose();
    };
  }, [terrainGeo, unitPlaneGeo, mats]);

  const street = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    if (street.current) return batchScenery(street.current, 48);
  }, [mats]);

  return (
    <group>
      {/* Continuous physical ground slab at y=0 across the entire 1.2km playable world */}
      <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD} friction={1.0}>
        <CuboidCollider
          args={[WORLD_BOUNDS.playableRadius + 12, 1.0, WORLD_BOUNDS.playableRadius + 12]}
          position={[0, -1.0, 0]}
        />
      </RigidBody>

      {/* Outer 1.2 km × 1.2 km perimeter invisible boundaries */}
      <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
        <CuboidCollider args={[2, 10, WORLD_BOUNDS.playableRadius + 4]} position={[WORLD_BOUNDS.playableRadius + 2, 5, 0]} />
        <CuboidCollider args={[2, 10, WORLD_BOUNDS.playableRadius + 4]} position={[-WORLD_BOUNDS.playableRadius - 2, 5, 0]} />
        <CuboidCollider args={[WORLD_BOUNDS.playableRadius + 4, 10, 2]} position={[0, 5, WORLD_BOUNDS.playableRadius + 2]} />
        <CuboidCollider args={[WORLD_BOUNDS.playableRadius + 4, 10, 2]} position={[0, 5, -WORLD_BOUNDS.playableRadius - 2]} />
      </RigidBody>

      {/* Static building colliders generated directly from shared layout */}
      <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
        {BUILDING_COLLIDERS.map((b) => (
          <CuboidCollider
            key={b.id}
            args={[b.width * 0.5, b.height * 0.5, b.depth * 0.5]}
            position={[b.x, b.height * 0.5, b.z]}
          />
        ))}
      </RigidBody>

      {/* Static street obstacle colliders (Chowk guardrails, vendor carts, poles, parked prop bikes, bollards) */}
      <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
        {STREET_OBSTACLE_COLLIDERS.map((ob) => (
          <CuboidCollider
            key={ob.id}
            args={[ob.halfW, ob.halfH, ob.halfD]}
            position={[ob.x, ob.halfH, ob.z]}
            rotation={[0, ob.yaw, 0]}
          />
        ))}
      </RigidBody>

      {/* Clean concrete/slate town ground plane (sits cleanly beneath roads & aligns with outer chunks) */}
      <mesh geometry={terrainGeo} position={[0, -0.026, 0]} receiveShadow>
        <meshStandardMaterial
          map={groundTex}
          normalMap={groundPbr.normalMap}
          normalScale={SHARED_NORMAL_SCALES.s045}
          roughnessMap={groundPbr.roughnessMap}
          aoMap={groundPbr.aoMap}
          aoMapIntensity={0.75}
          color={ATMOSPHERE_PALETTE.groundTint}
          roughness={1.0}
          metalness={0.0}
          polygonOffset
          polygonOffsetFactor={1}
        />
      </mesh>

      {/* Lush green grass lawns framing the town core outskirts so zero barren ground shows */}
      {[
        { x: -115, z: -100, w: 120, d: 120 },
        { x: 115, z: -100, w: 120, d: 120 },
        { x: -115, z: 100, w: 120, d: 120 },
        { x: 115, z: 100, w: 120, d: 120 },
        { x: 0, z: -118, w: 130, d: 110 },
        { x: 0, z: 118, w: 130, d: 110 },
        { x: 42, z: -48, w: 58, d: 24 },
        { x: -18, z: 42, w: 56, d: 26 },
      ].map((lawn, idx) => (
        <mesh
          key={`core_lawn_${idx}`}
          geometry={unitPlaneGeo}
          material={mats.grass}
          position={[lawn.x, 0.004, lawn.z]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          scale={[lawn.w, lawn.d, 1]}
          receiveShadow
        />
      ))}

      <group ref={street}>
      {/* Concrete sidewalks flanking Main East-West Road */}
      {[
        { x: -69.525, z: -7, w: 6.95, d: 2 },
        { x: -56, z: -7, w: 11.9, d: 2 },
        { x: -16.7, z: -7, w: 58.6, d: 2 },
        { x: 48.2, z: -7.0, w: 49.6, d: 2.0 },
        { x: -69.525, z: 7, w: 6.95, d: 2 },
        { x: -24.675, z: 7, w: 74.55, d: 2 },
        { x: 48.2, z: 7.0, w: 49.6, d: 2.0 },
      ].map((sw, idx) => (
        <mesh
          key={`sw_ew_${idx}`}
          geometry={unitPlaneGeo}
          material={mats.sidewalk}
          position={[sw.x, 0.02, sw.z]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          scale={[sw.w, sw.d, 1]}
          receiveShadow
        />
      ))}

      {/* Concrete sidewalks flanking North-South Cross Road */}
      {[
        { x: 11.6, z: -31, w: 2.0, d: 50 },
        { x: 11.6, z: 29, w: 2.0, d: 46 },
        { x: 24.4, z: -31, w: 2.0, d: 50 },
        { x: 24.4, z: 29, w: 2.0, d: 46 },
      ].map((sw, idx) => (
        <mesh
          key={`sw_ns_${idx}`}
          geometry={unitPlaneGeo}
          material={mats.sidewalk}
          position={[sw.x, 0.02, sw.z]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          scale={[sw.w, sw.d, 1]}
          receiveShadow
        />
      ))}

      {/* Main East-West Multi-Lane Town Road (exact 12.0m match with ew_main_spine) */}
      <mesh
        geometry={unitPlaneGeo}
        material={mats.mainRoad}
        position={[ROAD_SEGMENTS[0].x, 0.028, ROAD_SEGMENTS[0].z]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[ROAD_SEGMENTS[0].width, ROAD_SEGMENTS[0].depth, 1]}
        receiveShadow
      />

      {/* North-South Multi-Lane Cross Road (exact 10.8m match with ns_chowk_artery) */}
      <mesh
        geometry={unitPlaneGeo}
        material={mats.crossRoad}
        position={[18, 0.032, -2]}
        rotation={[-Math.PI * 0.5, 0, Math.PI * 0.5]}
        scale={[108, 10.8, 1]}
        receiveShadow
      />

      {/* Rain-gated wet-road puddle sheen (strictly hidden on dry streets) */}


      {/* Clean Central Chowk Junction Apron & Crosswalk Stripes */}
      <mesh
        geometry={unitPlaneGeo}
        position={[18, 0.036, 0]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[11.8, 12.8, 1]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#2f3439"
          normalMap={asphaltPatchPbr.normalMap}
          normalScale={SHARED_NORMAL_SCALES.s060}
          roughnessMap={asphaltPatchPbr.roughnessMap}
          aoMap={asphaltPatchPbr.aoMap}
          aoMapIntensity={0.85}
          roughness={1.0}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      {/* Stop bars on the approaching half of each left-hand traffic lane. */}
      {[-1,1].map(dir => <group key={'bar'+dir} position={[18,.043,0]}>
        <mesh geometry={unitPlaneGeo} material={mats.crosswalk} position={[-dir*6.45,0,-dir*3]}
          rotation={[-Math.PI/2,0,0]} scale={[.28,5.6,1]}/>
        <mesh geometry={unitPlaneGeo} material={mats.crosswalk} position={[dir*2.7,0,-dir*6.95]}
          rotation={[-Math.PI/2,0,0]} scale={[5,.28,1]}/>
      </group>)}
      {/* Central Chowk Zebra Crosswalk Stripes (reusing shared unitPlaneGeo & shared crosswalk material) */}
      {[-3.2, -1.6, 0, 1.6, 3.2].map((off) => (
        <group key={`chowk_cw_${off}`} position={[18, 0.041, 0]}>
          <mesh geometry={unitPlaneGeo} material={mats.crosswalk} position={[off, 0, 5.2]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[0.72, 1.75, 1]} />
          <mesh geometry={unitPlaneGeo} material={mats.crosswalk} position={[off, 0, -5.2]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[0.72, 1.75, 1]} />
          <mesh geometry={unitPlaneGeo} material={mats.crosswalk} position={[4.7, 0, off]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[1.75, 0.72, 1]} />
          <mesh geometry={unitPlaneGeo} material={mats.crosswalk} position={[-4.7, 0, off]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[1.75, 0.72, 1]} />
        </group>
      ))}

      {/* Tripathi Haveli driveway apron */}
      <mesh
        geometry={unitPlaneGeo}
        material={mats.paving}
        position={[42, 0.03, -11.5]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[7.6, 14, 1]}
        receiveShadow
      />

      {/* Tripathi Haveli courtyard paving */}
      <mesh
        geometry={unitPlaneGeo}
        material={mats.paving}
        position={[42, 0.026, -24.5]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[30, 22, 1]}
        receiveShadow
      />

      {/* Police Station driveway & courtyard paving */}
      <mesh
        geometry={unitPlaneGeo}
        material={mats.paving}
        position={[38, 0.026, 14.2]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[22, 18, 1]}
        receiveShadow
      />

      {/* Clean asphalt vehicle parking bays */}
      {PARKING_ZONES.map((z) => (
        <mesh
          key={z.id}
          geometry={unitPlaneGeo}
          material={mats.parking}
          position={[z.x, 0.024, z.z]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          scale={[z.width, z.depth, 1]}
          receiveShadow
        />
      ))}

      {/* Raised Indian concrete kerb segments flanking Main East-West Road (skipping Chowk & driveways) */}
      {[
        { x: -69, z: -6.05, len: 5.9, axis: 'x' as const },
        { x: -56, z: -6.05, len: 11.9, axis: 'x' as const },
        { x: -17.2, z: -6.05, len: 57.6, axis: 'x' as const },
        { x: 52.8, z: -6.05, len: 14.0, axis: 'x' as const },
        { x: -69, z: 6.05, len: 5.9, axis: 'x' as const },
        { x: -25.175, z: 6.05, len: 73.55, axis: 'x' as const },
        { x: 52.8, z: 6.05, len: 14.0, axis: 'x' as const },
        { x: 12.55, z: -31.0, len: 48.0, axis: 'z' as const },
        { x: 23.45, z: -31.0, len: 48.0, axis: 'z' as const },
        { x: 12.55, z: 29.0, len: 44.0, axis: 'z' as const },
        { x: 23.45, z: 29.0, len: 44.0, axis: 'z' as const },
      ].map((seg, si) => {
        const count = Math.max(2, Math.floor(seg.len / 4));
        const pieceLen = seg.len / count;
        return Array.from({ length: count }).map((_, pi) => {
          const off = -seg.len * 0.5 + (pi + 0.5) * pieceLen;
          const kx = seg.axis === 'x' ? seg.x + off : seg.x;
          const kz = seg.axis === 'z' ? seg.z + off : seg.z;
          return (
            <mesh
              key={`kerb_${si}_${pi}`}
              geometry={unitBoxGeo}
              material={pi % 2 === 0 ? mats.kerbYellow : mats.kerbDark}
              position={[kx, 0.075, kz]}
              scale={seg.axis === 'x' ? [pieceLen - 0.02, 0.14, 0.22] : [0.22, 0.14, pieceLen - 0.02]}
              receiveShadow
            />
          );
        });
      })}

      {/* Visual-only yellow/black painted rumble strips approaching Main Chowk & Mirzapur Thana */}
      {[
        { x: 7.4, z: 0, rot: 0, len: 11.0 },
        { x: 28.6, z: 0, rot: 0, len: 11.0 },
        { x: 18.0, z: -10.8, rot: Math.PI * 0.5, len: 9.8 },
        { x: 18.0, z: 10.8, rot: Math.PI * 0.5, len: 9.8 },
        { x: 35.8, z: 0, rot: 0, len: 11.0 },
      ].map((rs, idx) => (
        <group key={`rumble_${idx}`} position={[rs.x, 0.039, rs.z]} rotation={[0, rs.rot, 0]}>
          {[-0.45, 0, 0.45].map((off, bi) => (
            <mesh
              key={bi}
              geometry={unitPlaneGeo}
              material={bi === 1 ? mats.kerbDark : mats.rumbleYellow}
              position={[off, 0, 0]}
              rotation={[-Math.PI * 0.5, 0, 0]}
              scale={[0.24, rs.len, 1]}
            />
          ))}
        </group>
      ))}

      {/* Crisp painted parking bay stall lines replacing legacy diamond ring */}
      {PARKING_ZONES.map((z) => {
        const halfW = z.width * 0.46;
        const halfD = z.depth * 0.44;
        return (
          <group key={`stall_${z.id}`} position={[z.x, 0.043, z.z]}>
            <mesh geometry={unitPlaneGeo} material={mats.stallLine} position={[0, 0, halfD]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[z.width * 0.92, 0.12, 1]} />
            <mesh geometry={unitPlaneGeo} material={mats.stallLine} position={[0, 0, -halfD]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[z.width * 0.92, 0.12, 1]} />
            <mesh geometry={unitPlaneGeo} material={mats.stallLine} position={[-halfW, 0, 0]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[0.12, z.depth * 0.88, 1]} />
            <mesh geometry={unitPlaneGeo} material={mats.stallLine} position={[halfW, 0, 0]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[0.12, z.depth * 0.88, 1]} />
          </group>
        );
      })}

      {/* Old bazaar cobble paving strip & warm dusty tan-grey earth shoulders */}
      <mesh
        geometry={unitPlaneGeo}
        material={mats.cobble}
        position={[-10.2, 0.021, -8.8]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[38.5, 3.2, 1]}
        receiveShadow
      />
      <mesh
        geometry={unitPlaneGeo}
        material={mats.cobble}
        position={[-8.8, 0.021, 9.6]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[22.0, 4.4, 1]}
        receiveShadow
      />
      {[
        { x: -30, z: -8.35, w: 80, d: 1.4 },
        { x: -30, z: 8.35, w: 80, d: 1.4 },
        { x: 48, z: -8.35, w: 46, d: 1.4 },
        { x: 48, z: 8.35, w: 46, d: 1.4 },
      ].map((sh, idx) => (
        <mesh
          key={`dust_sh_${idx}`}
          geometry={unitPlaneGeo}
          material={mats.dustShoulder}
          position={[sh.x, 0.015, sh.z]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          scale={[sh.w, sh.d, 1]}
          receiveShadow
        />
      ))}

      {/* Roadside iron drainage grates recessed along kerbs */}
      {[-22, -8, 4, 30, 44].map((gx, gi) => (
        <group key={`drain_${gi}`}>
          <mesh
            geometry={unitPlaneGeo}
            material={mats.drainGrate}
            position={[gx, 0.036, -5.65]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[0.92, 0.42, 1]}
          />
          <mesh
            geometry={unitPlaneGeo}
            material={mats.drainGrate}
            position={[gx, 0.036, 5.65]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[0.92, 0.42, 1]}
          />
        </group>
      ))}

      {/* Shallow weathered tar repair patches & micro asphalt unevenness flush with roads */}
      {ASPHALT_WEAR_PATCHES.map((p, idx) => (
        <mesh
          key={`road_wear_${idx}`}
          geometry={unitPlaneGeo}
          material={p.dark ? mats.wearDark : mats.wearWarm}
          position={[p.x, 0.034, p.z]}
          rotation={[-Math.PI * 0.5, 0, p.rot]}
          scale={[p.w, p.d, 1]}
          receiveShadow
        />
      ))}

      </group>
      <WetRoadPuddles />
      {/* Signature Mirzapur Ghanta Ghar (Clock Tower) Chauraha plaza landmark */}
      <GhantaGharMonument
        shadowsEnabled={shadowsEnabled}
        timeOfDay={timeOfDay}
        pavingMat={mats.paving}
      />

      <BuildingModels shadowsEnabled={shadowsEnabled} timeOfDay={timeOfDay} />
      <AmbientProps shadowsEnabled={shadowsEnabled} />
      <AtmosphereDetails />
    </group>
  );
}
