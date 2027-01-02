import * as THREE from 'three';
import type {
  HumanFootwear,
  HumanGender,
  HumanHairStyle,
  NpcAppearance,
  OutfitStyle,
} from '../types/game';

/**
 * Bone indices matching vehicleIk.ts exact joint layout (16 bones, ground pivot y = 0).
 */
export const BONE_INDEX = {
  HIPS: 0,
  TORSO: 1,
  NECK: 2,
  HEAD: 3,
  ARM_L: 4,
  FOREARM_L: 5,
  HAND_L: 6,
  ARM_R: 7,
  FOREARM_R: 8,
  HAND_R: 9,
  LEG_L: 10,
  SHIN_L: 11,
  FOOT_L: 12,
  LEG_R: 13,
  SHIN_R: 14,
  FOOT_R: 15,
} as const;

export const RIG_BONE_COUNT = 16;

export type ModelLod = 'high' | 'mid' | 'low';

export interface HumanRigHandle {
  skeleton: THREE.Skeleton;
  rootBone: THREE.Bone;
  bones: THREE.Bone[];
}

/**
 * Instantiates a fresh per-actor 16-bone skeleton whose joint offsets match
 * vehicleIk.ts 1:1 (zero IK drift across all 8 vehicle classes & 34 pose modes).
 */
export function createHumanRigSkeleton(): HumanRigHandle {
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.88, 0);

  const torso = new THREE.Bone();
  torso.name = 'Torso';
  torso.position.set(0, 0.06, 0);
  hips.add(torso);

  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.set(0, 0.56, -0.005);
  torso.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.155, -0.01);
  neck.add(head);

  const armL = new THREE.Bone();
  armL.name = 'ArmL';
  armL.position.set(-0.228, 0.455, 0);
  torso.add(armL);

  const foreArmL = new THREE.Bone();
  foreArmL.name = 'ForeArmL';
  foreArmL.position.set(0, -0.275, 0);
  armL.add(foreArmL);

  const handL = new THREE.Bone();
  handL.name = 'HandL';
  handL.position.set(0, -0.272, 0);
  foreArmL.add(handL);

  const armR = new THREE.Bone();
  armR.name = 'ArmR';
  armR.position.set(0.228, 0.455, 0);
  torso.add(armR);

  const foreArmR = new THREE.Bone();
  foreArmR.name = 'ForeArmR';
  foreArmR.position.set(0, -0.275, 0);
  armR.add(foreArmR);

  const handR = new THREE.Bone();
  handR.name = 'HandR';
  handR.position.set(0, -0.272, 0);
  foreArmR.add(handR);

  const legL = new THREE.Bone();
  legL.name = 'LegL';
  legL.position.set(-0.098, -0.03, 0);
  hips.add(legL);

  const shinL = new THREE.Bone();
  shinL.name = 'ShinL';
  shinL.position.set(0, -0.41, 0);
  legL.add(shinL);

  const footL = new THREE.Bone();
  footL.name = 'FootL';
  footL.position.set(0, -0.427, 0);
  shinL.add(footL);

  const legR = new THREE.Bone();
  legR.name = 'LegR';
  legR.position.set(0.098, -0.03, 0);
  hips.add(legR);

  const shinR = new THREE.Bone();
  shinR.name = 'ShinR';
  shinR.position.set(0, -0.41, 0);
  legR.add(shinR);

  const footR = new THREE.Bone();
  footR.name = 'FootR';
  footR.position.set(0, -0.427, 0);
  shinR.add(footR);

  const bones = [
    hips,
    torso,
    neck,
    head,
    armL,
    foreArmL,
    handL,
    armR,
    foreArmR,
    handR,
    legL,
    shinL,
    footL,
    legR,
    shinR,
    footR,
  ];
  hips.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  return { skeleton, rootBone: hips, bones };
}

/**
 * Skinned BufferGeometry accumulator normalizing 4-bone weights per vertex.
 */
class SkinnedMeshBuilder {
  positions: number[] = [];
  uvs: number[] = [];
  skinIndices: number[] = [];
  skinWeights: number[] = [];
  indices: number[] = [];

  addVertex(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    weights: Array<[number, number]>,
  ): number {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.uvs.push(u, v);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    let w0 = 0, w1 = 0, w2 = 0, w3 = 0;
    let sum = 0;
    const filtered: Array<[number, number]> = [];
    for (let i = 0; i < weights.length; i++) {
      const [b, w] = weights[i];
      if (w > 1e-5) filtered.push([b, w]);
    }
    filtered.sort((a, b) => b[1] - a[1]);
    if (filtered.length > 0) {
      b0 = filtered[0][0]; w0 = filtered[0][1]; sum += w0;
    }
    if (filtered.length > 1) {
      b1 = filtered[1][0]; w1 = filtered[1][1]; sum += w1;
    }
    if (filtered.length > 2) {
      b2 = filtered[2][0]; w2 = filtered[2][1]; sum += w2;
    }
    if (filtered.length > 3) {
      b3 = filtered[3][0]; w3 = filtered[3][1]; sum += w3;
    }
    if (sum > 1e-6) {
      const inv = 1 / sum;
      w0 *= inv;
      w1 *= inv;
      w2 *= inv;
      w3 *= inv;
    } else {
      b0 = BONE_INDEX.HIPS;
      w0 = 1;
    }

    this.skinIndices.push(b0, b1, b2, b3);
    this.skinWeights.push(w0, w1, w2, w3);
    return idx;
  }

  addTriangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /**
   * Appends a lofted closed ring tube from an array of cross-section rings.
   * Each station has `radialSegs` perimeter vertices around a ring; vertices wrap seamlessly in U.
   */
  addLoftedStations(
    stations: Array<{
      rings: Array<{ x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> }>;
    }>,
    capBottom = false,
    capTop = false,
  ): void {
    if (stations.length < 2) return;
    // Station order varies between the torso, sleeves and legs. Determine
    // which winding faces out from the first non-degenerate ring.
    const startIndex=this.indices.length;
    const rad = stations[0].rings.length;
    const centre=(ring:typeof stations[number]['rings'])=>{
      const v=new THREE.Vector3();
      for(const p of ring)v.set(v.x+p.x,v.y+p.y,v.z+p.z);
      return v.divideScalar(rad);
    };
    const axis=centre(stations.at(-1)!.rings).sub(centre(stations[0].rings));
    let flip=false;
    for(const {rings} of stations){
      const normal=new THREE.Vector3();
      for(let i=0;i<rad;i++){
        const a=rings[i],b=rings[(i+1)%rad];
        normal.x+=(a.y-b.y)*(a.z+b.z);
        normal.y+=(a.z-b.z)*(a.x+b.x);
        normal.z+=(a.x-b.x)*(a.y+b.y);
      }
      const signed=normal.dot(axis);
      if(Math.abs(signed)>1e-10){flip=signed<0;break}
    }
    const ringStartIdx: number[] = [];

    for (let s = 0; s < stations.length; s++) {
      const st = stations[s];
      const start = this.positions.length / 3;
      ringStartIdx.push(start);
      for (let r = 0; r <= rad; r++) {
        const pt = st.rings[r % rad];
        const u = r === rad ? 1.0 : pt.u;
        this.addVertex(pt.x, pt.y, pt.z, u, pt.v, pt.w);
      }
    }

    const stride = rad + 1;
    for (let s = 0; s < stations.length - 1; s++) {
      const r0 = ringStartIdx[s];
      const r1 = ringStartIdx[s + 1];
      for (let i = 0; i < rad; i++) {
        const a = r0 + i;
        const b = r0 + i + 1;
        const c = r1 + i;
        const d = r1 + i + 1;
        this.addTriangle(a, b, d);
        this.addTriangle(a, d, c);
      }
    }

    if (capBottom) {
      const st0 = stations[0].rings;
      let cx = 0, cy = 0, cz = 0;
      for (let r = 0; r < rad; r++) {
        cx += st0[r].x; cy += st0[r].y; cz += st0[r].z;
      }
      const cIdx = this.addVertex(cx / rad, cy / rad, cz / rad, 0.5, st0[0].v, st0[0].w);
      const r0 = ringStartIdx[0];
      for (let i = 0; i < rad; i++) {
        this.addTriangle(cIdx, r0 + i + 1, r0 + i);
      }
    }

    if (capTop) {
      const stN = stations[stations.length - 1].rings;
      let cx = 0, cy = 0, cz = 0;
      for (let r = 0; r < rad; r++) {
        cx += stN[r].x; cy += stN[r].y; cz += stN[r].z;
      }
      const cIdx = this.addVertex(cx / rad, cy / rad, cz / rad, 0.5, stN[0].v, stN[0].w);
      const rN = ringStartIdx[stations.length - 1];
      for (let i = 0; i < rad; i++) {
        this.addTriangle(cIdx, rN + i, rN + i + 1);
      }
    }
    if(flip)for(let i=startIndex;i<this.indices.length;i+=3){
      const b=this.indices[i+1];
      this.indices[i+1]=this.indices[i+2];
      this.indices[i+2]=b;
    }
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeights, 4));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.45);
    geo.boundingBox = new THREE.Box3(
      new THREE.Vector3(-0.6, -0.05, -0.45),
      new THREE.Vector3(0.6, 1.95, 0.45),
    );
    return geo;
  }
}

function gaussian(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

/**
 * Evaluates anatomical face/cranium surface point around head origin (0, 1.655, -0.015).
 * `theta = 0` points directly forward (`-Z`). `vNorm in [0..1]` spans neck base to crown.
 */
function sampleCorePoint(
  theta: number,
  yWorld: number,
  gender: HumanGender,
  lod: ModelLod,
): { x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> } {
  const isFemale = gender === 'female';
  const shoulderW = isFemale ? 0.91 : 1.0;
  const waistW = isFemale ? 0.84 : 1.0;
  const hipW = isFemale ? 1.07 : 1.0;
  const faceSlim = isFemale ? 0.94 : 1.0;

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta); // +1 front (-Z), -1 back (+Z)
  const frontMask = Math.max(0, cosT);
  const backMask = Math.max(0, -cosT);
  const absTheta = Math.abs(theta); // 0 front, PI back

  let rx = 0.14;
  let rzF = 0.10;
  let rzB = 0.10;
  let centerZ = -0.004;
  let sculptZ = 0; // + pushes outward along radial direction
  let sculptX = 0;
  let weights: Array<[number, number]> = [[BONE_INDEX.TORSO, 1]];

  if (yWorld < 1.46) {
    // Pelvis (0.76) -> Hips (0.88) -> Waist (1.03) -> Ribs (1.16) -> Chest (1.29) -> Clavicle/Trapezius (1.42)
    if (yWorld <= 0.88) {
      const k = THREE.MathUtils.clamp((yWorld - 0.76) / 0.12, 0, 1);
      rx = THREE.MathUtils.lerp(0.115, 0.172 * hipW, k);
      rzF = THREE.MathUtils.lerp(0.088, 0.112 * hipW, k);
      rzB = THREE.MathUtils.lerp(0.095, 0.126 * hipW, k);
      // Glute contour at back hips
      sculptZ += backMask * gaussian(yWorld, 0.85, 0.05) * (isFemale ? 0.018 : 0.012);
      weights = [[BONE_INDEX.HIPS, 1]];
    } else if (yWorld <= 1.04) {
      const k = (yWorld - 0.88) / 0.16;
      rx = THREE.MathUtils.lerp(0.172 * hipW, 0.146 * waistW, k);
      rzF = THREE.MathUtils.lerp(0.112 * hipW, 0.102 * waistW, k);
      rzB = THREE.MathUtils.lerp(0.126 * hipW, 0.104 * waistW, k);
      weights = [
        [BONE_INDEX.HIPS, 1 - k * 0.75],
        [BONE_INDEX.TORSO, k * 0.75],
      ];
    } else if (yWorld <= 1.32) {
      const k = (yWorld - 1.04) / 0.28;
      rx = THREE.MathUtils.lerp(0.146 * waistW, 0.205 * shoulderW, Math.pow(k, 0.78));
      rzF = THREE.MathUtils.lerp(0.102 * waistW, 0.122, k);
      rzB = THREE.MathUtils.lerp(0.104 * waistW, 0.118, k);
      // Pectorals / Female bust contour + spinal groove
      const pecPeak = isFemale
        ? gaussian(yWorld, 1.255, 0.042) *
          (gaussian(theta, 0.44, 0.28) + gaussian(theta, -0.44, 0.28)) *
          0.026
        : gaussian(yWorld, 1.28, 0.045) *
          (gaussian(theta, 0.46, 0.34) + gaussian(theta, -0.46, 0.34)) *
          0.014;
      sculptZ += pecPeak;
      // Shoulder flare toward deltoids
      const shoulderBlend = gaussian(yWorld, 1.34, 0.06) * Math.max(0, Math.abs(sinT) - 0.65);
      weights =
        shoulderBlend > 0.05
          ? [
              [BONE_INDEX.TORSO, 0.82],
              [sinT < 0 ? BONE_INDEX.ARM_L : BONE_INDEX.ARM_R, 0.18],
            ]
          : [[BONE_INDEX.TORSO, 1]];
    } else {
      // Upper chest -> Trapezius -> Neck root (1.32 .. 1.46)
      const k = (yWorld - 1.32) / 0.14;
      rx = THREE.MathUtils.lerp(0.205 * shoulderW, 0.062 * faceSlim, Math.pow(k, 2.6));
      rzF = THREE.MathUtils.lerp(0.122, 0.06, k);
      rzB = THREE.MathUtils.lerp(0.118, 0.064, k);
      centerZ = THREE.MathUtils.lerp(-0.004, -0.008, k);
      weights = [
        [BONE_INDEX.TORSO, 1 - k * 0.68],
        [BONE_INDEX.NECK, k * 0.68],
      ];
    }
  } else if (yWorld <= 1.548) {
    // Neck cylinder with sternocleidomastoid / Adam's apple taper
    const k = (yWorld - 1.46) / 0.088;
    rx = THREE.MathUtils.lerp(0.062, 0.054, k) * faceSlim;
    rzF = THREE.MathUtils.lerp(0.06, 0.056, k);
    rzB = THREE.MathUtils.lerp(0.064, 0.058, k);
    centerZ = THREE.MathUtils.lerp(-0.008, -0.012, k);
    weights = [
      [BONE_INDEX.TORSO, 0.32 * (1 - k)],
      [BONE_INDEX.NECK, 0.68 * (1 - k) + 0.55 * k],
      [BONE_INDEX.HEAD, 0.45 * k],
    ];
  } else {
    // Sculpted Head & Face (yWorld 1.548 .. 1.788, center y = 1.655, z = -0.015)
    const uY = yWorld - 1.655; // [-0.107 .. +0.133]
    centerZ = -0.015;

    // Jaw -> cheeks -> temple -> crown profile
    if (uY < -0.065) {
      const k = THREE.MathUtils.clamp((uY - -0.107) / 0.042, 0, 1);
      rx = THREE.MathUtils.lerp(0.044, 0.084, Math.pow(k, 0.7)) * faceSlim;
      rzF = THREE.MathUtils.lerp(0.072, 0.101, k);
      rzB = THREE.MathUtils.lerp(0.048, 0.088, k);
    } else if (uY < 0.025) {
      const k = (uY - -0.065) / 0.09;
      rx = THREE.MathUtils.lerp(0.084, 0.096, k) * faceSlim;
      rzF = THREE.MathUtils.lerp(0.101, 0.104, k);
      rzB = THREE.MathUtils.lerp(0.088, 0.114, k);
    } else if (uY < 0.095) {
      const k = (uY - 0.025) / 0.07;
      rx = THREE.MathUtils.lerp(0.096, 0.082, k * k) * faceSlim;
      rzF = THREE.MathUtils.lerp(0.104, 0.084, k * k);
      rzB = THREE.MathUtils.lerp(0.114, 0.094, k * k);
    } else {
      const k = THREE.MathUtils.clamp((uY - 0.095) / 0.038, 0, 1);
      const dome = Math.sqrt(Math.max(0.01, 1 - k * k));
      rx = 0.082 * dome * faceSlim;
      rzF = 0.084 * dome;
      rzB = 0.094 * dome;
    }

    // Anatomical facial sculpting (active on high & mid LODs)
    if (lod !== 'low') {
      // 1. Chin & mandibular jawline
      sculptZ += gaussian(uY, -0.082, 0.016) * gaussian(absTheta, 0, 0.34) * 0.012;
      // Jaw angle tapering under ear
      sculptX += gaussian(uY, -0.056, 0.022) * gaussian(absTheta, 1.05, 0.28) * (isFemale ? 0.002 : 0.006);

      // 2. Sculpted upper & lower lips + mouth crease + philtrum
      const lipMask = gaussian(absTheta, 0, 0.22);
      sculptZ += gaussian(uY, -0.044, 0.0065) * lipMask * 0.01; // Upper lip
      sculptZ -= gaussian(uY, -0.051, 0.004) * lipMask * 0.0055; // Mouth line
      sculptZ += gaussian(uY, -0.058, 0.007) * lipMask * 0.0095; // Lower lip

      // 3. Sculpted continuous nose bridge, tip, and alar nostrils (NO cone prop!)
      const noseCenter = gaussian(absTheta, 0, 0.11);
      const noseTip = gaussian(uY, -0.014, 0.011) * noseCenter * 0.025;
      const noseBridge =
        uY > -0.014 && uY < 0.032
          ? gaussian(absTheta, 0, 0.095) * (1 - (uY - -0.014) / 0.052) * 0.016
          : 0;
      const nostrils =
        gaussian(uY, -0.019, 0.008) *
        (gaussian(theta, 0.145, 0.065) + gaussian(theta, -0.145, 0.065)) *
        0.009;
      sculptZ += noseTip + noseBridge + nostrils;

      // 4. Deepened orbital eye sockets (so real eyeballs sit naturally inset!)
      const socket =
        gaussian(uY, 0.019, 0.013) *
        (gaussian(theta, 0.37, 0.155) + gaussian(theta, -0.37, 0.155)) *
        0.0145;
      sculptZ -= socket;

      // 5. Brow ridge & cheekbone (zygomatic arch)
      const brow =
        gaussian(uY, 0.036, 0.009) * gaussian(absTheta, 0.25, 0.36) * (isFemale ? 0.0055 : 0.0085);
      const cheek =
        gaussian(uY, -0.006, 0.017) *
        (gaussian(theta, 0.62, 0.22) + gaussian(theta, -0.62, 0.22)) *
        0.008;
      sculptZ += brow + cheek;

      // 6. Continuous side auricles (ears) sculpted smoothly on high LOD
      if (lod === 'high') {
        const earProfile =
          gaussian(uY, 0.004, 0.022) *
          (gaussian(theta, 1.56, 0.15) + gaussian(theta, -1.56, 0.15));
        sculptX += earProfile * 0.014;
      }
    }

    const headBlend = THREE.MathUtils.clamp((yWorld - 1.54) / 0.045, 0, 1);
    weights =
      headBlend < 0.99
        ? [
            [BONE_INDEX.NECK, 1 - headBlend],
            [BONE_INDEX.HEAD, headBlend],
          ]
        : [[BONE_INDEX.HEAD, 1]];
  }

  const rz = cosT >= 0 ? rzF : rzB;
  const x = (rx + sculptX) * sinT;
  const z = centerZ - (rz + sculptZ * (0.35 + 0.65 * frontMask)) * cosT;

  // Map UVs so face sits cleanly inside u in [0.22..0.78], v in [0.62..0.96] matching humanTextures.ts
  const u = yWorld >= 1.46 ? 0.5 + (theta / Math.PI) * 0.28 : 0.5 + (theta / (Math.PI * 2));
  const v =
    yWorld >= 1.548
      ? THREE.MathUtils.clamp(0.62 + ((yWorld - 1.548) / 0.24) * 0.34, 0.62, 0.96)
      : THREE.MathUtils.clamp(((yWorld - 0.76) / 0.788) * 0.6, 0.02, 0.61);

  return { x, y: yWorld, z, u, v, w: weights };
}

/**
 * Builds continuous sculpted torso + neck + face + ears SkinnedMesh.
 */
function buildContinuousCoreGeo(gender: HumanGender, lod: ModelLod): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const radSegs = lod === 'high' ? 36 : lod === 'mid' ? 18 : 10;

  const yStations =
    lod === 'high'
      ? [
          0.77, 0.82, 0.88, 0.95, 1.03, 1.12, 1.21, 1.26, 1.31, 1.37, 1.43,
          1.47, 1.515, 1.55,
          1.568, 1.588, 1.597, 1.604, 1.612, 1.622, 1.634, 1.641, 1.648, 1.662, 1.676, 1.69,
          1.706, 1.724, 1.745, 1.768, 1.786,
        ]
      : lod === 'mid'
        ? [
            0.78, 0.88, 1.02, 1.18, 1.32, 1.43, 1.5, 1.55, 1.585, 1.615,
            1.645, 1.675, 1.71, 1.75, 1.785,
          ]
        : [0.79, 0.9, 1.08, 1.28, 1.43, 1.53, 1.59, 1.655, 1.725, 1.78];

  const stations = yStations.map((y) => {
    const rings: Array<{ x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> }> = [];
    for (let r = 0; r < radSegs; r++) {
      // Order theta from -PI .. +PI centered at 0 (-Z front)
      const theta = ((r / radSegs) - 0.5) * Math.PI * 2;
      rings.push(sampleCorePoint(theta, y, gender, lod));
    }
    return { rings };
  });

  b.addLoftedStations(stations, true, true);
  return b.build();
}

/**
 * Builds continuous anatomical arm + sculpted hand + thumb + 4 fingers on `high` LOD.
 * `side = -1` for Left arm (`-X`), `+1` for Right arm (`+X`).
 */
function buildContinuousArmGeo(
  side: -1 | 1,
  gender: HumanGender,
  lod: ModelLod,
): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const armBone = side < 0 ? BONE_INDEX.ARM_L : BONE_INDEX.ARM_R;
  const foreBone = side < 0 ? BONE_INDEX.FOREARM_L : BONE_INDEX.FOREARM_R;
  const handBone = side < 0 ? BONE_INDEX.HAND_L : BONE_INDEX.HAND_R;

  const slim = gender === 'female' ? 0.88 : 1.0;
  const sx = side * (gender === 'female' ? 0.214 : 0.228);

  const rad = lod === 'high' ? 18 : lod === 'mid' ? 10 : 7;
  // Longitudinal stations in world bind Y from shoulder insertion (1.425) down to wrist/palm (0.785)
  const spec: Array<{
    y: number;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    w: Array<[number, number]>;
  }> = [
    // Deep inside deltoid pocket so shoulder rotation never leaves a seam gap
    { y: 1.435, cx: sx - side * 0.036, cz: 0, rx: 0.05, rz: 0.056, w: [[BONE_INDEX.TORSO, 0.45], [armBone, 0.55]] },
    { y: 1.395, cx: sx - side * 0.012, cz: 0, rx: 0.062 * slim, rz: 0.066 * slim, w: [[BONE_INDEX.TORSO, 0.22], [armBone, 0.78]] },
    { y: 1.32, cx: sx, cz: 0, rx: 0.056 * slim, rz: 0.058 * slim, w: [[armBone, 1]] },
    { y: 1.22, cx: sx, cz: 0.002, rx: 0.053 * slim, rz: 0.056 * slim, w: [[armBone, 1]] },
    // Elbow joint smooth 3-station blend
    { y: 1.15, cx: sx, cz: 0.003, rx: 0.045 * slim, rz: 0.047 * slim, w: [[armBone, 0.78], [foreBone, 0.22]] },
    { y: 1.12, cx: sx, cz: 0.004, rx: 0.044 * slim, rz: 0.046 * slim, w: [[armBone, 0.5], [foreBone, 0.5]] },
    { y: 1.09, cx: sx, cz: 0.002, rx: 0.046 * slim, rz: 0.049 * slim, w: [[armBone, 0.22], [foreBone, 0.78]] },
    // Forearm muscle & wrist taper
    { y: 1.01, cx: sx, cz: 0, rx: 0.041 * slim, rz: 0.044 * slim, w: [[foreBone, 1]] },
    { y: 0.91, cx: sx, cz: -0.002, rx: 0.031 * slim, rz: 0.034 * slim, w: [[foreBone, 0.85], [handBone, 0.15]] },
    { y: 0.875, cx: sx, cz: -0.003, rx: 0.029 * slim, rz: 0.028 * slim, w: [[foreBone, 0.45], [handBone, 0.55]] },
    // Sculpted anatomical palm (flattened front-to-back, wider across knuckles)
    { y: 0.848, cx: sx, cz: -0.006, rx: 0.021 * slim, rz: 0.041 * slim, w: [[handBone, 1]] },
    { y: 0.812, cx: sx, cz: -0.01, rx: 0.019 * slim, rz: 0.042 * slim, w: [[handBone, 1]] },
    { y: 0.795, cx: sx, cz: -0.012, rx: 0.015 * slim, rz: 0.036 * slim, w: [[handBone, 1]] },
  ];

  // Filter stations for mid/low LOD while preserving critical joint blends
  const activeSpec =
    lod === 'high'
      ? spec
      : lod === 'mid'
        ? spec.filter((_, i) => i !== 2 && i !== 4 && i !== 6 && i !== 8)
        : [spec[0], spec[1], spec[3], spec[5], spec[7], spec[9], spec[11], spec[12]];

  const stations = activeSpec.map((st, sIdx) => {
    const rings: Array<{ x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> }> = [];
    for (let r = 0; r < rad; r++) {
      const a = (r / rad) * Math.PI * 2;
      rings.push({
        x: st.cx + Math.cos(a) * st.rx,
        y: st.y,
        z: st.cz + Math.sin(a) * st.rz,
        u: r / rad,
        v: 0.1 + (1 - sIdx / Math.max(1, activeSpec.length - 1)) * 0.45,
        w: st.w,
      });
    }
    return { rings };
  });

  b.addLoftedStations(stations, true, lod !== 'high');

  // Add modeled Thumb + 4 Fingers on high LOD (and thumb + grouped finger block on mid LOD)
  if (lod !== 'low') {
    const addDigit = (
      bx: number,
      by: number,
      bz: number,
      dx: number,
      dy: number,
      dz: number,
      radius: number,
      segs: number,
    ) => {
      const digitStations = [0, 0.35, 0.72, 1.0].map((t, k) => {
        const taper = t > 0.85 ? 0.55 : t > 0.5 ? 0.85 : 1.0;
        const rHere = radius * taper * slim;
        // Slight natural relaxed curl inward toward character midline (-side)
        const curlX = -side * t * t * 0.011;
        const cx = bx + dx * t + curlX;
        const cy = by + dy * t;
        const cz = bz + dz * t;
        const rings: Array<{ x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> }> = [];
        for (let r = 0; r < segs; r++) {
          const a = (r / segs) * Math.PI * 2;
          rings.push({
            x: cx + Math.cos(a) * rHere,
            y: cy,
            z: cz + Math.sin(a) * rHere,
            u: r / segs,
            v: 0.12 + k * 0.05,
            w: [[handBone, 1]],
          });
        }
        return { rings };
      });
      b.addLoftedStations(digitStations, true, true);
    };

    // Abducted anatomical thumb on forward (-Z) inner side of palm
    addDigit(sx - side * 0.008, 0.842, -0.036, -side * 0.014, -0.036, -0.028, 0.0095, lod === 'high' ? 8 : 5);

    if (lod === 'high') {
      // Four individual graduated digits extending below knuckle line (y = 0.798 -> ~0.735)
      addDigit(sx, 0.8, -0.032, -side * 0.004, -0.058, -0.008, 0.0082, 8); // Index
      addDigit(sx, 0.798, -0.014, -side * 0.005, -0.064, -0.004, 0.0084, 8); // Middle
      addDigit(sx, 0.798, 0.004, -side * 0.005, -0.059, 0.0, 0.008, 8); // Ring
      addDigit(sx, 0.801, 0.021, -side * 0.004, -0.047, 0.004, 0.007, 8); // Pinky
    } else {
      // Grouped mitten fingers on mid LOD
      addDigit(sx, 0.798, -0.01, -side * 0.005, -0.058, -0.002, 0.018, 6);
    }
  }

  return b.build();
}

/**
 * Builds continuous anatomical leg + knee + calf + ankle + bare sculpted foot.
 */
function buildContinuousLegGeo(
  side: -1 | 1,
  gender: HumanGender,
  lod: ModelLod,
): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const legBone = side < 0 ? BONE_INDEX.LEG_L : BONE_INDEX.LEG_R;
  const shinBone = side < 0 ? BONE_INDEX.SHIN_L : BONE_INDEX.SHIN_R;
  const footBone = side < 0 ? BONE_INDEX.FOOT_L : BONE_INDEX.FOOT_R;

  const slim = gender === 'female' ? 0.94 : 1.0;
  const hx = side * 0.098;
  const rad = lod === 'high' ? 18 : lod === 'mid' ? 10 : 7;

  const spec: Array<{
    y: number;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    w: Array<[number, number]>;
  }> = [
    // Upper thigh overlap tucked cleanly inside pelvis
    { y: 0.875, cx: hx - side * 0.01, cz: 0, rx: 0.088 * slim, rz: 0.092 * slim, w: [[BONE_INDEX.HIPS, 0.48], [legBone, 0.52]] },
    { y: 0.78, cx: hx, cz: 0, rx: 0.085 * slim, rz: 0.089 * slim, w: [[BONE_INDEX.HIPS, 0.14], [legBone, 0.86]] },
    { y: 0.65, cx: hx, cz: -0.003, rx: 0.074 * slim, rz: 0.078 * slim, w: [[legBone, 1]] },
    { y: 0.52, cx: hx, cz: -0.005, rx: 0.064 * slim, rz: 0.068 * slim, w: [[legBone, 1]] },
    // Knee patella & popliteal crease smooth 3-ring blend
    { y: 0.465, cx: hx, cz: -0.006, rx: 0.059 * slim, rz: 0.062 * slim, w: [[legBone, 0.78], [shinBone, 0.22]] },
    { y: 0.44, cx: hx, cz: -0.008, rx: 0.058 * slim, rz: 0.06 * slim, w: [[legBone, 0.5], [shinBone, 0.5]] },
    { y: 0.415, cx: hx, cz: -0.004, rx: 0.059 * slim, rz: 0.061 * slim, w: [[legBone, 0.22], [shinBone, 0.78]] },
    // Gastrocnemius calf curve -> Achilles taper
    { y: 0.31, cx: hx, cz: 0.009, rx: 0.057 * slim, rz: 0.064 * slim, w: [[shinBone, 1]] },
    { y: 0.18, cx: hx, cz: 0.004, rx: 0.044 * slim, rz: 0.048 * slim, w: [[shinBone, 1]] },
    { y: 0.08, cx: hx, cz: 0.0, rx: 0.038 * slim, rz: 0.042 * slim, w: [[shinBone, 0.68], [footBone, 0.32]] },
    // Ankle & modeled bare foot instep -> toe arch
    { y: 0.045, cx: hx, cz: -0.025, rx: 0.041 * slim, rz: 0.068, w: [[shinBone, 0.2], [footBone, 0.8]] },
    { y: 0.014, cx: hx, cz: -0.058, rx: 0.044 * slim, rz: 0.095, w: [[footBone, 1]] },
  ];

  const activeSpec =
    lod === 'high'
      ? spec
      : lod === 'mid'
        ? spec.filter((_, i) => i !== 2 && i !== 4 && i !== 6 && i !== 8)
        : [spec[0], spec[2], spec[5], spec[7], spec[9], spec[11]];

  const stations = activeSpec.map((st, sIdx) => {
    const rings: Array<{ x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> }> = [];
    for (let r = 0; r < rad; r++) {
      const a = (r / rad) * Math.PI * 2;
      rings.push({
        x: st.cx + Math.cos(a) * st.rx,
        y: st.y,
        z: st.cz + Math.sin(a) * st.rz,
        u: r / rad,
        v: 0.04 + (1 - sIdx / Math.max(1, activeSpec.length - 1)) * 0.45,
        w: st.w,
      });
    }
    return { rings };
  });

  b.addLoftedStations(stations, true, true);
  return b.build();
}

/**
 * Builds fitted skinned upper garment (`shirt`, `kurta`, `vest`, `jacket`, `uniform`, `sari` choli, `salwar_kurta`).
 * Bound to exact same skeleton weights with outward normal clearance (`9–18mm`) so clothing never clips skin!
 */
function buildUpperGarmentGeo(
  style: OutfitStyle,
  gender: HumanGender,
  lod: ModelLod,
): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const isFemale = gender === 'female';
  const shoulderW = isFemale ? 0.91 : 1.0;
  const waistW = isFemale ? 0.84 : 1.0;
  const hipW = isFemale ? 1.07 : 1.0;
  const rad = lod === 'high' ? 30 : lod === 'mid' ? 16 : 10;

  // Determine torso skirt bottom Y
  const isLongSkirt = style === 'kurta' || style === 'salwar_kurta';
  const isJacket = style === 'jacket' || style === 'vest';
  const isCholi = style === 'sari';
  const startY = isLongSkirt ? 0.56 : isCholi ? 1.12 : isJacket ? 0.81 : 0.86;
  const endY = 1.46;

  const yList: number[] = [];
  const steps = lod === 'high' ? 16 : lod === 'mid' ? 9 : 6;
  for (let i = 0; i <= steps; i++) {
    yList.push(THREE.MathUtils.lerp(startY, endY, i / steps));
  }

  const stations = yList.map((y, idx) => {
    const rings: Array<{ x: number; y: number; z: number; u: number; v: number; w: Array<[number, number]> }> = [];
    for (let r = 0; r < rad; r++) {
      const theta = ((r / rad) - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const frontMask = Math.max(0, cosT);

      // Base reference contour from core body + tailored garment ease/flare
      let rx = 0.16;
      let rzF = 0.115;
      let rzB = 0.115;
      let w: Array<[number, number]> = [[BONE_INDEX.TORSO, 1]];

      if (y < 0.88) {
        // Kurta flared hem split smoothly across Left/Right thighs so walking/riding flexes cleanly!
        const k = THREE.MathUtils.clamp((0.88 - y) / 0.32, 0, 1);
        const flare = 1 + k * (style === 'salwar_kurta' ? 0.24 : 0.16);
        rx = 0.184 * hipW * flare;
        rzF = 0.128 * hipW * flare;
        rzB = 0.14 * hipW * flare;
        const legWeight = THREE.MathUtils.clamp(k * 0.85, 0, 0.78);
        const sideLeg = sinT < -0.15 ? BONE_INDEX.LEG_L : sinT > 0.15 ? BONE_INDEX.LEG_R : BONE_INDEX.HIPS;
        w =
          sideLeg === BONE_INDEX.HIPS
            ? [[BONE_INDEX.HIPS, 1]]
            : [
                [BONE_INDEX.HIPS, 1 - legWeight],
                [sideLeg, legWeight],
              ];
      } else {
        const core = sampleCorePoint(theta, Math.min(1.46, y), gender, 'mid');
        const ease = isJacket ? 0.016 : style === 'uniform' ? 0.012 : 0.01;
        const radialDist = Math.hypot(core.x, core.z);
        const nx = radialDist > 1e-4 ? core.x / radialDist : sinT;
        const nz = radialDist > 1e-4 ? core.z / radialDist : -cosT;

        // Open front lapel/placket relief
        const lapel = (style === 'jacket' || style === 'vest') && frontMask > 0.85 ? 0.004 : 0;
        const px = core.x + nx * (ease + lapel + .029*gaussian(y,1.4,.04));
        const pz = core.z + nz * (ease + lapel);

        // Collar V-neck drop at front top ring
        const neckDrop = y > 1.4 ? -.008 * frontMask : 0;
        rings.push({
          x: px,
          y: y + neckDrop,
          z: pz,
          u: r / rad,
          v: idx / steps,
          w: core.w,
        });
        continue;
      }

      rings.push({
        x: rx * sinT,
        y,
        z: -0.004 - (cosT >= 0 ? rzF : rzB) * cosT,
        u: r / rad,
        v: idx / steps,
        w,
      });
    }
    return { rings };
  });

  b.addLoftedStations(stations, false, false);

  // Fitted sleeves (all styles except sleeveless 'vest' use shorter or full sleeves)
  const isShortSleeve = style === 'sari' || style === 'vest';
  const isRolledSleeve = style === 'shirt' || style === 'kurta' || style === 'salwar_kurta';
  const sleeveBotY = isShortSleeve ? 1.24 : isRolledSleeve ? 1.07 : 0.895;
  const sleeveRad = lod === 'high' ? 16 : lod === 'mid' ? 8 : 6;

  for (const side of [-1, 1] as const) {
    const armBone = side < 0 ? BONE_INDEX.ARM_L : BONE_INDEX.ARM_R;
    const foreBone = side < 0 ? BONE_INDEX.FOREARM_L : BONE_INDEX.FOREARM_R;
    const sx = side * (isFemale ? 0.214 : 0.228);
    const slim = isFemale ? 0.88 : 1.0;

    const sleeveStationsSpec = [
      { y: 1.425, cx: sx - side * 0.133, r: .074 * slim, w: [[BONE_INDEX.TORSO,1]] as Array<[number,number]> },
      { y: 1.439, cx: sx - side * 0.073, r: 0.079 * slim, w: [[BONE_INDEX.TORSO,.8],[armBone,.2]] as Array<[number,number]> },
      { y: 1.419, cx: sx - side * 0.032, r: 0.068 * slim, w: [[BONE_INDEX.TORSO, 0.45], [armBone, 0.55]] as Array<[number, number]> },
      { y: 1.385, cx: sx - side * 0.008, r: 0.071 * slim, w: [[BONE_INDEX.TORSO, 0.2], [armBone, 0.8]] as Array<[number, number]> },
      { y: 1.26, cx: sx, r: (isShortSleeve ? 0.063 : 0.062) * slim, w: [[armBone, 1]] as Array<[number, number]> },
    ];
    if (!isShortSleeve) {
      sleeveStationsSpec.push({
        y: 1.12,
        cx: sx,
        r: 0.055 * slim,
        w: [[armBone, 0.5], [foreBone, 0.5]],
      });
      if (!isRolledSleeve) {
        sleeveStationsSpec.push({
          y: sleeveBotY,
          cx: sx,
          r: 0.043 * slim,
          w: [[foreBone, 1]],
        });
      } else {
        // Rolled sleeve cuff fold
        sleeveStationsSpec.push({
          y: sleeveBotY + 0.02,
          cx: sx,
          r: 0.056 * slim,
          w: [[foreBone, 0.88], [armBone, 0.12]],
        });
        sleeveStationsSpec.push({
          y: sleeveBotY,
          cx: sx,
          r: 0.051 * slim,
          w: [[foreBone, 0.92], [armBone, 0.08]],
        });
      }
    }

    const sStations = sleeveStationsSpec.map((st, sIdx) => {
      const rings = [];
      for (let r = 0; r < sleeveRad; r++) {
        const a = (r / sleeveRad) * Math.PI * 2;
        rings.push({
          x: st.cx + Math.cos(a) * st.r,
          y: st.y,
          z: Math.sin(a) * st.r,
          u: r / sleeveRad,
          v: 0.2 + (sIdx / sleeveStationsSpec.length) * 0.6,
          w: st.w,
        });
      }
      return { rings };
    });
    b.addLoftedStations(sStations, true, false);
  }

  // Tailored Collar / Nehru Mandarin Band (high & mid LOD)
  if (lod !== 'low') {
    const colRad = lod === 'high' ? 16 : 10;
    const colHeight = style === 'kurta' || style === 'salwar_kurta' ? 0.036 : 0.044;
    const cStations = [0, 1].map((k) => {
      const y = 1.424 + k * (colHeight+.016);
      const radScale = 0.099 - k * 0.023;
      const rings = [];
      for (let r = 0; r < colRad; r++) {
        const theta = ((r / colRad) - 0.5) * Math.PI * 2;
        const frontOpen = style==='kurta' ? 0 : -.012*k*Math.max(0,Math.cos(theta));
        rings.push({
          x: Math.sin(theta) * radScale * (isFemale ? 0.92 : 1),
          y: y + frontOpen,
          z: -0.008 - Math.cos(theta) * (radScale * 0.95),
          u: r / colRad,
          v: 0.85 + k * 0.1,
          w: [[BONE_INDEX.TORSO, 0.5], [BONE_INDEX.NECK, 0.5]] as Array<[number, number]>,
        });
      }
      return { rings };
    });
    b.addLoftedStations(cStations, false, false);
  }

  // Keep unused waistW reference warning away cleanly
  void waistW;
  void shoulderW;

  return b.build();
}

/**
 * Builds fitted lower garments (`trousers`, `salwar` pleated trousers, or continuous `sari` pleated skirt).
 */
function buildLowerGarmentGeo(
  style: OutfitStyle,
  gender: HumanGender,
  lod: ModelLod,
): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const isFemale = gender === 'female';
  const hipW = isFemale ? 1.07 : 1.0;

  if (style === 'sari') {
    // Continuous draped ankle-length Sari Skirt with zari border at bottom UV (`v -> 0.02..0.14`)
    const rad = lod === 'high' ? 32 : lod === 'mid' ? 16 : 10;
    const yLevels =
      lod === 'high'
        ? [0.06, 0.14, 0.24, 0.35, 0.46, 0.58, 0.7, 0.8, 0.89, 0.97]
        : [0.07, 0.28, 0.52, 0.76, 0.95];

    const stations = yLevels.map((y, idx) => {
      const k = idx / (yLevels.length - 1);
      // Slight pleated flare at ankles (`0.21m`), hugging hips at `0.88m`
      const rxBase = THREE.MathUtils.lerp(0.205, 0.178 * hipW, Math.pow(k, 0.65));
      const rzBase = THREE.MathUtils.lerp(0.165, 0.125 * hipW, Math.pow(k, 0.65));
      const rings = [];
      for (let r = 0; r < rad; r++) {
        const theta = ((r / rad) - 0.5) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        // Subtle vertical sari pleat folds near front center
        const pleat =
          lod === 'high' && cosT > 0.5 && y < 0.85
            ? Math.sin(theta * 14) * 0.008 * (1 - k * 0.6)
            : 0;
        let w: Array<[number, number]> = [[BONE_INDEX.HIPS, 1]];
        if (y < 0.86) {
          const shinBlend = THREE.MathUtils.clamp((0.46 - y) / 0.38, 0, 0.85);
          const legBlend = THREE.MathUtils.clamp((0.86 - y) / 0.4, 0, 0.9) * (1 - shinBlend * 0.6);
          const hipBlend = Math.max(0, 1 - legBlend - shinBlend);
          const legIdx = sinT < 0 ? BONE_INDEX.LEG_L : BONE_INDEX.LEG_R;
          const shinIdx = sinT < 0 ? BONE_INDEX.SHIN_L : BONE_INDEX.SHIN_R;
          if (Math.abs(sinT) < 0.25) {
            w = [
              [BONE_INDEX.HIPS, hipBlend],
              [BONE_INDEX.LEG_L, legBlend * 0.5],
              [BONE_INDEX.LEG_R, legBlend * 0.5],
              [BONE_INDEX.SHIN_L, shinBlend * 0.5],
            ];
          } else {
            w = [
              [BONE_INDEX.HIPS, hipBlend],
              [legIdx, legBlend],
              [shinIdx, shinBlend],
            ];
          }
        }
        rings.push({
          x: (rxBase + pleat) * sinT,
          y,
          z: -0.006 - (rzBase + pleat) * cosT,
          u: r / rad,
          v: THREE.MathUtils.lerp(0.03, 0.96, k),
          w,
        });
      }
      return { rings };
    });
    b.addLoftedStations(stations, false, false);
    return b.build();
  }

  // Trousers / Salwar / Pajama: Pelvis waistband yoke + 2 continuous legs
  const legRad = lod === 'high' ? 18 : lod === 'mid' ? 8 : 6;
  const isLooseSalwar = style === 'salwar_kurta' || style === 'kurta';
  const ease = isLooseSalwar ? 0.019 : 0.011;

  // Waistband yoke (0.80 .. 0.96)
  const waistRad = lod === 'high' ? 26 : 12;
  const wStations = [0.8, 0.88, 0.95].map((y, idx) => {
    const rings = [];
    for (let r = 0; r < waistRad; r++) {
      const theta = ((r / waistRad) - 0.5) * Math.PI * 2;
      const core = sampleCorePoint(theta, y, gender, 'low');
      const dist = Math.hypot(core.x, core.z);
      const nx = dist > 1e-4 ? core.x / dist : Math.sin(theta);
      const nz = dist > 1e-4 ? core.z / dist : -Math.cos(theta);
      rings.push({
        x: core.x + nx * (ease * 0.8),
        y,
        z: core.z + nz * (ease * 0.8),
        u: r / waistRad,
        v: 0.72 + idx * 0.1,
        w: [[BONE_INDEX.HIPS, 1]] as Array<[number, number]>,
      });
    }
    return { rings };
  });
  b.addLoftedStations(wStations, false, false);

  for (const side of [-1, 1] as const) {
    const legBone = side < 0 ? BONE_INDEX.LEG_L : BONE_INDEX.LEG_R;
    const shinBone = side < 0 ? BONE_INDEX.SHIN_L : BONE_INDEX.SHIN_R;
    const hx = side * 0.098;
    const slim = isFemale ? 0.94 : 1.0;

    const legSpec = lod === 'high'
      ? [
          { y: 0.88, rx: (0.092 + ease) * slim, rz: (0.096 + ease) * slim, cz: 0, w: [[BONE_INDEX.HIPS, 0.45], [legBone, 0.55]] as Array<[number, number]> },
          { y: 0.76, rx: (0.086 + ease * (isLooseSalwar ? 1.35 : 1)) * slim, rz: (0.09 + ease * (isLooseSalwar ? 1.35 : 1)) * slim, cz: -0.001, w: [[BONE_INDEX.HIPS, 0.12], [legBone, 0.88]] as Array<[number, number]> },
          { y: 0.62, rx: (0.077 + ease * (isLooseSalwar ? 1.4 : 1)) * slim, rz: (0.081 + ease * (isLooseSalwar ? 1.4 : 1)) * slim, cz: -0.003, w: [[legBone, 1]] as Array<[number, number]> },
          { y: 0.50, rx: (0.068 + ease * (isLooseSalwar ? 1.3 : 0.95)) * slim, rz: (0.072 + ease * (isLooseSalwar ? 1.3 : 0.95)) * slim, cz: -0.005, w: [[legBone, 0.82], [shinBone, 0.18]] as Array<[number, number]> },
          { y: 0.44, rx: (0.064 + ease * (isLooseSalwar ? 1.25 : 0.9)) * slim, rz: (0.068 + ease * (isLooseSalwar ? 1.25 : 0.9)) * slim, cz: -0.006, w: [[legBone, 0.5], [shinBone, 0.5]] as Array<[number, number]> },
          { y: 0.34, rx: (0.063 + ease * (isLooseSalwar ? 1.15 : 0.85)) * slim, rz: (0.068 + ease * (isLooseSalwar ? 1.15 : 0.85)) * slim, cz: 0.003, w: [[legBone, 0.15], [shinBone, 0.85]] as Array<[number, number]> },
          { y: 0.22, rx: (0.056 + ease * (isLooseSalwar ? 0.95 : 0.7)) * slim, rz: (0.06 + ease * (isLooseSalwar ? 0.95 : 0.7)) * slim, cz: 0.003, w: [[shinBone, 1]] as Array<[number, number]> },
          { y: 0.085, rx: (0.049 + ease * 0.45) * slim, rz: (0.053 + ease * 0.45) * slim, cz: 0, w: [[shinBone, 0.85], [side < 0 ? BONE_INDEX.FOOT_L : BONE_INDEX.FOOT_R, 0.15]] as Array<[number, number]> },
        ]
      : [
          { y: 0.88, rx: (0.092 + ease) * slim, rz: (0.096 + ease) * slim, cz: 0, w: [[BONE_INDEX.HIPS, 0.45], [legBone, 0.55]] as Array<[number, number]> },
          { y: 0.7, rx: (0.082 + ease * (isLooseSalwar ? 1.4 : 1)) * slim, rz: (0.086 + ease * (isLooseSalwar ? 1.4 : 1)) * slim, cz: -0.002, w: [[legBone, 1]] as Array<[number, number]> },
          { y: 0.44, rx: (0.064 + ease * (isLooseSalwar ? 1.25 : 0.9)) * slim, rz: (0.068 + ease * (isLooseSalwar ? 1.25 : 0.9)) * slim, cz: -0.006, w: [[legBone, 0.5], [shinBone, 0.5]] as Array<[number, number]> },
          { y: 0.25, rx: (0.06 + ease * (isLooseSalwar ? 1.05 : 0.8)) * slim, rz: (0.064 + ease * (isLooseSalwar ? 1.05 : 0.8)) * slim, cz: 0.004, w: [[shinBone, 1]] as Array<[number, number]> },
          { y: 0.085, rx: (0.049 + ease * 0.45) * slim, rz: (0.053 + ease * 0.45) * slim, cz: 0, w: [[shinBone, 0.85], [side < 0 ? BONE_INDEX.FOOT_L : BONE_INDEX.FOOT_R, 0.15]] as Array<[number, number]> },
        ];

    const lStations = legSpec.map((st, idx) => {
      const rings = [];
      for (let r = 0; r < legRad; r++) {
        const a = (r / legRad) * Math.PI * 2;
        rings.push({
          x: hx + Math.cos(a) * st.rx,
          y: st.y,
          z: st.cz + Math.sin(a) * st.rz,
          u: r / legRad,
          v: 0.15 + (idx / (legSpec.length - 1)) * 0.65,
          w: st.w,
        });
      }
      return { rings };
    });
    b.addLoftedStations(lStations, false, false);
  }

  return b.build();
}

/**
 * Builds draped accent cloth geometry for `sari` (diagonal pallu over left shoulder),
 * `salwar_kurta` (dupatta shawl over chest/shoulders), or `gamcha` shoulder scarf,
 * plus Police Uniform belt/epaulettes!
 */
function buildAccentDrapeGeo(
  kind: 'sari_pallu' | 'dupatta' | 'gamcha' | 'uniform_gear' | 'jacket_trim',
  gender: HumanGender,
  lod: ModelLod,
): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const isFemale = gender === 'female';
  const rad = lod === 'high' ? 12 : 8;

  if (kind === 'sari_pallu') {
    // Sweeping ribbon looping from right hip (x = +0.16, y = 0.89) across chest up over left shoulder (x = -0.14, y = 1.43) and down back
    const path = [
      { cx: 0.16, y: 0.88, z: -0.12, rx: 0.04, rz: 0.02, w: [[BONE_INDEX.HIPS, 0.85], [BONE_INDEX.TORSO, 0.15]] as Array<[number, number]> },
      { cx: 0.05, y: 1.07, z: -0.135, rx: 0.085, rz: 0.014, w: [[BONE_INDEX.TORSO, 1]] as Array<[number, number]> },
      { cx: -0.07, y: 1.27, z: -0.14, rx: 0.09, rz: 0.014, w: [[BONE_INDEX.TORSO, 0.85], [BONE_INDEX.ARM_L, 0.15]] as Array<[number, number]> },
      { cx: -0.14, y: 1.435, z: -0.02, rx: 0.075, rz: 0.045, w: [[BONE_INDEX.TORSO, 0.72], [BONE_INDEX.ARM_L, 0.28]] as Array<[number, number]> },
      { cx: -0.12, y: 1.24, z: 0.135, rx: 0.085, rz: 0.016, w: [[BONE_INDEX.TORSO, 0.9], [BONE_INDEX.ARM_L, 0.1]] as Array<[number, number]> },
      { cx: -0.1, y: 0.96, z: 0.142, rx: 0.08, rz: 0.016, w: [[BONE_INDEX.TORSO, 0.6], [BONE_INDEX.HIPS, 0.4]] as Array<[number, number]> },
    ];
    const stations = path.map((p, idx) => {
      const rings = [];
      for (let r = 0; r < rad; r++) {
        const a = (r / rad) * Math.PI * 2;
        rings.push({
          x: p.cx + Math.cos(a) * p.rx,
          y: p.y,
          z: p.z + Math.sin(a) * p.rz,
          u: r / rad,
          v: idx / (path.length - 1),
          w: p.w,
        });
      }
      return { rings };
    });
    b.addLoftedStations(stations, true, true);
    return b.build();
  }

  if (kind === 'dupatta' || kind === 'gamcha') {
    // Soft scarf draped across upper chest/neck with twin front hanging ends
    const offset = isFemale ? 0.012 : 0.0;
    for (const side of [-1, 1] as const) {
      const armB = side < 0 ? BONE_INDEX.ARM_L : BONE_INDEX.ARM_R;
      const sx = side * (kind === 'dupatta' ? 0.125 : 0.115);
      const len = kind === 'dupatta' ? 0.92 : 1.06;
      const path = [
        { cx: sx * 0.72, y: 1.44, z: 0.06, r: 0.032, w: [[BONE_INDEX.TORSO, 0.75], [BONE_INDEX.NECK, 0.25]] as Array<[number, number]> },
        { cx: sx, y: 1.446, z: -0.045, r: 0.042, w: [[BONE_INDEX.TORSO, 0.85], [armB, 0.15]] as Array<[number, number]> },
        { cx: sx * .94, y: 1.385, z: -.115, r: .039, w: [[BONE_INDEX.TORSO,1]] as Array<[number,number]> },
        { cx: sx * 0.92, y: 1.24, z: -0.145 - offset, r: 0.044, w: [[BONE_INDEX.TORSO, 1]] as Array<[number, number]> },
        { cx: sx * 0.84, y: len, z: -0.135 - offset, r: 0.038, w: [[BONE_INDEX.TORSO, 0.75], [BONE_INDEX.HIPS, 0.25]] as Array<[number, number]> },
      ];
      const stations = path.map((p, idx) => {
        const rings = [];
        for (let r = 0; r < rad; r++) {
          const a = (r / rad) * Math.PI * 2;
          rings.push({
            x: p.cx + Math.cos(a) * p.r * 1.35,
            y: p.y,
            z: p.z + Math.sin(a) * p.r * 0.35,
            u: r / rad,
            v: idx / (path.length - 1),
            w: p.w,
          });
        }
        return { rings };
      });
      b.addLoftedStations(stations, true, true);
    }
    return b.build();
  }

  // Uniform belt + shoulder tabs OR jacket lapel/waist belt
  const beltY = kind === 'uniform_gear' ? 0.94 : 0.92;
  const bStations = [beltY - 0.024, beltY + 0.024].map((y, idx) => {
    const rings = [];
    const bRad = lod === 'high' ? 20 : 12;
    for (let r = 0; r < bRad; r++) {
      const theta = ((r / bRad) - 0.5) * Math.PI * 2;
      const core = sampleCorePoint(theta, y, gender, 'low');
      const dist = Math.hypot(core.x, core.z);
      const nx = dist > 1e-4 ? core.x / dist : Math.sin(theta);
      const nz = dist > 1e-4 ? core.z / dist : -Math.cos(theta);
      rings.push({
        x: core.x + nx * 0.022,
        y,
        z: core.z + nz * 0.022,
        u: r / bRad,
        v: idx,
        w: core.w,
      });
    }
    return { rings };
  });
  b.addLoftedStations(bStations, false, false);
  return b.build();
}

/**
 * Builds sculpted anatomical leather shoes/boots or open chappal sandals with straps.
 * Sole bottom sits exactly at `y = 0.000` in standing bind pose!
 */
function buildFootwearGeo(footwear: HumanFootwear, gender: HumanGender, lod: ModelLod): THREE.BufferGeometry {
  const b = new SkinnedMeshBuilder();
  const slim = gender === 'female' ? 0.92 : 1.0;
  const rad = lod === 'high' ? 16 : 8;

  for (const side of [-1, 1] as const) {
    const footBone = side < 0 ? BONE_INDEX.FOOT_L : BONE_INDEX.FOOT_R;
    const shinBone = side < 0 ? BONE_INDEX.SHIN_L : BONE_INDEX.SHIN_R;
    const hx = side * 0.098;

    if (footwear === 'sandals') {
      // Flat sandal sole (`y = 0.0 .. 0.015`) + crossing forefoot strap leaving skin toes visible!
      const soleStations = [0.0, 0.014].map((y, idx) => {
        const rings = [];
        for (let r = 0; r < rad; r++) {
          const a = (r / rad) * Math.PI * 2;
          rings.push({
            x: hx + Math.cos(a) * 0.049 * slim,
            y,
            z: -0.056 + Math.sin(a) * 0.112,
            u: r / rad,
            v: idx,
            w: [[footBone, 1]] as Array<[number, number]>,
          });
        }
        return { rings };
      });
      b.addLoftedStations(soleStations, true, true);

      // Sandal instep leather strap
      const strapStations = [-0.045, -0.085].map((z, idx) => {
        const rings = [];
        for (let r = 0; r < 8; r++) {
          const a = (r / 8) * Math.PI * 2;
          rings.push({
            x: hx + Math.cos(a) * 0.046 * slim,
            y: 0.025 + Math.sin(a) * 0.018,
            z,
            u: r / 8,
            v: idx,
            w: [[footBone, 1]] as Array<[number, number]>,
          });
        }
        return { rings };
      });
      b.addLoftedStations(strapStations, true, true);
    } else {
      // Sculpted closed leather shoe or service boot (`y = 0.0 .. topY`)
      const topY = footwear === 'boots' ? 0.145 : 0.085;
      const shoeStations = [
        { y: 0.0, cz: -0.058, rx: 0.049 * slim, rz: 0.112, w: [[footBone, 1]] as Array<[number, number]> },
        { y: 0.022, cz: -0.058, rx: 0.05 * slim, rz: 0.11, w: [[footBone, 1]] as Array<[number, number]> },
        { y: 0.048, cz: -0.044, rx: 0.045 * slim, rz: 0.088, w: [[footBone, 0.9], [shinBone, 0.1]] as Array<[number, number]> },
        { y: topY, cz: -0.008, rx: 0.045 * slim, rz: 0.052, w: [[footBone, 0.4], [shinBone, 0.6]] as Array<[number, number]> },
      ].map((st, idx) => {
        const rings = [];
        for (let r = 0; r < rad; r++) {
          const a = (r / rad) * Math.PI * 2;
          rings.push({
            x: hx + Math.cos(a) * st.rx,
            y: st.y,
            z: st.cz + Math.sin(a) * st.rz,
            u: r / rad,
            v: idx / 3,
            w: st.w,
          });
        }
        return { rings };
      });
      b.addLoftedStations(shoeStations, true, true);
    }
  }
  return b.build();
}

/**
 * Builds sculpted hair geometry attached in Head bone local space `(0, 0, 0) === head center (0, 1.655, -0.015)`.
 */
function buildHairGeo(style: HumanHairStyle, gender: HumanGender): THREE.BufferGeometry {
  const b = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  const slim = gender === 'female' ? 0.95 : 1.0;
  const latSegs = 16;
  const lonSegs = 24;

  const pushSphereShell = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    phiStart: number,
    phiLen: number,
    sculptFn?: (theta: number, phi: number) => { dr: number; dy: number },
  ) => {
    const base = pos.length / 3;
    for (let i = 0; i <= latSegs; i++) {
      const v = i / latSegs;
      const phi = phiStart + v * phiLen;
      for (let j = 0; j <= lonSegs; j++) {
        const u = j / lonSegs;
        const theta = (u - 0.5) * Math.PI * 2; // 0 is front -Z
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // Recede hairline above forehead/temples on front face so face stays clear!
        const frontMask = Math.max(0, cosT);
        let effPhi = phi;
        if (phi > Math.PI * 0.34 && frontMask > 0.15) {
          const templeCut =
            style === 'receding_senior'
              ? 0.44 * frontMask + gaussian(Math.abs(theta), 0.55, 0.25) * 0.26
              : style === 'parted_neat'
                ? 0.34 * frontMask + gaussian(theta, -0.35, 0.18) * 0.08
                : 0.34 * frontMask;
          effPhi = Math.min(phi, Math.PI * 0.48 - templeCut * ((phi - Math.PI * 0.34) / Math.max(0.01, phiLen - Math.PI * 0.34)));
        }

        const sp = Math.sin(effPhi);
        const cp = Math.cos(effPhi);
        const extra = sculptFn ? sculptFn(theta, effPhi) : { dr: 0, dy: 0 };

        // Back nape coverage drops further down behind ears (`cosT < -0.1`)
        const napeDrop = cosT < 0 ? -cosT * v * (style === 'female_braid' ? 0.05 : 0.032) : 0;

        pos.push(
          cx + (rx + extra.dr) * sp * sinT * slim,
          cy + (ry + extra.dr) * cp + extra.dy - napeDrop,
          cz - (rz + extra.dr) * sp * cosT,
        );
        uvs.push(u * 2, v);
      }
    }

    const row = lonSegs + 1;
    for (let i = 0; i < latSegs; i++) {
      for (let j = 0; j < lonSegs; j++) {
        const a = base + i * row + j;
        const c = a + row;
        idx.push(a, a + 1, c + 1);
        idx.push(a, c + 1, c);
      }
    }
  };

  if(style==='female_bun'||style==='female_braid'){
    // Fit each strand row to the same cranial surface as the skin. A sphere
    // intersects the temples and crown on the narrower head profile.
    const rows=10,cols=36;
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      for(let i=0;i<=cols;i++){
        const theta=(i/cols-.5)*Math.PI*2;
        const front=Math.cos(theta);
        const hairline=1.637+.095*front+.005*Math.sin(3*theta);
        const y=THREE.MathUtils.lerp(1.788,hairline,t);
        const p=sampleCorePoint(theta,y,gender,'high');
        const puff=.013+.002*Math.cos(10*theta+t*2)+(style==='female_braid'?.006:0);
        const f=Math.min(1,t*10);
        pos.push((p.x+Math.sin(theta)*puff)*f,y-1.655+.012*(1-t),(p.z+.015-Math.cos(theta)*puff)*f);
        uvs.push(i/cols*2,t);
        if(j&&i){
          const k=j*(cols+1)+i;
          idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
        }
      }
    }
  } else if (style === 'swept_back') {
    pushSphereShell(0, 0.022, 0.008, 0.104, 0.118, 0.116, 0, Math.PI * 0.62, (t, p) => ({
      dr: Math.max(0, Math.cos(t)) * Math.sin(p) * 0.01 + Math.sin(t * 9) * 0.0025,
      dy: Math.max(0, Math.cos(t)) * 0.008,
    }));
  } else if (style === 'receding_senior') {
    pushSphereShell(0, 0.016, 0.012, 0.098, 0.108, 0.111, 0.18, Math.PI * 0.54);
  } else {
    pushSphereShell(0, 0.02, 0.008, 0.1, 0.113, 0.114, 0, Math.PI * 0.6, (t) => ({
      dr: Math.sin(t * 10) * 0.002,
      dy: 0,
    }));
  }

  // Female bun (juda) or braided choti at occiput/nape
  if (style === 'female_bun') {
    pushSphereShell(0, -0.012, 0.118, 0.048, 0.048, 0.044, 0, Math.PI);
  } else if (style === 'female_braid') {
    pushSphereShell(0, -0.01, 0.106, 0.036, 0.052, 0.032, 0, Math.PI);
    pushSphereShell(0, -0.105, 0.102, 0.024, 0.09, 0.024, 0, Math.PI);
  }

  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  b.setIndex(idx);
  b.computeVertexNormals();
  return b;
}

export interface SharedHumanAssetBank {
  core: Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  armL: Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  armR: Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  legL: Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  legR: Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  upperGarment: Map<string, THREE.BufferGeometry>;
  lowerGarment: Map<string, THREE.BufferGeometry>;
  accentDrape: Map<string, THREE.BufferGeometry>;
  footwear: Map<string, THREE.BufferGeometry>;
  hair: Map<string, THREE.BufferGeometry>;
  // Head-space crisp detail geometries (eyeballs, eyelids, brows, beard, glasses, headgear, props)
  eyeball: THREE.SphereGeometry;
  eyelid: THREE.SphereGeometry;
  eyebrow: THREE.BoxGeometry;
  mustache: THREE.TorusGeometry;
  beard: THREE.SphereGeometry;
  glassesBridge: THREE.BoxGeometry;
  glassesLens: THREE.TorusGeometry;
  capCrown: THREE.CylinderGeometry;
  capBrim: THREE.CylinderGeometry;
  helmetShell: THREE.SphereGeometry;
  helmetVisor: THREE.CylinderGeometry;
  turbanMain: THREE.TorusGeometry;
  turbanTop: THREE.SphereGeometry;
  shadowDisc: THREE.CircleGeometry;
  ironRod: THREE.CylinderGeometry;
  lathi: THREE.CylinderGeometry;
  pistolBody: THREE.BoxGeometry;
  pistolGrip: THREE.BoxGeometry;
  pistolBarrel: THREE.CylinderGeometry;
}

let cachedBank: SharedHumanAssetBank | null = null;

export function getSharedHumanAssetBank(): SharedHumanAssetBank {
  if (cachedBank) return cachedBank;

  const genders: HumanGender[] = ['male', 'female'];
  const lods: ModelLod[] = ['high', 'mid', 'low'];

  const core = {} as Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  const armL = {} as Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  const armR = {} as Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  const legL = {} as Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;
  const legR = {} as Record<HumanGender, Record<ModelLod, THREE.BufferGeometry>>;

  for (const g of genders) {
    core[g] = {} as Record<ModelLod, THREE.BufferGeometry>;
    armL[g] = {} as Record<ModelLod, THREE.BufferGeometry>;
    armR[g] = {} as Record<ModelLod, THREE.BufferGeometry>;
    legL[g] = {} as Record<ModelLod, THREE.BufferGeometry>;
    legR[g] = {} as Record<ModelLod, THREE.BufferGeometry>;
    for (const l of lods) {
      core[g][l] = buildContinuousCoreGeo(g, l);
      armL[g][l] = buildContinuousArmGeo(-1, g, l);
      armR[g][l] = buildContinuousArmGeo(1, g, l);
      legL[g][l] = buildContinuousLegGeo(-1, g, l);
      legR[g][l] = buildContinuousLegGeo(1, g, l);
    }
  }

  const upperGarment = new Map<string, THREE.BufferGeometry>();
  const lowerGarment = new Map<string, THREE.BufferGeometry>();
  const accentDrape = new Map<string, THREE.BufferGeometry>();
  const footwear = new Map<string, THREE.BufferGeometry>();
  const hair = new Map<string, THREE.BufferGeometry>();

  const outfits: OutfitStyle[] = ['kurta', 'shirt', 'vest', 'jacket', 'uniform', 'sari', 'salwar_kurta'];
  for (const g of genders) {
    for (const l of lods) {
      for (const o of outfits) {
        upperGarment.set(`${o}|${g}|${l}`, buildUpperGarmentGeo(o, g, l));
        const lowerKey = o === 'sari' ? `sari|${g}|${l}` : o === 'salwar_kurta' || o === 'kurta' ? `loose|${g}|${l}` : `fitted|${g}|${l}`;
        if (!lowerGarment.has(lowerKey)) {
          lowerGarment.set(lowerKey, buildLowerGarmentGeo(o, g, l));
        }
      }
      for (const fw of ['shoes', 'sandals', 'boots'] as HumanFootwear[]) {
        footwear.set(`${fw}|${g}|${l}`, buildFootwearGeo(fw, g, l));
      }
      for (const dk of ['sari_pallu', 'dupatta', 'gamcha', 'uniform_gear', 'jacket_trim'] as const) {
        accentDrape.set(`${dk}|${g}|${l}`, buildAccentDrapeGeo(dk, g, l));
      }
    }
    for (const hs of ['short_crop', 'swept_back', 'parted_neat', 'receding_senior', 'female_bun', 'female_braid'] as HumanHairStyle[]) {
      hair.set(`${hs}|${g}`, buildHairGeo(hs, g));
    }
  }

  cachedBank = {
    core,
    armL,
    armR,
    legL,
    legR,
    upperGarment,
    lowerGarment,
    accentDrape,
    footwear,
    hair,
    eyeball: new THREE.SphereGeometry(0.0118, 12, 10),
    eyelid: new THREE.SphereGeometry(0.0128, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    eyebrow: new THREE.BoxGeometry(0.034, 0.004, 0.006),
    mustache: new THREE.TorusGeometry(0.022, 0.0055, 6, 10, Math.PI * 0.72),
    beard: new THREE.SphereGeometry(0.088, 12, 10, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.52, Math.PI * 0.46),
    glassesBridge: new THREE.BoxGeometry(0.024, 0.005, 0.006),
    glassesLens: new THREE.TorusGeometry(.022,.0016,5,20),
    capCrown: new THREE.CylinderGeometry(0.095, 0.106, 0.072, 14),
    capBrim: new THREE.CylinderGeometry(0.106, 0.112, 0.012, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    helmetShell: new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    helmetVisor: new THREE.CylinderGeometry(0.126, 0.124, 0.068, 14, 1, true, -Math.PI * 0.4, Math.PI * 0.8),
    turbanMain: new THREE.TorusGeometry(0.096, 0.044, 10, 18),
    turbanTop: new THREE.SphereGeometry(0.092, 12, 10),
    shadowDisc: new THREE.CircleGeometry(0.36, 18),
    ironRod: new THREE.CylinderGeometry(0.014, 0.014, 0.68, 8),
    lathi: new THREE.CylinderGeometry(0.017, 0.021, 0.88, 8),
    pistolBody: new THREE.BoxGeometry(0.038, 0.056, 0.19),
    pistolGrip: new THREE.BoxGeometry(0.032, 0.095, 0.044),
    pistolBarrel: new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8),
  };
  return cachedBank;
}

export function resolveAppearanceTraits(
  outfitStyle: OutfitStyle,
  appearance?: NpcAppearance,
): {
  gender: HumanGender;
  hairStyle: HumanHairStyle;
  footwear: HumanFootwear;
} {
  const inferredGender: HumanGender =
    appearance?.gender ??
    (outfitStyle === 'sari' || outfitStyle === 'salwar_kurta' ? 'female' : 'male');

  let hairStyle: HumanHairStyle = appearance?.hairStyle ?? 'short_crop';
  if (!appearance?.hairStyle) {
    if (inferredGender === 'female') {
      hairStyle = outfitStyle === 'sari' ? 'female_bun' : 'female_braid';
    } else if (appearance?.ageGroup === 'senior') {
      hairStyle = 'receding_senior';
    } else if (outfitStyle === 'jacket' || outfitStyle === 'vest') {
      hairStyle = 'swept_back';
    } else {
      hairStyle = 'parted_neat';
    }
  }

  let footwear: HumanFootwear = appearance?.footwear ?? 'shoes';
  if (!appearance?.footwear) {
    if (outfitStyle === 'uniform') footwear = 'boots';
    else if (outfitStyle === 'sari' || outfitStyle === 'salwar_kurta' || outfitStyle === 'kurta') {
      footwear = 'sandals';
    } else {
      footwear = 'shoes';
    }
  }

  return { gender: inferredGender, hairStyle, footwear };
}

export function getLowerGarmentLookupKey(
  outfitStyle: OutfitStyle,
  gender: HumanGender,
  lod: ModelLod,
): string {
  if (outfitStyle === 'sari') return `sari|${gender}|${lod}`;
  if (outfitStyle === 'salwar_kurta' || outfitStyle === 'kurta') return `loose|${gender}|${lod}`;
  return `fitted|${gender}|${lod}`;
}

export interface GeometryAuditEntry {
  name: string;
  triangles: number;
  vertices: number;
  skinned: boolean;
  nonFiniteCount: number;
  maxWeightError: number;
}

/**
 * Automated integrity & budget audit over all generated human BufferGeometries.
 */
export function auditHumanModelAssets(): {
  geometries: GeometryAuditEntry[];
  fullSampleTris: Record<'male_kurta' | 'female_sari' | 'male_uniform', number>;
  midSampleTris: number;
  lowSampleTris: number;
  allFinite: boolean;
  allWeightsNormalized: boolean;
  totalDistinctVariants: number;
} {
  const bank = getSharedHumanAssetBank();
  const geometries: GeometryAuditEntry[] = [];

  const inspectGeo = (name: string, geo: THREE.BufferGeometry) => {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const skinW = geo.getAttribute('skinWeight');
    const index = geo.getIndex();
    const vertices = pos ? pos.count : 0;
    const triangles = index ? Math.floor(index.count / 3) : Math.floor(vertices / 3);

    let nonFiniteCount = 0;
    if (pos) {
      for (let i = 0; i < pos.array.length; i++) {
        if (!Number.isFinite(pos.array[i])) nonFiniteCount++;
      }
    }
    if (norm) {
      for (let i = 0; i < norm.array.length; i++) {
        if (!Number.isFinite(norm.array[i])) nonFiniteCount++;
      }
    }

    let maxWeightError = 0;
    if (skinW) {
      for (let v = 0; v < skinW.count; v++) {
        const sum = skinW.getX(v) + skinW.getY(v) + skinW.getZ(v) + skinW.getW(v);
        maxWeightError = Math.max(maxWeightError, Math.abs(sum - 1));
      }
    }

    geometries.push({
      name,
      triangles,
      vertices,
      skinned: Boolean(skinW),
      nonFiniteCount,
      maxWeightError,
    });
  };

  for (const g of ['male', 'female'] as HumanGender[]) {
    for (const l of ['high', 'mid', 'low'] as ModelLod[]) {
      inspectGeo(`core_${g}_${l}`, bank.core[g][l]);
      inspectGeo(`armL_${g}_${l}`, bank.armL[g][l]);
      inspectGeo(`armR_${g}_${l}`, bank.armR[g][l]);
      inspectGeo(`legL_${g}_${l}`, bank.legL[g][l]);
      inspectGeo(`legR_${g}_${l}`, bank.legR[g][l]);
    }
  }
  bank.upperGarment.forEach((geo, key) => inspectGeo(`upper_${key}`, geo));
  bank.lowerGarment.forEach((geo, key) => inspectGeo(`lower_${key}`, geo));
  bank.accentDrape.forEach((geo, key) => inspectGeo(`drape_${key}`, geo));
  bank.footwear.forEach((geo, key) => inspectGeo(`shoe_${key}`, geo));
  bank.hair.forEach((geo, key) => inspectGeo(`hair_${key}`, geo));

  const trisOf = (geo: THREE.BufferGeometry | undefined) =>
    geo ? (geo.getIndex() ? Math.floor(geo.getIndex()!.count / 3) : 0) : 0;

  const sampleBodyTris = (g: HumanGender, l: ModelLod) =>
    trisOf(bank.core[g][l]) +
    trisOf(bank.armL[g][l]) +
    trisOf(bank.armR[g][l]) +
    trisOf(bank.legL[g][l]) +
    trisOf(bank.legR[g][l]);

  const headDetailHigh =
    trisOf(bank.eyeball) * 2 +
    trisOf(bank.eyelid) * 2 +
    trisOf(bank.eyebrow) * 2;

  const maleKurtaTris =
    sampleBodyTris('male', 'high') +
    trisOf(bank.upperGarment.get('kurta|male|high')) +
    trisOf(bank.lowerGarment.get('loose|male|high')) +
    trisOf(bank.footwear.get('sandals|male|high')) +
    trisOf(bank.hair.get('parted_neat|male')) +
    headDetailHigh;

  const femaleSariTris =
    sampleBodyTris('female', 'high') +
    trisOf(bank.upperGarment.get('sari|female|high')) +
    trisOf(bank.lowerGarment.get('sari|female|high')) +
    trisOf(bank.accentDrape.get('sari_pallu|female|high')) +
    trisOf(bank.footwear.get('sandals|female|high')) +
    trisOf(bank.hair.get('female_bun|female')) +
    headDetailHigh;

  const maleUniformTris =
    sampleBodyTris('male', 'high') +
    trisOf(bank.upperGarment.get('uniform|male|high')) +
    trisOf(bank.lowerGarment.get('fitted|male|high')) +
    trisOf(bank.accentDrape.get('uniform_gear|male|high')) +
    trisOf(bank.footwear.get('boots|male|high')) +
    trisOf(bank.capCrown) +
    trisOf(bank.capBrim) +
    headDetailHigh;

  const midSampleTris =
    sampleBodyTris('male', 'mid') +
    trisOf(bank.upperGarment.get('shirt|male|mid')) +
    trisOf(bank.lowerGarment.get('fitted|male|mid')) +
    trisOf(bank.footwear.get('shoes|male|mid')) +
    trisOf(bank.hair.get('parted_neat|male'));

  const lowSampleTris =
    sampleBodyTris('male', 'low') +
    trisOf(bank.upperGarment.get('shirt|male|low')) +
    trisOf(bank.lowerGarment.get('fitted|male|low')) +
    trisOf(bank.footwear.get('shoes|male|low'));

  const allFinite = geometries.every((g) => g.nonFiniteCount === 0);
  const allWeightsNormalized = geometries.every((g) => !g.skinned || g.maxWeightError < 1e-4);

  return {
    geometries,
    fullSampleTris: {
      male_kurta: maleKurtaTris,
      female_sari: femaleSariTris,
      male_uniform: maleUniformTris,
    },
    midSampleTris,
    lowSampleTris,
    allFinite,
    allWeightsNormalized,
    totalDistinctVariants:
      bank.upperGarment.size + bank.lowerGarment.size + bank.hair.size + bank.footwear.size,
  };
}
