import {RiverLife} from './RiverLife';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { getWaterNormalMap } from '../../systems/pbrMaps';
import { weatherSystem } from '../../systems/weatherSystem';
import { useRenderSettings } from '../../systems/renderSettings';
import { SHARED_NORMAL_SCALES, resolveRendererTierConfig } from '../../engine/rendererConfig';
import { detectLowEndGpu, detectSoftwareWebGl } from '../../systems/softwareGl';
import { useGameStore } from '../../store/useGameStore';

/**
 * Ganga River surface featuring real-time planar mirror reflection (Reflector) on capable GPUs
 * layered with an animated normal-mapped PBR ripple & Fresnel water sheen.
 * Respects runtime `reflectionsEnabled` toggle and automatically falls back to single-pass
 * animated PBR Fresnel sky reflection on low-end GPUs, software WebGL, or 'performance' preset.
 */
export function PlanarWater() {
  const { gl, scene } = useThree();
  const [restoreTick, setRestoreTick] = useState(0);
  const graphicsQuality = useGameStore((s) => s.settings.graphicsQuality);
  const renderSettings = useRenderSettings();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGl(), []);
  const isLowEndGpu = useMemo(() => detectLowEndGpu(), []);
  const tierConfig = useMemo(
    () => resolveRendererTierConfig(graphicsQuality, isSoftwareGl, isLowEndGpu),
    [graphicsQuality, isSoftwareGl, isLowEndGpu],
  );
  const disableReflector = !tierConfig.enableReflector || !renderSettings.reflectionsEnabled;

  const riverBounds = useMemo(() => new THREE.Box3(
    new THREE.Vector3(-1300,-0.05,-584), new THREE.Vector3(1300,0.06,-528)), []);
  const view = useMemo(() => new THREE.Frustum(), []);
  const projection = useMemo(() => new THREE.Matrix4(), []);
  const holderRef = useRef<THREE.Group>(null);
  const waterNormal = useMemo(() => getWaterNormalMap(), []);

  useEffect(() => {
    const canvas = gl.domElement;
    const onRestore = () => setRestoreTick((n) => n + 1);
    canvas.addEventListener('webglcontextrestored', onRestore);
    return () => {
      canvas.removeEventListener('webglcontextrestored', onRestore);
    };
  }, [gl]);

  const reflectorObj = useMemo(() => {
    if (disableReflector) return null;
    try {
      const geo = new THREE.PlaneGeometry(3600, 56);
      const isHigh = tierConfig.tier === 'high';
      const refl = new Reflector(geo, {
        clipBias: 0.004,
        textureWidth: isHigh ? 512 : 384,
        textureHeight: isHigh ? 256 : 192,
        color: 0x6ea0b2,
      });
      const mirror=refl.material as THREE.ShaderMaterial;
      mirror.transparent=true;
      mirror.depthWrite=false;
      mirror.fragmentShader=mirror.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.a=.28;\n#include <tonemapping_fragment>');
      refl.renderOrder=-1;
      refl.rotation.x = -Math.PI * 0.5;
      refl.position.set(0, 0.005, -556);
      return refl;
    } catch {
      return null;
    }
  }, [disableReflector, tierConfig.tier, restoreTick]);

  // A second, independently drifting set of short wind ripples breaks up the
  // long, smooth reflection across the 2.6 km water surface.
  const ripples = useMemo(() => {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d')!;
    let seed=732;
    const next=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<2400;i++){
      const x=next()*512, y=next()*512, length=3+next()*27;
      ctx.strokeStyle=i%3?'rgba(215,249,249,.28)':'rgba(6,50,61,.26)';
      ctx.lineWidth=.8+next()*1.6;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+length/2,y-2,x+length,y+next()*2);ctx.stroke();
    }
    const tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.repeat.set(142,5);tex.anisotropy=4;
    return tex;
  },[]);
  useEffect(()=>()=>ripples.dispose(),[ripples]);
  const surfaceMat = useMemo(
    () =>
      tierConfig.clearcoatEnabled
        ? new THREE.MeshPhysicalMaterial({
            color: disableReflector ? '#216078' : '#1b5a72',
            normalMap: waterNormal,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughness: 0.14,
            metalness: 0.18,
            clearcoat: 1.0,
            clearcoatRoughness: 0.1,
            transparent: true,
            opacity: disableReflector ? 0.46 : 0.34,
            envMapIntensity: 1.45,
            depthWrite: false,
          })
        : new THREE.MeshStandardMaterial({
            color: disableReflector ? '#216078' : '#1b5a72',
            normalMap: waterNormal,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughness: 0.16,
            metalness: 0.24,
            transparent: true,
            opacity: disableReflector ? 0.46 : 0.34,
            envMapIntensity: 1.35,
            depthWrite: false,
          }),
    [disableReflector, tierConfig.clearcoatEnabled, waterNormal],
  );

  useEffect(() => {
    const holder = holderRef.current;
    if (reflectorObj && holder) {
      holder.add(reflectorObj);
      scene.userData.hasRiverReflection=true;
    }
    return () => {
      if (reflectorObj && holder) {
        delete scene.userData.hasRiverReflection;
        holder.remove(reflectorObj);
        reflectorObj.geometry.dispose();
        reflectorObj.dispose();
      }
      surfaceMat.dispose();
    };
  }, [reflectorObj, surfaceMat, scene]);

  useFrame(({camera}, rawDelta) => {
    if(useGameStore.getState().activeInteriorId)return;
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (holderRef.current) holderRef.current.visible = view.intersectsBox(riverBounds);
    const dt = Math.min(rawDelta, 0.05);
    ripples.offset.x = (ripples.offset.x + dt*.026)%1;
    ripples.offset.y = (ripples.offset.y - dt*.034)%1;
    waterNormal.offset.x = (waterNormal.offset.x + dt * 0.035) % 1;
    waterNormal.offset.y = (waterNormal.offset.y + dt * 0.016) % 1;
  });

  return (
    <group ref={holderRef} name="ganga_planar_water">
      <RiverLife/>
      <mesh position={[0,-1.3,-556]}>
        <boxGeometry args={[3600,.1,56]}/><meshLambertMaterial color="#438987"/>
      </mesh>
      {[-528,-584].map(z=><mesh key={z} position={[0,-.66,z]}>
        <boxGeometry args={[3600,1.3,.06]}/><meshLambertMaterial color="#675938"/>
      </mesh>)}
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,.018,-556]} renderOrder={1}>
        <planeGeometry args={[3600,56]}/>
        <meshBasicMaterial transparent depthWrite={false} map={ripples}/>
      </mesh>
      {/* Animated PBR normal-mapped water ripple layer */}
      <mesh
        position={[0, 0.014, -556]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        material={surfaceMat}
      >
        <planeGeometry args={[3600, 56]} />
      </mesh>
    </group>
  );
}

/**
 * Curated rain-only puddles placed along central Mirzapur road depressions & chowk edge.
 * Strictly hidden whenever the road is dry (`wetness < 0.22 && rainIntensity < 0.12`)
 * so dry North Indian streets NEVER look mirrored or wet.
 * Uses a fast env-mapped Fresnel sheen approximation with animated rain ripples.
 */
const RAIN_PUDDLE_SPECS: Array<{ x: number; z: number; sx: number; sz: number; rot: number }> = [
  { x: -16, z: 3.1, sx: 4.8, sz: 2.2, rot: 0.14 },
  { x: -2.4, z: -2.9, sx: 5.4, sz: 2.4, rot: -0.08 },
  { x: 14.5, z: 3.4, sx: 6.2, sz: 2.6, rot: 0.22 },
  { x: 21.8, z: -12.5, sx: 3.6, sz: 5.1, rot: -0.18 },
  { x: 34.0, z: 2.6, sx: 5.2, sz: 2.3, rot: 0.05 },
  { x: -34.0, z: -2.5, sx: 4.6, sz: 2.1, rot: -0.12 },
];

function createPuddleAlphaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.84, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(64, 64, 56, 46, 0.2, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function WetRoadPuddles() {
  const renderSettings = useRenderSettings();
  const groupRef = useRef<THREE.Group>(null);
  const waterNormal = useMemo(() => getWaterNormalMap(), []);
  const alphaTex = useMemo(() => createPuddleAlphaTexture(), []);
  const planeGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  const puddleMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#222b33',
        alphaMap: alphaTex,
        normalMap: waterNormal,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughness: 0.06,
        metalness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0,
        envMapIntensity: 1.75,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
      }),
    [alphaTex, waterNormal],
  );

  useEffect(() => {
    return () => {
      planeGeo.dispose();
      alphaTex.dispose();
      puddleMat.dispose();
    };
  }, [planeGeo, alphaTex, puddleMat]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const wetness = weatherSystem.wetness;
    const rain = weatherSystem.rainIntensity;
    const active = renderSettings.reflectionsEnabled && (wetness > 0.22 || rain > 0.12);
    group.visible = active;
    if (!active) return;

    const strength = Math.min(1, Math.max(0, (Math.max(wetness, rain * 0.9) - 0.18) / 0.55));
    puddleMat.opacity = strength * 0.72;
    const rippleAmp = 0.06 + rain * 0.28;
    puddleMat.normalScale.set(rippleAmp, rippleAmp);
  });

  return (
    <group ref={groupRef} name="wet_road_puddles" visible={false}>
      {RAIN_PUDDLE_SPECS.map((p, i) => (
        <mesh
          key={`puddle_${i}`}
          geometry={planeGeo}
          material={puddleMat}
          position={[p.x, 0.044, p.z]}
          rotation={[-Math.PI * 0.5, 0, p.rot]}
          scale={[p.sx, p.sz, 1]}
        />
      ))}
    </group>
  );
}
