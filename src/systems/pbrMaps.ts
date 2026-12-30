import * as THREE from 'three';

/**
 * Shared live sun/moon direction uniform used by HDRI sky, SSS foliage, and volumetric light shafts.
 */
export const sharedAtmosphereUniforms = {
  uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
  uSunColor: { value: new THREE.Color('#ffe6bc') },
  uTime: { value: 0 },
  uNightFactor: { value: 0 },
  uWindStrength: { value: 1.0 },
  uRainIntensity: { value: 0 },
  uStormIntensity: { value: 0 },
  uFogDensity: { value: 0 },
  uLightningFlash: { value: 0 },
  /** Road/surface dampness driven by weatherSystem.wetness (0 dry matte .. 1 soaked sheen) */
  uWetness: { value: 0 },
};

export interface PbrMapSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

const pbrCache = new Map<string, PbrMapSet>();
const emissiveCache = new Map<string, THREE.CanvasTexture>();
let cachedWaterNormal: THREE.DataTexture | null = null;
let cachedParticleSprite: THREE.CanvasTexture | null = null;

// Tier-aware deferred texture generation scheduler (keeps frame 1 instant on Intel CPUs)
let _pbrAnisotropyCap = 4;
let _deferredPbrSize = 128;
const _deferredQueue: Array<() => void> = [];
let _deferredScheduled = false;
let _deferredCompletedCount = 0;

export function setPbrAnisotropyCap(cap: number): void {
  _pbrAnisotropyCap = Math.max(1, Math.min(8, Math.round(cap)));
}

export function setDeferredPbrSize(size: 64 | 128): void {
  _deferredPbrSize = size;
}

export function getDeferredTextureStats(): { pending: number; completed: number } {
  return { pending: _deferredQueue.length, completed: _deferredCompletedCount };
}

function scheduleDeferredPump(): void {
  if (_deferredScheduled || _deferredQueue.length === 0) return;
  _deferredScheduled = true;
  const runNext = () => {
    _deferredScheduled = false;
    const job = _deferredQueue.shift();
    if (job) {
      try {
        job();
      } finally {
        _deferredCompletedCount += 1;
      }
    }
    if (_deferredQueue.length > 0) {
      scheduleDeferredPump();
    }
  };
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
      runNext,
      { timeout: 120 },
    );
  } else {
    setTimeout(runNext, 16);
  }
}

export function enqueueDeferredTextureTask(task: () => void): void {
  if (typeof window === 'undefined') {
    // Non-browser / Node script context: skip queueing
    return;
  }
  _deferredQueue.push(task);
  scheduleDeferredPump();
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Seamlessly tileable 2D periodic value noise on [0..1] x [0..1].
 */
export function periodicNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);

  const a = hash2D(ix, iy, period, seed);
  const b = hash2D(ix + 1, iy, period, seed);
  const c = hash2D(ix, iy + 1, period, seed);
  const d = hash2D(ix + 1, iy + 1, period, seed);

  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/**
 * Multi-octave seamlessly tileable Fractional Brownian Motion (fBM) noise in [0..1].
 */
export function periodicFbm2D(
  u: number,
  v: number,
  basePeriod = 4,
  octaves = 4,
  seed = 17,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise2D(u, v, period, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / Math.max(0.0001, norm);
}

/**
 * Seamlessly tileable 2D periodic cellular (Worley) noise on [0..1] x [0..1].
 * Returns nearest distance `f1`, second-nearest `f2`, and Voronoi crack/edge mask `edge = f2 - f1`
 * normalized into [0..1] for weathered plaster cracks, mottled asphalt aggregate, and mortar lines.
 */
export function periodicCellular2D(
  u: number,
  v: number,
  cellCount = 6,
  seed = 37,
): { f1: number; f2: number; edge: number } {
  const period = Math.max(1, Math.round(cellCount));
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);

  let f1Sq = 9.0;
  let f2Sq = 9.0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const px = cx + 0.12 + 0.76 * hash2D(cx, cy, period, seed);
      const py = cy + 0.12 + 0.76 * hash2D(cx, cy, period, seed + 97);
      const dx = px - x;
      const dy = py - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < f1Sq) {
        f2Sq = f1Sq;
        f1Sq = dSq;
      } else if (dSq < f2Sq) {
        f2Sq = dSq;
      }
    }
  }

  const f1 = Math.min(1, Math.sqrt(f1Sq) / 1.41421356);
  const f2 = Math.min(1, Math.sqrt(f2Sq) / 1.41421356);
  const edge = Math.min(1, Math.max(0, (f2 - f1) * 1.4));
  return { f1, f2, edge };
}

/**
 * Non-periodic 3D value noise for sculpting organic high-poly tree canopies.
 */
export function valueNoise3D(x: number, y: number, z: number, seed = 91): number {
  const h = (ix: number, iy: number, iz: number) => {
    let n = ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177;
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const c000 = h(ix, iy, iz);
  const c100 = h(ix + 1, iy, iz);
  const c010 = h(ix, iy + 1, iz);
  const c110 = h(ix + 1, iy + 1, iz);
  const c001 = h(ix, iy, iz + 1);
  const c101 = h(ix + 1, iy, iz + 1);
  const c011 = h(ix, iy + 1, iz + 1);
  const c111 = h(ix + 1, iy + 1, iz + 1);

  const x00 = c000 + (c100 - c000) * fx;
  const x10 = c010 + (c110 - c010) * fx;
  const x01 = c001 + (c101 - c001) * fx;
  const x11 = c011 + (c111 - c011) * fx;
  const y0 = x00 + (x10 - x00) * fy;
  const y1 = x01 + (x11 - x01) * fy;
  return y0 + (y1 - y0) * fz;
}

function finalizeDataTexture(
  data: Uint8Array,
  size: number,
  repeatX: number,
  repeatY: number,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = _pbrAnisotropyCap;
  tex.needsUpdate = true;
  return tex;
}

function makeNeutralDataTexture(
  r: number,
  g: number,
  b: number,
  a: number,
  repeatX: number,
  repeatY: number,
): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  return finalizeDataTexture(data, 1, repeatX, repeatY);
}

/**
 * Returns paired Normal/Roughness/AO DataTextures immediately (1x1 neutral placeholders)
 * and upgrades their pixel buffers in-place on an idle slice so startup never freezes.
 */
function buildPbrMapSet(
  key: string,
  requestedSize: number,
  repeatX: number,
  repeatY: number,
  heightFn: (u: number, v: number) => number,
  normalStrength: number,
  roughMin: number,
  roughMax: number,
  aoContrast: number,
): PbrMapSet {
  const fullKey = `${key}_${repeatX}_${repeatY}`;
  if (pbrCache.has(fullKey)) return pbrCache.get(fullKey)!;

  const set: PbrMapSet = {
    normalMap: makeNeutralDataTexture(128, 128, 255, 255, repeatX, repeatY),
    roughnessMap: makeNeutralDataTexture(210, 210, 210, 255, repeatX, repeatY),
    aoMap: makeNeutralDataTexture(240, 240, 240, 255, repeatX, repeatY),
  };
  pbrCache.set(fullKey, set);

  const computeAndUpgrade = () => {
    const size = Math.min(requestedSize, _deferredPbrSize);
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        height[y * size + x] = heightFn(x / size, v);
      }
    }

    const normalData = new Uint8Array(size * size * 4);
    const roughData = new Uint8Array(size * size * 4);
    const aoData = new Uint8Array(size * size * 4);

    const sample = (x: number, y: number) =>
      height[((y + size) % size) * size + ((x + size) % size)];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const h = sample(x, y);

        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);

        // OpenGL +Y tangent-space normal convention for Three.js DataTexture (flipY = false):
        // row (y+1) maps to +V (+Y tangent), so dh/du = dx and dh/dv = dy => N = normalize(-dx, -dy, 1).
        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
        const dz = 1.0;
        const invLen = 1.0 / Math.hypot(dx, dy, dz);

        normalData[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
        normalData[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
        normalData[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
        normalData[idx + 3] = 255;

        const roughVal = THREE.MathUtils.clamp(
          roughMin + (1 - h) * (roughMax - roughMin),
          0,
          1,
        );
        const rByte = Math.round(roughVal * 255);
        roughData[idx] = rByte;
        roughData[idx + 1] = rByte;
        roughData[idx + 2] = rByte;
        roughData[idx + 3] = 255;

        const avgNeighbors = (tl + t + tr + l + r + bl + b + br) * 0.125;
        const cavity = THREE.MathUtils.clamp((h - avgNeighbors) * aoContrast + 0.88, 0.38, 1.0);
        const aoByte = Math.round(cavity * 255);
        aoData[idx] = aoByte;
        aoData[idx + 1] = aoByte;
        aoData[idx + 2] = aoByte;
        aoData[idx + 3] = 255;
      }
    }

    set.normalMap.image = { data: normalData, width: size, height: size };
    set.normalMap.anisotropy = _pbrAnisotropyCap;
    set.normalMap.needsUpdate = true;

    set.roughnessMap.image = { data: roughData, width: size, height: size };
    set.roughnessMap.anisotropy = _pbrAnisotropyCap;
    set.roughnessMap.needsUpdate = true;

    set.aoMap.image = { data: aoData, width: size, height: size };
    set.aoMap.anisotropy = _pbrAnisotropyCap;
    set.aoMap.needsUpdate = true;
  };

  enqueueDeferredTextureTask(computeAndUpgrade);
  return set;
}

export function getAsphaltPbrMaps(repeatX = 6, repeatY = 1): PbrMapSet {
  return buildPbrMapSet(
    'asphalt_pbr_v2',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const fine = periodicFbm2D(u, v, 16, 3, 19);
      const macro = periodicFbm2D(u, v, 4, 3, 71);
      const grit = periodicCellular2D(u, v, 14, 151);
      const cracks = periodicCellular2D(u, v, 5, 293);
      const crackMask = cracks.edge < 0.055 ? (0.055 - cracks.edge) * 8.0 : 0.0;
      // Tire-wear smoother bands near 0.26 and 0.74 V, dusty aggregate in center & shoulder
      const wearA = Math.exp(-Math.pow((v - 0.26) * 9, 2));
      const wearB = Math.exp(-Math.pow((v - 0.74) * 9, 2));
      const h = fine * 0.44 + macro * 0.22 + (1 - grit.f1) * 0.22 + (wearA + wearB) * 0.14 - crackMask * 0.22;
      return THREE.MathUtils.clamp(h, 0, 1);
    },
    1.95,
    0.62,
    0.94,
    3.8,
  );
}

export function getSidewalkPbrMaps(repeatX = 10, repeatY = 1): PbrMapSet {
  return buildPbrMapSet(
    'sidewalk_pbr_v2',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const grain = periodicFbm2D(u, v, 8, 3, 131);
      const cells = periodicCellular2D(u, v, 8, 41);
      const jointU = (u * 4) % 1;
      const groove = jointU < 0.045 || jointU > 0.955 || v < 0.05 || v > 0.95 ? 0.1 : 0.78;
      const microChip = cells.edge < 0.06 ? -0.14 : 0.0;
      return THREE.MathUtils.clamp(groove * 0.66 + grain * 0.24 + (1 - cells.f1) * 0.12 + microChip, 0, 1);
    },
    2.45,
    0.72,
    0.96,
    4.6,
  );
}

export function getGrassPbrMaps(repeatX = 6, repeatY = 6): PbrMapSet {
  return buildPbrMapSet(
    'grass_pbr_v2',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const blades = periodicNoise2D(u, v, 48, 211);
      const clumps = periodicFbm2D(u, v, 6, 3, 53);
      const patches = periodicCellular2D(u, v, 5, 167);
      return THREE.MathUtils.clamp(clumps * 0.45 + blades * 0.35 + (1 - patches.f1) * 0.2, 0, 1);
    },
    2.1,
    0.76,
    0.98,
    3.2,
  );
}

export function getPlasterPbrMaps(repeatX = 2, repeatY = 1): PbrMapSet {
  return buildPbrMapSet(
    'plaster_pbr_v2',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const trowel = periodicFbm2D(u, v, 6, 4, 83);
      const macro = periodicFbm2D(u, v, 2, 2, 313);
      const pores = periodicCellular2D(u, v, 10, 199);
      const grit = periodicNoise2D(u, v, 32, 193);
      const flakeMask = macro < 0.36 ? (0.36 - macro) * 0.8 : 0.0;
      return THREE.MathUtils.clamp(
        trowel * 0.56 + grit * 0.18 + (1 - pores.f1) * 0.18 + macro * 0.14 - flakeMask * 0.35,
        0,
        1,
      );
    },
    1.75,
    0.78,
    0.97,
    3.2,
  );
}

/**
 * Tangent-space brick + recessed mortar PBR maps (matte kiln-fired terracotta brick).
 */
export function getBrickPbrMaps(repeatX = 2, repeatY = 1): PbrMapSet {
  return buildPbrMapSet(
    'brick_pbr_v1',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const rows = 6;
      const cols = 3;
      const ry = v * rows;
      const rIdx = Math.floor(ry);
      const offset = rIdx % 2 === 0 ? 0 : 0.5;
      const cx = (u * cols + offset) % 1;
      const cy = ry % 1;
      const mortar = cx < 0.06 || cx > 0.94 || cy < 0.12 || cy > 0.88;
      if (mortar) {
        return 0.16 + periodicNoise2D(u, v, 24, 307) * 0.12;
      }
      const brickGrain = periodicFbm2D(u, v, 12, 3, 223);
      const pitting = periodicCellular2D(u, v, 12, 419);
      const perBrick = hash2D(Math.floor(u * cols + offset), rIdx, 32, 89) * 0.12;
      return THREE.MathUtils.clamp(0.68 + brickGrain * 0.22 + (1 - pitting.f1) * 0.08 + perBrick, 0, 1);
    },
    2.65,
    0.82,
    0.98,
    4.8,
  );
}

/**
 * Tangent-space corrugated rolled steel shutter PBR maps (ribbed profile + metallic edge wear).
 */
export function getShutterPbrMaps(repeatX = 1, repeatY = 1): PbrMapSet {
  return buildPbrMapSet(
    'shutter_pbr_v1',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const slats = Math.sin(v * 18 * Math.PI * 2) * 0.5 + 0.5;
      const dents = periodicFbm2D(u, v, 4, 2, 137);
      const rustEdge = periodicCellular2D(u, v, 7, 251);
      const bottomDust = v < 0.16 ? (0.16 - v) * 0.9 : 0;
      return THREE.MathUtils.clamp(
        0.18 + Math.pow(slats, 0.72) * 0.62 + (dents - 0.5) * 0.16 + (1 - rustEdge.f1) * 0.06 - bottomDust * 0.15,
        0,
        1,
      );
    },
    2.85,
    0.34,
    0.72,
    4.2,
  );
}

/**
 * Tangent-space rubber tire tread PBR maps (diagonal blocks + matte dusty sidewall).
 */
export function getTirePbrMaps(repeatX = 3, repeatY = 1): PbrMapSet {
  return buildPbrMapSet(
    'tire_pbr_v1',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const grooveA = Math.sin((u * 10 + Math.abs(v - 0.5) * 3.5) * Math.PI * 2);
      const centerChannel = Math.abs(v - 0.5) < 0.06 || Math.abs(Math.abs(v - 0.5) - 0.2) < 0.04;
      const micro = periodicNoise2D(u, v, 32, 349);
      const tread = centerChannel ? 0.18 : grooveA > -0.15 ? 0.84 : 0.28;
      return THREE.MathUtils.clamp(tread * 0.86 + micro * 0.14, 0, 1);
    },
    2.5,
    0.78,
    0.96,
    4.4,
  );
}

/**
 * Tangent-space woven cotton/canvas fabric PBR maps for draped awnings & market cloth.
 */
export function getFabricPbrMaps(repeatX = 2, repeatY = 2): PbrMapSet {
  return buildPbrMapSet(
    'fabric_pbr_v1',
    128,
    repeatX,
    repeatY,
    (u, v) => {
      const warp = Math.sin(u * 32 * Math.PI * 2) * 0.5 + 0.5;
      const weft = Math.sin(v * 32 * Math.PI * 2) * 0.5 + 0.5;
      const fold = periodicFbm2D(u, v, 4, 2, 179);
      const weave = 0.5 + (warp - 0.5) * 0.28 + (weft - 0.5) * 0.28;
      return THREE.MathUtils.clamp(weave * 0.65 + fold * 0.35, 0, 1);
    },
    1.15,
    0.84,
    0.98,
    2.4,
  );
}

/**
 * Seamlessly tiling procedural water wave normal map for planar river reflections & Fresnel ripples.
 */
export function getWaterNormalMap(): THREE.DataTexture {
  if (cachedWaterNormal) return cachedWaterNormal;
  const tex = makeNeutralDataTexture(128, 128, 255, 255, 16, 3);
  cachedWaterNormal = tex;

  enqueueDeferredTextureTask(() => {
    const size = _deferredPbrSize;
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.28;
        const w2 = Math.cos((u * 2 - v * 5) * Math.PI * 2) * 0.22;
        const n = periodicFbm2D(u, v, 8, 3, 409) * 0.5;
        h[y * size + x] = 0.5 + w1 * 0.3 + w2 * 0.3 + n * 0.4;
      }
    }
    const data = new Uint8Array(size * size * 4);
    const sample = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const dx = (sample(x + 1, y) - sample(x - 1, y)) * 3.1;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * 3.1;
        const invLen = 1.0 / Math.hypot(dx, dy, 1.0);
        data[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    tex.image = { data, width: size, height: size };
    tex.anisotropy = _pbrAnisotropyCap;
    tex.needsUpdate = true;
  });

  return cachedWaterNormal;
}

/**
 * Procedural emissive window-grid map giving buildings warm glowing interior lights at dusk & night.
 */
export function getBuildingEmissiveMap(variant = 0): THREE.CanvasTexture {
  const key = `emissive_win_${variant}`;
  if (emissiveCache.has(key)) return emissiveCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  const cols = variant % 2 === 0 ? 4 : 3;
  const rows = variant % 2 === 0 ? 3 : 2;
  const padX = 18;
  const padY = 24;
  const cellW = (256 - padX * 2) / cols;
  const cellH = (210 - padY) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const litRoll = hash2D(c + variant * 7, r + variant * 3, 64, 557);
      if (litRoll < 0.34) continue;
      const wx = padX + c * cellW + cellW * 0.22;
      const wy = padY + r * cellH + cellH * 0.22;
      const ww = cellW * 0.56;
      const wh = cellH * 0.52;

      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (litRoll > 0.78) {
        // Warm golden incandescent room
        grad.addColorStop(0, '#ffe3a8');
        grad.addColorStop(1, '#f29e38');
      } else {
        // Cozy amber lantern / tungsten glow
        grad.addColorStop(0, '#ffc76e');
        grad.addColorStop(1, '#b85c24');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Window mullion bars
      ctx.fillStyle = '#18100a';
      ctx.fillRect(wx + ww * 0.47, wy, ww * 0.06, wh);
      ctx.fillRect(wx, wy + wh * 0.48, ww, wh * 0.06);
    }
  }

  // Ground-floor warm doorway / shopfront strip
  if (variant % 3 !== 2) {
    const sg = ctx.createLinearGradient(0, 214, 0, 248);
    sg.addColorStop(0, '#ffcb74');
    sg.addColorStop(1, '#9e4c1d');
    ctx.fillStyle = sg;
    ctx.fillRect(72, 216, 112, 30);
    ctx.fillStyle = '#18100a';
    ctx.fillRect(126, 216, 4, 30);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  emissiveCache.set(key, tex);
  return tex;
}

/**
 * Ensures UV1/UV2 exists so Three.js aoMap samples accurately on Box/Plane/Custom geometries.
 */
export function ensureAoUv<T extends THREE.BufferGeometry>(geo: T): T {
  if (!geo.attributes.uv1 && geo.attributes.uv) {
    geo.setAttribute('uv1', geo.attributes.uv.clone());
  }
  return geo;
}

/**
 * Soft radial alpha sprite for GPU particle systems (pollen, fireflies, wisps).
 */
export function getParticleSpriteTexture(): THREE.CanvasTexture {
  if (cachedParticleSprite) return cachedParticleSprite;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,248,215,0.78)');
  grad.addColorStop(0.7, 'rgba(255,235,180,0.18)');
  grad.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  cachedParticleSprite = new THREE.CanvasTexture(canvas);
  cachedParticleSprite.colorSpace = THREE.SRGBColorSpace;
  cachedParticleSprite.needsUpdate = true;
  return cachedParticleSprite;
}

/**
 * Injects physically motivated backlit Subsurface Scattering (SSS) translucency wrap
 * into MeshStandardMaterial foliage via onBeforeCompile.
 */
export function applyFoliageSSS(
  mat: THREE.MeshStandardMaterial,
  tintHex = '#9be04a',
  strength = 0.58,
): void {
  const sssColor = new THREE.Color(tintHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sharedAtmosphereUniforms.uSunDir;
    shader.uniforms.uSunColor = sharedAtmosphereUniforms.uSunColor;
    shader.uniforms.uTime = sharedAtmosphereUniforms.uTime;
    shader.uniforms.uNightFactor = sharedAtmosphereUniforms.uNightFactor;
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: strength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vSssWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Gentle wind sway on upper tree foliage vertices
        float swayAmt = clamp((position.y + 1.2) * 0.14, 0.0, 0.25);
        transformed.x += sin(uTime * 1.45 + position.y * 1.3 + position.z * 0.8) * swayAmt * 0.16;
        transformed.z += cos(uTime * 1.15 + position.x * 1.1) * swayAmt * 0.12;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 sssWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sssWp = instanceMatrix * sssWp;
        #endif
        sssWp = modelMatrix * sssWp;
        vSssWorldPos = sssWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform vec3 uSssColor;
        uniform float uSssStrength;
        varying vec3 vSssWorldPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `// Backlit Subsurface Scattering (SSS) wrap translucency
        vec3 sssViewDir = normalize(cameraPosition - vSssWorldPos);
        float sssBack = pow(clamp(dot(sssViewDir, -normalize(uSunDir)), 0.0, 1.0), 2.6);
        float sssWrap = clamp(0.35 + 0.65 * dot(normal, normalize(uSunDir)), 0.0, 1.0);
        float sssPower = (sssBack * 0.85 + sssWrap * 0.18) * uSssStrength * (1.0 - uNightFactor * 0.82);
        gl_FragColor.rgb += uSssColor * uSunColor * sssPower;
        #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `foliage_sss_${tintHex}_${strength}`;
}
