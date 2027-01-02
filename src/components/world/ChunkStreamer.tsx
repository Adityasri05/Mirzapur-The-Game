import {awningDepth} from '../../world/roadNetwork';
import {sceneryVehicle,vehicleProps} from '../../world/transportBodies';
import {StreetBatches} from '../../engine/streetBatches';
import {shopFor} from '../../world/shopfronts';
import {submitTown,behindHouse,indexTile,selectWalls,cullTile} from '../../world/occlusion';
import {venueById} from '../../world/venues';
import {CharacterMesh} from '../actors/CharacterMesh';
import {Venue} from './Venue';
import { shell, streetMap } from './streetArt';
import { Component, memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ROAD_LINES } from '../../world/roadNetwork';
import { batchScenery } from '../../engine/batchScenery';
import { useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderCollider, CuboidCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { chunkManager, type LoadedChunkEntry } from '../../world/chunkManager';
import { DISTRICT_MAP, WORLD_CONFIG } from '../../world/worldConfig';
import { liveWorld } from '../../systems/liveWorld';
import { useGameStore } from '../../store/useGameStore';
import {
  getAsphaltTexture,
  getDustyGroundTexture,
  getGrassLawnTexture,
  getMultiLaneAsphaltTexture,
  getShopSignTexture,
  getSidewalkTexture,
  getSoilLawnTexture,
} from '../../systems/textures';
import {
  ensureAoUv,
  getAsphaltPbrMaps,
  getBuildingEmissiveMap,
  getGrassPbrMaps,
  getPlasterPbrMaps,
  getSidewalkPbrMaps,
  getWaterNormalMap,
  valueNoise3D,
  type PbrMapSet,
} from '../../systems/pbrMaps';
import {
  applyRoadWetnessShader,
  applyUnifiedFoliageSSS,
  getSharedBasicMaterial,
  getSharedStandardMaterial,
  getSharedTexturedMaterial,
  getSharedUnitGeo,
  isClearcoatEnabled,
} from '../../engine/materialRegistry';
import { SHARED_NORMAL_SCALES } from '../../engine/rendererConfig';
import { GROUPS_WORLD, GROUPS_VEHICLE, getVehicleCompoundColliders } from '../../engine/physicsGroups';
import { PlanarWater } from './PlanarWater';
import { VehicleMesh } from '../actors/VehicleMesh';
import {
  DrapedAwning,
  DrainPipeAndConduit,
  DryingClothesline,
  HangingMerchandise,
  HindiSignboard,
  JharokhaBalcony,
  RecessedWindow,
  RegionalPropMesh,
  RooftopClutter,
  WallAcUnit,
  getBrickPlinthMaterial,
  getShutterFaceMaterial,
  type FacadeLod,
} from './NorthIndianFacadeKit';
import {
  generateDeterministicPropsForChunk,
  getFacadeProfile,
  hashStringSeed,
  pickSignForStructure,
} from '../../systems/environmentArt';
import { EXTERIOR_SEAT_FURNITURE } from '../../systems/seatRegistry';
import type { ChunkStructureDef, DistrictId } from '../../types/game';

const PROTECTED_SEAT_POINTS = EXTERIOR_SEAT_FURNITURE.map((f) => ({
  x: f.x,
  z: f.z,
  radius: 1.85,
  label: f.id,
}));

const DISTRICT_GROUND_COLOR: Record<DistrictId, string> = {
  main_chowk: '#7e867f',
  residential_mohalla: '#687d5e',
  tripathi_estate: '#527c3f',
  admin_thana: '#6f7e6e',
  industrial_yards: '#6a7276',
  highway_corridor: '#5a7848',
  rural_farmland: '#54803e',
  riverfront_outskirts: '#4f734a',
};

const SIDEWALK_WIDTH = 2.0;
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _chunkBox = new THREE.Box3();
const _minV = new THREE.Vector3();
const _maxV = new THREE.Vector3();

interface SharedAssets {
  boxGeo: THREE.BoxGeometry;
  planeGeo: THREE.PlaneGeometry;
  trunkGeo: THREE.CylinderGeometry;
  canopyGeo: THREE.IcosahedronGeometry;
  groundGeo: THREE.PlaneGeometry;
  cylGeo: THREE.CylinderGeometry;
  domeGeo: THREE.SphereGeometry;
  cartWheelGeo: THREE.TorusGeometry;
  trunkMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshStandardMaterial;
  highwayMat: THREE.MeshStandardMaterial;
  sidewalkMat: THREE.MeshStandardMaterial;
  laneMat: THREE.MeshStandardMaterial;
  junctionMat: THREE.MeshStandardMaterial;
  crosswalkMat: THREE.MeshStandardMaterial;
  medianMat: THREE.MeshStandardMaterial;
  waterMat: THREE.Material;
  bridgeDeckMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  backdropMat: THREE.MeshStandardMaterial;
  fieldGrassTex: THREE.CanvasTexture;
  grassPbr: PbrMapSet;
  plasterPbr: PbrMapSet;
  emissiveFacadeMats: THREE.MeshStandardMaterial[];
  districtGroundMats: Record<DistrictId, THREE.MeshStandardMaterial>;
}

function RoadSignPost({
  title,
  subtitle,
  x,
  z,
  yaw,
  assets,
}: {
  title: string;
  subtitle: string;
  x: number;
  z: number;
  yaw: number;
  assets: SharedAssets;
}) {
  const signMat = useMemo(() => {
    const tex = getShopSignTexture(title, subtitle, '#184e3b', '#f8f5ec', '#e5e2d8');
    return getSharedTexturedMaterial(
      `roadsign|${title}|${subtitle}`,
      () => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
    );
  }, [title, subtitle]);
  const poleMat = getSharedStandardMaterial({ color: '#4a5056', metalness: 0.65, roughness: 0.42 });
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <mesh
        geometry={assets.cylGeo}
        material={poleMat}
        position={[0, 1.7, 0.08]}
        scale={[0.09, 3.4, 0.09]}
      />
      <mesh
        geometry={assets.boxGeo}
        material={signMat}
        position={[0, 3.9, 0.08]}
        scale={[3.4, 1.05, 0.12]}
      />
    </group>
  );
}

// Use the same box, surface and batching pipeline as the adjoining streets.
function ApartmentTower({s,assets,shadow,night}:{s:ChunkStructureDef;assets:SharedAssets;shadow:boolean;night:boolean}){
  const batches=useMemo(()=>{
  const levels=Math.round((s.height-4)/3.3);
  const wall=getSharedStandardMaterial({color:s.color,roughness:.86});
  const frame=getSharedStandardMaterial({color:s.trimColor,metalness:.32,roughness:.52});
  const slab=getSharedStandardMaterial({color:'#eee9da',roughness:.77});
  const glass=getSharedStandardMaterial({color:'#324e61',metalness:.44,roughness:.21});
  const warm=getSharedStandardMaterial({color:'#bc996b',emissive:'#ffb450',emissiveIntensity:1.2});
  const parts=new Map<string,{material:THREE.Material;cast:boolean;transforms:THREE.Matrix4[]}>();
  function block(x:number,y:number,z:number,w:number,h:number,d:number,material:THREE.Material,cast=false){
    const key=material.id+'/'+cast;
    if(!parts.has(key))parts.set(key,{material,cast,transforms:[]});
    parts.get(key)!.transforms.push(new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
  }
  block(0,2,0,17.8,4,14,frame,true);
  block(0,1.6,7.05,6,3.2,.16,glass);
  block(0,1.6,7.15,.1,3.2,.1,slab);
  block(0,3.45,7,8,.26,2,slab,true);
  block(0,4+levels*1.65,0,16,levels*3.3,13,wall,true);
  for(let i=0;i<levels;i++){
    const y=4+3.3*i;
    block(0,y,0,17.5,.24,15.6,slab,true);
    for(const side of [-1,1]){
      for(let bay=-2;bay<=2;bay++){
        const lit=night&&(i*17+bay*7+side+s.x)%5===0;
        block(bay*3,y+1.57,side*6.54,2.34,2.27,.1,lit?warm:glass);
        block(bay*3,y+1.57,side*6.62,.08,2.27,.09,frame);
      }
      block(0,y+1,side*7.65,17.3,.11,.1,frame);
      block(0,y+.5,side*7.65,17.3,.83,.1,wall);
      block(side*8.04,y+1.8,0,.12,1.6,10,glass);
    }
  }
  for(const side of [-1,1]){
    block(side*8.4,4+levels*1.65,0,.52,levels*3.3,3,frame);
    block(side*3.6,1.7,7.64,.34,3.4,.34,slab);
  }
  block(0,s.height,0,18,.4,16,slab,true);
  block(0,s.height+1.4,-1,8,2.8,6,wall,true);
  block(0,s.height+2.9,-1,8.6,.24,6.6,frame);
  return [...parts.values()].map(({material,cast,transforms})=>{
    const mesh=new THREE.InstancedMesh(assets.boxGeo,material,transforms.length);
    transforms.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.castShadow=shadow&&cast;
    mesh.receiveShadow=shadow;
    return mesh;
  });
  },[s,assets,shadow,night]);
  useEffect(()=>()=>{for(const mesh of batches)mesh.dispose()},[batches]);
  return <group position={[s.x,0,s.z]}>
    {batches.map(mesh=><primitive key={mesh.uuid} object={mesh}/>)}
  </group>;
}

function DistrictStructureMesh({
  s,
  districtId,
  assets,
  isDetail,
  isFar,
  shadowsEnabled,
  lightsOn,
}: {
  s: ChunkStructureDef;
  districtId: DistrictId;
  assets: SharedAssets;
  isDetail: boolean;
  isFar: boolean;
  shadowsEnabled: boolean;
  lightsOn: boolean;
}) {
  const facadeLod: FacadeLod = isFar ? 'far' : isDetail ? 'detail' : 'mid';
  const profile = getFacadeProfile(districtId);
  const seed = hashStringSeed(`${s.id}_${s.x}_${s.z}`);
  const roll = (offset: number) => ((seed + offset * 7919) % 100) / 100;
  const awningPick = profile.awningPalette[seed % profile.awningPalette.length];
  const shutterColor = profile.shutterPalette[seed % profile.shutterPalette.length];
  const trimPick = profile.trimPalette[seed % profile.trimPalette.length];
  const showJharokha =
    !isFar &&
    s.kind !== 'warehouse' &&
    s.kind !== 'garage' &&
    s.height >= 4.8 &&
    (s.kind === 'haveli' || roll(1) < profile.jharokhaChance);
  const overhang=useMemo(()=>awningDepth(s),[s]);
  const showDrapedAwning = overhang>.55 &&
    !isFar &&
    s.kind !== 'warehouse' &&
    s.kind !== 'police' &&
    (s.kind === 'shop' || s.kind === 'dhaba' || roll(2) < profile.drapedAwningChance);
  const showAcUnit =
    isDetail &&
    s.height >= 4.2 &&
    s.kind !== 'warehouse' &&
    roll(3) < profile.acUnitChance;
  const showClothesline =
    isDetail &&
    s.height >= 5.2 &&
    s.kind === 'house' &&
    roll(4) < profile.clotheslineChance;
  const showDrainPipe = !isFar && s.height >= 4.0 && roll(5) < profile.drainPipeChance;
  const showTank = !isFar && roll(6) < profile.waterTankChance;
  const showDome =
    !isFar &&
    s.kind !== 'warehouse' &&
    (s.kind === 'haveli' || roll(7) < profile.domeChance);
  const showArchCrown =
    !isFar && s.kind !== 'warehouse' && roll(8) < profile.archCrownChance;
  const showHanging = overhang>=1.8 && isDetail && showDrapedAwning && roll(9) < profile.hangingWaresChance;
  const showHindiSign =
    isDetail &&
    s.kind !== 'pump' &&
    (s.kind === 'shop' || s.kind === 'dhaba' || s.kind === 'garage' || s.kind === 'police' || s.kind === 'warehouse' || roll(10) < 0.45);
  const signSpec = useMemo(() => {
    const base=pickSignForStructure(districtId,s.id);
    if(s.kind!=='shop'||!s.id.startsWith('chk_'))return base;
    const [hindi,subline,bg]=shopFor(s.id);
    return {...base,id:'shop_'+subline,hindi,subline,bg,detail:'Mirzapur',ink:'#fff4cf',style:'board' as const};
  }, [districtId,s.id,s.kind]);

  const variant = Math.abs(Math.round(s.x * 3 + s.z * 7)) % assets.emissiveFacadeMats.length;
  const showWindowGlow =
    lightsOn && !isFar && s.kind !== 'pump' && s.kind !== 'warehouse' && s.height >= 3.2;
  const floors = s.kind === "warehouse" ? 0 : Math.min(4, Math.max(1, Math.round(s.height / 3.6)));
  const wallMat = useMemo(
    () =>
      getSharedTexturedMaterial(
        `chunk_struct|${floors}|${s.color}|${s.kind === 'warehouse' ? 'w' : 'b'}`,
        () =>
          new THREE.MeshStandardMaterial({
            color: s.color, map: floors ? streetMap(floors) : null,
            normalMap: assets.plasterPbr.normalMap,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughnessMap: assets.plasterPbr.roughnessMap,
            aoMap: assets.plasterPbr.aoMap,
            aoMapIntensity: 0.8,
            roughness: 1.0,
            metalness: s.kind === 'warehouse' ? 0.28 : 0.02,
          }),
      ),
    [floors, assets.plasterPbr, s.color, s.kind],
  );
  const trimMat = getSharedStandardMaterial({ color: s.trimColor, roughness: 0.78 });
  const pumpCanopyMat = getSharedStandardMaterial({ color: s.trimColor, roughness: 0.45, metalness: 0.3 });
  const pumpLightMat = getSharedStandardMaterial({ color: '#f5e6c8', emissive: '#ffcf80', emissiveIntensity: 0.4 });
  const pumpPillarMat = getSharedStandardMaterial({ color: '#e6e4de', roughness: 0.6 });
  const pumpIslandMat = getSharedStandardMaterial({ color: '#d43d2f', roughness: 0.5 });
  const haveliDrumMat = getSharedStandardMaterial({ color: '#e5d4b6', roughness: 0.82 });
  const haveliDomeMat = getSharedStandardMaterial({ color: s.trimColor, roughness: 0.68 });
  const haveliPillarMat = getSharedStandardMaterial({ color: '#eee2cb', roughness: 0.76 });
  const policePlinthMat = getSharedStandardMaterial({ color: '#9e3d32', roughness: 0.9 });
  const policePorchMat = getSharedStandardMaterial({ color: '#c94034', roughness: 0.82 });
  const garageShutterMat = getSharedStandardMaterial({ color: '#373c42', metalness: 0.62, roughness: 0.48 });
  const garageFasciaMat = getSharedStandardMaterial({ color: '#9e3226', roughness: 0.7 });
  const dhabaAwningMat = getSharedStandardMaterial({ color: '#9c3e24', roughness: 0.72 });
  const dhabaPoleMat = getSharedStandardMaterial({ color: '#4a3525', roughness: 0.88 });
  const tankMat = getSharedStandardMaterial({ color: '#1f2326', roughness: 0.45 });
  const balconyMat = getSharedStandardMaterial({ color: s.trimColor, roughness: 0.84 });
  const railMat = getSharedStandardMaterial({ color: '#34383d', metalness: 0.45, roughness: 0.55 });
  const whDoorMat = getSharedStandardMaterial({ color: '#3f464c', metalness: 0.65, roughness: 0.46 });
  const whRidgeMat = getSharedStandardMaterial({ color: '#585f66', metalness: 0.5, roughness: 0.55 });
  const doorRingMat = getSharedBasicMaterial({ color: '#e5a93c', transparent: true, opacity: 0.82 });
  const doorMat = getSharedStandardMaterial({
    color: '#3c261b',
    emissive: '#c97b28',
    emissiveIntensity: 0.45,
    roughness: 0.7,
  });

  return (
    <group position={[s.x, 0, s.z]} rotation={[0,s.facesNorth ? Math.PI : 0,0]}>
      {s.kind === 'house' && s.id.startsWith('chk_') && !isFar && (
        <group position={[0,0,s.depth/2]}>
          <mesh geometry={assets.boxGeo} material={trimMat} position={[0,1.27,.11]} scale={[1.76,2.54,.24]} />
          <mesh geometry={assets.boxGeo} material={railMat} position={[0,1.19,.245]} scale={[1.52,2.38,.06]} />
          {[-.37,.37].map(x => <mesh key={x} geometry={assets.boxGeo} material={getSharedStandardMaterial({color: shutterColor})}
            position={[x,1.21,.29]} scale={[.69,2.25,.06]} />)}
          <mesh geometry={assets.boxGeo} material={trimMat} position={[0,2.65,.44]} scale={[2.32,.15,1.12]} />
          <mesh geometry={assets.boxGeo} material={trimMat} position={[0,.12,.55]} scale={[2.1,.24,1.15]} />
          {isDetail && seed % 3 !== 0 && <mesh geometry={assets.boxGeo} material={trimMat}
            position={[s.width*.21,s.height+.95,-s.depth*.72]} scale={[2.8,1.9,2.6]} castShadow={shadowsEnabled} />}
        </group>
      )}
      {s.id.startsWith('chk_') && isDetail && (
        <mesh geometry={assets.planeGeo} material={assets.sidewalkMat}
          position={[0, 0.018, s.depth / 2 + 2.2]} rotation={[-Math.PI / 2, 0, 0]}
          scale={[s.width + 0.4, 4.5, 1]} receiveShadow />
      )}
      {/* Special Petrol Pump Canopy */}
      {s.kind === 'pump' ? (
        <>
          <mesh
            geometry={assets.boxGeo}
            material={pumpCanopyMat}
            position={[0, s.height, 0]}
            scale={[s.width, 0.65, s.depth]}
            castShadow={isDetail && shadowsEnabled}
          />
          <mesh
            geometry={assets.boxGeo}
            material={pumpLightMat}
            position={[0, s.height - 0.36, 0]}
            scale={[s.width - 0.4, 0.14, s.depth - 0.4]}
          />
          {[-1, 1].map((sx) =>
            [-1, 1].map((sz) => (
              <mesh
                key={`${sx}_${sz}`}
                geometry={assets.boxGeo}
                material={pumpPillarMat}
                position={[sx * (s.width * 0.36), s.height * 0.5, sz * (s.depth * 0.34)]}
                scale={[0.45, s.height, 0.45]}
              />
            )),
          )}
          {/* Fuel dispenser islands */}
          {[-3.0, 3.0].map((ix) => (
            <mesh
              key={ix}
              geometry={assets.boxGeo}
              material={pumpIslandMat}
              position={[ix, 1.0, 0]}
              scale={[1.1, 2.0, 0.7]}
            />
          ))}
        </>
      ) : (
        <>
          {/* Primary structural mass with full procedural plaster PBR maps */}
          <mesh
            geometry={floors ? shell : assets.boxGeo}
            material={wallMat}
            position={[0, s.height * 0.5, 0]}
            scale={[s.width, s.height, s.depth]}
            castShadow={isDetail && shadowsEnabled}
            receiveShadow={isDetail}
          />

          {/* Warm procedural emissive window facades on front/back walls at dusk & night (zero roof bleed) */}
          {showWindowGlow && (
            <>
              <mesh
                geometry={assets.planeGeo}
                position={[0, s.height * 0.5, s.depth * 0.5 + 0.035]}
                scale={[s.width * 0.92, s.height * 0.88, 1]}
                material={assets.emissiveFacadeMats[variant]}
              />
              <mesh
                geometry={assets.planeGeo}
                position={[0, s.height * 0.5, -s.depth * 0.5 - 0.035]}
                rotation={[0, Math.PI, 0]}
                scale={[s.width * 0.92, s.height * 0.88, 1]}
                material={assets.emissiveFacadeMats[variant]}
              />
            </>
          )}

          {/* Secondary architectural accents (omitted in far LOD) */}
          {!isFar && (
            <>
              <mesh
                geometry={assets.boxGeo}
                material={trimMat}
                position={[0, s.height + 0.22, 0]}
                scale={[s.width + 0.36, 0.44, s.depth + 0.36]}
              />

              {/* Exposed weathered brick base band across vernacular structures */}
              {profile.exposedBrickBase && s.kind !== 'haveli' && (
                <mesh
                  geometry={assets.boxGeo}
                  material={getBrickPlinthMaterial(profile.brickBaseHex, seed % 5)}
                  position={[0, 0.36, 0]}
                  scale={[s.width + 0.14, 0.72, s.depth + 0.14]}
                  receiveShadow={isDetail}
                />
              )}

              {/* Recessed shuttered upper windows on residential, civic & avenue facades */}
              {isDetail && s.kind !== 'warehouse' && s.height >= 4.2 && (
                <>
                  {[-s.width * 0.28, s.width * 0.28].map((wx, wi) => (
                    <RecessedWindow
                      key={`rw_${wi}`}
                      position={[wx, Math.min(s.height - 1.3, s.height * 0.56), s.depth * 0.5 + 0.05]}
                      width={Math.min(1.36, s.width * 0.18)}
                      height={1.24}
                      shutterColor={shutterColor}
                      chhajjaColor={trimPick}
                      lightsOn={lightsOn}
                      lod={facadeLod}
                    />
                  ))}
                </>
              )}

              {/* Carved jharokha balcony with jaali lattice */}
              {showJharokha && (
                <JharokhaBalcony
                  position={[0, Math.min(s.height - 2.35, s.height * 0.48), s.depth * 0.5 + 0.04]}
                  width={Math.min(2.8, s.width * 0.38)}
                  trimColor={trimPick}
                  latticeColor={s.color}
                  lightsOn={lightsOn}
                  lod={facadeLod}
                  shadowsEnabled={shadowsEnabled}
                />
              )}

              {/* Draped striped woven fabric awning + optional hanging wares */}
              {showDrapedAwning && (
                <>
                  <DrapedAwning
                    position={[0, Math.min(3.05, s.height * 0.58), s.depth * 0.5 + 0.06]}
                    width={s.width * 0.86}
                    projection={overhang}
                    baseColor={awningPick.base}
                    stripeColor={awningPick.stripe}
                    withPoles={isDetail}
                    shadowsEnabled={shadowsEnabled}
                  />
                  {showHanging && (
                    <HangingMerchandise
                      position={[0, Math.min(2.58, s.height * 0.5), s.depth * 0.5 + 1.65]}
                      width={s.width * 0.52}
                      seed={seed}
                    />
                  )}
                </>
              )}

              {isDetail && s.kind==='shop' && s.id.startsWith('chk_') && (
                <group position={[0,0,s.depth*.5+.21]}>
                  <mesh geometry={assets.boxGeo} scale={[4.6,2.15,.18]} position={[0,1.12,0]}>
                    <meshStandardMaterial color="#25282a"/>
                  </mesh>
                  <mesh geometry={assets.boxGeo} material={trimMat} scale={[4.48,.73,.68]} position={[0,.42,.37]}/>
                  {[-1,0,1].map(i=><group key={i} position={[i*1.4,.8,.39]}>
                    <mesh geometry={assets.boxGeo} scale={[1.31,.09,.71]} material={trimMat}/>
                    {[0,1,2,3].map(j=>{
                      const height=.13+roll(15+j+i*4)*.44;
                      return <mesh key={j} position={[j*.31-.46,height/2+.05,0]} geometry={assets.boxGeo} scale={[.26,height,.35]}>
                        <meshStandardMaterial color={[signSpec.bg,'#e2b555','#91ab82','#eee2cd'][(j+i+4)%4]}/>
                      </mesh>
                    })}
                  </group>)}
                </group>
              )}
              {/* Ground-floor rolling shutter for shops, garages & industrial godowns */}
              {isDetail && (s.kind === 'warehouse' || s.kind === 'garage') && (
                <mesh
                  geometry={assets.boxGeo}
                  material={getShutterFaceMaterial(shutterColor)}
                  position={[0, 2.1, s.depth * 0.5 + 0.12]}
                  scale={[Math.min(5.2, s.width * 0.46), 3.6, 0.14]}
                />
              )}

              {/* Original Hindi/Devanagari handpainted signage & wall notices */}
              {showHindiSign && (
                <HindiSignboard
                  spec={signSpec}
                  position={[0, Math.min(s.height - 0.7, 3.65), s.depth * 0.5 + 0.18]}
                  width={Math.min(4.2, s.width * 0.62)}
                  height={signSpec.style === 'notice' ? 0.72 : 0.96}
                />
              )}

              {/* Wall-mounted AC unit, vertical PVC drainpipe/conduit & drying clothesline */}
              {showAcUnit && (
                <WallAcUnit
                  position={[s.width * 0.34, Math.min(s.height - 1.4, 3.85), s.depth * 0.5 + 0.22]}
                  shadowsEnabled={shadowsEnabled}
                />
              )}
              {showClothesline && (
                <DryingClothesline
                  position={[0, Math.min(s.height - 1.1, s.height * 0.55 + 1.15), s.depth * 0.5 + 0.92]}
                  span={Math.min(3.4, s.width * 0.42)}
                  seed={seed}
                />
              )}
              {showDrainPipe && (
                <DrainPipeAndConduit
                  position={[s.width * 0.48, 0, s.depth * 0.5 + 0.06]}
                  height={s.height}
                />
              )}

              {/* Rooftop water tanks, vent pipes, scalloped arch crowns & traditional chhatri domes */}
              <RooftopClutter
                width={s.width}
                depth={s.depth}
                height={s.height}
                trimColor={trimPick}
                hasWaterTank={showTank}
                hasArchCrown={showArchCrown}
                hasDome={showDome}
                seed={seed}
                lod={facadeLod}
                shadowsEnabled={shadowsEnabled}
              />

              {/* Haveli veranda pillars */}
              {s.kind === 'haveli' && (
                <>
                  {[-6, -3, 3, 6].map((px) => (
                    <mesh key={px} geometry={assets.cylGeo} material={haveliPillarMat} position={[px, 2.8, s.depth * 0.5 + 0.45]} scale={[0.32, 5.6, 0.32]} />
                  ))}
                </>
              )}

              {/* Police station brick-red plinth & porch */}
              {s.kind === 'police' && (
                <>
                  <mesh geometry={assets.boxGeo} material={policePlinthMat} position={[0, 0.85, 0]} scale={[s.width + 0.14, 1.7, s.depth + 0.14]} />
                  <mesh geometry={assets.boxGeo} material={policePorchMat} position={[0, 3.2, -s.depth * 0.5 - 0.8]} scale={[6.0, 0.32, 2.0]} />
                </>
              )}

              {/* Garage red fascia */}
              {s.kind === 'garage' && (
                <mesh geometry={assets.boxGeo} material={garageFasciaMat} position={[0, 3.85, s.depth * 0.5 + 0.25]} scale={[s.width * 0.85, 0.35, 0.5]} />
              )}

              {/* Warehouse roof ridge */}
              {s.kind === 'warehouse' && (
                <mesh geometry={assets.boxGeo} material={whRidgeMat} position={[0, s.height + 0.45, 0]} scale={[s.width * 0.22, 0.55, s.depth + 0.2]} />
              )}
            </>
          )}
        </>
      )}

      {/* Glowing ground beacon marking genuinely enterable building doors */}
      {isDetail && s.hasDoorBeacon && s.doorOffset && (
        <group position={[s.doorOffset.x, 0, s.doorOffset.z]}>
          <mesh
            geometry={getSharedUnitGeo('ringBeacon')}
            material={doorRingMat}
            position={[0, 0.04, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[1.14, 1.14, 1]}
          />
          <mesh
            geometry={assets.boxGeo}
            material={doorMat}
            position={[0, 1.4, -0.35]}
            scale={[2.2, 2.8, 0.22]}
          />
        </group>
      )}
    </group>
  );
}

function LandmarkPropMesh({
  prop,
  assets,
}: {
  prop: { id: string; kind: string; x: number; z: number; rotY?: number; color?: string };
  assets: SharedAssets;
}) {
  const { x, z, kind, rotY = 0, color } = prop;

  if (kind === 'chimney' || kind === 'brick_kiln') {
    const shaftMat = getSharedStandardMaterial({ color: kind === 'brick_kiln' ? '#9e4730' : '#736c64', roughness: 0.92 });
    const capMat = getSharedStandardMaterial({ color: '#3c3734', roughness: 0.88 });
    return (
      <group position={[x, 0, z]}>
        <mesh geometry={assets.cylGeo} material={shaftMat} position={[0, 9.5, 0]} scale={[kind === 'brick_kiln' ? 1.1 : 0.8, 19, kind === 'brick_kiln' ? 1.1 : 0.8]} />
        <mesh geometry={assets.cylGeo} material={capMat} position={[0, 18.8, 0]} scale={[1.35, 0.6, 1.35]} />
      </group>
    );
  }

  if (kind === 'water_tower') {
    const legMat = getSharedStandardMaterial({ color: '#7d7a72', roughness: 0.9 });
    const tankMat = getSharedStandardMaterial({ color: '#c4bfb5', roughness: 0.82 });
    return (
      <group position={[x, 0, z]}>
        {[
          [-1.5, -1.5],
          [1.5, -1.5],
          [-1.5, 1.5],
          [1.5, 1.5],
        ].map(([lx, lz], i) => (
          <mesh key={i} geometry={assets.boxGeo} material={legMat} position={[lx, 5.5, lz]} scale={[0.45, 11, 0.45]} />
        ))}
        <mesh geometry={assets.cylGeo} material={tankMat} position={[0, 12.2, 0]} scale={[2.6, 3.2, 2.6]} />
      </group>
    );
  }

  if (kind === 'truck') {
    return (
      <group userData={{animated:true}} position={[x, 0, z]} rotation={[0, rotY + Math.PI, 0]}>
        <VehicleMesh
          category="truck"
          color={color ?? '#2b5876'}
          accentColor="#c48a34"
          showContactShadow={false}
        />
      </group>
    );
  }

  if (kind === 'black_suv' || kind === 'police_jeep') {
    const isPolice = kind === 'police_jeep';
    return (
      <group userData={{animated:true}} position={[x, 0, z]} rotation={[0, rotY + Math.PI, 0]}>
        <VehicleMesh
          category={isPolice ? 'jeep' : 'suv'}
          color={isPolice ? '#b49e72' : '#1b1e23'}
          variant={isPolice ? 'police' : 'standard'}
          showContactShadow={false}
        />
      </group>
    );
  }

  if (kind === 'auto_rickshaw') {
    return (
      <group userData={{animated:true}} position={[x, 0, z]} rotation={[0, rotY, 0]}>
        <VehicleMesh
          category="auto"
          color="#275c38"
          accentColor="#d6a32e"
          showContactShadow={false}
        />
      </group>
    );
  }

  if (kind === 'boat') {
    const hullMat = getSharedStandardMaterial({ color: '#5c3e26', roughness: 0.92 });
    const endMat = getSharedStandardMaterial({ color: '#543822', roughness: 0.92 });
    const benchMat = getSharedStandardMaterial({ color: '#7d5939', roughness: 0.9 });
    const oarMat = getSharedStandardMaterial({ color: '#8c6844', roughness: 0.86 });
    return (
      <group position={[x, 0.08, z]} rotation={[0, rotY, 0]}>
        <mesh geometry={assets.boxGeo} material={hullMat} position={[0, 0.2, 0]} scale={[1.7, 0.38, 4.2]} />
        <mesh geometry={assets.cylGeo} material={endMat} position={[0, 0.22, -2.5]} scale={[0.85, 0.42, 0.9]} />
        <mesh geometry={assets.cylGeo} material={endMat} position={[0, 0.22, 2.5]} scale={[0.85, 0.42, 0.9]} />
        {[-0.9, 0.2, 1.3].map((bz) => (
          <mesh key={bz} geometry={assets.boxGeo} material={benchMat} position={[0, 0.44, bz]} scale={[1.55, 0.08, 0.38]} />
        ))}
        <mesh geometry={assets.cylGeo} material={oarMat} position={[0.45, 0.52, -0.3]} rotation={[Math.PI * 0.48, 0.14, 0]} scale={[0.04, 3.2, 0.04]} />
      </group>
    );
  }

  if (kind === 'jetty') {
    return (
      <group position={[x, 0, z]}>
        <mesh
          geometry={assets.boxGeo}
          material={getSharedStandardMaterial({ color: '#6d5034', roughness: 0.92 })}
          position={[0, 0.45, -10]}
          scale={[3.4, 0.25, 22]}
        />
      </group>
    );
  }

  if (kind === 'ghat_steps') {
    const stepMat = getSharedStandardMaterial({ color: '#cfc1a5', roughness: 0.92 });
    return (
      <group position={[x, 0, z]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} geometry={assets.boxGeo} material={stepMat} position={[0, 0.45 - i * 0.11, -i * 1.6]} scale={[26, 0.22, 1.65]} />
        ))}
      </group>
    );
  }

  if (kind === 'watch_tower') {
    return (
      <group position={[x, 0, z]}>
        <mesh geometry={assets.boxGeo} material={getSharedStandardMaterial({ color: '#7d7263', roughness: 0.9 })} position={[0, 4.5, 0]} scale={[3.2, 9, 3.2]} />
        <mesh geometry={assets.boxGeo} material={getSharedStandardMaterial({ color: '#4a463d', roughness: 0.85 })} position={[0, 9.2, 0]} scale={[4.4, 0.35, 4.4]} />
      </group>
    );
  }

  if (kind === 'electric_pole') {
    const poleMat = getSharedStandardMaterial({ color: '#84827b', roughness: 0.92 });
    const armMat = getSharedStandardMaterial({ color: '#464b50', metalness: 0.68, roughness: 0.44 });
    const insMat = getSharedStandardMaterial({ color: '#ccc7bd', roughness: 0.3 });
    return (
      <group position={[x, 0, z]}>
        <mesh geometry={assets.boxGeo} material={poleMat} position={[0, 3.85, 0]} scale={[0.24, 7.7, 0.24]} />
        <mesh geometry={assets.boxGeo} material={armMat} position={[0, 7.25, 0]} scale={[1.85, 0.13, 0.13]} />
        {[-0.72, 0, 0.72].map((ix) => (
          <mesh key={ix} geometry={assets.cylGeo} material={insMat} position={[ix, 7.42, 0]} scale={[0.05, 0.22, 0.05]} />
        ))}
      </group>
    );
  }

  if (kind === 'street_cart') {
    const wheelMat = getSharedStandardMaterial({ color: '#3b2c20', roughness: 0.88 });
    return (
      <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
        <mesh geometry={assets.boxGeo} material={getSharedStandardMaterial({ color: '#68482e', roughness: 0.9 })} position={[0, 0.88, 0]} scale={[2.1, 0.18, 1.15]} />
        {[-0.72, 0.72].map((wz) => (
          <mesh key={wz} geometry={assets.cartWheelGeo} material={wheelMat} position={[-0.15, 0.4, wz]} />
        ))}
        <mesh geometry={assets.cylGeo} material={getSharedStandardMaterial({ color: '#464b50', metalness: 0.6, roughness: 0.45 })} position={[0, 1.72, 0]} scale={[0.035, 1.65, 0.035]} />
        <mesh geometry={getSharedUnitGeo('cone8')} material={getSharedStandardMaterial({ color: '#9c4e2f', roughness: 0.86 })} position={[0, 2.46, 0]} scale={[1.38, 0.45, 1.38]} />
        <mesh geometry={assets.boxGeo} material={getSharedStandardMaterial({ color: '#c48532', roughness: 0.82 })} position={[-0.4, 1.08, 0]} scale={[0.55, 0.24, 0.72]} />
        <mesh geometry={assets.boxGeo} material={getSharedStandardMaterial({ color: '#4d733d', roughness: 0.82 })} position={[0.42, 1.08, 0]} scale={[0.55, 0.24, 0.72]} />
      </group>
    );
  }

  if (kind === 'handpump') {
    return (
      <group position={[x, 0, z]}>
        <mesh geometry={assets.boxGeo} material={getSharedStandardMaterial({ color: '#9e9990', roughness: 0.94 })} position={[0, 0.08, 0]} scale={[1.25, 0.16, 1.25]} />
        <mesh geometry={assets.cylGeo} material={getSharedStandardMaterial({ color: '#2f5e4d', metalness: 0.68, roughness: 0.4 })} position={[0, 0.72, 0]} scale={[0.13, 1.2, 0.13]} />
        <mesh geometry={assets.cylGeo} material={getSharedStandardMaterial({ color: '#2c4f42', metalness: 0.7, roughness: 0.38 })} position={[0, 0.76, -0.22]} rotation={[Math.PI * 0.36, 0, 0]} scale={[0.045, 0.36, 0.045]} />
        <mesh geometry={assets.cylGeo} material={getSharedStandardMaterial({ color: '#3c4347', metalness: 0.75, roughness: 0.36 })} position={[0, 1.15, 0.22]} rotation={[Math.PI * 0.42, 0, 0]} scale={[0.032, 0.56, 0.032]} />
      </group>
    );
  }

  return null;
}

const SolidBlock=memo(function SolidBlock({data}:{data:LoadedChunkEntry['data']}){
  const props=useMemo(()=>data.props.map(sceneryVehicle).filter(p=>p!==null),[data]);
  useLayoutEffect(()=>{
    for(const p of props)vehicleProps.add(p);
    return ()=>{for(const p of props)vehicleProps.delete(p)};
  },[props]);
  return <>
      {props.map(({category,x,z,yaw},i)=>{
        return <RigidBody key={i} type="fixed" colliders={false} collisionGroups={GROUPS_VEHICLE}
          position={[x,0,z]} rotation={[0,yaw,0]}>
          {getVehicleCompoundColliders(category).map((b,i)=>
            <CuboidCollider key={i} args={b.halfExtents} position={b.offset}/>)}
        </RigidBody>
      })}
      {data.roads.map(r=>r.isBridge && <RigidBody key={r.x} type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
        {[-1,1].map(side=><CuboidCollider key={side} args={[.225,.65,28]}
          position={[r.x+side*(r.width*.5+.25),.72,-556]}/>)}
      </RigidBody>)}
      {/* Building colliders mounted independently of frustum culling so collisions never drop behind camera */}
      {(data.colliders.length > 0 || data.trees.length > 0) && (
        <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD} friction={1.0}>
          {data.trees.map(({x,z,scale},i)=><CylinderCollider key={"trunk"+i} args={[2*scale,.35*scale]} position={[x,2*scale,z]}/>)}
          {data.colliders.map((c) => (
            <CuboidCollider
              key={c.id}
              args={[c.width * 0.5, c.height * 0.5, c.depth * 0.5]}
              position={[c.x, c.height * 0.5, c.z]}
            />
          ))}
        </RigidBody>
      )}

  </>;
});

const StreamedChunkNode = memo(function StreamedChunkNode({
  entry,
  assets,
  shadowsEnabled,
  lightsOn,
  registerVisualRef,
}: {
  entry: LoadedChunkEntry;
  assets: SharedAssets;
  shadowsEnabled: boolean;
  lightsOn: boolean;
  registerVisualRef: (key: string, el: THREE.Group | null) => void;
}) {
  const { data, lod } = entry;
  const isDetail = lod === 'detail';
  const isFar = lod === 'far';
  const groundMat = assets.districtGroundMats[data.districtId] ?? assets.districtGroundMats.rural_farmland;

  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyRef = useRef<THREE.InstancedMesh>(null);
  const crosswalkRef = useRef<THREE.InstancedMesh>(null);

  const regionalEnvProps = useMemo(() => {
    if (!isDetail || data.isCoreChunk) return [];
    const protectedPts = [
      ...PROTECTED_SEAT_POINTS,
      ...data.structures
        .filter((s) => s.hasDoorBeacon && s.doorOffset)
        .map((s) => ({
          x: s.x + s.doorOffset!.x,
          z: s.z + s.doorOffset!.z,
          radius: 2.6,
          label: `${s.id}_door`,
        })),
    ];
    return generateDeterministicPropsForChunk(
      data.key,
      data.districtId,
      data.centerX,
      data.centerZ,
      data.structures,
      data.roads,
      protectedPts,
    );
  }, [data.key, data.districtId, data.centerX, data.centerZ, data.structures, data.roads, data.isCoreChunk, isDetail]);

  const crosswalkCount = useMemo(() => {
    if (isFar) return 0;
    let total = 0;
    for (let i = 0; i < data.junctions.length; i++) {
      if (data.junctions[i].hasSignal) total += 20;
    }
    return total;
  }, [data.junctions, isFar]);

  useLayoutEffect(() => {
    if (isFar || crosswalkCount === 0 || !crosswalkRef.current) return;
    const dummy = new THREE.Object3D();
    const offsets = [-3.2, -1.6, 0, 1.6, 3.2];
    let idx = 0;
    for (let i = 0; i < data.junctions.length; i++) {
      const j = data.junctions[i];
      if (!j.hasSignal) continue;
      for (let k = 0; k < offsets.length; k++) {
        const off = offsets[k];
        dummy.rotation.set(-Math.PI * 0.5, 0, 0);

        dummy.position.set(j.x + off, 0.042, j.z + j.sizeZ * 0.5 - 1.1);
        dummy.scale.set(0.75, 1.8, 1);
        dummy.updateMatrix();
        crosswalkRef.current.setMatrixAt(idx++, dummy.matrix);

        dummy.position.set(j.x + off, 0.042, j.z - j.sizeZ * 0.5 + 1.1);
        dummy.scale.set(0.75, 1.8, 1);
        dummy.updateMatrix();
        crosswalkRef.current.setMatrixAt(idx++, dummy.matrix);

        dummy.position.set(j.x + j.sizeX * 0.5 - 1.1, 0.042, j.z + off);
        dummy.scale.set(1.8, 0.75, 1);
        dummy.updateMatrix();
        crosswalkRef.current.setMatrixAt(idx++, dummy.matrix);

        dummy.position.set(j.x - j.sizeX * 0.5 + 1.1, 0.042, j.z + off);
        dummy.scale.set(1.8, 0.75, 1);
        dummy.updateMatrix();
        crosswalkRef.current.setMatrixAt(idx++, dummy.matrix);
      }
    }
    crosswalkRef.current.instanceMatrix.needsUpdate = true;
    crosswalkRef.current.computeBoundingSphere();
  }, [data.junctions, isFar, crosswalkCount]);

  useLayoutEffect(() => {
    if (isFar || data.trees.length === 0) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    if (treeTrunkRef.current && treeCanopyRef.current) {
      for (let i = 0; i < data.trees.length; i++) {
        const t = data.trees[i];
        dummy.position.set(t.x, 2.0 * t.scale, t.z);
        dummy.rotation.set(0, i * 1.3, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        treeTrunkRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 4.3 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.15, t.scale * 0.9, t.scale * 1.15);
        dummy.updateMatrix();
        treeCanopyRef.current.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.24 + ((i % 5) - 2) * 0.015, 0.28, 0.26 + (i % 3) * 0.035);
        treeCanopyRef.current.setColorAt(i, color);
      }
      treeTrunkRef.current.instanceMatrix.needsUpdate = true;
      treeCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (treeCanopyRef.current.instanceColor) treeCanopyRef.current.instanceColor.needsUpdate = true;
      treeTrunkRef.current.computeBoundingSphere();
      treeCanopyRef.current.computeBoundingSphere();
    }
  }, [data.trees, isFar]);

  const scenery = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    if(!scenery.current)return;
    const undo=batchScenery(scenery.current,isDetail?48:WORLD_CONFIG.chunkSize);
    const clear=indexTile(scenery.current);
    return ()=>{clear();undo()};
  }, [data, lod, lightsOn, shadowsEnabled, assets]);



  return (
    <group name={`chunk_${data.key}_${lod}`}>
      {isDetail && data.structures.filter(s=>venueById.get(s.id)?.category === 'shop').map(s=>
        <group key={'seller'+s.id} position={[s.x-4.3,0,s.z+8.1]}>
          <CharacterMesh mode="talk" shirtColor={s.trimColor} skinColor="#995632" pantsColor="#393833" hairColor="#241815" appearance={{headgear:'gamcha'}}/>
        </group>)}
      <group
        ref={(el) => {
          scenery.current = el;
          registerVisualRef(data.key, el);
        }}
        name={`chunk_vis_${data.key}`}
      >

      {/* Outer terrain tile beyond TownWorld's existing 360m × 360m terrain mesh (exact 120m size prevents Z-fighting) */}
      {data.centerZ===-540 ? <>
        {[[-592,16],[-504,48]].map(([z,depth])=><mesh key={z} geometry={assets.groundGeo} material={groundMat}
          position={[data.centerX,-.02,z]} rotation={[-Math.PI/2,0,0]} scale={[1,depth/120,1]} receiveShadow={isDetail}/>)}
      </> : !data.underLegacyGround && (
        <mesh
          geometry={assets.groundGeo}
          position={[data.centerX, -0.02, data.centerZ]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          material={groundMat}
          receiveShadow={isDetail}
        />
      )}

      {/* Lush green grass lawns, irrigated crop fields & fertile soil beds with full PBR maps */}
      {data.fields.map((f) => {
        const fieldMat = getSharedTexturedMaterial(
          `chunk_field|${f.color}`,
          () =>
            new THREE.MeshStandardMaterial({
              map: assets.fieldGrassTex,
              normalMap: assets.grassPbr.normalMap,
              normalScale: SHARED_NORMAL_SCALES.s055,
              roughnessMap: assets.grassPbr.roughnessMap,
              aoMap: assets.grassPbr.aoMap,
              aoMapIntensity: 0.82,
              color: f.color,
              roughness: 1.0,
              polygonOffset: true,
              polygonOffsetFactor: -1,
            }),
        );
        return (
          <group key={f.id} position={[f.x, 0.008, f.z]}>
            <mesh
              geometry={assets.planeGeo}
              material={fieldMat}
              rotation={[-Math.PI * 0.5, 0, 0]}
              scale={[f.width, f.depth, 1]}
              receiveShadow={isDetail}
            />
            {!isFar && (
              <mesh
                geometry={assets.planeGeo}
                material={getSharedStandardMaterial({ color: f.stripeColor, roughness: 0.96 })}
                position={[0, 0.004, 0]}
                rotation={[-Math.PI * 0.5, 0, 0]}
                scale={[f.width * 0.92, f.depth * 0.16, 1]}
              />
            )}
          </group>
        );
      })}

      {/* Pond water surfaces (Ganga river is rendered once via real-time PlanarWater Reflector) */}
      {data.water
        .filter((w) => !w.id.startsWith('ganga_river'))
        .map((w) => (
          <mesh
            key={w.id}
            geometry={assets.planeGeo}
            position={[w.x, 0.014, w.z]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[w.width, w.depth, 1]}
            material={assets.waterMat}
          />
        ))}

      {/* Interconnected multi-lane district roads + concrete sidewalks + fixed NS/EW medians + bridges */}
      {data.roads.map((r, i) => {
        const isNS = r.orientation === 'ns';
        const isMultiLane = r.tier === 'highway' || r.tier === 'arterial';
        const mat = r.tier === 'lane' ? assets.laneMat : r.isBridge ? assets.bridgeDeckMat : isMultiLane ? assets.highwayMat : assets.roadMat;
        const len = isNS ? r.depth : r.width;
        const w = isNS ? r.width : r.depth;
        // Leave gaps where crossing roads and neighborhood lanes enter the divider.
        const axis = isNS ? r.z : r.x;
        const cross = isNS ? r.x : r.z;
        const dividers: { center: number; length: number }[] = [];
        if (r.hasMedian && !isFar && !r.isBridge) {
          let start = axis - len / 2;
          const end = axis + len / 2;
          for (const road of ROAD_LINES.filter(line => line.orientation !== r.orientation &&
              line.from <= cross && line.to >= cross).sort((a, b) => a.coord - b.coord)) {
            const margin = road.width / 2 + 2;
            if (road.coord + margin <= start || road.coord - margin >= end) continue;
            const stop = road.coord - margin;
            if (stop > start) dividers.push({ center: (stop + start) / 2, length: stop - start });
            start = Math.max(start, road.coord + margin);
          }
          if (end > start) dividers.push({ center: (start + end) / 2, length: end - start });
        }
        const swOffset = w * 0.5 + SIDEWALK_WIDTH * 0.5;
        return (
          <group key={i}>
            {r.tier === 'lane' && !isFar && <mesh geometry={assets.planeGeo} material={assets.sidewalkMat}
            position={[r.x,0.016,r.z]} rotation={[-Math.PI/2,0,isNS ? Math.PI/2 : 0]} scale={[len,w+2.4,1]} />}
            {/* Concrete sidewalks flanking both edges of every non-bridge road */}
            {!r.isBridge && r.tier !== 'lane' && !isFar && (
              <>
                <mesh
                  geometry={assets.planeGeo}
                  position={[isNS ? r.x - swOffset : r.x, 0.02, isNS ? r.z : r.z - swOffset]}
                  rotation={[-Math.PI * 0.5, 0, isNS ? Math.PI * 0.5 : 0]}
                  scale={[len, SIDEWALK_WIDTH, 1]}
                  material={assets.sidewalkMat}
                  receiveShadow={isDetail}
                />
                <mesh
                  geometry={assets.planeGeo}
                  position={[isNS ? r.x + swOffset : r.x, 0.02, isNS ? r.z : r.z + swOffset]}
                  rotation={[-Math.PI * 0.5, 0, isNS ? Math.PI * 0.5 : 0]}
                  scale={[len, SIDEWALK_WIDTH, 1]}
                  material={assets.sidewalkMat}
                  receiveShadow={isDetail}
                />
              </>
            )}

            {/* Asphalt roadway */}
            <mesh
              geometry={assets.planeGeo}
              position={[r.x, r.isBridge ? 0.044 : r.tier === 'lane' ? (isNS ? 0.023 : 0.025) : 0.028, r.z]}
              rotation={[-Math.PI * 0.5, 0, isNS ? Math.PI * 0.5 : 0]}
              scale={[len, w, 1]}
              material={mat}
              receiveShadow={isDetail}
            />

            {/* Properly oriented median divider (clipped clear of chunk junctions) */}
            {dividers.map(({ center, length }) => (
              <mesh key={center} geometry={assets.boxGeo}
                position={isNS ? [cross, 0.14, center] : [center, 0.14, cross]}
                scale={isNS ? [0.46, 0.2, length] : [length, 0.2, 0.46]}
                material={assets.medianMat} />
            ))}

            {/* River bridge steel guardrails */}
            {r.isBridge && !isFar && (
              <>
                <mesh
                  geometry={assets.boxGeo}
                  position={[r.x - r.width * 0.5 - 0.25, 0.72, -556]}
                  scale={[0.45, 1.3, 56]}
                  material={assets.darkSteelMat}
                />
                <mesh
                  geometry={assets.boxGeo}
                  position={[r.x + r.width * 0.5 + 0.25, 0.72, -556]}
                  scale={[0.45, 1.3, 56]}
                  material={assets.darkSteelMat}
                />
              </>
            )}
          </group>
        );
      })}

      {/* Junction aprons & instanced crosswalk stripes (TrafficSignalPole owned solely by TrafficSystem) */}
      {data.junctions.map((j) => (
        <group key={j.id} position={[j.x, 0, j.z]}>
          <mesh
            geometry={assets.planeGeo}
            position={[0, 0.036, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[j.sizeX, j.sizeZ, 1]}
            material={assets.junctionMat}
            receiveShadow={isDetail}
          />
        </group>
      ))}
      {!isFar && crosswalkCount > 0 && (
        <instancedMesh
          ref={crosswalkRef}
          args={[assets.planeGeo, assets.crosswalkMat, crosswalkCount]}
        />
      )}

      {/* Directional highway & district signboards */}
      {isDetail &&
        data.signs.map((s) => (
          <RoadSignPost
            key={s.id}
            title={s.title}
            subtitle={s.subtitle}
            x={s.x}
            z={s.z}
            yaw={s.yaw}
            assets={assets}
          />
        ))}

      {/* District structures with composite LOD & shared North Indian facade kit */}
      {data.structures.map((s) => s.id.startsWith('tower_') ?
        <ApartmentTower key={s.id} s={s} assets={assets} shadow={isDetail&&shadowsEnabled} night={lightsOn}/> :
        s.id.startsWith("venue_") ? <Venue key={s.id} s={s} detail={isDetail} shadow={isDetail && shadowsEnabled}/> : (
        <DistrictStructureMesh
          key={s.id}
          s={s}
          districtId={data.districtId}
          assets={assets}
          isDetail={isDetail}
          isFar={isFar}
          shadowsEnabled={shadowsEnabled}
          lightsOn={lightsOn}
        />
      ))}

      {/* Contextual district props (trucks, SUVs, autos, chimneys, boats, ghats) */}
      {!isFar &&
        data.props.map((p) => (
          <LandmarkPropMesh key={p.id} prop={p} assets={assets} />
        ))}

      {/* Deterministic clearance-checked regional street props per chunk */}
      {isDetail &&
        regionalEnvProps.map((ep) => (
          <RegionalPropMesh
            key={ep.id}
            kind={ep.kind}
            x={ep.x}
            z={ep.z}
            yaw={ep.yaw}
            scale={ep.scale}
            tint={ep.tint}
            accent={ep.accent}
            shadowsEnabled={shadowsEnabled}
          />
        ))}

      {/* Instanced trees (skipped on far silhouette ring) */}
      {!isFar && data.trees.length > 0 && (
        <>
          <instancedMesh
            ref={treeTrunkRef}
            args={[assets.trunkGeo, assets.trunkMat, data.trees.length]}
            castShadow={isDetail && shadowsEnabled}
          />
          <instancedMesh
            ref={treeCanopyRef}
            args={[assets.canopyGeo, assets.canopyMat, data.trees.length]}
            castShadow={isDetail && shadowsEnabled}
          />
        </>
      )}
      </group>
    </group>
  );
}, (prev, next) =>
  prev.entry.data === next.entry.data &&
  prev.entry.lod === next.entry.lod &&
  prev.assets === next.assets &&
  prev.lightsOn === next.lightsOn &&
  prev.shadowsEnabled === next.shadowsEnabled &&
  prev.registerVisualRef === next.registerVisualRef,
);

/**
 * Drives real chunk loading/unloading and LOD switching around the player.
 * Updates React state strictly when a chunk boundary is crossed (zero frame churn).
 */
export function ChunkStreamer({ shadowsEnabled }: { shadowsEnabled: boolean }) {
  const activeInteriorId = useGameStore((s) => s.activeInteriorId);
  const timeOfDay = useGameStore((s) => s.settings.timeOfDay);
  const lightsOn = timeOfDay === 'dusk' || timeOfDay === 'night';
  const streetBatches=useMemo(()=>new StreetBatches(),[]);
  useLayoutEffect(()=>()=>streetBatches.dispose(),[streetBatches]);
  const [entries, setEntries] = useState<LoadedChunkEntry[]>(() => {
    chunkManager.update(liveWorld.playerPos.x, liveWorld.playerPos.z);
    return chunkManager.getLoadedChunks();
  });
  // Swap collision rings immediately. Spread expensive visual remounts over
  // successive frames, keeping each old block visible until its replacement is ready.
  const [target,setTarget]=useState(entries);
  const pending=useRef<LoadedChunkEntry[]>([]);
  const accRef = useRef(0);
  const lastVersionRef = useRef(chunkManager.getVersion());
  const chunkVisualRefs = useRef<Record<string, THREE.Group | null>>({});
  const registerVisualRef = useMemo(
    () => (key: string, el: THREE.Group | null) => {
      if (el) chunkVisualRefs.current[key] = el;
      else delete chunkVisualRefs.current[key];
    },
    [],
  );

  const assets = useMemo<SharedAssets>(() => {
    const roadTex = getAsphaltTexture(6, 1);
    const hwyTex = getMultiLaneAsphaltTexture(8, 1);
    const sidewalkTex = getSidewalkTexture(10, 1);
    const grassTex = getGrassLawnTexture(6, 6);
    const soilTex = getSoilLawnTexture(6, 6);
    const urbanTex = getDustyGroundTexture();
    const fieldGrassTex = getGrassLawnTexture(4, 4);
    const backdropGrassTex = getGrassLawnTexture(28, 28);

    // Paired procedural PBR maps (Normal + Roughness + AO)
    const roadPbr = getAsphaltPbrMaps(6, 1);
    const hwyPbr = getAsphaltPbrMaps(8, 1);
    const junctionPbr = getAsphaltPbrMaps(2, 2);
    const sidewalkPbr = getSidewalkPbrMaps(10, 1);
    const grassPbr = getGrassPbrMaps(6, 6);
    const backdropGrassPbr = getGrassPbrMaps(28, 28);
    const plasterPbr = getPlasterPbrMaps(2, 1);
    const waterNormal = getWaterNormalMap();

    // High-poly organic fBM-sculpted tree canopy geometry (Icosahedron detail 3)
    const canopyGeo = new THREE.IcosahedronGeometry(2.2, 3);
    const cPos = canopyGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vy = cPos.getY(i);
      const vz = cPos.getZ(i);
      const n = valueNoise3D(vx * 0.72 + 4, vy * 0.72 + 2, vz * 0.72 + 7, 137);
      const sprays=valueNoise3D(vx*2.1,vy*2.1,vz*2.1,51);
      const disp = 0.69 + n * 0.47 + sprays*.2;
      cPos.setXYZ(i, vx * disp, vy * disp * 0.84, vz * disp);
    }
    canopyGeo.computeVertexNormals();
    // Blend triangle normals toward the branch cluster direction.
    const normals=canopyGeo.attributes.normal, radial=new THREE.Vector3(), normal=new THREE.Vector3();
    for(let i=0;i<cPos.count;i++){
      radial.fromBufferAttribute(cPos,i).normalize();
      normal.fromBufferAttribute(normals,i).lerp(radial,.7).normalize();
      normals.setXYZ(i,normal.x,normal.y,normal.z);
    }

    // Foliage canopy material with muted natural green, unified SSS shader key + wind sway
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#4c6938',
      roughness: 0.78,
      metalness: 0.0,
    });
    applyUnifiedFoliageSSS(canopyMat, '#8cb856', 0.48);

    // Shared dusk/night emissive window-grid overlay materials (zero roof bleed)
    const emissiveFacadeMats = [0, 1, 2].map((variant) => {
      const eMap = getBuildingEmissiveMap(variant);
      return new THREE.MeshStandardMaterial({
        color: '#000000',
        emissive: '#ffcf7d',
        emissiveMap: eMap,
        emissiveIntensity: 1.45,
        transparent: true,
        alphaMap: eMap,
        depthWrite: false,
        toneMapped: false,
      });
    });

    const mkGround = (tex: THREE.CanvasTexture, color: string, pbr: PbrMapSet) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        normalMap: pbr.normalMap,
        normalScale: SHARED_NORMAL_SCALES.s055,
        roughnessMap: pbr.roughnessMap,
        aoMap: pbr.aoMap,
        aoMapIntensity: 0.82,
        color,
        roughness: 1.0,
        metalness: 0.0,
      });

    const waterMat: THREE.Material = isClearcoatEnabled()
      ? new THREE.MeshPhysicalMaterial({
          color: '#1e5f76',
          normalMap: waterNormal,
          normalScale: SHARED_NORMAL_SCALES.s055,
          roughness: 0.14,
          metalness: 0.22,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          envMapIntensity: 1.4,
        })
      : new THREE.MeshStandardMaterial({
          color: '#1e5f76',
          normalMap: waterNormal,
          normalScale: SHARED_NORMAL_SCALES.s055,
          roughness: 0.16,
          metalness: 0.28,
          envMapIntensity: 1.2,
        });

    return {
      boxGeo: ensureAoUv(new THREE.BoxGeometry(1, 1, 1)),
      planeGeo: ensureAoUv(new THREE.PlaneGeometry(1, 1)),
      trunkGeo: new THREE.CylinderGeometry(0.24, 0.42, 4.0, 12),
      canopyGeo,
      groundGeo: ensureAoUv(new THREE.PlaneGeometry(WORLD_CONFIG.chunkSize, WORLD_CONFIG.chunkSize)),
      cylGeo: new THREE.CylinderGeometry(1, 1, 1, 16),
      domeGeo: new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      cartWheelGeo: new THREE.TorusGeometry(0.36, 0.04, 6, 12),
      trunkMat: new THREE.MeshStandardMaterial({
        color: '#5c422c',
        normalMap: plasterPbr.normalMap,
        normalScale: SHARED_NORMAL_SCALES.s090,
        roughnessMap: plasterPbr.roughnessMap,
        roughness: 1.0,
      }),
      canopyMat,
      roadMat: (() => {
        const m = new THREE.MeshStandardMaterial({
          map: roadTex,
          normalMap: roadPbr.normalMap,
          normalScale: SHARED_NORMAL_SCALES.s075,
          roughnessMap: roadPbr.roughnessMap,
          aoMap: roadPbr.aoMap,
          aoMapIntensity: 0.9,
          roughness: 1.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        applyRoadWetnessShader(m);
        return m;
      })(),
      highwayMat: (() => {
        const m = new THREE.MeshStandardMaterial({
          map: hwyTex,
          normalMap: hwyPbr.normalMap,
          normalScale: SHARED_NORMAL_SCALES.s075,
          roughnessMap: hwyPbr.roughnessMap,
          aoMap: hwyPbr.aoMap,
          aoMapIntensity: 0.9,
          roughness: 1.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        applyRoadWetnessShader(m);
        return m;
      })(),
      sidewalkMat: new THREE.MeshStandardMaterial({
        map: sidewalkTex,
        normalMap: sidewalkPbr.normalMap,
        normalScale: SHARED_NORMAL_SCALES.s075,
        roughnessMap: sidewalkPbr.roughnessMap,
        aoMap: sidewalkPbr.aoMap,
        aoMapIntensity: 0.95,
        roughness: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      laneMat: (() => {
        // Long thin strips need more repeats along the travel axis than aprons.
        const maps = getAsphaltPbrMaps(18, 1);
        const m = new THREE.MeshStandardMaterial({
          polygonOffset: true, polygonOffsetFactor: -1.5,
          map: streetMap(0), color: '#bfbdb8', normalMap: maps.normalMap, normalScale: SHARED_NORMAL_SCALES.s060,
          roughnessMap: maps.roughnessMap, aoMap: maps.aoMap, aoMapIntensity: 0.85, roughness: 1,
        });
        applyRoadWetnessShader(m);
        return m;
      })(),
      junctionMat: (() => {
        const m = new THREE.MeshStandardMaterial({
          color: '#2f3439',
          normalMap: junctionPbr.normalMap,
          normalScale: SHARED_NORMAL_SCALES.s060,
          roughnessMap: junctionPbr.roughnessMap,
          aoMap: junctionPbr.aoMap,
          aoMapIntensity: 0.85,
          roughness: 1.0,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        });
        applyRoadWetnessShader(m);
        return m;
      })(),
      crosswalkMat: new THREE.MeshStandardMaterial({
        color: '#e6ecea',
        roughness: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      medianMat: new THREE.MeshStandardMaterial({
        color: '#b4bab5',
        normalMap: plasterPbr.normalMap,
        roughness: 0.84,
      }),
      waterMat,
      bridgeDeckMat: (() => {
        const m = new THREE.MeshStandardMaterial({
          color: '#44474b',
          normalMap: junctionPbr.normalMap,
          roughnessMap: junctionPbr.roughnessMap,
          roughness: 1.0,
        });
        applyRoadWetnessShader(m);
        return m;
      })(),
      darkSteelMat: new THREE.MeshStandardMaterial({
        color: '#3a4046',
        metalness: 0.76,
        roughness: 0.36,
      }),
      backdropMat: new THREE.MeshStandardMaterial({
        map: backdropGrassTex,
        normalMap: backdropGrassPbr.normalMap,
        normalScale: SHARED_NORMAL_SCALES.s045,
        roughnessMap: backdropGrassPbr.roughnessMap,
        aoMap: backdropGrassPbr.aoMap,
        aoMapIntensity: 0.72,
        color: '#507a3b',
        roughness: 1.0,
        metalness: 0.0,
      }),
      fieldGrassTex,
      grassPbr,
      plasterPbr,
      emissiveFacadeMats,
      districtGroundMats: {
        main_chowk: mkGround(urbanTex, DISTRICT_GROUND_COLOR.main_chowk, plasterPbr),
        residential_mohalla: mkGround(soilTex, '#c2d0b4', grassPbr),
        tripathi_estate: mkGround(grassTex, '#b8d4a8', grassPbr),
        admin_thana: mkGround(soilTex, '#c4cec2', plasterPbr),
        industrial_yards: mkGround(urbanTex, '#b0b8bc', plasterPbr),
        highway_corridor: mkGround(grassTex, '#b6caaa', grassPbr),
        rural_farmland: mkGround(grassTex, '#b8d4a4', grassPbr),
        riverfront_outskirts: mkGround(soilTex, '#a8c2a4', grassPbr),
      },
    };
  }, []);

  useEffect(() => {
    const intensity = timeOfDay === 'night' ? 1.85 : timeOfDay === 'dusk' ? 1.15 : 0.0;
    assets.emissiveFacadeMats.forEach((m) => {
      m.emissiveIntensity = intensity;
    });
  }, [assets, timeOfDay]);

  useEffect(() => {
    return () => {
      assets.boxGeo.dispose();
      assets.planeGeo.dispose();
      assets.trunkGeo.dispose();
      assets.canopyGeo.dispose();
      assets.groundGeo.dispose();
      assets.cylGeo.dispose();
      assets.domeGeo.dispose();
      assets.cartWheelGeo.dispose();
      assets.trunkMat.dispose();
      assets.canopyMat.dispose();
      assets.roadMat.dispose();
      assets.highwayMat.dispose();
      assets.sidewalkMat.dispose();
      assets.laneMat.dispose();
      assets.junctionMat.dispose();
      assets.crosswalkMat.dispose();
      assets.medianMat.dispose();
      assets.waterMat.dispose();
      assets.bridgeDeckMat.dispose();
      assets.darkSteelMat.dispose();
      assets.backdropMat.dispose();
      assets.emissiveFacadeMats.forEach((m) => m.dispose());
      Object.values(assets.districtGroundMats).forEach((m) => m.dispose());
    };
  }, [assets]);

  useEffect(() => {
    const initial = chunkManager.update(liveWorld.playerPos.x, liveWorld.playerPos.z);
    useGameStore.getState().updateChunkStats(initial.stats);
    const loaded=chunkManager.getLoadedChunks();
    setEntries(loaded);setTarget(loaded);
    lastVersionRef.current = chunkManager.getVersion();
    console.info(
      `[MIRZAPUR] Chunk streamer active (${initial.stats.loadedTotal}/${initial.stats.totalChunks} loaded, district: ${DISTRICT_MAP[initial.districtId].shortLabel}).`,
    );
  }, []);

  useFrame(({ camera }, rawDelta) => {
    if (activeInteriorId) return;

    // Lightweight Box3/Frustum culling on non-detail/outer chunk visual groups (colliders stay active)
    camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);
    selectWalls(camera.position);
    const half = WORLD_CONFIG.chunkSize * 0.5 + 14;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];

      const vis = chunkVisualRefs.current[e.data.key];
      if (!vis) continue;
      if (e.lod === 'detail' && shadowsEnabled) {
        vis.visible = true;
        cullTile(vis,camera.position,_frustum,true,streetBatches);
        continue;
      }
      _minV.set(e.data.centerX - half, -4, e.data.centerZ - half);
      _maxV.set(e.data.centerX + half, 46, e.data.centerZ + half);
      _chunkBox.set(_minV, _maxV);
      vis.visible = _frustum.intersectsBox(_chunkBox) &&
        (e.lod==='detail'||!behindHouse(camera.position,e.data.centerX,e.data.centerZ,half));
      if(vis.visible)cullTile(vis,camera.position,_frustum,shadowsEnabled,streetBatches);
    }

    submitTown(camera.position,_frustum,shadowsEnabled,streetBatches);
    streetBatches.flush();
    const updateVisuals=()=>{
      if(!pending.current.length)return;
      const next=pending.current.splice(0,rawDelta>.04?1:2);
      setEntries(old=>old.map(entry=>next.find(n=>n.data.key===entry.data.key)??entry));
    };
    accRef.current += Math.min(rawDelta, 0.1);
    if (accRef.current < 0.2 && chunkManager.getVersion()===lastVersionRef.current) return updateVisuals();
    accRef.current = 0;

    const res = chunkManager.update(liveWorld.playerPos.x, liveWorld.playerPos.z);
    const curVersion = chunkManager.getVersion();
    const prevStats = useGameStore.getState().chunkStats;

    if (res.changed || curVersion !== lastVersionRef.current) {
      lastVersionRef.current = curVersion;
      const loaded=chunkManager.getLoadedChunks();
      setTarget(loaded);
      const p=liveWorld.playerPos;
      const distance=({data}:LoadedChunkEntry)=>(data.centerX-p.x)**2+(data.centerZ-p.z)**2;
      // Replace stale visual requests when traveling again.
      const old=new Map(entries.map(e=>[e.data.key,e.lod]));
      pending.current=loaded.filter(e=>old.get(e.data.key)!==e.lod)
        .sort((a,b)=>distance(a)-distance(b));


      useGameStore.getState().updateChunkStats(res.stats);
    } else if (res.districtId !== prevStats.districtId) {
      useGameStore.getState().updateChunkStats(res.stats);
    }
    updateVisuals();
  });

  // Keep static buffers resident during short house visits. Physics is exterior-only.

  return (
    <group name="chunk_streamer_root" visible={!activeInteriorId}>
      <primitive object={streetBatches}/>
      {/* Continuous seamless green backdrop beneath all chunks eliminates any seam cracks or void horizon */}
      <mesh
        geometry={assets.planeGeo}
        position={[0, -2, 0]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[3100, 3100, 1]}
        renderOrder={900}
        material={assets.backdropMat}
        receiveShadow={false}
      />
      {/* Real-time planar reflection mirror + normal-mapped ripples spanning the Ganga River */}
      <WaterSectionBoundary
        fallback={
          <mesh
            geometry={assets.planeGeo}
            position={[0, 0.014, -556]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[3600, 56, 1]}
            material={assets.waterMat}
          />
        }
      >
        <PlanarWater />
      </WaterSectionBoundary>
      {!activeInteriorId && target.map(({data,lod})=>lod==='detail'&&(data.colliders.length>0||data.props.length>0||data.trees.length>0||data.roads.some(r=>r.isBridge))&&<SolidBlock key={'solid_'+data.key} data={data}/>)}
      {entries.map((entry) => (
        <StreamedChunkNode
          key={entry.data.key}
          entry={entry}
          assets={assets}
          shadowsEnabled={shadowsEnabled}
          lightsOn={lightsOn}
          registerVisualRef={registerVisualRef}
        />
      ))}
    </group>
  );
}

class WaterSectionBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn('[MIRZAPUR] PlanarWater fallback activated:', err.message);
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}
