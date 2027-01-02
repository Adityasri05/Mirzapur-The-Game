import * as THREE from 'three';

export interface HumanPbrMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export type GarmentTextileKind =
  | 'cotton'
  | 'denim'
  | 'uniform'
  | 'sari'
  | 'vest_linen'
  | 'jacket_weave';

const skinMapsCache: { value: HumanPbrMaps | null } = { value: null };
const eyeTextureCache: { value: THREE.Texture | null } = { value: null };
const hairMapsCache: { value: HumanPbrMaps | null } = { value: null };
const leatherMapsCache: { value: HumanPbrMaps | null } = { value: null };
const textileMapsCache = new Map<GarmentTextileKind, HumanPbrMaps>();
const humanMatCache = new Map<string, THREE.MeshStandardMaterial>();

function seededHash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function makeFallbackDataTexture(
  r: number,
  g: number,
  b: number,
  colorSpace: THREE.ColorSpace,
): THREE.DataTexture {
  const data = new Uint8Array([
    r, g, b, 255, r, g, b, 255,
    r, g, b, 255, r, g, b, 255,
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasToTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates height-field to tangent-space normal DataTexture (linear space).
 */
function buildNormalFromHeight(
  size: number,
  heights: Float32Array,
  strength: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cached procedural skin UV atlas:
 * - Albedo modulator (SRGB): subtle cheek/nose/ear warmth, natural lip tint, socket & crease occlusion
 * - Normal map (linear): micro-pores + gentle skin grain
 * - Roughness map (linear): balanced natural matte-satin skin (0.64–0.78)
 * UV convention from humanModelBuilder:
 * - Head faces front along u ~ 0.5 (u in [0.35..0.65] front face), v in [0.62..0.98] head height
 * - Hands & feet occupy lower/limb UV zones
 */
export function getHumanSkinMaps(): HumanPbrMaps {
  if (skinMapsCache.value) return skinMapsCache.value;

  const cMap = makeCanvas(256, 256);
  const cRough = makeCanvas(128, 128);
  if (!cMap || !cRough) {
    skinMapsCache.value = {
      map: makeFallbackDataTexture(248, 240, 234, THREE.SRGBColorSpace),
      normalMap: makeFallbackDataTexture(128, 128, 255, THREE.NoColorSpace),
      roughnessMap: makeFallbackDataTexture(182, 182, 182, THREE.NoColorSpace),
    };
    return skinMapsCache.value;
  }

  const ctx = cMap.getContext('2d')!;
  ctx.fillStyle = '#f8f2ee';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic tonal variation across whole skin UV
  for (let i = 0; i < 420; i++) {
    const rx = seededHash(i, 1, 11) * 256;
    const ry = seededHash(i, 2, 11) * 256;
    const rad = 6 + seededHash(i, 3, 11) * 18;
    const warm = seededHash(i, 4, 11) > 0.5;
    ctx.fillStyle = warm ? 'rgba(232,190,170,0.06)' : 'rgba(255,244,236,0.05)';
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face region subtle shading (head UVs mapped to u in [0.22..0.78], v in [0.55..0.98])
  // Note canvas Y=0 is v=1 (crown), Y=256 is v=0 (feet)
  // Soft under-chin / neck AO band (v ~ 0.62 -> y ~ 97)
  const neckGrad = ctx.createLinearGradient(0, 88, 0, 118);
  neckGrad.addColorStop(0, 'rgba(130, 86, 68, 0.22)');
  neckGrad.addColorStop(1, 'rgba(130, 86, 68, 0.0)');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(52, 84, 152, 36);

  // Cheek warmth (subtle blush on zygomatic cheeks, u ~ 0.41 & 0.59, v ~ 0.78 -> y ~ 56)
  for (const cx of [104, 152]) {
    const cg = ctx.createRadialGradient(cx, 56, 2, cx, 56, 18);
    cg.addColorStop(0, 'rgba(218, 124, 102, 0.16)');
    cg.addColorStop(1, 'rgba(218, 124, 102, 0.0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, 56, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eye socket soft occlusion (u ~ 0.43 & 0.57, v ~ 0.82 -> y ~ 46)
  for (const ex of [110, 146]) {
    const eg = ctx.createRadialGradient(ex, 45, 2, ex, 45, 11);
    eg.addColorStop(0, 'rgba(122, 84, 68, 0.24)');
    eg.addColorStop(1, 'rgba(122, 84, 68, 0.0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(ex, 45, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nose bridge highlight & natural lip warmth (u ~ 0.50 -> x ~ 128)
  const noseGrad = ctx.createLinearGradient(128, 38, 128, 60);
  noseGrad.addColorStop(0, 'rgba(255, 245, 236, 0.14)');
  noseGrad.addColorStop(1, 'rgba(230, 160, 138, 0.1)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(123, 38, 10, 22);

  // Lips (u ~ 0.50, v ~ 0.72 -> y ~ 71)
  const lipGrad = ctx.createRadialGradient(128, 70, 2, 128, 70, 12);
  lipGrad.addColorStop(0, 'rgba(176, 102, 92, 0.34)');
  lipGrad.addColorStop(1, 'rgba(176, 102, 92, 0.0)');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.ellipse(128, 70, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mouth follows the head UVs. Keep its corners tapered and the lip seam
  // darker than the lower lip even in direct daylight.
  ctx.fillStyle='rgba(123,48,46,.82)';
  ctx.beginPath();
  ctx.moveTo(121,77);ctx.quadraticCurveTo(126,73,128,75);
  ctx.quadraticCurveTo(130,73,135,77);ctx.quadraticCurveTo(128,82,121,77);
  ctx.fill();
  ctx.strokeStyle='rgba(58,23,22,.86)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(122,77);ctx.quadraticCurveTo(128,78,134,77);ctx.stroke();

  // Skin micro-pore height field -> normal map
  const nSize = 128;
  const heights = new Float32Array(nSize * nSize);
  for (let y = 0; y < nSize; y++) {
    for (let x = 0; x < nSize; x++) {
      const fine = seededHash(x, y, 42) - 0.5;
      const pore = seededHash(x >> 1, y >> 1, 77) - 0.5;
      heights[y * nSize + x] = fine * 0.55 + pore * 0.45;
    }
  }

  // Roughness canvas (0.64 on forehead/nose bridge -> 0.78 on matte cheeks/limbs)
  const rCtx = cRough.getContext('2d')!;
  rCtx.fillStyle = 'rgb(184, 184, 184)'; // ~0.72
  rCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 300; i++) {
    const x = seededHash(i, 5, 99) * 128;
    const y = seededHash(i, 6, 99) * 128;
    const v = 166 + Math.round(seededHash(i, 7, 99) * 30);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    rCtx.fillRect(x, y, 4, 4);
  }

  skinMapsCache.value = {
    map: canvasToTexture(cMap, THREE.SRGBColorSpace),
    normalMap: buildNormalFromHeight(nSize, heights, 0.45),
    roughnessMap: canvasToTexture(cRough, THREE.NoColorSpace),
  };
  return skinMapsCache.value;
}

/**
 * Cached realistic eye iris + limbal ring + sclera albedo texture (SRGBColorSpace).
 * Centered at UV (0.5, 0.5) facing -Z on eye sphere.
 */
export function getHumanEyeTexture(): THREE.Texture {
  if (eyeTextureCache.value) return eyeTextureCache.value;
  const c = makeCanvas(128, 128);
  if (!c) {
    eyeTextureCache.value = makeFallbackDataTexture(236, 232, 224, THREE.SRGBColorSpace);
    return eyeTextureCache.value;
  }
  const ctx = c.getContext('2d')!;
  // Warm natural sclera (not sterile white)
  const sclera = ctx.createRadialGradient(64, 64, 16, 64, 64, 64);
  sclera.addColorStop(0, '#f3efe7');
  sclera.addColorStop(0.75, '#e8dfd4');
  sclera.addColorStop(1, '#cfa999');
  ctx.fillStyle = sclera;
  ctx.fillRect(0, 0, 128, 128);

  // Dark limbal ring around iris
  ctx.fillStyle = '#1b120d';
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.fill();

  // Warm dark-brown iris
  const iris = ctx.createRadialGradient(64, 64, 6, 64, 64, 22);
  iris.addColorStop(0, '#2a180f');
  iris.addColorStop(0.48, '#4f301d');
  iris.addColorStop(0.86, '#331d12');
  iris.addColorStop(1, '#18100b');
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(64, 64, 22, 0, Math.PI * 2);
  ctx.fill();

  // Subtle iris radial fibers
  ctx.strokeStyle = 'rgba(138, 92, 54, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10);
    ctx.lineTo(64 + Math.cos(a) * 20, 64 + Math.sin(a) * 20);
    ctx.stroke();
  }

  // Crisp dark pupil
  ctx.fillStyle = '#080707';
  ctx.beginPath();
  ctx.arc(64, 64, 10.5, 0, Math.PI * 2);
  ctx.fill();

  // Tiny soft corneal glint
  ctx.fillStyle = 'rgba(255, 250, 242, 0.55)';
  ctx.beginPath();
  ctx.arc(59, 59, 2.6, 0, Math.PI * 2);
  ctx.fill();

  eyeTextureCache.value = canvasToTexture(c, THREE.SRGBColorSpace);
  return eyeTextureCache.value;
}

/**
 * Cached hair strand texture maps (anisotropic combed ridges + matte-satin roughness).
 */
export function getHairTextureMaps(): HumanPbrMaps {
  if (hairMapsCache.value) return hairMapsCache.value;
  const cMap = makeCanvas(128, 128);
  const cRough = makeCanvas(128, 128);
  if (!cMap || !cRough) {
    hairMapsCache.value = {
      map: makeFallbackDataTexture(230, 228, 226, THREE.SRGBColorSpace),
      normalMap: makeFallbackDataTexture(128, 128, 255, THREE.NoColorSpace),
      roughnessMap: makeFallbackDataTexture(200, 200, 200, THREE.NoColorSpace),
    };
    return hairMapsCache.value;
  }

  const ctx = cMap.getContext('2d')!;
  ctx.fillStyle = '#ebebeb';
  ctx.fillRect(0, 0, 128, 128);
  const rCtx = cRough.getContext('2d')!;
  rCtx.fillStyle = 'rgb(208, 208, 208)';
  rCtx.fillRect(0, 0, 128, 128);

  const heights = new Float32Array(128 * 128);
  for (let x = 0; x < 128; x++) {
    const strand = Math.sin(x * 0.95) * 0.35 + (seededHash(x, 3, 21) - 0.5) * 0.65;
    const tone = Math.round(220 + strand * 32);
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
    ctx.fillRect(x, 0, 1, 128);

    const rv = Math.round(188 + (0.5 - strand) * 34);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, 0, 1, 128);

    for (let y = 0; y < 128; y++) {
      heights[y * 128 + x] = strand + (seededHash(x, y, 31) - 0.5) * 0.25;
    }
  }

  hairMapsCache.value = {
    map: canvasToTexture(cMap, THREE.SRGBColorSpace, 2, 1),
    normalMap: buildNormalFromHeight(128, heights, 0.95),
    roughnessMap: canvasToTexture(cRough, THREE.NoColorSpace, 2, 1),
  };
  return hairMapsCache.value;
}

/**
 * Cached textile weave maps per garment style (handloom cotton, denim twill, khaki drill, zari-bordered sari).
 */
export function getGarmentTextileMaps(kind: GarmentTextileKind): HumanPbrMaps {
  const existing = textileMapsCache.get(kind);
  if (existing) return existing;

  const cMap = makeCanvas(256, 256);
  const cRough = makeCanvas(128, 128);
  if (!cMap || !cRough) {
    const fb: HumanPbrMaps = {
      map: makeFallbackDataTexture(242, 240, 236, THREE.SRGBColorSpace),
      normalMap: makeFallbackDataTexture(128, 128, 255, THREE.NoColorSpace),
      roughnessMap: makeFallbackDataTexture(215, 215, 215, THREE.NoColorSpace),
    };
    textileMapsCache.set(kind, fb);
    return fb;
  }

  const ctx = cMap.getContext('2d')!;
  ctx.fillStyle = '#f2f0ec';
  ctx.fillRect(0, 0, 256, 256);

  const rCtx = cRough.getContext('2d')!;
  const baseRough = kind === 'sari' ? 168 : kind === 'jacket_weave' ? 174 : 216;
  rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  rCtx.fillRect(0, 0, 128, 128);

  const heights = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      let weave = 0;
      if (kind === 'denim') {
        weave = Math.sin((x + y) * 1.15) * 0.45 + (seededHash(x, y, 5) - 0.5) * 0.3;
      } else if (kind === 'sari') {
        weave = Math.sin(x * 1.4) * 0.16 + Math.sin(y * 1.4) * 0.16;
      } else if (kind === 'uniform' || kind === 'jacket_weave') {
        weave = Math.sin((x * 2 + y) * 0.9) * 0.3 + (seededHash(x, y, 8) - 0.5) * 0.22;
      } else {
        // Cotton / slub linen
        const slub = (seededHash(x >> 2, y, 12) - 0.5) * 0.35;
        weave = Math.sin(x * 1.2) * 0.2 + Math.sin(y * 1.2) * 0.2 + slub;
      }
      heights[y * 128 + x] = weave;
    }
  }

  // Paint subtle weave threads on albedo map
  for (let y = 0; y < 256; y += 2) {
    const shade = 234 + Math.round(seededHash(0, y, 19) * 18);
    ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 4},0.35)`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 2) {
    const shade = 232 + Math.round(seededHash(x, 0, 23) * 18);
    ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 4},0.28)`;
    ctx.fillRect(x, 0, 1, 256);
  }

  // Woven zari decorative lower border for North Indian sari skirts (bottom UV band v < 0.15 -> y > 218)
  if (kind === 'sari') {
    ctx.fillStyle = '#c89b3c';
    ctx.fillRect(0, 224, 256, 26);
    ctx.fillStyle = '#7c241e';
    ctx.fillRect(0, 230, 256, 14);
    ctx.fillStyle = '#e8c468';
    for (let x = 4; x < 256; x += 12) {
      ctx.fillRect(x, 233, 6, 8);
    }
    // Lower roughness along metallic zari border
    rCtx.fillStyle = 'rgb(118,118,118)';
    rCtx.fillRect(0, 112, 128, 14);
  }

  const normalMap = buildNormalFromHeight(128, heights, kind === 'denim' ? 0.85 : 0.55);
  const maps: HumanPbrMaps = {
    map: canvasToTexture(cMap, THREE.SRGBColorSpace, kind === 'sari' ? 1 : 2, kind === 'sari' ? 1 : 2),
    normalMap,
    roughnessMap: canvasToTexture(cRough, THREE.NoColorSpace, kind === 'sari' ? 1 : 2, kind === 'sari' ? 1 : 2),
  };
  textileMapsCache.set(kind, maps);
  return maps;
}

/**
 * Cached footwear pebbled leather PBR maps.
 */
export function getLeatherFootwearMaps(): HumanPbrMaps {
  if (leatherMapsCache.value) return leatherMapsCache.value;
  const cMap = makeCanvas(128, 128);
  const cRough = makeCanvas(128, 128);
  if (!cMap || !cRough) {
    leatherMapsCache.value = {
      map: makeFallbackDataTexture(230, 226, 220, THREE.SRGBColorSpace),
      normalMap: makeFallbackDataTexture(128, 128, 255, THREE.NoColorSpace),
      roughnessMap: makeFallbackDataTexture(175, 175, 175, THREE.NoColorSpace),
    };
    return leatherMapsCache.value;
  }
  const ctx = cMap.getContext('2d')!;
  ctx.fillStyle = '#eae6e0';
  ctx.fillRect(0, 0, 128, 128);
  const rCtx = cRough.getContext('2d')!;
  rCtx.fillStyle = 'rgb(168,168,168)';
  rCtx.fillRect(0, 0, 128, 128);

  const heights = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      heights[y * 128 + x] = (seededHash(x >> 1, y >> 1, 61) - 0.5) * 0.6;
    }
  }

  leatherMapsCache.value = {
    map: canvasToTexture(cMap, THREE.SRGBColorSpace, 2, 2),
    normalMap: buildNormalFromHeight(128, heights, 0.7),
    roughnessMap: canvasToTexture(cRough, THREE.NoColorSpace, 2, 2),
  };
  return leatherMapsCache.value;
}

/**
 * Shared cached PBR Material factory for human parts so 64+ NPCs and drivers share
 * minimal material/shader programs cleanly without per-render allocations.
 */
export function getSharedHumanMaterial(
  key: string,
  factory: () => THREE.MeshStandardMaterial,
): THREE.MeshStandardMaterial {
  let mat = humanMatCache.get(key);
  if (!mat) {
    mat = factory();
    humanMatCache.set(key, mat);
  }
  return mat;
}
