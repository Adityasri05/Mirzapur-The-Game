import {RigidBody,CuboidCollider} from '@react-three/rapier';
import {GROUPS_VEHICLE,getVehicleCompoundColliders} from '../../engine/physicsGroups';
import { useEffect, useMemo, useRef } from 'react';
import { batchTown } from '../../world/occlusion';
import { useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCorrugatedMetalTexture,
  getPlasterTexture,
  getShopSignTexture,
} from '../../systems/textures';
import {
  ensureAoUv,
  getBuildingEmissiveMap,
  getPlasterPbrMaps,
} from '../../systems/pbrMaps';
import {
  getSharedBasicMaterial,
  getSharedStandardMaterial,
  getSharedTexturedMaterial,
  getSharedUnitGeo,
} from '../../engine/materialRegistry';
import { SHARED_NORMAL_SCALES } from '../../engine/rendererConfig';
import { LANDMARK_LOCATIONS, RESIDENTIAL_SPECS, SHOP_SPECS } from '../../data/worldLayout';
import type { TimeOfDay } from '../../types/game';
import { VehicleMesh } from '../actors/VehicleMesh';
import { useGameModel } from '../../engine/modelAssets';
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
} from './NorthIndianFacadeKit';
import {
  getFacadeProfile,
  pickSignForStructure,
} from '../../systems/environmentArt';

const BLDG_GEOS = {
  burnerRing: new THREE.TorusGeometry(0.12, 0.015, 6, 12),
  bananaCapsule: new THREE.CapsuleGeometry(0.045, 0.18, 4, 6),
  chhatriDome: new THREE.SphereGeometry(1.25, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
};

interface BuildingProps {
  shadowsEnabled: boolean;
  timeOfDay: TimeOfDay;
}

const marketTiles: Record<string, [number, number]> = {
  shop_kirana: [0, 1], shop_textile: [1, 1], shop_auto: [0, 0], shop_sweets: [1, 0],
};
const marketShelf = getSharedTexturedMaterial('bazaar_shelves_v2', () => {
  const material = new THREE.MeshStandardMaterial({ color: '#574639', roughness: 0.92 });
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/bazaar/shop-interiors.jpg`, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    material.color.set('#bcb0a1');
    material.map = texture;
    material.needsUpdate = true;
  }, undefined, () => console.warn('[Mirzapur] Bazaar display texture unavailable.'));
  return material;
});

function MarketShop({
  spec,
  shadowsEnabled,
  lightsOn,
}: {
  spec: (typeof SHOP_SPECS)[number];
  shadowsEnabled: boolean;
  lightsOn: boolean;
}) {
  const recess = 0.86;
  const openingHeight = 2.9;
  const openingWidth = spec.width * 0.58;
  const sideWidth = (spec.width - openingWidth) / 2;
  const front = spec.depth * 0.5;
  const geometry = useMemo(() => {
    const rear = ensureAoUv(new THREE.BoxGeometry(spec.width, spec.height, spec.depth - recess));
    const side = ensureAoUv(new THREE.BoxGeometry(sideWidth, openingHeight, recess));
    const header = ensureAoUv(new THREE.BoxGeometry(spec.width, spec.height - openingHeight, recess));
    const display = new THREE.PlaneGeometry(openingWidth, openingHeight - 0.48);
    const uv = display.attributes.uv;
    const [column, row] = marketTiles[spec.id] ?? [0, 1];
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, column * 0.5 + 0.008 + uv.getX(i) * 0.484, row * 0.5 + 0.008 + uv.getY(i) * 0.484);
    }
    return { rear, side, header, display };
  }, [spec.width, spec.height, spec.depth, spec.id, sideWidth, openingWidth]);
  useEffect(() => () => { for (const part of Object.values(geometry)) part.dispose(); }, [geometry]);

  const mats = useMemo(() => {
    const wallTex = getPlasterTexture(spec.wallColor, spec.seed, 1, 1);
    const plasterPbr = getPlasterPbrMaps(1, 1);
    const emissiveMap = getBuildingEmissiveMap(spec.seed % 3);
    const awningTex = getCorrugatedMetalTexture(spec.awningColor);
    const signTex = getShopSignTexture(spec.title, spec.subtitle, spec.signBg, spec.signText);

    return {
      wall: getSharedTexturedMaterial(
        `shop_wall|${spec.wallColor}|${spec.seed}`,
        () =>
          new THREE.MeshStandardMaterial({
            map: wallTex,
            normalMap: plasterPbr.normalMap,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughnessMap: plasterPbr.roughnessMap,
            aoMap: plasterPbr.aoMap,
            aoMapIntensity: 0.82,
            roughness: 1.0,
            metalness: 0.0,
          }),
      ),
      parapetWall: getSharedTexturedMaterial(
        `shop_parapet|${spec.wallColor}|${spec.seed}`,
        () => new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }),
      ),
      emissiveWin: getSharedTexturedMaterial(
        `shop_emissive|${spec.seed % 3}`,
        () =>
          new THREE.MeshStandardMaterial({
            color: '#000000',
            emissive: '#ffcb74',
            emissiveMap,
            emissiveIntensity: 1.25,
            transparent: true,
            alphaMap: emissiveMap,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
      awning: getSharedTexturedMaterial(
        `shop_awning|${spec.awningColor}`,
        () => new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.58, metalness: 0.38 }),
      ),
      sign: getSharedTexturedMaterial(
        `shop_sign|${spec.title}|${spec.subtitle}|${spec.signBg}|${spec.signText}`,
        () => new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.58, metalness: 0.08 }),
      ),
    };
  }, [spec.awningColor, spec.seed, spec.signBg, spec.signText, spec.subtitle, spec.title, spec.wallColor]);

  const box = getSharedUnitGeo('box');
  const plane = getSharedUnitGeo('plane');
  const cyl6 = getSharedUnitGeo('cyl6');
  const cyl8 = getSharedUnitGeo('cyl8');
  const cyl10 = getSharedUnitGeo('cyl10');
  const cyl12 = getSharedUnitGeo('cyl12');
  const sph6 = getSharedUnitGeo('sphere6');
  const sph8 = getSharedUnitGeo('sphere8');

  const plinthMat = getSharedStandardMaterial({ color: '#6e6256', roughness: 0.94 });
  const pilasterMat = getSharedStandardMaterial({ color: '#8c7a66', roughness: 0.88 });
  const corniceMat = getSharedStandardMaterial({ color: '#85715c', roughness: 0.88 });
  const capMat = getSharedStandardMaterial({ color: '#73614f', roughness: 0.9 });
  const frameDarkMat = getSharedStandardMaterial({ color: '#2a2d30', roughness: 0.78 });
  const shutterMat = getSharedStandardMaterial({ color: '#464f56', roughness: 0.48, metalness: 0.56 });
  const slatMat = getSharedStandardMaterial({ color: '#31383e', roughness: 0.52, metalness: 0.6 });
  const drumMat = getSharedStandardMaterial({ color: '#30353b', roughness: 0.6, metalness: 0.45 });
  const stripMat = getSharedStandardMaterial({
    color: lightsOn ? '#ffe4ad' : '#d8d2c5',
    emissive: lightsOn ? '#ffaa44' : '#000000',
    emissiveIntensity: lightsOn ? 2.1 : 0,
    toneMapped: !lightsOn,
  });
  const bulbMat = getSharedStandardMaterial({
    color: '#fff1cc',
    emissive: lightsOn ? '#ffaf4a' : '#000000',
    emissiveIntensity: lightsOn ? 2.6 : 0,
    toneMapped: !lightsOn,
  });
  const signBorderMat = getSharedStandardMaterial({ color: '#2a2826', roughness: 0.7, metalness: 0.35 });
  const poleMat = getSharedStandardMaterial({ color: '#3c4044', metalness: 0.7, roughness: 0.45 });
  const crateMat = getSharedStandardMaterial({ color: spec.seed % 3 === 0 ? '#7c5c3e' : '#6c5238', roughness: 0.9 });
  const sackMat = getSharedStandardMaterial({ color: spec.seed % 2 === 0 ? '#a18c66' : '#3a6680', roughness: 0.88 });
  const barrelMat = getSharedStandardMaterial({
    color: spec.seed % 3 === 1 ? '#b89f72' : spec.seed % 3 === 2 ? '#2e5c78' : '#7a3c2e',
    roughness: 0.82,
    metalness: spec.seed % 3 === 1 ? 0.0 : 0.32,
  });
  const boxCrateMat = getSharedStandardMaterial({ color: '#8c6c46', roughness: 0.92 });
  const pipeMat = getSharedStandardMaterial({ color: '#585d61', roughness: 0.55 });
  const upperWinMat = getSharedStandardMaterial({
    color: lightsOn ? '#f2ba66' : '#2a2826',
    emissive: lightsOn ? '#d98c36' : '#000000',
    emissiveIntensity: lightsOn ? 0.85 : 0,
    roughness: 0.4,
  });
  const upperFloors = spec.seed === 22 ? 2 : spec.seed === 33 ? 1 : 0;
  const chhajjaMat = getSharedStandardMaterial({ color: '#7d7061', roughness: 0.9 });
  const sillMat = getSharedStandardMaterial({ color: '#7a6d5e', roughness: 0.9 });

  return (
    <group position={[spec.x, 0, spec.z]}>
      {/* Main plastered shop block with PBR normal/roughness/AO maps */}
      <mesh
        geometry={geometry.rear}
        material={mats.wall}
        position={[0, spec.height * 0.5, -recess * 0.5]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={geometry.side} material={mats.wall}
          position={[side * (openingWidth + sideWidth) * 0.5, openingHeight * 0.5, front - recess * 0.5]}
          castShadow={shadowsEnabled} receiveShadow />
      ))}
      <mesh geometry={geometry.header} material={mats.wall}
        position={[0, (spec.height + openingHeight) * 0.5, front - recess * 0.5]}
        castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={geometry.display} material={marketShelf}
        position={[0, (openingHeight + 0.48) * 0.5, front - recess + 0.012]} receiveShadow />
      {lightsOn && spec.height > 4.6 && (
        <mesh
          geometry={plane}
          material={mats.emissiveWin}
          position={[0, (spec.height + openingHeight) * 0.5, spec.depth * 0.5 + 0.02]}
          scale={[spec.width * 0.88, spec.height - openingHeight, 1]}
        />
      )}

      {/* Weathered exposed lakhori brick plinth base */}
      <mesh
        geometry={box}
        material={getBrickPlinthMaterial(getFacadeProfile('main_chowk').brickBaseHex, spec.seed)}
        position={[0, 0.24, 0.14]}
        scale={[spec.width + 0.22, 0.48, spec.depth + 0.42]}
        receiveShadow
      />

      {/* Decorative corner pilasters framing storefront */}
      {[-1, 1].map((side) => (
        <mesh
          key={`pilaster-${side}`}
          geometry={box}
          material={pilasterMat}
          position={[side * (spec.width * 0.46), spec.height * 0.5, spec.depth * 0.5 + 0.08]}
          scale={[0.34, spec.height, 0.22]}
          castShadow={shadowsEnabled}
        />
      ))}

      {/* Roof cornice ledge, parapet & corner caps */}
      <mesh
        geometry={box}
        material={corniceMat}
        position={[0, spec.height + 0.25, 0]}
        scale={[spec.width + 0.32, 0.5, spec.depth + 0.32]}
        castShadow={shadowsEnabled}
      />
      <mesh
        geometry={box}
        material={mats.parapetWall}
        position={[0, spec.height + 0.56, spec.depth * 0.5 - 0.14]}
        scale={[spec.width + 0.12, 0.54, 0.26]}
      />
      {[-1, 1].map((side) => (
        <mesh
          key={`cap-${side}`}
          geometry={box}
          material={capMat}
          position={[side * (spec.width * 0.46), spec.height + 0.88, spec.depth * 0.5 - 0.14]}
          scale={[0.48, 0.28, 0.42]}
        />
      ))}

      {/* Open counter and raised shutter under the AI Studio facade. */}
      <group position={[0, 0.48, front - 0.27]}>
        <mesh geometry={box} material={frameDarkMat} position={[0, 0.37, 0]}
          scale={[openingWidth * 0.94, 0.74, 0.46]} castShadow={shadowsEnabled} />
        <mesh geometry={box} material={getSharedStandardMaterial({ color: spec.wallColor, roughness: 0.82 })}
          position={[0, 0.75, 0]} scale={[openingWidth * 0.98, 0.08, 0.57]} />
        <mesh geometry={box} material={drumMat} position={[0, 2.31, 0.38]}
          scale={[openingWidth * 1.06, 0.27, 0.30]} />
      </group>

      {/* Warm interior glow strip & hanging bulb under awning */}
      <mesh geometry={box} material={stripMat} position={[0, 2.58, spec.depth * 0.5 + 0.2]} scale={[spec.width * 0.46, 0.14, 0.1]} />
      <mesh geometry={sph8} material={bulbMat} position={[0, 2.7, spec.depth * 0.5 + 1.4]} scale={[0.09, 0.09, 0.09]} />

      {/* Handpainted Hindi/Devanagari signboard */}
      <HindiSignboard
        spec={pickSignForStructure('main_chowk', spec.id)}
        position={[0, 3.68, spec.depth * 0.5 + 0.18]}
        width={spec.width * 0.84}
        height={1.18}
      />

      {/* Draped yellow/blue/ochre cotton awning with scalloped valance (alternating with tin canopy) */}
      {spec.seed % 4 !== 3 ? (
        <DrapedAwning
          position={[0, 2.98, spec.depth * 0.5 + 0.06]}
          width={spec.width * 0.94}
          projection={2.08}
          baseColor={getFacadeProfile('main_chowk').awningPalette[spec.seed % 4].base}
          stripeColor={getFacadeProfile('main_chowk').awningPalette[spec.seed % 4].stripe}
          shadowsEnabled={shadowsEnabled}
        />
      ) : (
        <>
          <mesh
            geometry={box}
            material={mats.awning}
            position={[0, 2.95, spec.depth * 0.5 + 1.08]}
            rotation={[0.24, 0, 0]}
            scale={[spec.width * 0.96, 0.1, 2.15]}
            castShadow={shadowsEnabled}
            receiveShadow
          />
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              geometry={cyl6}
              material={poleMat}
              position={[side * (spec.width * 0.42), 1.35, spec.depth * 0.5 + 1.95]}
              scale={[0.045, 2.7, 0.045]}
            />
          ))}
        </>
      )}

      {/* Hanging bazaar bags & wares beneath front awning */}
      <HangingMerchandise
        position={[0, 2.52, spec.depth * 0.5 + 1.88]}
        width={spec.width * 0.62}
        seed={spec.seed}
      />

      {/* Marigold / festive bunting along awning front edge on alternating shops */}
      {spec.seed % 2 === 0 && (
        <group position={[0, 2.62, spec.depth * 0.5 + 2.04]}>
          {[-0.36, -0.18, 0, 0.18, 0.36].map((frac, idx) => (
            <mesh
              key={idx}
              geometry={sph6}
              material={getSharedStandardMaterial({ color: idx % 2 === 0 ? '#d98a1e' : '#c95a1e', roughness: 0.85 })}
              position={[frac * spec.width, idx % 2 === 0 ? -0.04 : 0.02, 0]}
              scale={[0.085, 0.085, 0.085]}
            />
          ))}
        </group>
      )}

      {/* Storefront sidewalk display props (produce crates, burlap grain sacks, canisters) safely on plinth */}
      <group position={[-spec.width * 0.31, 0.4, spec.depth * 0.5 + 0.78]}>
        <RegionalPropMesh kind="produce_crate" x={0} z={0} scale={0.86} shadowsEnabled={shadowsEnabled} />
      </group>
      <group position={[spec.width * 0.31, 0.4, spec.depth * 0.5 + 0.78]}>
        <mesh geometry={cyl10} material={barrelMat} position={[0, 0.26, 0]} scale={[0.25, 0.52, 0.25]} castShadow={shadowsEnabled} />
        <mesh geometry={box} material={boxCrateMat} position={[0.42, 0.18, 0.14]} scale={[0.48, 0.36, 0.44]} castShadow={shadowsEnabled} />
        <mesh geometry={cyl8} material={sackMat} position={[-0.42, 0.24, 0.04]} scale={[0.2, 0.46, 0.2]} />
      </group>

      {/* PVC rainwater drainpipe + wall-clamped electrical conduit */}
      <DrainPipeAndConduit
        position={[spec.width * 0.49, 0, spec.depth * 0.5 + 0.06]}
        height={spec.height}
      />

      {/* Upper-floor ornate jharokha balcony & deeply recessed shuttered windows */}
      {spec.height > 5.0 && (
        <>
          <JharokhaBalcony
            position={[0, 4.24, spec.depth * 0.5 + 0.04]}
            width={Math.min(3.2, spec.width * 0.42)}
            trimColor={spec.seed % 2 === 0 ? '#7d5235' : '#6b4534'}
            latticeColor={spec.seed % 2 === 0 ? '#cbb28e' : '#b89f82'}
            lightsOn={lightsOn}
            lod="detail"
            shadowsEnabled={shadowsEnabled}
          />
          {[-2.65, 2.65].map((wx) => (
            <RecessedWindow
              key={wx}
              position={[wx, 4.95, spec.depth * 0.5 + 0.05]}
              width={1.24}
              height={1.32}
              shutterColor={spec.seed % 2 === 0 ? '#3e5c6b' : '#5e3c2c'}
              chhajjaColor="#8c7a66"
              lightsOn={lightsOn}
              lod="detail"
            />
          ))}
        </>
      )}

      {/* Hanging perpendicular blade sign on alternating shops for street depth */}
      {spec.seed % 2 === 1 && (
        <group position={[-spec.width * 0.48, 3.25, spec.depth * 0.5 + 0.95]}>
          <mesh geometry={box} material={poleMat} position={[0, 0.18, -0.35]} scale={[0.05, 0.05, 0.7]} />
          <mesh geometry={box} material={signBorderMat} scale={[0.1, 0.95, 0.62]} castShadow={shadowsEnabled} />
          <mesh geometry={box} material={mats.sign} position={[0, 0, 0]} scale={[0.12, 0.82, 0.54]} />
        </group>
      )}

      {/* Wall-mounted AC outdoor unit with steel L-brackets & drain pipe */}
      {spec.seed % 2 === 1 && spec.height > 4.8 && (
        <WallAcUnit
          position={[spec.width * 0.28, 4.18, spec.depth * 0.5 + 0.22]}
          shadowsEnabled={shadowsEnabled}
        />
      )}

      {upperFloors > 0 && (
        <group position={[0, spec.height, 0]}>
          {Array.from({ length: upperFloors }, (_, level) => (
            <group key={level} position={[0, level * 3, 0]}>
              <mesh geometry={box} material={mats.wall} position={[0, 1.5, 0]}
                scale={[spec.width - 0.6, 3, spec.depth - 1]} castShadow={shadowsEnabled} receiveShadow />
              <mesh geometry={box} material={capMat} position={[0, 2.95, 0]}
                scale={[spec.width - 0.25, 0.17, spec.depth - 0.55]} castShadow={shadowsEnabled} />
              {[-2.3, 0, 2.3].map((x) => (
                <group key={x} position={[x, 1.64, front - 0.48]}>
                  <mesh geometry={box} material={capMat} scale={[1.49, 1.58, 0.12]} />
                  <mesh geometry={box} position={[0, 0, 0.08]} scale={[1.29, 1.38, 0.06]}
                    material={getSharedStandardMaterial({ color: lightsOn && x !== 0 ? '#ffd48b' : '#304550', roughness: 0.19, metalness: .24 })} />
                  <mesh geometry={box} material={capMat} position={[0, 0, 0.13]} scale={[0.065, 1.4, 0.06]} />
                  <mesh geometry={box} material={capMat} position={[0,.21,.13]} scale={[1.32,.05,.06]}/>
                  <mesh geometry={box} material={sillMat} position={[0,-.75,.14]} scale={[1.61,.09,.31]}/>
                  <mesh geometry={box} material={sillMat} position={[0, 0.83, 0.15]}
                    scale={[1.75, 0.1, 0.53]} castShadow={shadowsEnabled} />
                </group>
              ))}
            </group>
          ))}
        </group>
      )}
      <RooftopClutter
        width={spec.width}
        depth={spec.depth}
        height={spec.height + upperFloors * 3}
        trimColor="#7d5e43"
        hasWaterTank
        hasArchCrown={spec.seed % 2 === 0}
        hasDome={spec.seed === 44}
        seed={spec.seed}
        lod="detail"
        shadowsEnabled={shadowsEnabled}
      />
      {spec.seed % 3 === 2 && (
        <group position={[-spec.width * 0.24, spec.height + upperFloors * 3 + 0.95, -spec.depth * 0.18]}>
          <mesh geometry={box} material={mats.parapetWall} scale={[1.8, 1.45, 1.65]} castShadow={shadowsEnabled} />
          <mesh geometry={box} material={capMat} position={[0, 0.78, 0]} scale={[2.0, 0.16, 1.85]} />
        </group>
      )}
    </group>
  );
}

function ResidentialHouse({
  spec,
  shadowsEnabled,
  lightsOn,
}: {
  spec: (typeof RESIDENTIAL_SPECS)[number];
  shadowsEnabled: boolean;
  lightsOn: boolean;
}) {
  const houseBoxGeo = useMemo(
    () => ensureAoUv(new THREE.BoxGeometry(spec.width, spec.height, spec.depth)),
    [spec.width, spec.height, spec.depth],
  );
  useEffect(() => () => houseBoxGeo.dispose(), [houseBoxGeo]);

  const mats = useMemo(() => {
    const wallTex = getPlasterTexture(spec.wallColor, spec.seed, 1, 1);
    const plasterPbr = getPlasterPbrMaps(1, 1);
    const emissiveMap = getBuildingEmissiveMap((spec.seed + 1) % 3);
    return {
      wall: getSharedTexturedMaterial(
        `house_wall|${spec.wallColor}|${spec.seed}`,
        () =>
          new THREE.MeshStandardMaterial({
            map: wallTex,
            normalMap: plasterPbr.normalMap,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughnessMap: plasterPbr.roughnessMap,
            aoMap: plasterPbr.aoMap,
            aoMapIntensity: 0.82,
            roughness: 1.0,
          }),
      ),
      emissiveWin: getSharedTexturedMaterial(
        `house_emissive|${(spec.seed + 1) % 3}`,
        () =>
          new THREE.MeshStandardMaterial({
            color: '#000000',
            emissive: '#ffcb74',
            emissiveMap,
            emissiveIntensity: 1.2,
            transparent: true,
            alphaMap: emissiveMap,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
    };
  }, [spec.seed, spec.wallColor]);

  const box = getSharedUnitGeo('box');
  const plane = getSharedUnitGeo('plane');
  const cyl8 = getSharedUnitGeo('cyl8');
  const cyl10 = getSharedUnitGeo('cyl10');
  const sph8 = getSharedUnitGeo('sphere8');
  const trimMat = getSharedStandardMaterial({ color: spec.trimColor, roughness: 0.86 });
  const trimRailMat = getSharedStandardMaterial({ color: spec.trimColor, roughness: 0.62, metalness: 0.35 });
  const trimSideMat = getSharedStandardMaterial({ color: spec.trimColor, roughness: 0.72 });
  const slabMat = getSharedStandardMaterial({ color: '#8f8375', roughness: 0.9 });
  const barMat = getSharedStandardMaterial({ color: '#34383d', metalness: 0.55, roughness: 0.48 });
  const winMat = getSharedStandardMaterial({
    color: lightsOn ? '#f5bc69' : '#2d3134',
    emissive: lightsOn ? '#d4862e' : '#000000',
    emissiveIntensity: lightsOn ? 0.7 : 0,
  });
  const chhajjaMat = getSharedStandardMaterial({ color: '#7d7265', roughness: 0.9 });
  const doorMat = getSharedStandardMaterial({ color: '#4e3829', roughness: 0.82 });
  const stoopMat = getSharedStandardMaterial({ color: '#7d7469', roughness: 0.94 });
  const potMat = getSharedStandardMaterial({ color: '#8c4f34', roughness: 0.9 });
  const plantMat = getSharedStandardMaterial({ color: '#4f6e3a', roughness: 0.86 });
  const tankMat = getSharedStandardMaterial({ color: '#202326', roughness: 0.45 });

  return (
    <group position={[spec.x, 0, spec.z]} rotation={[0, spec.rotationY, 0]}>
      <mesh
        geometry={houseBoxGeo}
        material={mats.wall}
        position={[0, spec.height * 0.5, 0]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      {lightsOn && (
        <mesh
          geometry={plane}
          material={mats.emissiveWin}
          position={[0, spec.height * 0.54, spec.depth * 0.5 + 0.02]}
          scale={[spec.width * 0.85, spec.height * 0.72, 1]}
        />
      )}
      <mesh
        geometry={box}
        material={trimMat}
        position={[0, spec.height + 0.35, 0]}
        scale={[spec.width + 0.25, 0.7, spec.depth + 0.25]}
      />
      <group position={[0, spec.height * 0.52, -spec.depth * 0.5 - 0.55]}>
        <mesh geometry={box} material={slabMat} scale={[spec.width * 0.55, 0.24, 1.1]} receiveShadow />
        <mesh geometry={box} material={trimRailMat} position={[0, 0.88, -0.5]} scale={[spec.width * 0.55, 0.08, 0.1]} />
        {[-0.22, -0.11, 0, 0.11, 0.22].map((frac, ri) => (
          <mesh key={ri} geometry={box} material={barMat} position={[spec.width * frac, 0.48, -0.5]} scale={[0.06, 0.76, 0.06]} />
        ))}
        <mesh geometry={box} material={trimSideMat} position={[-spec.width * 0.275, 0.48, 0]} scale={[0.08, 0.76, 1.05]} />
        <mesh geometry={box} material={trimSideMat} position={[spec.width * 0.275, 0.48, 0]} scale={[0.08, 0.76, 1.05]} />
      </group>
      {[-2.4, 2.4].map((wx) => (
        <group key={wx} position={[wx, spec.height * 0.56, -spec.depth * 0.5 - 0.05]}>
          <mesh geometry={box} material={barMat} scale={[1.44, 1.4, 0.12]} />
          <mesh geometry={box} material={winMat} position={[0, 0, -0.04]} scale={[1.22, 1.16, 0.06]} />
          {[-0.72, 0.72].map((sx) => (
            <mesh
              key={`rsh_${sx}`}
              geometry={box}
              material={doorMat}
              position={[sx, 0, -0.08]}
              rotation={[0, sx < 0 ? -0.4 : 0.4, 0]}
              scale={[0.28, 1.2, 0.04]}
            />
          ))}
          {[-0.3, 0, 0.3].map((gx) => (
            <mesh key={`rgr_${gx}`} geometry={box} material={barMat} position={[gx, 0, -0.09]} scale={[0.035, 1.16, 0.035]} />
          ))}
          <mesh geometry={box} material={chhajjaMat} position={[0, 0.74, -0.22]} scale={[1.65, 0.12, 0.48]} />
          <mesh geometry={box} material={chhajjaMat} position={[0, -0.72, -0.1]} scale={[1.5, 0.12, 0.22]} />
        </group>
      ))}
      <mesh geometry={box} material={doorMat} position={[0, 1.2, -spec.depth * 0.5 - 0.05]} scale={[1.45, 2.35, 0.12]} />
      <mesh geometry={box} material={stoopMat} position={[0, 0.14, -spec.depth * 0.5 - 0.55]} scale={[2.1, 0.28, 1.1]} receiveShadow />
      {[-spec.width * 0.42, spec.width * 0.42].map((px) => (
        <mesh key={px} geometry={box} material={trimMat} position={[px, 0.8, -spec.depth * 0.5 - 1.55]} scale={[0.45, 1.6, 0.45]} castShadow={shadowsEnabled} />
      ))}
      <group position={[1.45, 0, -spec.depth * 0.5 - 0.55]}>
        <mesh geometry={cyl8} material={potMat} position={[0, 0.22, 0]} scale={[0.17, 0.44, 0.17]} />
        <mesh geometry={sph8} material={plantMat} position={[0, 0.58, 0]} scale={[0.28, 0.28, 0.28]} />
      </group>
      {/* Residential alley detail: drying clothesline, wall-mounted AC units, drainpipe & Hindi notice */}
      <DryingClothesline
        position={[0, spec.height * 0.52 + 1.45, -spec.depth * 0.5 - 1.02]}
        rotationY={Math.PI}
        span={spec.width * 0.48}
        seed={spec.seed}
      />
      <WallAcUnit
        position={[-spec.width * 0.34, spec.height * 0.52 + 0.85, -spec.depth * 0.5 - 0.22]}
        rotationY={Math.PI}
        shadowsEnabled={shadowsEnabled}
      />
      <DrainPipeAndConduit
        position={[spec.width * 0.48, 0, -spec.depth * 0.5 - 0.06]}
        height={spec.height}
      />
      <HindiSignboard
        spec={pickSignForStructure('residential_mohalla', spec.id)}
        position={[-2.2, 2.35, -spec.depth * 0.5 - 0.08]}
        rotationY={Math.PI}
        width={1.25}
        height={0.58}
      />
      <RooftopClutter
        width={spec.width}
        depth={spec.depth}
        height={spec.height}
        trimColor={spec.trimColor}
        hasWaterTank
        hasArchCrown={spec.seed % 3 === 0}
        hasDome={false}
        seed={spec.seed}
        lod="detail"
        shadowsEnabled={shadowsEnabled}
      />
      {spec.seed % 2 === 0 && (
        <group position={[spec.width * 0.26, spec.height + 1.05, -0.6]} rotation={[0.42, -0.8, 0]}>
          <mesh geometry={cyl8} material={barMat} position={[0, -0.25, 0]} scale={[0.04, 0.65, 0.04]} />
          <mesh geometry={cyl10} material={getSharedStandardMaterial({ color: '#c8ced4', roughness: 0.48, metalness: 0.35 })} scale={[0.4, 0.05, 0.4]} />
        </group>
      )}
    </group>
  );
}

function RoadsideTeaStall({
  shadowsEnabled,
  lightsOn,
}: {
  shadowsEnabled: boolean;
  lightsOn: boolean;
}) {
  const mats = useMemo(() => {
    const signTex = getShopSignTexture(
      'Shankar Chai Tapri',
      'Hot Tea · Snacks',
      '#5c1d18',
      '#fff0cc',
      '#e8b954',
    );
    const tarpTex = getCorrugatedMetalTexture('#355c7d');
    return {
      sign: getSharedTexturedMaterial(
        'tea_stall_sign',
        () => new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.58 }),
      ),
      tarp: getSharedTexturedMaterial(
        'tea_stall_tarp',
        () => new THREE.MeshStandardMaterial({ map: tarpTex, roughness: 0.62, metalness: 0.28 }),
      ),
    };
  }, []);
  const { x, z } = LANDMARK_LOCATIONS.teaStall;
  const box = getSharedUnitGeo('box');
  const cyl6 = getSharedUnitGeo('cyl6');
  const cyl8 = getSharedUnitGeo('cyl8');
  const cyl10 = getSharedUnitGeo('cyl10');
  const cyl12 = getSharedUnitGeo('cyl12');
  const sph10 = getSharedUnitGeo('sphere10');

  const woodMat = getSharedStandardMaterial({ color: '#6e4b2e', roughness: 0.88 });
  const steelTopMat = getSharedStandardMaterial({ color: '#b4bcc2', metalness: 0.78, roughness: 0.28 });
  const lpgMat = getSharedStandardMaterial({ color: '#a83228', roughness: 0.45, metalness: 0.35 });
  const stoveMat = getSharedStandardMaterial({ color: '#3c4045', metalness: 0.7, roughness: 0.4 });
  const flameMat = getSharedStandardMaterial({ color: '#3885ff', emissive: '#2563eb', emissiveIntensity: 1.6 });
  const brassMat = getSharedStandardMaterial({ color: '#cfa047', metalness: 0.82, roughness: 0.26 });
  const pailMat = getSharedStandardMaterial({ color: '#b8c0c7', metalness: 0.82, roughness: 0.24 });
  const bananaMat = getSharedStandardMaterial({ color: '#d4b12a', roughness: 0.78 });
  const boardMat = getSharedStandardMaterial({ color: '#25282c', roughness: 0.92 });
  const shelfMat = getSharedStandardMaterial({ color: '#7d5e41', roughness: 0.9 });
  const poleMat = getSharedStandardMaterial({ color: '#4f3724', roughness: 0.9 });
  const lanternMat = getSharedStandardMaterial({
    color: '#ffe6a8',
    emissive: '#ff9f38',
    emissiveIntensity: lightsOn ? 3.2 : 0.6,
    toneMapped: !lightsOn,
  });
  const benchTopMat = getSharedStandardMaterial({ color: '#6e4d30', roughness: 0.88 });
  const benchLegMat = getSharedStandardMaterial({ color: '#4a3421', roughness: 0.9 });
  // Blender-authored original countertop props. Keep the old geometry visible
  // until the shared renderer loader finishes or if the GLB cannot load.
  const counterAsset = useGameModel('chai_counter');
  const counterScene = useMemo(() => counterAsset?.scene.clone(true), [counterAsset]);
  const stall = useRef<THREE.Group>(null);
  // Refresh only this stall when the asynchronous model replaces the fallback.
  useLayoutEffect(() => {
    counterScene?.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = shadowsEnabled;
        obj.receiveShadow = true;
      }
    });
    if (stall.current) return batchTown(stall.current);
  }, [counterScene, shadowsEnabled, lightsOn]);

  return (
    <group ref={stall} position={[x, 0, z]}>
      <mesh geometry={box} material={woodMat} position={[0, 0.52, -0.45]} scale={[4.4, 1.04, 1.1]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={steelTopMat} position={[0, 1.06, -0.45]} scale={[4.5, 0.07, 1.18]} />
      <group position={[-1.55, 0, 0.25]}>
        <mesh geometry={cyl12} material={lpgMat} position={[0, 0.34, 0]} scale={[0.18, 0.56, 0.18]} castShadow={shadowsEnabled} />
        <mesh geometry={cyl8} material={lpgMat} position={[0, 0.66, 0]} scale={[0.09, 0.12, 0.09]} />
      </group>
      <group position={[-0.95, 1.1, -0.45]}>
        <mesh geometry={box} material={stoveMat} position={[0, 0.12, 0]} scale={[0.58, 0.22, 0.48]} />
        <mesh geometry={BLDG_GEOS.burnerRing} material={flameMat} position={[0, 0.24, 0]} rotation={[Math.PI * 0.5, 0, 0]} />
        {!counterScene && <>
          <mesh geometry={cyl12} material={brassMat} position={[0, 0.38, 0]} scale={[0.185, 0.28, 0.185]} />
          <mesh geometry={cyl8} material={brassMat} position={[0.2, 0.44, 0]} rotation={[0, 0, -0.6]} scale={[0.032, 0.2, 0.032]} />
        </>}
      </group>
      {counterScene ? <primitive object={counterScene} position={[0, 1.095, -0.45]} /> : <>
        <mesh geometry={cyl10} material={pailMat} position={[-0.18, 1.24, -0.4]} scale={[0.13, 0.28, 0.13]} />
        {[0.65, 0.92, 1.18, 1.46].map((gx, i) => (
          <mesh
            key={i}
            geometry={cyl8}
            material={getSharedStandardMaterial({
              color: i === 0 ? '#c49852' : i === 1 ? '#b05a32' : i === 2 ? '#e2d8c0' : '#d6b472',
              roughness: 0.28,
              metalness: 0.1,
            })}
            position={[gx, 1.2, -0.35]}
            scale={[0.078, 0.22, 0.078]}
          />
        ))}
      </>}
      <group position={[1.95, 2.28, -0.92]}>
        {[-0.08, 0, 0.08].map((bx, i) => (
          <mesh key={i} geometry={BLDG_GEOS.bananaCapsule} material={bananaMat} position={[bx, -0.14, 0]} rotation={[0, 0, bx * 2]} />
        ))}
      </group>
      <mesh geometry={box} material={boardMat} position={[2.22, 0.65, -1.25]} rotation={[0, -0.35, -0.1]} scale={[0.68, 0.92, 0.06]} />
      <mesh geometry={box} material={shelfMat} position={[0, 1.35, 0.72]} scale={[4.3, 2.7, 0.42]} castShadow={shadowsEnabled} />
      {[
        [-2.25, -1.05],
        [2.25, -1.05],
        [-2.25, 0.82],
        [2.25, 0.82],
      ].map(([px, pz], i) => (
        <mesh key={i} geometry={cyl6} material={poleMat} position={[px, 1.48, pz]} scale={[0.07, 2.96, 0.07]} castShadow={shadowsEnabled} />
      ))}
      <mesh
        geometry={box}
        material={mats.tarp}
        position={[0, 2.98, -0.1]}
        rotation={[-0.14, 0, 0]}
        scale={[5.35, 0.09, 2.95]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      <mesh geometry={box} material={lpgMat} position={[0, 2.94, -1.32]} scale={[3.55, 0.08, 0.14]} />
      <mesh geometry={box} material={mats.sign} position={[0, 2.52, -1.28]} rotation={[0, Math.PI, 0]} scale={[3.4, 0.78, 0.1]} />
      {/* Authentic Devanagari tea stall banner + hanging snack jars & festoon bulbs (steam rendered by AtmosphereDetails) */}
      <HindiSignboard
        spec={pickSignForStructure('main_chowk', 'sign_chowk_chai')}
        position={[0, 2.15, 0.94]}
        width={2.6}
        height={0.72}
      />
      {[-1.4, -0.8, -0.2, 0.4, 1.0, 1.6].map((fx, fi) => (
        <mesh
          key={`fest_${fi}`}
          geometry={sph10}
          material={lanternMat}
          position={[fx, 2.74, -1.16]}
          scale={[0.055, 0.055, 0.055]}
        />
      ))}
      <mesh geometry={box} material={woodMat} position={[-2.02, 0.22, -0.35]} scale={[0.56, 0.44, 0.52]} castShadow={shadowsEnabled} />
      <mesh geometry={sph10} material={lanternMat} position={[0.2, 2.48, -0.45]} scale={[0.13, 0.13, 0.13]} />
      <pointLight position={[0.2, 2.35, -0.6]} color="#ffb257" intensity={lightsOn?24:0} distance={15} decay={2} />
      {[-1.15, 1.25].map((bx, i) => (
        <group key={i} position={[bx, 0, -2.05]}>
          <mesh geometry={box} material={benchTopMat} position={[0, 0.44, 0]} scale={[1.7, 0.09, 0.46]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={box} material={benchLegMat} position={[-0.65, 0.22, 0]} scale={[0.1, 0.44, 0.42]} />
          <mesh geometry={box} material={benchLegMat} position={[0.65, 0.22, 0]} scale={[0.1, 0.44, 0.42]} />
        </group>
      ))}
    </group>
  );
}

function TripathiMansion({
  shadowsEnabled,
  lightsOn,
}: {
  shadowsEnabled: boolean;
  lightsOn: boolean;
}) {
  const flagRef1 = useRef<THREE.Mesh>(null);
  const flagRef2 = useRef<THREE.Mesh>(null);
  const haveliGroundGeo = useMemo(() => ensureAoUv(new THREE.BoxGeometry(19.5, 7.2, 10.5)), []);
  const haveliUpperGeo = useMemo(() => ensureAoUv(new THREE.BoxGeometry(11.2, 3.6, 8.2)), []);
  useEffect(() => {
    return () => {
      haveliGroundGeo.dispose();
      haveliUpperGeo.dispose();
    };
  }, [haveliGroundGeo, haveliUpperGeo]);

  const wallTrim = '#8a392d';
  const mats = useMemo(() => {
    const haveliWall = getPlasterTexture('#e2d2b5', 91, 2, 1);
    const haveliPbr = getPlasterPbrMaps(2, 1);
    const haveliEmissive = getBuildingEmissiveMap(0);
    const signTex = getShopSignTexture('Tripathi Niwas', 'Mirzapur', '#291614', '#f2d28b', '#c8372d');
    return {
      mainWall: getSharedTexturedMaterial(
        'haveli_main_wall',
        () =>
          new THREE.MeshStandardMaterial({
            map: haveliWall,
            normalMap: haveliPbr.normalMap,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughnessMap: haveliPbr.roughnessMap,
            aoMap: haveliPbr.aoMap,
            aoMapIntensity: 0.85,
            roughness: 1.0,
          }),
      ),
      compoundWall: getSharedTexturedMaterial(
        'haveli_compound_wall',
        () => new THREE.MeshStandardMaterial({ map: haveliWall, roughness: 0.88 }),
      ),
      emissiveWin: getSharedTexturedMaterial(
        'haveli_emissive',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#000000',
            emissive: '#ffcf7a',
            emissiveMap: haveliEmissive,
            emissiveIntensity: 1.45,
            transparent: true,
            alphaMap: haveliEmissive,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
      sign: getSharedTexturedMaterial(
        'haveli_sign',
        () => new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.62 }),
      ),
    };
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (flagRef1.current) flagRef1.current.rotation.y = Math.sin(t * 2.4) * 0.22;
    if (flagRef2.current) flagRef2.current.rotation.y = Math.sin(t * 2.4 + 0.9) * 0.22;
  });

  const box = getSharedUnitGeo('box');
  const plane = getSharedUnitGeo('plane');
  const cyl6 = getSharedUnitGeo('cyl6');
  const cyl10 = getSharedUnitGeo('cyl10');
  const cyl16 = getSharedUnitGeo('cyl16');
  const sph10 = getSharedUnitGeo('sphere10');
  const cone8 = getSharedUnitGeo('cone8');
  const ringBeacon = getSharedUnitGeo('ringBeacon');

  const trimMat = getSharedStandardMaterial({ color: wallTrim, roughness: 0.78 });
  const trimDomeMat = getSharedStandardMaterial({ color: wallTrim, roughness: 0.68 });
  const trimGateMat = getSharedStandardMaterial({ color: wallTrim, roughness: 0.8 });
  const pillarMat = getSharedStandardMaterial({ color: '#ece0c8', roughness: 0.78 });
  const balconyMat = getSharedStandardMaterial({ color: '#9e4737', roughness: 0.82 });
  const drumMat = getSharedStandardMaterial({ color: '#e5d5b7', roughness: 0.8 });
  const goldMat = getSharedStandardMaterial({ color: '#d9a441', metalness: 0.88, roughness: 0.22 });
  const goldOrbMat = getSharedStandardMaterial({ color: '#d9a441', metalness: 0.84, roughness: 0.25 });
  const winMat = getSharedStandardMaterial({
    color: lightsOn ? '#ffcb74' : '#2a221d',
    emissive: lightsOn ? '#e08b32' : '#000000',
    emissiveIntensity: lightsOn ? 1.1 : 0,
  });
  const doorMat = getSharedStandardMaterial({ color: '#3c261b', emissive: '#b56c24', emissiveIntensity: 0.35, roughness: 0.7 });
  const beaconMat = getSharedBasicMaterial({ color: '#e5a93c', transparent: true, opacity: 0.78 });
  const gatePillarMat = getSharedStandardMaterial({ color: '#e5d4b6', roughness: 0.82 });
  const poleMat = getSharedStandardMaterial({ color: '#444444', metalness: 0.7, roughness: 0.4 });
  const flagMat = getSharedStandardMaterial({ color: '#b82c24', roughness: 0.82 });
  const boothMat = getSharedStandardMaterial({ color: '#e0d0b0', roughness: 0.84 });
  const boothWinMat = getSharedStandardMaterial({
    color: lightsOn ? '#ffda94' : '#2a333c',
    emissive: lightsOn ? '#e69b3c' : '#000000',
    emissiveIntensity: lightsOn ? 0.8 : 0,
  });
  const planterMat = getSharedStandardMaterial({ color: '#c4b296', roughness: 0.88 });
  const shrubMat = getSharedStandardMaterial({ color: '#496636', roughness: 0.86 });

  return (
    <group position={[42, 0, -25]}>
      <mesh geometry={haveliGroundGeo} material={mats.mainWall} position={[0, 3.6, -3.5]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={haveliUpperGeo} material={mats.mainWall} position={[0, 8.7, -4.0]} castShadow={shadowsEnabled} receiveShadow />
      {lightsOn && (
        <mesh geometry={plane} material={mats.emissiveWin} position={[0, 8.7, 0.13]} scale={[10.0, 2.7, 1]} />
      )}
      <mesh geometry={box} material={trimMat} position={[0, 7.25, -3.5]} scale={[20.2, 0.48, 11.2]} />
      <mesh geometry={box} material={trimMat} position={[0, 10.6, -4.0]} scale={[11.8, 0.42, 8.8]} />
      {[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((px) => (
        <mesh key={px} geometry={cyl16} material={pillarMat} position={[px, 2.5, 2.2]} scale={[0.35, 5.0, 0.35]} castShadow={shadowsEnabled} />
      ))}
      <mesh geometry={box} material={balconyMat} position={[0, 5.1, 2.3]} scale={[17.8, 0.4, 2.4]} castShadow={shadowsEnabled} />
      {[-7.2, 7.2].map((dx) => (
        <group key={dx} position={[dx, 7.5, -1.5]}>
          <mesh geometry={cyl16} material={drumMat} position={[0, 1.0, 0]} scale={[1.2, 2.0, 1.2]} castShadow={shadowsEnabled} />
          <mesh geometry={BLDG_GEOS.chhatriDome} material={trimDomeMat} position={[0, 2.5, 0]} />
          <mesh geometry={cone8} material={goldMat} position={[0, 3.8, 0]} scale={[0.16, 0.55, 0.16]} />
        </group>
      ))}
      {/* Ornate upper sandstone jharokha balconies flanking Tripathi Haveli facade */}
      {[-5.4, 5.4].map((jx) => (
        <JharokhaBalcony
          key={`hj_${jx}`}
          position={[jx, 5.3, 1.82]}
          width={2.5}
          trimColor="#8a3b2e"
          latticeColor="#e0cfaf"
          lightsOn={lightsOn}
          lod="detail"
          shadowsEnabled={shadowsEnabled}
        />
      ))}
      <HindiSignboard
        spec={pickSignForStructure('tripathi_estate', 'sign_est_niwas')}
        position={[0, 6.25, 11.72]}
        width={4.6}
        height={0.92}
      />
      {[-6.2, -3.1, 3.1, 6.2].map((wx) => (
        <mesh key={wx} geometry={box} material={winMat} position={[wx, 2.6, 1.78]} scale={[1.5, 2.0, 0.12]} />
      ))}
      <mesh geometry={box} material={doorMat} position={[0, 2.0, 1.8]} scale={[2.8, 3.6, 0.18]} />
      <mesh geometry={ringBeacon} material={beaconMat} position={[0, 0.04, 2.8]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[1.01, 1.01, 1]} />
      <mesh geometry={box} material={mats.compoundWall} position={[-10.3, 1.55, 11.5]} scale={[11.4, 3.1, 1.0]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={mats.compoundWall} position={[10.3, 1.55, 11.5]} scale={[11.4, 3.1, 1.0]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={mats.compoundWall} position={[-15.5, 1.55, 0]} scale={[1.0, 3.1, 23.0]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={mats.compoundWall} position={[15.5, 1.55, 0]} scale={[1.0, 3.1, 23.0]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={mats.compoundWall} position={[0, 1.55, -11.5]} scale={[31.0, 3.1, 1.0]} castShadow={shadowsEnabled} receiveShadow />

      {[-4.6, 4.6].map((gx, idx) => (
        <group key={gx} position={[gx, 0, 11.5]}>
          <mesh geometry={box} material={gatePillarMat} position={[0, 2.35, 0]} scale={[1.6, 4.7, 1.6]} castShadow={shadowsEnabled} />
          <mesh geometry={box} material={trimMat} position={[0, 4.8, 0]} scale={[1.95, 0.35, 1.95]} />
          <mesh geometry={sph10} material={goldOrbMat} position={[0, 5.35, 0]} scale={[0.38, 0.38, 0.38]} />
          <mesh geometry={cyl6} material={poleMat} position={[0, 6.2, 0]} scale={[0.045, 2.0, 0.045]} />
          <mesh userData={{animated:true}} ref={idx === 0 ? flagRef1 : flagRef2} geometry={box} material={flagMat} position={[0.45, 6.85, 0]} scale={[0.9, 0.52, 0.04]} />
          <pointLight position={[0, 4.6, 1.0]} color="#ffc266" intensity={lightsOn?18:0} distance={14} decay={2} />
        </group>
      ))}

      {/* Open wrought-iron double gate leaves with brass spear finials */}
      {[-1, 1].map((side) => (
        <group
          key={`iron_gate_${side}`}
          position={[side * 3.82, 0, 11.45]}
          rotation={[0, side * -1.12, 0]}
        >
          <mesh geometry={box} material={poleMat} position={[-side * 1.45, 0.35, 0]} scale={[2.9, 0.12, 0.09]} />
          <mesh geometry={box} material={poleMat} position={[-side * 1.45, 2.75, 0]} scale={[2.9, 0.12, 0.09]} />
          <mesh geometry={box} material={poleMat} position={[-side * 1.45, 1.55, 0]} scale={[2.9, 0.09, 0.07]} />
          {[0.25, 0.75, 1.25, 1.75, 2.25, 2.75].map((barOff, bi) => (
            <group key={`bar_${bi}`} position={[-side * barOff, 0, 0]}>
              <mesh geometry={cyl6} material={poleMat} position={[0, 1.65, 0]} scale={[0.04, 3.05, 0.04]} castShadow={shadowsEnabled} />
              <mesh geometry={cone8} material={goldMat} position={[0, 3.28, 0]} scale={[0.065, 0.24, 0.065]} />
            </group>
          ))}
        </group>
      ))}

      {/* Sculpted arched parapet crown & emissive driveway uplights framing Tripathi Niwas */}
      <mesh geometry={box} material={mats.sign} position={[0, 5.3, 11.5]} scale={[7.4, 1.05, 0.32]} />
      <mesh geometry={box} material={trimGateMat} position={[0, 5.85, 11.5]} scale={[10.4, 0.3, 0.9]} />
      <mesh geometry={box} material={trimGateMat} position={[0, 6.28, 11.5]} scale={[4.8, 0.56, 0.72]} />
      <mesh geometry={cone8} material={goldMat} position={[0, 6.86, 11.5]} scale={[0.16, 0.62, 0.16]} />
      {[-4.6, 4.6].map((ux) => (
        <mesh
          key={`uplight_${ux}`}
          geometry={cyl10}
          material={getSharedStandardMaterial({
            color: lightsOn ? '#ffe09c' : '#3d3932',
            emissive: lightsOn ? '#ffaa3e' : '#000000',
            emissiveIntensity: lightsOn ? 2.1 : 0,
            toneMapped: !lightsOn,
          })}
          position={[ux, 0.12, 12.6]}
          scale={[0.22, 0.12, 0.22]}
        />
      ))}

      <group position={[6.8, 0, 9.2]}>
        <mesh geometry={box} material={boothMat} position={[0, 1.35, 0]} scale={[2.1, 2.7, 2.1]} castShadow={shadowsEnabled} />
        <mesh geometry={box} material={trimMat} position={[0, 2.78, 0]} scale={[2.4, 0.2, 2.4]} />
        <mesh geometry={box} material={boothWinMat} position={[0, 1.75, 1.07]} scale={[1.2, 0.85, 0.06]} />
      </group>

      {[-3.4, 3.4].map((px) => (
        <group key={`planter-${px}`} position={[px, 0, 3.2]}>
          <mesh geometry={cyl10} material={planterMat} position={[0, 0.4, 0]} scale={[0.49, 0.8, 0.49]} castShadow={shadowsEnabled} />
          <mesh geometry={sph10} material={shrubMat} position={[0, 1.08, 0]} scale={[0.62, 0.62, 0.62]} />
        </group>
      ))}

      <group userData={{animated:true}} position={[-7.5, 0, 5.6]} rotation={[0, 0.25, 0]}>
        <RigidBody type="fixed" collisionGroups={GROUPS_VEHICLE} colliders={false}>
          {getVehicleCompoundColliders('suv').map((b,i)=>
            <CuboidCollider key={i} args={b.halfExtents} position={b.offset}/>)}
        </RigidBody>
        <VehicleMesh
          category="suv"
          color="#1b1e23"
          accentColor="#2b2f36"
          shadowsEnabled={shadowsEnabled}
          lightsOn={lightsOn}
        />
      </group>
    </group>
  );
}

function PoliceStation({
  shadowsEnabled,
  lightsOn,
}: {
  shadowsEnabled: boolean;
  lightsOn: boolean;
}) {
  const stationBoxGeo = useMemo(() => ensureAoUv(new THREE.BoxGeometry(16.5, 6.0, 8.6)), []);
  useEffect(() => () => stationBoxGeo.dispose(), [stationBoxGeo]);

  const mats = useMemo(() => {
    const wallTex = getPlasterTexture('#e3c98d', 77, 2, 1);
    const plasterPbr = getPlasterPbrMaps(2, 1);
    const signTex = getShopSignTexture('Police Station', 'Mirzapur Thana', '#1d3557', '#ffffff', '#c8372d');
    return {
      wall: getSharedTexturedMaterial(
        'police_station_wall',
        () =>
          new THREE.MeshStandardMaterial({
            map: wallTex,
            normalMap: plasterPbr.normalMap,
            normalScale: SHARED_NORMAL_SCALES.s055,
            roughnessMap: plasterPbr.roughnessMap,
            aoMap: plasterPbr.aoMap,
            aoMapIntensity: 0.84,
            roughness: 1.0,
          }),
      ),
      sign: getSharedTexturedMaterial(
        'police_station_sign',
        () => new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }),
      ),
    };
  }, []);

  const box = getSharedUnitGeo('box');
  const cyl6 = getSharedUnitGeo('cyl6');
  const ringBeacon = getSharedUnitGeo('ringBeacon');
  const brickBandMat = getSharedStandardMaterial({ color: '#9e3d32', roughness: 0.9 });
  const corniceMat = getSharedStandardMaterial({ color: '#9e3d32', roughness: 0.85 });
  const porchMat = getSharedStandardMaterial({ color: '#c94034', roughness: 0.8 });
  const pillarMat = getSharedStandardMaterial({ color: '#ece1c8', roughness: 0.85 });
  const doorMat = getSharedStandardMaterial({ color: '#3d2b1f', emissive: '#b56c24', emissiveIntensity: 0.35, roughness: 0.7 });
  const beaconMat = getSharedBasicMaterial({ color: '#e5a93c', transparent: true, opacity: 0.78 });
  const winMat = getSharedStandardMaterial({
    color: lightsOn ? '#ffdd99' : '#2a333d',
    emissive: lightsOn ? '#f5a642' : '#000000',
    emissiveIntensity: lightsOn ? 0.9 : 0,
  });
  const wallCompMat = getSharedStandardMaterial({ color: '#d8bc7e', roughness: 0.9 });
  const poleMat = getSharedStandardMaterial({ color: '#dce1e6', metalness: 0.55, roughness: 0.35 });
  const saffronMat = getSharedStandardMaterial({ color: '#e67e22' });
  const whiteFlagMat = getSharedStandardMaterial({ color: '#f5f5f5' });
  const greenFlagMat = getSharedStandardMaterial({ color: '#2e7d32' });
  const barYellowMat = getSharedStandardMaterial({ color: '#d4a028', roughness: 0.62 });
  const barDarkMat = getSharedStandardMaterial({ color: '#1c1f24', roughness: 0.6 });
  const barLegMat = getSharedStandardMaterial({ color: '#363b40', metalness: 0.6, roughness: 0.45 });
  const noticeFrameMat = getSharedStandardMaterial({ color: '#4a3525', roughness: 0.86 });
  const noticePaperMat = getSharedStandardMaterial({ color: '#d9d2c0', roughness: 0.94 });

  return (
    <group position={[38, 0, 22.8]}>
      <mesh geometry={stationBoxGeo} material={mats.wall} position={[0, 3.0, 0]} castShadow={shadowsEnabled} receiveShadow />
      <mesh geometry={box} material={brickBandMat} position={[0, 0.85, 0.06]} scale={[16.65, 1.7, 8.72]} />
      <mesh geometry={box} material={corniceMat} position={[0, 6.15, 0]} scale={[17.1, 0.48, 9.2]} />
      <mesh geometry={box} material={mats.sign} position={[0, 4.6, -4.42]} rotation={[0, Math.PI, 0]} scale={[7.2, 1.45, 0.16]} />
      <mesh geometry={box} material={porchMat} position={[0, 3.1, -5.2]} scale={[5.4, 0.28, 2.0]} castShadow={shadowsEnabled} />
      {[-2.2, 2.2].map((px) => (
        <mesh key={px} geometry={box} material={pillarMat} position={[px, 1.55, -5.9]} scale={[0.38, 3.1, 0.38]} />
      ))}
      <mesh geometry={box} material={doorMat} position={[0, 1.35, -4.35]} scale={[2.0, 2.6, 0.14]} />
      <mesh geometry={ringBeacon} material={beaconMat} position={[0, 0.04, -5.2]} rotation={[-Math.PI * 0.5, 0, 0]} scale={[0.98, 0.98, 1]} />
      {/* UP Police crest band & red/blue rooftop beacon bar above porch */}
      <mesh geometry={box} material={getSharedStandardMaterial({ color: '#1d3557', roughness: 0.6 })} position={[0, 3.38, -5.2]} scale={[5.48, 0.28, 2.06]} />
      <mesh geometry={box} material={getSharedStandardMaterial({ color: '#1e242b', metalness: 0.6, roughness: 0.4 })} position={[0, 6.52, -3.7]} scale={[2.2, 0.2, 0.55]} />
      <mesh
        geometry={box}
        material={getSharedStandardMaterial({
          color: '#e63946',
          emissive: '#e63946',
          emissiveIntensity: lightsOn ? 2.4 : 0.4,
          toneMapped: !lightsOn,
        })}
        position={[-0.65, 6.56, -3.7]}
        scale={[0.82, 0.22, 0.46]}
      />
      <mesh
        geometry={box}
        material={getSharedStandardMaterial({
          color: '#2563eb',
          emissive: '#3b82f6',
          emissiveIntensity: lightsOn ? 2.4 : 0.4,
          toneMapped: !lightsOn,
        })}
        position={[0.65, 6.56, -3.7]}
        scale={[0.82, 0.22, 0.46]}
      />
      {[-5.2, 5.2].map((wx) => (
        <group key={wx} position={[wx, 3.2, -4.36]}>
          <mesh geometry={box} material={barDarkMat} scale={[2.08, 1.5, 0.14]} />
          <mesh geometry={box} material={winMat} position={[0, 0, -0.04]} scale={[1.82, 1.28, 0.06]} />
          {[-0.6, -0.2, 0.2, 0.6].map((gx) => (
            <mesh key={`pbar_${gx}`} geometry={box} material={barLegMat} position={[gx, 0, -0.08]} scale={[0.045, 1.28, 0.045]} />
          ))}
        </group>
      ))}

      <mesh geometry={box} material={wallCompMat} position={[-8.3, 1.0, -11.0]} scale={[7.4, 2.0, 0.9]} castShadow={shadowsEnabled} />
      <mesh geometry={box} material={wallCompMat} position={[8.3, 1.0, -11.0]} scale={[7.4, 2.0, 0.9]} castShadow={shadowsEnabled} />
      <mesh geometry={box} material={wallCompMat} position={[-11.5, 1.0, -2.4]} scale={[0.9, 2.0, 17.5]} castShadow={shadowsEnabled} />
      <mesh geometry={box} material={wallCompMat} position={[11.5, 1.0, -2.4]} scale={[0.9, 2.0, 17.5]} castShadow={shadowsEnabled} />

      <group position={[6.8, 0, -7.2]}>
        <mesh geometry={cyl6} material={poleMat} position={[0, 3.6, 0]} scale={[0.07, 7.2, 0.07]} />
        <mesh geometry={box} material={saffronMat} position={[0.68, 6.75, 0]} scale={[1.25, 0.24, 0.04]} />
        <mesh geometry={box} material={whiteFlagMat} position={[0.68, 6.51, 0]} scale={[1.25, 0.24, 0.04]} />
        <mesh geometry={box} material={greenFlagMat} position={[0.68, 6.27, 0]} scale={[1.25, 0.24, 0.04]} />
      </group>

      {[-3.6, 3.6].map((bx) => (
        <group key={`barricade-${bx}`} position={[bx, 0, -9.8]}>
          <mesh geometry={box} material={barYellowMat} position={[0, 0.82, 0]} scale={[1.9, 0.28, 0.12]} castShadow={shadowsEnabled} />
          <mesh geometry={box} material={barDarkMat} position={[0, 0.82, 0.07]} scale={[1.5, 0.1, 0.02]} />
          <mesh geometry={box} material={barLegMat} position={[-0.78, 0.44, 0]} scale={[0.1, 0.88, 0.55]} />
          <mesh geometry={box} material={barLegMat} position={[0.78, 0.44, 0]} scale={[0.1, 0.88, 0.55]} />
        </group>
      ))}
      <group position={[3.6, 0, -4.7]}>
        <mesh geometry={box} material={noticeFrameMat} position={[0, 1.5, 0]} scale={[1.45, 1.05, 0.1]} />
        <mesh geometry={box} material={noticePaperMat} position={[0, 1.5, -0.06]} scale={[1.28, 0.88, 0.02]} />
      </group>
      <HindiSignboard
        spec={pickSignForStructure('admin_thana', 'sign_thana_main')}
        position={[0, 5.45, -4.46]}
        rotationY={Math.PI}
        width={4.2}
        height={0.86}
      />
      <DrainPipeAndConduit position={[8.1, 0, -4.38]} height={6.0} />
      <RooftopClutter
        width={16.5}
        depth={8.6}
        height={6.1}
        trimColor="#9e3d32"
        hasWaterTank
        hasArchCrown
        hasDome={false}
        seed={77}
        lod="detail"
        shadowsEnabled={shadowsEnabled}
      />

      <group userData={{animated:true}} position={[-6.2, 0, -6.8]} rotation={[0, Math.PI - 0.45, 0]}>
        <RigidBody type="fixed" collisionGroups={GROUPS_VEHICLE} colliders={false}>
          {getVehicleCompoundColliders('jeep').map((b,i)=>
            <CuboidCollider key={i} args={b.halfExtents} position={b.offset}/>)}
        </RigidBody>
        <VehicleMesh
          category="jeep"
          color="#b49e72"
          variant="police"
          shadowsEnabled={shadowsEnabled}
          lightsOn={lightsOn}
        />
      </group>
    </group>
  );
}

export function BuildingModels({ shadowsEnabled, timeOfDay }: BuildingProps) {
  const lightsOn = timeOfDay === 'dusk' || timeOfDay === 'night';
  const market = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    if (market.current) return batchTown(market.current);
  }, [lightsOn, shadowsEnabled]);
  return (
    <group>
      <RoadsideTeaStall shadowsEnabled={shadowsEnabled} lightsOn={lightsOn} />
      <group ref={market}>
        {SHOP_SPECS.map((shop) => (
          <MarketShop
            key={shop.id}
            spec={shop}
            shadowsEnabled={shadowsEnabled}
            lightsOn={lightsOn}
          />
        ))}
        {RESIDENTIAL_SPECS.map((house) => (
          <ResidentialHouse
            key={house.id}
            spec={house}
            shadowsEnabled={shadowsEnabled}
            lightsOn={lightsOn}
          />
        ))}
        <TripathiMansion shadowsEnabled={shadowsEnabled} lightsOn={lightsOn} />
        <PoliceStation shadowsEnabled={shadowsEnabled} lightsOn={lightsOn} />
      </group>
    </group>
  );
}
