import { useMemo } from 'react';
import * as THREE from 'three';
import {
  getDrapedFabricTexture,
  getExposedBrickTexture,
  getHindiNoticeTexture,
  getJaaliLatticeTexture,
  getCorrugatedShutterTexture,
} from '../../systems/textures';
import {
  getBrickPbrMaps,
  getFabricPbrMaps,
  getShutterPbrMaps,
} from '../../systems/pbrMaps';
import { SHARED_NORMAL_SCALES } from '../../engine/rendererConfig';
import {
  applyUnifiedClothSSS,
  getSharedStandardMaterial,
  getSharedTexturedMaterial,
  getSharedUnitGeo,
} from '../../engine/materialRegistry';
import type { HindiSignSpec, RegionalPropKind } from '../../systems/environmentArt';

export type FacadeLod = 'detail' | 'mid' | 'far';

// Module-cached curved draped awning + scalloped arch geometries (zero runtime allocations)
const KIT_GEOS = (() => {
  // Subtle sagging cloth canopy profile extruded along X width
  const cloth = new THREE.PlaneGeometry(1, 1, 6, 4);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.5 .. 0.5
    const y = pos.getY(i); // -0.5 .. 0.5 (becomes Z depth after rotateX)
    const vNorm = 0.5 - y; // 0 at wall, 1 at front lip
    const sag = Math.sin(vNorm * Math.PI) * 0.08 + Math.cos(x * Math.PI * 2) * 0.015 * vNorm;
    const slope = -vNorm * 0.24;
    pos.setZ(i, slope - sag);
  }
  cloth.rotateX(-Math.PI * 0.5);
  cloth.computeVertexNormals();

  // Scalloped arch crown shape
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.5, 0);
  archShape.lineTo(-0.5, 0.28);
  archShape.quadraticCurveTo(-0.28, 0.85, 0, 1.0);
  archShape.quadraticCurveTo(0.28, 0.85, 0.5, 0.28);
  archShape.lineTo(0.5, 0);
  archShape.closePath();
  const archCrown = new THREE.ExtrudeGeometry(archShape, { depth: 0.22, bevelEnabled: false });
  archCrown.translate(0, 0, -0.11);

  // Scalloped front valance strip
  const valance = new THREE.PlaneGeometry(1, 0.24, 12, 1);
  const vPos = valance.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const vx = vPos.getX(i);
    const vy = vPos.getY(i);
    if (vy < 0) {
      vPos.setY(i, vy - Math.abs(Math.sin(vx * Math.PI * 6)) * 0.08);
    }
  }
  valance.computeVertexNormals();

  // Hollow masonry arch for ghats/estates
  const ghatArch = new THREE.Shape();
  ghatArch.moveTo(-1.35, 0);
  ghatArch.lineTo(-1.35, 2.75);
  ghatArch.lineTo(1.35, 2.75);
  ghatArch.lineTo(1.35, 0);
  ghatArch.lineTo(0.85, 0);
  ghatArch.lineTo(0.85, 1.5);
  ghatArch.absarc(0, 1.5, 0.85, 0, Math.PI, false);
  ghatArch.lineTo(-0.85, 0);
  ghatArch.closePath();
  const ghatArchGeo = new THREE.ExtrudeGeometry(ghatArch, { depth: 0.48, bevelEnabled: false });
  ghatArchGeo.translate(0, 0, -0.24);

  const domeCap = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);

  return { cloth, archCrown, valance, ghatArchGeo, domeCap };
})();

/**
 * Reusable cached textured material builders
 */
export function getBrickPlinthMaterial(brickHex: string, seed = 19) {
  return getSharedTexturedMaterial(`kit_brick_v2|${brickHex}|${seed}`, () => {
    const map = getExposedBrickTexture(brickHex, seed, 2, 1);
    const pbr = getBrickPbrMaps(2, 1);
    return new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s075,
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    });
  });
}

export function getShutterFaceMaterial(tintHex: string) {
  return getSharedTexturedMaterial(`kit_shutter_v2|${tintHex}`, () => {
    const map = getCorrugatedShutterTexture(tintHex);
    const pbr = getShutterPbrMaps(1, 1);
    return new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s090,
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.52,
    });
  });
}

function getJaaliMaterial(tintHex: string) {
  return getSharedTexturedMaterial(`kit_jaali|${tintHex}`, () => {
    const map = getJaaliLatticeTexture(tintHex);
    return new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
    });
  });
}

function getFabricMaterial(baseHex: string, stripeHex: string) {
  return getSharedTexturedMaterial(`kit_fabric_v2|${baseHex}|${stripeHex}`, () => {
    const map = getDrapedFabricTexture(baseHex, stripeHex);
    const pbr = getFabricPbrMaps(2, 2);
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s045,
      roughnessMap: pbr.roughnessMap,
      side: THREE.DoubleSide,
      roughness: 1.0,
      metalness: 0.0,
    });
    // Backlit cloth translucency shader approximation for thin cotton bazaar awnings
    applyUnifiedClothSSS(mat, '#ffe1a6', 0.36);
    return mat;
  });
}

function getHindiSignMaterial(spec: HindiSignSpec) {
  return getSharedTexturedMaterial(`kit_hsign|${spec.id}`, () => {
    const map = getHindiNoticeTexture(
      spec.hindi,
      spec.subline,
      spec.detail,
      spec.bg,
      spec.ink,
      spec.accent,
    );
    return new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.06 });
  });
}

/**
 * Ornate carved North Indian wooden/sandstone Jharokha balcony with brackets,
 * colonnettes, jaali lattice panels, scalloped arch lintel, and dark recessed interior.
 */
export function JharokhaBalcony({
  position,
  rotationY = 0,
  width = 2.4,
  trimColor = '#7d5438',
  latticeColor = '#c9ae88',
  lightsOn = false,
  lod = 'detail',
  shadowsEnabled = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  trimColor?: string;
  latticeColor?: string;
  lightsOn?: boolean;
  lod?: FacadeLod;
  shadowsEnabled?: boolean;
}) {
  if (lod === 'far') return null;
  const box = getSharedUnitGeo('box');
  const cyl6 = getSharedUnitGeo('cyl6');
  const plane = getSharedUnitGeo('plane');
  const trimMat = getSharedStandardMaterial({ color: trimColor, roughness: 0.84 });
  const darkRecessMat = getSharedStandardMaterial({
    color: lightsOn ? '#d99e52' : '#1e1714',
    emissive: lightsOn ? '#c97e2a' : '#000000',
    emissiveIntensity: lightsOn ? 0.65 : 0,
    roughness: 0.9,
  });
  const jaaliMat = getJaaliMaterial(latticeColor);
  const stoneMat = getSharedStandardMaterial({ color: '#b59d7e', roughness: 0.9 });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Projecting carved floor slab */}
      <mesh
        geometry={box}
        material={stoneMat}
        position={[0, 0, 0.48]}
        scale={[width, 0.16, 1.02]}
        castShadow={lod === 'detail' && shadowsEnabled}
        receiveShadow
      />
      {/* Carved corbel brackets beneath slab */}
      {[-0.36, 0, 0.36].map((frac, idx) => (
        <mesh
          key={idx}
          geometry={box}
          material={trimMat}
          position={[width * frac, -0.22, 0.32]}
          rotation={[0.38, 0, 0]}
          scale={[0.16, 0.38, 0.62]}
        />
      ))}
      {/* Deep shadowed alcove interior backing */}
      <mesh
        geometry={box}
        material={darkRecessMat}
        position={[0, 0.95, 0.08]}
        scale={[width * 0.72, 1.72, 0.14]}
      />
      {/* Patterned carved jaali lattice balustrade */}
      <mesh
        geometry={plane}
        material={jaaliMat}
        position={[0, 0.48, 0.96]}
        scale={[width * 0.94, 0.82, 1]}
      />
      {/* Balustrade side lattice returns */}
      {lod === 'detail' &&
        [-1, 1].map((side) => (
          <mesh
            key={`side_${side}`}
            geometry={plane}
            material={jaaliMat}
            position={[side * (width * 0.48), 0.48, 0.48]}
            rotation={[0, Math.PI * 0.5, 0]}
            scale={[0.92, 0.82, 1]}
          />
        ))}
      {/* Handrail cap */}
      <mesh
        geometry={box}
        material={trimMat}
        position={[0, 0.91, 0.96]}
        scale={[width, 0.09, 0.12]}
      />
      {/* Turned corner colonnettes */}
      {[-0.44, 0.44].map((frac, idx) => (
        <mesh
          key={`col_${idx}`}
          geometry={cyl6}
          material={trimMat}
          position={[width * frac, 1.38, 0.92]}
          scale={[0.075, 1.05, 0.075]}
        />
      ))}
      {/* Sloped overhanging chhajja eaves + scalloped arch crown */}
      <mesh
        geometry={box}
        material={trimMat}
        position={[0, 1.98, 0.64]}
        rotation={[0.24, 0, 0]}
        scale={[width + 0.34, 0.12, 1.18]}
        castShadow={lod === 'detail' && shadowsEnabled}
      />
      {lod === 'detail' && (
        <mesh
          geometry={KIT_GEOS.archCrown}
          material={stoneMat}
          position={[0, 2.04, 0.5]}
          scale={[width * 0.58, 0.56, 0.95]}
        />
      )}
    </group>
  );
}

/**
 * Deeply recessed shuttered window with dark interior, wooden leaves, iron grille bars,
 * sill ledge, and angled stone chhajja overhang.
 */
export function RecessedWindow({
  position,
  rotationY = 0,
  width = 1.32,
  height = 1.36,
  shutterColor = '#4a3a2d',
  frameColor = '#282320',
  chhajjaColor = '#8c7a66',
  lightsOn = false,
  lod = 'detail',
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  shutterColor?: string;
  frameColor?: string;
  chhajjaColor?: string;
  lightsOn?: boolean;
  lod?: FacadeLod;
}) {
  if (lod === 'far') return null;
  const box = getSharedUnitGeo('box');
  const frameMat = getSharedStandardMaterial({ color: frameColor, roughness: 0.78 });
  const shutterMat = getSharedStandardMaterial({ color: shutterColor, roughness: 0.8 });
  const sillMat = getSharedStandardMaterial({ color: chhajjaColor, roughness: 0.9 });
  const glassMat = getSharedStandardMaterial({
    color: lightsOn ? '#f5bc69' : '#1b1d20',
    emissive: lightsOn ? '#d98a32' : '#000000',
    emissiveIntensity: lightsOn ? 0.78 : 0,
    roughness: 0.36,
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Dark outer reveal frame */}
      <mesh geometry={box} material={frameMat} scale={[width + 0.18, height + 0.16, 0.18]} />
      {/* Recessed dark / warmly lit interior pane */}
      <mesh
        geometry={box}
        material={glassMat}
        position={[0, 0, 0.05]}
        scale={[width - 0.12, height - 0.12, 0.06]}
      />
      {/* Open angled wooden shutter leaves */}
      {lod === 'detail' &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={box}
            material={shutterMat}
            position={[side * (width * 0.52), 0, 0.13]}
            rotation={[0, side * -0.45, 0]}
            scale={[width * 0.25, height * 0.96, 0.045]}
          />
        ))}
      {/* Vertical iron grille bars */}
      {lod === 'detail' &&
        [-0.28, 0, 0.28].map((fx, i) => (
          <mesh
            key={i}
            geometry={box}
            material={frameMat}
            position={[width * fx, 0, 0.1]}
            scale={[0.032, height * 0.92, 0.032]}
          />
        ))}
      {/* Sloped stone chhajja rain hood & projecting sill */}
      <mesh
        geometry={box}
        material={sillMat}
        position={[0, height * 0.5 + 0.12, 0.26]}
        rotation={[0.2, 0, 0]}
        scale={[width + 0.38, 0.1, 0.52]}
      />
      <mesh
        geometry={box}
        material={sillMat}
        position={[0, -height * 0.5 - 0.08, 0.13]}
        scale={[width + 0.28, 0.12, 0.28]}
      />
    </group>
  );
}

/**
 * Draped woven cotton bazaar awning (yellow, indigo-blue, ochre, teal) with curved sag,
 * scalloped valance, and slender steel/bamboo front support poles.
 */
export function DrapedAwning({
  position,
  rotationY = 0,
  width = 6.2,
  projection = 2.05,
  baseColor = '#d9a432',
  stripeColor = '#b87e1b',
  withPoles = true,
  shadowsEnabled = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  projection?: number;
  baseColor?: string;
  stripeColor?: string;
  withPoles?: boolean;
  shadowsEnabled?: boolean;
}) {
  const fabricMat = useMemo(
    () => getFabricMaterial(baseColor, stripeColor),
    [baseColor, stripeColor],
  );
  const poleMat = getSharedStandardMaterial({ color: '#3b3f44', metalness: 0.65, roughness: 0.48 });
  const cyl6 = getSharedUnitGeo('cyl6');

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh
        geometry={KIT_GEOS.cloth}
        material={fabricMat}
        position={[0, 0.18, projection * 0.5]}
        scale={[width, 1, projection]}
        castShadow={shadowsEnabled}
        receiveShadow
      />
      <mesh
        geometry={KIT_GEOS.valance}
        material={fabricMat}
        position={[0, -0.34, projection]}
        scale={[width, 1, 1]}
      />
      {withPoles &&
        [-0.44, 0.44].map((frac, i) => (
          <mesh
            key={i}
            geometry={cyl6}
            material={poleMat}
            position={[width * frac, -1.52, projection - 0.08]}
            scale={[0.036, 2.55, 0.036]}
          />
        ))}
    </group>
  );
}

/**
 * Wall-mounted split AC condenser unit on steel L-brackets with louvered grille & drip pipe.
 */
export function WallAcUnit({
  position,
  rotationY = 0,
  shadowsEnabled = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  shadowsEnabled?: boolean;
}) {
  const box = getSharedUnitGeo('box');
  const cyl10 = getSharedUnitGeo('cyl10');
  const bodyMat = getSharedStandardMaterial({ color: '#ccc8be', roughness: 0.62, metalness: 0.18 });
  const bracketMat = getSharedStandardMaterial({ color: '#3d4248', metalness: 0.62, roughness: 0.5 });
  const grilleMat = getSharedStandardMaterial({ color: '#24272b', roughness: 0.72 });
  const pipeMat = getSharedStandardMaterial({ color: '#8f8b82', roughness: 0.8 });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Condenser casing */}
      <mesh
        geometry={box}
        material={bodyMat}
        scale={[0.84, 0.56, 0.36]}
        castShadow={shadowsEnabled}
      />
      {/* Circular fan shroud */}
      <mesh
        geometry={cyl10}
        material={grilleMat}
        position={[-0.14, 0, 0.19]}
        rotation={[Math.PI * 0.5, 0, 0]}
        scale={[0.2, 0.03, 0.2]}
      />
      {/* Side control louvers */}
      <mesh geometry={box} material={grilleMat} position={[0.26, 0.02, 0.185]} scale={[0.18, 0.32, 0.02]} />
      {/* Steel L-brackets */}
      {[-0.28, 0.28].map((bx, i) => (
        <mesh
          key={i}
          geometry={box}
          material={bracketMat}
          position={[bx, -0.32, -0.02]}
          scale={[0.05, 0.1, 0.42]}
        />
      ))}
      {/* Insulated drain/copper conduit */}
      <mesh
        geometry={cyl10}
        material={pipeMat}
        position={[0.46, -0.35, -0.08]}
        scale={[0.028, 0.88, 0.028]}
      />
    </group>
  );
}

/**
 * Vertical PVC rainwater drainpipe + wall clamps + thin dark electrical conduit.
 */
export function DrainPipeAndConduit({
  position,
  height = 6.2,
  withConduit = true,
}: {
  position: [number, number, number];
  height?: number;
  withConduit?: boolean;
}) {
  const cyl6 = getSharedUnitGeo('cyl6');
  const box = getSharedUnitGeo('box');
  const pipeMat = getSharedStandardMaterial({ color: '#616669', roughness: 0.65 });
  const clampMat = getSharedStandardMaterial({ color: '#35383c', roughness: 0.6, metalness: 0.5 });
  const conduitMat = getSharedStandardMaterial({ color: '#26292d', roughness: 0.72 });

  return (
    <group position={position}>
      <mesh geometry={cyl6} material={pipeMat} position={[0, height * 0.5, 0]} scale={[0.055, height, 0.055]} />
      {/* Elbow shoe at bottom */}
      <mesh geometry={box} material={pipeMat} position={[0, 0.18, 0.1]} rotation={[0.45, 0, 0]} scale={[0.1, 0.28, 0.14]} />
      {/* Retaining wall clamps */}
      {[0.25, 0.55, 0.82].map((f, i) => (
        <mesh key={i} geometry={box} material={clampMat} position={[0, height * f, -0.02]} scale={[0.14, 0.05, 0.12]} />
      ))}
      {withConduit && (
        <mesh
          geometry={cyl6}
          material={conduitMat}
          position={[-0.22, height * 0.48, -0.03]}
          scale={[0.022, height * 0.94, 0.022]}
        />
      )}
    </group>
  );
}

const LAUNDRY_COLORS = ['#c44536', '#e6e0d4', '#2c6e8f', '#d9a432', '#6b8e58', '#9e4770'];

/**
 * Patterned drying clothesline strung cleanly across upper residential balconies.
 */
export function DryingClothesline({
  position,
  rotationY = 0,
  span = 3.2,
  seed = 7,
}: {
  position: [number, number, number];
  rotationY?: number;
  span?: number;
  seed?: number;
}) {
  const box = getSharedUnitGeo('box');
  const lineMat = getSharedStandardMaterial({ color: '#292929', roughness: 0.9 });
  const items = 4;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={box} material={lineMat} scale={[span, 0.018, 0.018]} />
      {Array.from({ length: items }).map((_, i) => {
        const t = (i + 0.5) / items - 0.5;
        const c = LAUNDRY_COLORS[(seed + i * 2) % LAUNDRY_COLORS.length];
        const mat = getSharedStandardMaterial({ color: c, roughness: 0.94, side: THREE.DoubleSide });
        const w = 0.42 + ((seed + i) % 3) * 0.08;
        const h = 0.56 + ((seed + i * 3) % 3) * 0.14;
        return (
          <mesh
            key={i}
            geometry={box}
            material={mat}
            position={[t * span * 0.84, -h * 0.5 - 0.02, 0]}
            rotation={[0.06, ((seed + i) % 2 === 0 ? 1 : -1) * 0.08, 0]}
            scale={[w, h, 0.02]}
          />
        );
      })}
    </group>
  );
}

/**
 * Rooftop clutter & skyline interest: ribbed Sintex-style water tank on brick stand,
 * plumbing vent pipe, and optional traditional chhatri dome or masonry arch crown.
 */
export function RooftopClutter({
  width,
  depth,
  height,
  trimColor = '#7d5b42',
  hasWaterTank = true,
  hasDome = false,
  hasArchCrown = false,
  seed = 1,
  lod = 'detail',
  shadowsEnabled = false,
}: {
  width: number;
  depth: number;
  height: number;
  trimColor?: string;
  hasWaterTank?: boolean;
  hasDome?: boolean;
  hasArchCrown?: boolean;
  seed?: number;
  lod?: FacadeLod;
  shadowsEnabled?: boolean;
}) {
  if (lod === 'far') return null;
  const box = getSharedUnitGeo('box');
  const cyl10 = getSharedUnitGeo('cyl10');
  const tankMat = getSharedStandardMaterial({
    color: seed % 3 === 0 ? '#244761' : '#1e2226',
    roughness: 0.48,
    metalness: 0.12,
  });
  const brickMat = getBrickPlinthMaterial('#8c4936', 11);
  const trimMat = getSharedStandardMaterial({ color: trimColor, roughness: 0.82 });
  const ventMat = getSharedStandardMaterial({ color: '#7d8285', roughness: 0.58, metalness: 0.35 });
  const goldMat = getSharedStandardMaterial({ color: '#cfa042', metalness: 0.78, roughness: 0.28 });

  return (
    <group>
      {/* Front scalloped masonry parapet crest */}
      {hasArchCrown && (
        <mesh
          geometry={KIT_GEOS.archCrown}
          material={trimMat}
          position={[0, height + 0.38, depth * 0.5 - 0.18]}
          scale={[Math.min(4.2, width * 0.46), 1.05, 0.95]}
        />
      )}

      {/* Sintex-style ribbed rooftop water tank on small brick plinth */}
      {hasWaterTank && (
        <group position={[(seed % 2 === 0 ? -1 : 1) * width * 0.24, height + 0.32, -depth * 0.16]}>
          <mesh geometry={box} material={brickMat} position={[0, 0.22, 0]} scale={[1.28, 0.44, 1.28]} />
          <mesh
            geometry={cyl10}
            material={tankMat}
            position={[0, 0.96, 0]}
            scale={[0.56, 1.06, 0.56]}
            castShadow={lod === 'detail' && shadowsEnabled}
          />
          <mesh geometry={cyl10} material={tankMat} position={[0, 1.54, 0]} scale={[0.24, 0.14, 0.24]} />
        </group>
      )}

      {/* Plumbing vent stack */}
      {lod === 'detail' && (
        <mesh
          geometry={cyl10}
          material={ventMat}
          position={[width * 0.34, height + 0.75, depth * 0.18]}
          scale={[0.048, 1.15, 0.048]}
        />
      )}

      {/* Traditional North Indian sandstone chhatri dome accent */}
      {hasDome && (
        <group position={[(seed % 2 === 0 ? 1 : -1) * width * 0.22, height + 0.4, 0]}>
          <mesh geometry={cyl10} material={trimMat} position={[0, 0.65, 0]} scale={[0.92, 1.3, 0.92]} />
          <mesh
            geometry={KIT_GEOS.domeCap}
            material={trimMat}
            position={[0, 1.25, 0]}
            scale={[1.05, 1.08, 1.05]}
            castShadow={lod === 'detail' && shadowsEnabled}
          />
          <mesh geometry={cyl10} material={goldMat} position={[0, 2.52, 0]} scale={[0.08, 0.48, 0.08]} />
        </group>
      )}
    </group>
  );
}

/**
 * Handpainted Hindi/Devanagari signboard or aged pasted wall notice.
 */
export function HindiSignboard({
  spec,
  position,
  rotationY = 0,
  width = 2.6,
  height = 0.95,
}: {
  spec: HindiSignSpec;
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
}) {
  const mat = useMemo(() => getHindiSignMaterial(spec), [spec]);
  const box = getSharedUnitGeo('box');
  const frameMat = getSharedStandardMaterial({ color: '#2b2420', roughness: 0.78 });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {spec.style !== 'notice' && (
        <mesh geometry={box} material={frameMat} scale={[width + 0.14, height + 0.12, 0.08]} />
      )}
      <mesh geometry={box} material={mat} position={[0, 0, 0.035]} scale={[width, height, 0.05]} />
    </group>
  );
}

/**
 * Hanging bazaar bags, packets & cloth wares beneath shop awnings.
 */
export function HangingMerchandise({
  position,
  width = 3.2,
  seed = 3,
}: {
  position: [number, number, number];
  width?: number;
  seed?: number;
}) {
  const box = getSharedUnitGeo('box');
  const palette = ['#d9a432', '#c84b31', '#2c6685', '#e6dac0', '#4f7a44'];
  const count = 4;

  return (
    <group position={position}>
      {Array.from({ length: count }).map((_, i) => {
        const fx = (i + 0.5) / count - 0.5;
        const mat = getSharedStandardMaterial({
          color: palette[(seed + i) % palette.length],
          roughness: 0.88,
        });
        return (
          <group key={i} position={[fx * width, -0.35, 0]}>
            <mesh geometry={box} material={mat} scale={[0.24, 0.42 + (i % 2) * 0.12, 0.14]} />
          </group>
        );
      })}
    </group>
  );
}

/**
 * Modular grounded regional 3D street prop kit rendered across all streamed districts.
 * Pivot is strictly bottom-center (y = 0) so nothing ever floats.
 */
export function RegionalPropMesh({
  kind,
  x,
  z,
  yaw = 0,
  scale = 1,
  tint = '#d9a432',
  accent = '#9e5d2c',
  shadowsEnabled = false,
}: {
  kind: RegionalPropKind;
  x: number;
  z: number;
  yaw?: number;
  scale?: number;
  tint?: string;
  accent?: string;
  shadowsEnabled?: boolean;
}) {
  const box = getSharedUnitGeo('box');
  const cyl8 = getSharedUnitGeo('cyl8');
  const cyl10 = getSharedUnitGeo('cyl10');
  const sphere8 = getSharedUnitGeo('sphere8');
  const woodMat = getSharedStandardMaterial({ color: '#6b4c30', roughness: 0.9 });
  const sackMat = getSharedStandardMaterial({ color: '#a8926a', roughness: 0.94 });
  const drumMat = getSharedStandardMaterial({ color: tint, roughness: 0.58, metalness: 0.35 });
  const clayMat = getSharedStandardMaterial({ color: '#9c4e32', roughness: 0.9 });
  const leafMat = getSharedStandardMaterial({ color: '#4d733d', roughness: 0.85 });
  const stoneMat = getSharedStandardMaterial({ color: '#bfb096', roughness: 0.92 });
  const ironMat = getSharedStandardMaterial({ color: '#383d42', metalness: 0.6, roughness: 0.48 });

  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]} scale={[scale, scale, scale]}>
      {kind === 'produce_crate' && (
        <>
          <mesh geometry={box} material={woodMat} position={[0, 0.22, 0]} scale={[0.92, 0.44, 0.62]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={sphere8} material={getSharedStandardMaterial({ color: '#c44b2b', roughness: 0.78 })} position={[-0.22, 0.48, 0]} scale={[0.18, 0.14, 0.18]} />
          <mesh geometry={sphere8} material={getSharedStandardMaterial({ color: '#d49a2a', roughness: 0.78 })} position={[0.04, 0.49, 0.04]} scale={[0.19, 0.14, 0.19]} />
          <mesh geometry={sphere8} material={leafMat} position={[0.26, 0.47, -0.02]} scale={[0.17, 0.13, 0.17]} />
        </>
      )}
      {kind === 'grain_sacks' && (
        <>
          <mesh geometry={cyl10} material={sackMat} position={[-0.22, 0.28, 0]} scale={[0.24, 0.56, 0.22]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={cyl10} material={sackMat} position={[0.22, 0.28, 0.06]} scale={[0.24, 0.56, 0.22]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={cyl10} material={getSharedStandardMaterial({ color: '#9c865d', roughness: 0.95 })} position={[0, 0.68, 0.02]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.2, 0.58, 0.22]} />
        </>
      )}
      {kind === 'hanging_stall' && (
        <>
          <mesh geometry={cyl8} material={ironMat} position={[-0.85, 1.15, 0]} scale={[0.035, 2.3, 0.035]} />
          <mesh geometry={cyl8} material={ironMat} position={[0.85, 1.15, 0]} scale={[0.035, 2.3, 0.035]} />
          <mesh geometry={box} material={getFabricMaterial(tint, accent)} position={[0, 2.24, 0]} rotation={[0.18, 0, 0]} scale={[2.0, 0.06, 1.2]} castShadow={shadowsEnabled} />
          <mesh geometry={box} material={woodMat} position={[0, 0.45, 0]} scale={[1.75, 0.9, 0.72]} receiveShadow />
        </>
      )}
      {kind === 'potted_plant' && (
        <>
          <mesh geometry={cyl10} material={clayMat} position={[0, 0.24, 0]} scale={[0.2, 0.48, 0.2]} receiveShadow />
          <mesh geometry={sphere8} material={leafMat} position={[0, 0.64, 0]} scale={[0.32, 0.34, 0.32]} castShadow={shadowsEnabled} />
        </>
      )}
      {kind === 'pallet_stack' && (
        <>
          <mesh geometry={box} material={woodMat} position={[0, 0.09, 0]} scale={[1.45, 0.18, 1.15]} receiveShadow />
          <mesh geometry={box} material={woodMat} position={[0, 0.28, 0]} scale={[1.42, 0.18, 1.12]} />
          <mesh geometry={box} material={getSharedStandardMaterial({ color: '#8f7d63', roughness: 0.92 })} position={[-0.28, 0.68, 0]} scale={[0.68, 0.62, 0.68]} castShadow={shadowsEnabled} />
          <mesh geometry={box} material={getSharedStandardMaterial({ color: '#7a6c57', roughness: 0.92 })} position={[0.34, 0.62, 0.12]} scale={[0.56, 0.52, 0.56]} />
        </>
      )}
      {kind === 'steel_drum' && (
        <>
          <mesh geometry={cyl10} material={drumMat} position={[-0.3, 0.44, 0]} scale={[0.28, 0.88, 0.28]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={cyl10} material={getSharedStandardMaterial({ color: accent, roughness: 0.6, metalness: 0.38 })} position={[0.3, 0.44, 0.1]} scale={[0.28, 0.88, 0.28]} castShadow={shadowsEnabled} />
        </>
      )}
      {kind === 'ghat_arch' && (
        <>
          <mesh geometry={KIT_GEOS.ghatArchGeo} material={stoneMat} scale={[1.05, 1.1, 1.0]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={box} material={getSharedStandardMaterial({ color: '#8d5b44', roughness: 0.88 })} position={[0, 3.08, 0]} scale={[3.0, 0.24, 0.68]} />
        </>
      )}
      {kind === 'terrace_bench' && (
        <>
          <mesh geometry={box} material={stoneMat} position={[0, 0.44, 0]} scale={[1.65, 0.1, 0.48]} castShadow={shadowsEnabled} receiveShadow />
          <mesh geometry={box} material={stoneMat} position={[-0.62, 0.21, 0]} scale={[0.16, 0.42, 0.42]} />
          <mesh geometry={box} material={stoneMat} position={[0.62, 0.21, 0]} scale={[0.16, 0.42, 0.42]} />
        </>
      )}
      {kind === 'water_vessel' && (
        <>
          <mesh geometry={box} material={woodMat} position={[0, 0.36, 0]} scale={[0.82, 0.72, 0.5]} receiveShadow />
          <mesh geometry={sphere8} material={clayMat} position={[-0.18, 0.9, 0]} scale={[0.18, 0.2, 0.18]} />
          <mesh geometry={sphere8} material={clayMat} position={[0.18, 0.9, 0]} scale={[0.18, 0.2, 0.18]} />
        </>
      )}
      {kind === 'dustbin_pair' && (
        <>
          <mesh geometry={cyl10} material={getSharedStandardMaterial({ color: '#336143', roughness: 0.62, metalness: 0.22 })} position={[-0.24, 0.38, 0]} scale={[0.2, 0.76, 0.2]} />
          <mesh geometry={cyl10} material={getSharedStandardMaterial({ color: '#2b5478', roughness: 0.62, metalness: 0.22 })} position={[0.24, 0.38, 0]} scale={[0.2, 0.76, 0.2]} />
        </>
      )}
    </group>
  );
}
