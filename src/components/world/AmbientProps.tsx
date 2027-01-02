import {batchTown} from '../../world/occlusion';
import { isPointOnRoad } from '../../world/roadNetwork';
import { buildChunkData } from '../../world/chunkData';
import { worldToChunk } from '../../world/worldConfig';
import { useLayoutEffect,useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  ROAD_SEGMENTS,
  ELECTRICITY_POLES,
  PARKED_PROP_BIKES,
  groundHeightAt,
} from '../../data/worldLayout';
import {
  CHOWK_BOLLARD_SPOTS,
  CHOWK_GUARDRAILS,
  TREE_GUARD_SPOTS,
  VENDOR_CART_SPECS,
} from '../../data/streetObstacles';
import {
  ensureAoUv,
  getPlasterPbrMaps,
  sharedAtmosphereUniforms,
  valueNoise3D,
} from '../../systems/pbrMaps';
import {
  applyUnifiedFoliageSSS,
  getSharedStandardMaterial,
  getSharedUnitGeo,
} from '../../engine/materialRegistry';
import { SHARED_NORMAL_SCALES } from '../../engine/rendererConfig';
import { VehicleMesh } from '../actors/VehicleMesh';

interface AmbientPropsConfig {
  shadowsEnabled: boolean;
}

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates an organic multi-lobe canopy cluster displaced with 3D procedural fBM noise.
 */
function createSculptedCanopyGeometry(radius: number, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = valueNoise3D(v.x * 0.8 + 10, v.y * 0.8, v.z * 0.8 + 4, 37);
    const n2 = valueNoise3D(v.x * 1.65, v.y * 1.65 + 7, v.z * 1.65, 83) * 0.36;
    const disp = 0.65 + n1*.48 + n2*.76;
    v.multiplyScalar(disp);
    v.y *= 0.74; // wide spreading Indian neem/banyan silhouette
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const normal=geo.attributes.normal, n=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).normalize();
    n.fromBufferAttribute(normal,i).lerp(v,.62).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  return ensureAoUv(geo);
}

/**
 * Flared root trunk profile via LatheGeometry so trees meet the ground organically.
 */
function createFlaredTrunkGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.42, 0.45),
    new THREE.Vector2(0.32, 1.3),
    new THREE.Vector2(0.28, 2.5),
    new THREE.Vector2(0.21, 3.85),
    new THREE.Vector2(0.14, 4.35),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return ensureAoUv(geo);
}

/**
 * Builds a crisp curved grass blade for GPU instancing across town park lawns.
 */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.14, 0.48, 1, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + 0.24; // pivot at root y=0
    const t = y / 0.48;
    const taper = 1 - t * 0.88;
    const bend = t * t * 0.13;
    pos.setXYZ(i, x * taper, y, bend);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Detailed wooden vendor cart ("Thela") with spoked wheels, push handles, umbrella canopy & produce baskets.
 */
const _cartWheelGeo = new THREE.TorusGeometry(0.38, 0.045, 8, 16);

export function VendorCart({
  x,
  z,
  accent,
  shadowsEnabled,
}: {
  x: number;
  z: number;
  accent: string;
  shadowsEnabled: boolean;
}) {
  const boxGeo = getSharedUnitGeo('box');
  const cyl8Geo = getSharedUnitGeo('cyl8');
  const cyl10Geo = getSharedUnitGeo('cyl10');
  const sphere8Geo = getSharedUnitGeo('sphere8');
  const cone8Geo = getSharedUnitGeo('cone8');

  const woodDeckMat = getSharedStandardMaterial({ color: '#68482e', roughness: 0.88 });
  const woodRailMat = getSharedStandardMaterial({ color: '#583d27', roughness: 0.9 });
  const woodHandleMat = getSharedStandardMaterial({ color: '#5a3f28', roughness: 0.9 });
  const woodLegMat = getSharedStandardMaterial({ color: '#4a3320', roughness: 0.9 });
  const wheelRimMat = getSharedStandardMaterial({ color: '#3b2c20', roughness: 0.88 });
  const wheelSpokeMat = getSharedStandardMaterial({ color: '#4e3927', roughness: 0.88 });
  const axleMat = getSharedStandardMaterial({ color: '#36393d', metalness: 0.7, roughness: 0.45 });
  const hubMat = getSharedStandardMaterial({ color: '#2a2d30', metalness: 0.6, roughness: 0.5 });
  const basketMat = getSharedStandardMaterial({ color: '#8f7248', roughness: 0.94 });
  const poleMat = getSharedStandardMaterial({ color: '#454a4f', metalness: 0.65, roughness: 0.45 });
  const canopyMat = getSharedStandardMaterial({ color: accent, roughness: 0.86 });

  return (
    <group position={[x, 0, z]}>
      <mesh geometry={boxGeo} material={woodDeckMat} position={[0, 0.9, 0]} scale={[2.2, 0.16, 1.24]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={boxGeo} material={woodRailMat} position={[0, 1.02, -0.58]} scale={[2.2, 0.14, 0.08]} />
      <mesh geometry={boxGeo} material={woodRailMat} position={[0, 1.02, 0.58]} scale={[2.2, 0.14, 0.08]} />
      <mesh geometry={cyl8Geo} material={axleMat} position={[0, 0.42, 0]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.04, 1.48, 0.04]} />
      {[-0.45, 0.45].map((hz, i) => (
        <mesh key={i} geometry={boxGeo} material={woodHandleMat} position={[1.38, 0.88, hz]} rotation={[0, 0, -0.14]} scale={[0.7, 0.07, 0.07]} />
      ))}
      {[-0.42, 0.42].map((lz, i) => (
        <mesh key={i} geometry={boxGeo} material={woodLegMat} position={[0.92, 0.44, lz]} scale={[0.08, 0.88, 0.08]} />
      ))}
      {[-0.72, 0.72].map((wz) => (
        <group key={wz} position={[-0.18, 0.42, wz]}>
          <mesh geometry={_cartWheelGeo} material={wheelRimMat} />
          <mesh geometry={boxGeo} material={wheelSpokeMat} scale={[0.72, 0.05, 0.05]} />
          <mesh geometry={boxGeo} material={wheelSpokeMat} rotation={[0, 0, Math.PI * 0.5]} scale={[0.72, 0.05, 0.05]} />
          <mesh geometry={cyl10Geo} material={hubMat} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.08, 0.09, 0.08]} />
        </group>
      ))}
      {[
        { ox: -0.66, color: '#b53f2e' },
        { ox: -0.1, color: '#c48532' },
        { ox: 0.46, color: '#4d733d' },
      ].map((b, bi) => (
        <group key={bi} position={[b.ox, 1.06, 0]}>
          <mesh geometry={cyl10Geo} material={basketMat} scale={[0.25, 0.16, 0.25]} />
          <mesh
            geometry={sphere8Geo}
            material={getSharedStandardMaterial({ color: b.color, roughness: 0.78 })}
            position={[0, 0.12, 0]}
            scale={[0.26, 0.156, 0.26]}
          />
        </group>
      ))}
      <mesh geometry={cyl8Geo} material={poleMat} position={[0, 1.78, 0]} scale={[0.038, 1.68, 0.038]} />
      <mesh geometry={cone8Geo} material={canopyMat} position={[0, 2.55, 0]} scale={[1.45, 0.48, 1.45]} castShadow={shadowsEnabled} />
    </group>
  );
}

const GRASS_TUFT_COUNT = 820;

export function AmbientProps({ shadowsEnabled }: AmbientPropsConfig) {
  const fixtures=useRef<THREE.Group>(null);
  useLayoutEffect(()=>{if(fixtures.current)return batchTown(fixtures.current,64)},[shadowsEnabled]);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const foliageARef = useRef<THREE.InstancedMesh>(null);
  const foliageBRef = useRef<THREE.InstancedMesh>(null);
  const foliageCRef = useRef<THREE.InstancedMesh>(null);
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const bollardBodyRef = useRef<THREE.InstancedMesh>(null);
  const bollardBandRef = useRef<THREE.InstancedMesh>(null);

  const barkPbr = useMemo(() => getPlasterPbrMaps(2, 4), []);

  // Multi-tier organic canopy + flared trunk + angled branch geometries
  const canopyAGeo = useMemo(() => createSculptedCanopyGeometry(2.15, 2), []);
  const canopyBGeo = useMemo(() => createSculptedCanopyGeometry(1.75, 2), []);
  const canopyCGeo = useMemo(() => createSculptedCanopyGeometry(1.48, 2), []);
  const trunkGeo = useMemo(() => createFlaredTrunkGeometry(), []);
  const branchGeo = useMemo(() => ensureAoUv(new THREE.CylinderGeometry(0.08, 0.17, 2.2, 7)), []);
  const grassBladeGeo = useMemo(() => createGrassBladeGeometry(), []);

  // Muted, natural Uttar Pradesh neem/banyan foliage palette sharing ONE compiled SSS program
  const foliageAMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: '#466135',
      roughness: 0.78,
      metalness: 0.0,
      normalMap: barkPbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s032,
    });
    applyUnifiedFoliageSSS(m, '#85ad4f', 0.48);
    return m;
  }, [barkPbr]);

  const foliageBMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: '#526f3c',
      roughness: 0.76,
      metalness: 0.0,
    });
    applyUnifiedFoliageSSS(m, '#95bd59', 0.56);
    return m;
  }, []);

  const foliageCMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: '#5c7843',
      roughness: 0.74,
      metalness: 0.0,
    });
    applyUnifiedFoliageSSS(m, '#9ec464', 0.52);
    return m;
  }, []);

  const grassInstMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: '#53733b',
      roughness: 0.74,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = sharedAtmosphereUniforms.uTime;
      shader.uniforms.uSunDir = sharedAtmosphereUniforms.uSunDir;
      shader.uniforms.uSunColor = sharedAtmosphereUniforms.uSunColor;
      shader.uniforms.uNightFactor = sharedAtmosphereUniforms.uNightFactor;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float bendMask = pow(clamp(position.y / 0.48, 0.0, 1.0), 1.6);
          transformed.x += sin(uTime * 2.0 + instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.28) * 0.12 * bendMask;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunColor;
          uniform float uNightFactor;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `gl_FragColor.rgb += vec3(0.12, 0.22, 0.05) * uSunColor * (1.0 - uNightFactor * 0.85) * 0.26;
          #include <dithering_fragment>`,
        );
    };
    m.customProgramCacheKey = () => 'gpu_instanced_grass_sss_v2';
    return m;
  }, []);

  // Curated + rural outskirts neem/banyan tree placements (avoid roads, buildings & spawns)
  const treeTransforms = useMemo(() => {
    const list: Array<{ x: number; z: number; scale: number; tint: number }> = [
      { x: -16, z: 11.5, scale: 1.06, tint: 0 },
      { x: 11, z: 15.5, scale: 0.96, tint: 0.06 },
      { x: 24.5, z: -16.5, scale: 1.12, tint: -0.04 },
      { x: 52, z: 12.5, scale: 1.05, tint: 0.04 },
      { x: 28.5, z: -31, scale: 1.2, tint: -0.06 },
      { x: 54.5, z: -20, scale: 1.14, tint: 0.02 },
      { x: -34, z: -16, scale: 1.1, tint: -0.03 },
      { x: -36, z: 16, scale: 1.05, tint: 0.05 },
      { x: 10, z: -22, scale: 0.92, tint: 0.03 },
      { x: -18, z: 36, scale: 1.15, tint: -0.05 },
      { x: 28, z: 34, scale: 1.02, tint: 0.03 },
    ];
    const rand = seeded(2026);
    for (let i = 0; i < 48; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 48 + rand() * 58;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (Math.abs(z) < 10.5 && Math.abs(x) < 78) continue;
      if (Math.abs(x - 18) < 9.5 && Math.abs(z) < 62) continue;
      if (x > 22 && x < 62 && z > -42 && z < 32) continue;
      list.push({
        x,
        z,
        scale: 0.86 + rand() * 0.52,
        tint: (rand() - 0.5) * 0.12,
      });
    }
    return list.filter(({ x, z }) => {
      const { cx, cz } = worldToChunk(x, z);
      return !buildChunkData(cx, cz).structures.some(s => Math.abs(x - s.x) < s.width / 2 + 2 && Math.abs(z - s.z) < s.depth / 2 + 2) &&
        !isPointOnRoad(x, z, 2.2) &&
        !ROAD_SEGMENTS.some(r => Math.abs(x - r.x) <= r.width / 2 + 2.2 && Math.abs(z - r.z) <= r.depth / 2 + 2.2);
    });
  }, []);

  // GPU-instanced grass tufts blanketing green park edges around town core
  const grassTransforms = useMemo(() => {
    const arr: Array<{ x: number; z: number; s: number; rot: number; tint: number }> = [];
    const rand = seeded(8088);
    let tries = 0;
    while (arr.length < GRASS_TUFT_COUNT && tries < 4000) {
      tries++;
      const x = (rand() - 0.5) * 220;
      const z = (rand() - 0.5) * 220;
      const {cx,cz}=worldToChunk(x,z);
      if (buildChunkData(cx,cz).structures.some(s=>Math.abs(x-s.x)<s.width/2+1 && Math.abs(z-s.z)<s.depth/2+3)) continue;
      if (Math.abs(z) < 10.2 || isPointOnRoad(x, z, 0.8)) continue;
      if (Math.abs(x - 18) < 9.2) continue;
      if (x > -34 && x < 60 && z > -38 && z < 32) continue;
      arr.push({
        x,
        z,
        s: 0.68 + rand() * 0.8,
        rot: rand() * Math.PI,
        tint: (rand() - 0.5) * 0.16,
      });
    }
    return arr;
  }, []);

  // Concrete & painted roadside bollards batched via InstancedMesh with subtle per-instance color variation
  const bollardTransforms = CHOWK_BOLLARD_SPOTS;

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (
      trunkRef.current &&
      branchRef.current &&
      foliageARef.current &&
      foliageBRef.current &&
      foliageCRef.current
    ) {
      treeTransforms.forEach((t, i) => {
        const gy = groundHeightAt(t.x, t.z);
        dummy.position.set(t.x, gy, t.z);
        dummy.rotation.set(0, i * 1.15, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        // Two angled primary branches per tree (instanced 2x count)
        for (let b = 0; b < 2; b++) {
          const bAngle = i * 1.15 + b * Math.PI * 0.88 + 0.4;
          dummy.position.set(
            t.x + Math.cos(bAngle) * 0.48 * t.scale,
            gy + 3.6 * t.scale,
            t.z + Math.sin(bAngle) * 0.48 * t.scale,
          );
          dummy.rotation.set(Math.sin(bAngle) * 0.58, bAngle, -Math.cos(bAngle) * 0.58);
          dummy.scale.set(t.scale * 0.9, t.scale * 0.92, t.scale * 0.9);
          dummy.updateMatrix();
          branchRef.current!.setMatrixAt(i * 2 + b, dummy.matrix);
        }

        // Three offset foliage lobes forming wide natural neem/banyan crowns
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.position.set(t.x, gy + 4.4 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.15, t.scale * 0.86, t.scale * 1.12);
        dummy.updateMatrix();
        foliageARef.current!.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.25 + t.tint * 0.16, 0.28, 0.26 + t.tint * 0.2);
        foliageARef.current!.setColorAt(i, color);

        dummy.position.set(
          t.x + Math.cos(i * 1.4) * 1.35 * t.scale,
          gy + 4.9 * t.scale,
          t.z + Math.sin(i * 1.4) * 1.15 * t.scale,
        );
        dummy.scale.set(t.scale * 0.92, t.scale * 0.78, t.scale * 0.92);
        dummy.updateMatrix();
        foliageBRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.23 + t.tint * 0.16, 0.3, 0.31 + t.tint * 0.2);
        foliageBRef.current!.setColorAt(i, color);

        dummy.position.set(
          t.x - Math.cos(i * 1.4 + 0.8) * 1.2 * t.scale,
          gy + 5.25 * t.scale,
          t.z - Math.sin(i * 1.4 + 0.8) * 1.0 * t.scale,
        );
        dummy.scale.set(t.scale * 0.82, t.scale * 0.72, t.scale * 0.82);
        dummy.updateMatrix();
        foliageCRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.24 + t.tint * 0.14, 0.29, 0.34 + t.tint * 0.2);
        foliageCRef.current!.setColorAt(i, color);
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      branchRef.current.instanceMatrix.needsUpdate = true;
      foliageARef.current.instanceMatrix.needsUpdate = true;
      foliageBRef.current.instanceMatrix.needsUpdate = true;
      foliageCRef.current.instanceMatrix.needsUpdate = true;
      if (foliageARef.current.instanceColor) foliageARef.current.instanceColor.needsUpdate = true;
      if (foliageBRef.current.instanceColor) foliageBRef.current.instanceColor.needsUpdate = true;
      if (foliageCRef.current.instanceColor) foliageCRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
      branchRef.current.computeBoundingSphere();
      foliageARef.current.computeBoundingSphere();
      foliageBRef.current.computeBoundingSphere();
      foliageCRef.current.computeBoundingSphere();
    }

    if (grassRef.current) {
      grassTransforms.forEach((g, i) => {
        dummy.position.set(g.x, 0.0, g.z);
        dummy.rotation.set(0, g.rot, 0);
        dummy.scale.set(g.s, g.s, g.s);
        dummy.updateMatrix();
        grassRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.25 + g.tint * 0.14, 0.3, 0.28 + g.tint * 0.18);
        grassRef.current!.setColorAt(i, color);
      });
      grassRef.current.instanceMatrix.needsUpdate = true;
      if (grassRef.current.instanceColor) grassRef.current.instanceColor.needsUpdate = true;
      grassRef.current.computeBoundingSphere();
    }

    if (bollardBodyRef.current && bollardBandRef.current) {
      bollardTransforms.forEach((b, i) => {
        const gy = groundHeightAt(b.x, b.z);
        dummy.position.set(b.x, gy + 0.38 * b.s, b.z);
        dummy.rotation.set(0, (i * 0.7) % Math.PI, 0);
        dummy.scale.set(0.125, 0.76 * b.s, 0.125);
        dummy.updateMatrix();
        bollardBodyRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.1, 0.08, 0.56 + b.tint);
        bollardBodyRef.current!.setColorAt(i, color);

        dummy.position.set(b.x, gy + 0.56 * b.s, b.z);
        dummy.scale.set(0.132, 0.14 * b.s, 0.132);
        dummy.updateMatrix();
        bollardBandRef.current!.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.11, 0.65, 0.48 + b.tint * 0.45);
        bollardBandRef.current!.setColorAt(i, color);
      });
      bollardBodyRef.current.instanceMatrix.needsUpdate = true;
      bollardBandRef.current.instanceMatrix.needsUpdate = true;
      if (bollardBodyRef.current.instanceColor) bollardBodyRef.current.instanceColor.needsUpdate = true;
      if (bollardBandRef.current.instanceColor) bollardBandRef.current.instanceColor.needsUpdate = true;
      bollardBodyRef.current.computeBoundingSphere();
      bollardBandRef.current.computeBoundingSphere();
    }
  }, [treeTransforms, grassTransforms, bollardTransforms]);

  useEffect(() => {
    return () => {
      canopyAGeo.dispose();
      canopyBGeo.dispose();
      canopyCGeo.dispose();
      trunkGeo.dispose();
      branchGeo.dispose();
      grassBladeGeo.dispose();
      foliageAMat.dispose();
      foliageBMat.dispose();
      foliageCMat.dispose();
      grassInstMat.dispose();
    };
  }, [
    canopyAGeo,
    canopyBGeo,
    canopyCGeo,
    trunkGeo,
    branchGeo,
    grassBladeGeo,
    foliageAMat,
    foliageBMat,
    foliageCMat,
    grassInstMat,
  ]);

  // Overhead twin catenary electricity cables with natural sag (strictly >= 6.42m clearance for tall vehicles)
  const wireGeometries = useMemo(() => {
    const pairs: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [7, 8],
      [8, 9],
      // Cross-bazaar feeder spans framing North Indian street skyline cleanly above vehicles
      [0, 7],
      [1, 8],
      [2, 9],
      [3, 9],
    ];
    const geos: THREE.TubeGeometry[] = [];
    pairs.forEach(([aIdx, bIdx], pairIdx) => {
      const a = ELECTRICITY_POLES[aIdx];
      const b = ELECTRICITY_POLES[bIdx];
      const isCrossSpan = pairIdx >= 8;
      const offsets = isCrossSpan ? [-0.35, 0.35] : [-0.65, 0.0, 0.65];
      offsets.forEach((offset, oi) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          const x = THREE.MathUtils.lerp(a.x, b.x, t);
          const z = THREE.MathUtils.lerp(a.z, b.z, t) + offset * 0.35;
          const sag = Math.sin(t * Math.PI) * (isCrossSpan ? 0.58 + oi * 0.16 : 0.66 + oi * 0.12);
          pts.push(new THREE.Vector3(x + offset * 0.25, Math.max(6.42, 7.36 - sag), z));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        geos.push(new THREE.TubeGeometry(curve, 12, isCrossSpan ? 0.017 : 0.02, 6, false));
      });
    });
    return geos;
  }, []);

  useEffect(() => {
    return () => {
      wireGeometries.forEach((g) => g.dispose());
    };
  }, [wireGeometries]);

  const wireMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.62, metalness: 0.38 }),
    [],
  );

  useEffect(() => {
    return () => wireMaterial.dispose();
  }, [wireMaterial]);

  const boxGeo = getSharedUnitGeo('box');
  const cyl8Geo = getSharedUnitGeo('cyl8');
  const cyl10Geo = getSharedUnitGeo('cyl10');
  const cyl12Geo = getSharedUnitGeo('cyl12');
  const sphere10Geo = getSharedUnitGeo('sphere10');

  const trunkMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#543f2d',
        normalMap: barkPbr.normalMap,
        roughnessMap: barkPbr.roughnessMap,
        aoMap: barkPbr.aoMap,
        roughness: 0.95,
      }),
    [barkPbr],
  );
  const poleConcreteMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#7e8482',
        normalMap: barkPbr.normalMap,
        roughnessMap: barkPbr.roughnessMap,
        roughness: 0.92,
      }),
    [barkPbr],
  );

  useEffect(() => {
    return () => {
      trunkMat.dispose();
      poleConcreteMat.dispose();
    };
  }, [trunkMat, poleConcreteMat]);

  const branchMat = getSharedStandardMaterial({ color: '#4e3a29', roughness: 0.94 });
  const crossArmMat = getSharedStandardMaterial({ color: '#42474d', metalness: 0.72, roughness: 0.4 });
  const braceMat = getSharedStandardMaterial({ color: '#42474d', metalness: 0.7, roughness: 0.42 });
  const insulatorMat = getSharedStandardMaterial({ color: '#c9c6be', roughness: 0.28, metalness: 0.1 });
  const transformerMat = getSharedStandardMaterial({ color: '#48525c', metalness: 0.65, roughness: 0.42 });
  const bushingMat = getSharedStandardMaterial({ color: '#b5a998', roughness: 0.35 });
  const benchWoodMat = getSharedStandardMaterial({ color: '#684a31', roughness: 0.88 });
  const benchLegMat = getSharedStandardMaterial({ color: '#34383d', metalness: 0.6, roughness: 0.48 });
  const bollardMat = getSharedStandardMaterial({ color: '#9c968a', roughness: 0.92 });
  const bollardBandMat = getSharedStandardMaterial({ color: '#c9952a', roughness: 0.65 });
  const standMat = getSharedStandardMaterial({ color: '#705136', roughness: 0.9 });
  const matkaMat = getSharedStandardMaterial({ color: '#994b32', roughness: 0.88 });
  const binGreenMat = getSharedStandardMaterial({ color: '#325d42', roughness: 0.62, metalness: 0.28 });
  const binBlueMat = getSharedStandardMaterial({ color: '#2d4e70', roughness: 0.62, metalness: 0.28 });

  return (
    <group>
      {/* Multi-lobe GPU-instanced neem/banyan trees with flared trunks & angled primary branches */}
      <instancedMesh
        ref={trunkRef}
        args={[trunkGeo, trunkMat, treeTransforms.length]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      <instancedMesh
        ref={branchRef}
        args={[branchGeo, branchMat, treeTransforms.length * 2]}
        castShadow={shadowsEnabled}
      />
      <instancedMesh
        ref={foliageARef}
        args={[canopyAGeo, foliageAMat, treeTransforms.length]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      <instancedMesh
        ref={foliageBRef}
        args={[canopyBGeo, foliageBMat, treeTransforms.length]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      <instancedMesh
        ref={foliageCRef}
        args={[canopyCGeo, foliageCMat, treeTransforms.length]}
      />

      {/* GPU-instanced wind-swaying grass tufts across park lawns */}
      <instancedMesh
        ref={grassRef}
        args={[grassBladeGeo, grassInstMat, grassTransforms.length]}
        receiveShadow
      />

      <group ref={fixtures}>
      {/* Detailed concrete electricity poles with cross-arm braces, porcelain insulators & transformers */}
      {ELECTRICITY_POLES.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh geometry={boxGeo} material={poleConcreteMat} position={[0, 3.85, 0]} scale={[0.24, 7.7, 0.24]} castShadow={shadowsEnabled} />
          <mesh geometry={boxGeo} material={crossArmMat} position={[0, 7.25, 0]} scale={[1.9, 0.12, 0.12]} />
          {[-0.45, 0.45].map((bx, bi) => (
            <mesh key={bi} geometry={boxGeo} material={braceMat} position={[bx, 6.95, 0]} rotation={[0, 0, bx > 0 ? 0.65 : -0.65]} scale={[0.05, 0.82, 0.05]} />
          ))}
          {[-0.75, 0, 0.75].map((ix, ii) => (
            <mesh key={ii} geometry={cyl8Geo} material={insulatorMat} position={[ix, 7.42, 0]} scale={[0.058, 0.22, 0.058]} />
          ))}
          {(i === 1 || i === 4) && (
            <group position={[0.42, 5.15, 0]}>
              <mesh geometry={cyl12Geo} material={transformerMat} scale={[0.3, 0.92, 0.3]} castShadow={shadowsEnabled} />
              <mesh geometry={cyl8Geo} material={bushingMat} position={[0, 0.56, 0]} scale={[0.055, 0.22, 0.055]} />
            </group>
          )}
          {i % 2 === 0 && (
            <mesh
              geometry={boxGeo}
              material={transformerMat}
              position={[0.16, 1.75, 0]}
              scale={[0.26, 0.44, 0.34]}
            />
          )}
        </group>
      ))}

      {/* Triple-bundle sagging overhead electricity cables */}
      {wireGeometries.map((geo, i) => (
        <mesh key={i} geometry={geo} material={wireMaterial} />
      ))}

      {/* Detailed Indian street vendor carts ("Thela") near Main Chowk market */}
      {VENDOR_CART_SPECS.map((cart) => (
        <VendorCart key={cart.id} x={cart.x} z={cart.z} accent={cart.accent} shadowsEnabled={shadowsEnabled} />
      ))}

      </group>
      {/* Main Chowk street furniture (GPU-instanced bollards with subtle color variation, dustbins, matka stand) */}
      <instancedMesh
        ref={bollardBodyRef}
        args={[cyl10Geo, bollardMat, bollardTransforms.length]}
        castShadow={shadowsEnabled}
      />
      <instancedMesh
        ref={bollardBandRef}
        args={[cyl10Geo, bollardBandMat, bollardTransforms.length]}
      />
      <group position={[-11.8, 0, 8.9]}>
        <mesh geometry={boxGeo} material={standMat} position={[0, 0.45, 0]} scale={[0.92, 0.9, 0.58]} castShadow={shadowsEnabled} />
        <mesh geometry={sphere10Geo} material={matkaMat} position={[-0.22, 1.08, 0]} scale={[0.2, 0.2, 0.2]} />
        <mesh geometry={sphere10Geo} material={matkaMat} position={[0.22, 1.08, 0]} scale={[0.2, 0.2, 0.2]} />
      </group>
      {[-24.2, 10.6].map((dx, i) => (
        <mesh key={`bin-${i}`} geometry={cyl10Geo} material={i === 0 ? binGreenMat : binBlueMat} position={[dx, 0.42, -5.9]} scale={[0.22, 0.84, 0.22]} castShadow={shadowsEnabled} />
      ))}

      {/* Concrete tree guards around core town roadside trees */}
      {TREE_GUARD_SPOTS.map((tg, i) => (
        <mesh
          key={`tguard-${i}`}
          geometry={cyl8Geo}
          material={bollardMat}
          position={[tg.x, 0.28, tg.z]}
          scale={[0.82, 0.56, 0.82]}
          receiveShadow
        />
      ))}

      {/* Iconic Indian yellow/white highway milestone ("Mirzapur 0 KM") near Chowk approach */}
      <group position={[9.4, 0, -7.2]}>
        <mesh geometry={boxGeo} material={getSharedStandardMaterial({ color: '#e6e1d5', roughness: 0.88 })} position={[0, 0.38, 0]} scale={[0.62, 0.76, 0.24]} castShadow={shadowsEnabled} />
        <mesh geometry={boxGeo} material={bollardBandMat} position={[0, 0.72, 0]} scale={[0.64, 0.28, 0.26]} />
      </group>

      {/* Painted steel pedestrian corner guardrails framing Main Chowk intersection */}
      {CHOWK_GUARDRAILS.map((gr) => (
        <group key={gr.id} position={[gr.x, 0, gr.z]} rotation={[0, gr.rot, 0]}>
          <mesh geometry={boxGeo} material={bollardBandMat} position={[0, 0.86, 0]} scale={[2.4, 0.08, 0.08]} />
          <mesh geometry={boxGeo} material={crossArmMat} position={[0, 0.46, 0]} scale={[2.4, 0.06, 0.06]} />
          <mesh geometry={boxGeo} material={crossArmMat} position={[-1.15, 0.44, 0]} scale={[0.08, 0.88, 0.08]} />
          <mesh geometry={boxGeo} material={crossArmMat} position={[1.15, 0.44, 0]} scale={[0.08, 0.88, 0.08]} />
        </group>
      ))}

      {/* Upgraded parked prop motorcycles & scooters reusing VehicleMesh */}
      {PARKED_PROP_BIKES.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0.06]}>
          <VehicleMesh
            category={i % 2 === 0 ? 'motorcycle' : 'scooter'}
            color={b.color}
            shadowsEnabled={shadowsEnabled}
            showContactShadow={false}
          />
        </group>
      ))}
    </group>
  );
}
