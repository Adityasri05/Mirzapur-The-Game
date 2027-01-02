import {streetMap} from './streetArt';
import { batchTown } from '../../world/occlusion';
import { useLayoutEffect, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SKYLINE_SILHOUETTES, createSeededRng } from '../../systems/environmentArt';
import { getSharedStandardMaterial, getSharedUnitGeo, getSharedTexturedMaterial } from '../../engine/materialRegistry';
import { LANDMARK_LOCATIONS } from '../../data/worldLayout';

const STEAM_COUNT = 28;
const LITTER_COUNT = 160;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function createSoftSteamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(248,244,235,0.45)');
  grad.addColorStop(0.55, 'rgba(240,235,224,0.16)');
  grad.addColorStop(1, 'rgba(240,235,224,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight atmospheric world details for Intel iGPU budgets:
 * - Rising tea-stall & highway dhaba steam plumes (depth-tested soft sprites)
 * - Subtle instanced street litter (dusty paper scraps/leaves near kerbs & alleys)
 * - Distant original domed / masonry arch skyline silhouettes around the perimeter
 */
export function AtmosphereDetails() {
  const skyline=useRef<THREE.Group>(null);
  useLayoutEffect(()=>{
    if(skyline.current)return batchTown(skyline.current,60);
  },[]);
  const steamRef = useRef<THREE.InstancedMesh>(null);
  const litterRef = useRef<THREE.InstancedMesh>(null);

  const steamTex = useMemo(() => createSoftSteamTexture(), []);
  const steamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: steamTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [steamTex],
  );

  const steamSeeds = useMemo(() => {
    const rng = createSeededRng(4242);
    const sources = [
      { x: LANDMARK_LOCATIONS.teaStall.x - 0.95, y: 1.52, z: LANDMARK_LOCATIONS.teaStall.z - 0.45 },
      { x: -135, y: 1.45, z: 368.5 }, // highway dhaba tandoor steam
    ];
    return Array.from({ length: STEAM_COUNT }).map((_, i) => {
      const src = i < 18 ? sources[0] : sources[1];
      return {
        sx: src.x + (rng() - 0.5) * 0.28,
        sy: src.y,
        sz: src.z + (rng() - 0.5) * 0.28,
        phase: rng(),
        speed: 0.26 + rng() * 0.22,
        driftX: (rng() - 0.5) * 0.38,
        driftZ: (rng() - 0.5) * 0.25,
      };
    });
  }, []);

  const litterTransforms = useMemo(() => {
    const rng = createSeededRng(9091);
    const palette = ['#c9bea7', '#9e8f75', '#b5aa94', '#7e8064', '#ad9c82'];
    const items: Array<{ x: number; z: number; yaw: number; sx: number; sz: number; col: string }> = [];
    for (let i = 0; i < LITTER_COUNT; i++) {
      // Cluster subtly along town core kerbs & bazaar/residential alleys
      const band = rng();
      let x = 0;
      let z = 0;
      if (band < 0.5) {
        x = -34 + rng() * 72;
        z = (rng() > 0.5 ? 1 : -1) * (6.2 + rng() * 2.4);
      } else if (band < 0.8) {
        x = -28 + rng() * 38;
        z = 11.5 + rng() * 14;
      } else {
        x = 12.2 + (rng() > 0.5 ? 0 : 11.5) + (rng() - 0.5) * 1.4;
        z = -38 + rng() * 76;
      }
      items.push({
        x,
        z,
        yaw: rng() * Math.PI * 2,
        sx: 0.14 + rng() * 0.18,
        sz: 0.1 + rng() * 0.14,
        col: palette[i % palette.length],
      });
    }
    return items;
  }, []);

  useEffect(() => {
    if (!litterRef.current) return;
    litterTransforms.forEach((lt, i) => {
      _dummy.position.set(lt.x, 0.046, lt.z);
      _dummy.rotation.set(-Math.PI * 0.5, 0, lt.yaw);
      _dummy.scale.set(lt.sx, lt.sz, 1);
      _dummy.updateMatrix();
      litterRef.current!.setMatrixAt(i, _dummy.matrix);
      _color.set(lt.col);
      litterRef.current!.setColorAt(i, _color);
    });
    litterRef.current.instanceMatrix.needsUpdate = true;
    if (litterRef.current.instanceColor) litterRef.current.instanceColor.needsUpdate = true;
    litterRef.current.computeBoundingSphere();
  }, [litterTransforms]);

  useEffect(() => {
    return () => {
      steamTex.dispose();
      steamMat.dispose();
    };
  }, [steamTex, steamMat]);

  useFrame(({ clock, camera }) => {
    if (!steamRef.current) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < STEAM_COUNT; i++) {
      const s = steamSeeds[i];
      const life = (t * s.speed + s.phase) % 1;
      const rise = life * 2.15;
      const scale = 0.24 + life * 0.62;
      _dummy.position.set(
        s.sx + s.driftX * life + Math.sin(t * 1.4 + s.phase * 6.28) * 0.12 * life,
        s.sy + rise,
        s.sz + s.driftZ * life,
      );
      _dummy.lookAt(camera.position);
      _dummy.scale.set(scale, scale, 1);
      _dummy.updateMatrix();
      steamRef.current.setMatrixAt(i, _dummy.matrix);
    }
    steamRef.current.instanceMatrix.needsUpdate = true;
  });

  const planeGeo = getSharedUnitGeo('plane');
  const boxGeo = getSharedUnitGeo('box');
  const cyl10Geo = getSharedUnitGeo('cyl10');
  const sph10Geo = getSharedUnitGeo('sphere10');
  const litterMat = getSharedStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -5,
  });

  return (
    <group name="atmosphere_details">
      {/* Rising kettle & dhaba steam */}
      <instancedMesh
        ref={steamRef}
        args={[planeGeo, steamMat, STEAM_COUNT]}
        frustumCulled={false}
      />

      {/* Subtle instanced street litter along kerbs & alleys */}
      <instancedMesh
        ref={litterRef}
        args={[planeGeo, litterMat, LITTER_COUNT]}
      />

      {/* Distant original domed & masonry-arch skyline silhouettes along horizons */}
      <group ref={skyline} name="skyline">
      {SKYLINE_SILHOUETTES.map((sil) => {
        const bodyMat = getSharedTexturedMaterial('riverside_'+sil.id,()=>new THREE.MeshStandardMaterial({
          color:sil.color,roughness:.94,map:streetMap(Math.min(5,Math.round(sil.height/3.6)))
        }));
        const trimMat = getSharedStandardMaterial({ color: sil.trimColor, roughness: 0.9 });
        return (
          <group
            key={sil.id}
            position={[sil.x, 0, sil.z]}
            rotation={[0, sil.yaw, 0]}
          >
            <mesh
              geometry={boxGeo}
              material={bodyMat}
              position={[0, sil.height * 0.5, 0]}
              scale={[sil.width, sil.height, sil.depth]}
            />
            <mesh
              geometry={boxGeo}
              material={trimMat}
              position={[0, sil.height + 0.6, 0]}
              scale={[sil.width + 1.4, 1.2, sil.depth + 1.2]}
            />
            {sil.kind === 'domed_pavilion' && (
              <group position={[0, sil.height + 1.0, 0]}>
                <mesh geometry={cyl10Geo} material={bodyMat} position={[0, 3.0, 0]} scale={[4.8, 6.0, 4.8]} />
                <mesh geometry={sph10Geo} material={trimMat} position={[0, 6.2, 0]} scale={[5.2, 4.8, 5.2]} />
              </group>
            )}
            {sil.kind === 'minaret_pair' &&
              [-sil.width * 0.34, sil.width * 0.34].map((mx, mi) => (
                <group key={mi} position={[mx, sil.height + 1.0, 0]}>
                  <mesh geometry={cyl10Geo} material={bodyMat} position={[0, 7.5, 0]} scale={[2.1, 15, 2.1]} />
                  <mesh geometry={sph10Geo} material={trimMat} position={[0, 15.2, 0]} scale={[2.5, 2.6, 2.5]} />
                </group>
              ))}
            {sil.kind === 'arch_arcade' &&
              [-0.3, 0, 0.3].map((af, ai) => (
                <mesh
                  key={ai}
                  geometry={cyl10Geo}
                  material={trimMat}
                  position={[sil.width * af, sil.height + 2.2, 0]}
                  scale={[2.6, 4.4, 2.6]}
                />
              ))}
            {sil.kind === 'stepped_haveli' && (
              <mesh
                geometry={boxGeo}
                material={bodyMat}
                position={[0, sil.height + 3.4, 0]}
                scale={[sil.width * 0.56, 6.8, sil.depth * 0.78]}
              />
            )}
          </group>
        );
      })}
      </group>
    </group>
  );
}
