import * as THREE from 'three';
import { getContactShadowTexture } from '../systems/textures';
import { sharedAtmosphereUniforms } from '../systems/pbrMaps';

export interface StandardMatParams {
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  toneMapped?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  side?: THREE.Side;
}

export interface ClearcoatMatParams {
  color: string;
  metalness?: number;
  roughness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  transparent?: boolean;
  opacity?: number;
}

export interface MaterialRegistryStats {
  standardMaterials: number;
  basicMaterials: number;
  physicalMaterials: number;
  texturedMaterials: number;
  sharedGeometries: number;
  foliageProgramKeys: number;
  totalDisposed: number;
}

const standardMatCache = new Map<string, THREE.MeshStandardMaterial>();
const basicMatCache = new Map<string, THREE.MeshBasicMaterial>();
const physicalMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
const texturedMatCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const foliageProgramKeySet = new Set<string>();

let cachedClearcoatAllowed = true;
let totalDisposedCount = 0;

/**
 * Configures whether MeshPhysicalMaterial clearcoat shaders are enabled for the active tier.
 * When false (Intel iGPU / performance tier), clearcoat requests cleanly downgrade to
 * lighter MeshStandardMaterial instances to avoid extra PBR fragment cost.
 */
export function setClearcoatEnabled(enabled: boolean): void {
  cachedClearcoatAllowed = enabled;
}

export function isClearcoatEnabled(): boolean {
  return cachedClearcoatAllowed;
}

function numKey(v: number | undefined, fallback: number): string {
  return (v ?? fallback).toFixed(3);
}

/**
 * Returns a cached MeshStandardMaterial shared across actors, buildings, and props.
 */
export function getSharedStandardMaterial(params: StandardMatParams): THREE.MeshStandardMaterial {
  const key = [
    params.color.toLowerCase(),
    numKey(params.roughness, 1.0),
    numKey(params.metalness, 0.0),
    (params.emissive ?? '#000000').toLowerCase(),
    numKey(params.emissiveIntensity, 0.0),
    params.transparent ? 't' : 'o',
    numKey(params.opacity, 1.0),
    params.depthWrite === false ? 'dw0' : 'dw1',
    params.toneMapped === false ? 'tm0' : 'tm1',
    params.polygonOffset ? `po${params.polygonOffsetFactor ?? 0}` : 'poN',
    params.side ?? THREE.FrontSide,
  ].join('|');

  let mat = standardMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: params.color,
      roughness: params.roughness ?? 1.0,
      metalness: params.metalness ?? 0.0,
      emissive: params.emissive ?? '#000000',
      emissiveIntensity: params.emissiveIntensity ?? 0.0,
      transparent: params.transparent ?? false,
      opacity: params.opacity ?? 1.0,
      depthWrite: params.depthWrite ?? true,
      toneMapped: params.toneMapped ?? true,
      polygonOffset: params.polygonOffset ?? false,
      polygonOffsetFactor: params.polygonOffsetFactor ?? 0,
      side: params.side ?? THREE.FrontSide,
    });
    standardMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Returns a cached MeshBasicMaterial (e.g. door beacon rings, unlit overlays).
 */
export function getSharedBasicMaterial(params: {
  color: string;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
}): THREE.MeshBasicMaterial {
  const key = [
    params.color.toLowerCase(),
    params.transparent ? 't' : 'o',
    numKey(params.opacity, 1.0),
    params.depthWrite === false ? 'dw0' : 'dw1',
    params.side ?? THREE.FrontSide,
  ].join('|');

  let mat = basicMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: params.color,
      transparent: params.transparent ?? false,
      opacity: params.opacity ?? 1.0,
      depthWrite: params.depthWrite ?? true,
      side: params.side ?? THREE.FrontSide,
    });
    basicMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Returns a clearcoat MeshPhysicalMaterial on balanced/high dedicated GPUs,
 * or an equivalent lightweight MeshStandardMaterial when clearcoat is disabled.
 */
export function getClearcoatMaterial(
  params: ClearcoatMatParams,
  allowClearcoat = cachedClearcoatAllowed,
): THREE.Material {
  if (!allowClearcoat) {
    return getSharedStandardMaterial({
      color: params.color,
      metalness: params.metalness ?? 0.38,
      roughness: Math.max(0.14, (params.roughness ?? 0.38) - 0.08),
      transparent: params.transparent,
      opacity: params.opacity,
    });
  }

  const key = [
    params.color.toLowerCase(),
    numKey(params.metalness, 0.38),
    numKey(params.roughness, 0.38),
    numKey(params.clearcoat, 0.58),
    numKey(params.clearcoatRoughness, 0.26),
    params.transparent ? 't' : 'o',
    numKey(params.opacity, 1.0),
  ].join('|');

  let mat = physicalMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshPhysicalMaterial({
      color: params.color,
      metalness: params.metalness ?? 0.38,
      roughness: params.roughness ?? 0.38,
      clearcoat: params.clearcoat ?? 0.58,
      clearcoatRoughness: params.clearcoatRoughness ?? 0.26,
      transparent: params.transparent ?? false,
      opacity: params.opacity ?? 1.0,
    });
    physicalMatCache.set(key, mat);
  }
  return mat;
}

let cachedContactShadowMats = new Map<string, THREE.MeshBasicMaterial>();

/**
 * Shared radial contact-shadow material (single texture, reused across all actors & vehicles).
 */
export function getSharedContactShadowMaterial(opacity = 0.48): THREE.MeshBasicMaterial {
  const key = numKey(opacity, 0.48);
  let mat = cachedContactShadowMats.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
    });
    cachedContactShadowMats.set(key, mat);
  }
  return mat;
}

/**
 * Cached textured PBR material bank keyed by explicit texture/property signature.
 * Never allocates new Vector2 instances inside render paths.
 */
export function getSharedTexturedMaterial(
  key: string,
  factory: () => THREE.MeshStandardMaterial,
): THREE.MeshStandardMaterial {
  let mat = texturedMatCache.get(key);
  if (!mat) {
    mat = factory();
    texturedMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Unified, shared unit geometries to replace hundreds of inline JSX geometry allocations.
 */
export function getSharedUnitGeo(
  kind:
    | 'box'
    | 'plane'
    | 'cyl6'
    | 'cyl8'
    | 'cyl10'
    | 'cyl12'
    | 'cyl16'
    | 'sphere6'
    | 'sphere8'
    | 'sphere10'
    | 'cone8'
    | 'ringBeacon',
): THREE.BufferGeometry {
  let geo = sharedGeoCache.get(kind);
  if (geo) return geo;

  switch (kind) {
    case 'box':
      geo = new THREE.BoxGeometry(1, 1, 1);
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(1, 1);
      break;
    case 'cyl6':
      geo = new THREE.CylinderGeometry(1, 1, 1, 6);
      break;
    case 'cyl8':
      geo = new THREE.CylinderGeometry(1, 1, 1, 8);
      break;
    case 'cyl10':
      geo = new THREE.CylinderGeometry(1, 1, 1, 10);
      break;
    case 'cyl12':
      geo = new THREE.CylinderGeometry(1, 1, 1, 12);
      break;
    case 'cyl16':
      geo = new THREE.CylinderGeometry(1, 1, 1, 16);
      break;
    case 'sphere6':
      geo = new THREE.SphereGeometry(1, 6, 6);
      break;
    case 'sphere8':
      geo = new THREE.SphereGeometry(1, 8, 7);
      break;
    case 'sphere10':
      geo = new THREE.SphereGeometry(1, 10, 8);
      break;
    case 'cone8':
      geo = new THREE.ConeGeometry(1, 1, 8);
      break;
    case 'ringBeacon':
      geo = new THREE.RingGeometry(0.74, 1.04, 24);
      break;
  }
  sharedGeoCache.set(kind, geo);
  return geo;
}

const UNIFIED_FOLIAGE_SSS_KEY = 'mirzapur_foliage_sss_v3';

/**
 * Single compiled GLSL program key for all backlit SSS tree/canopy foliage materials.
 * Per-material tint & strength are injected via uniforms stored on userData instead of
 * baking parameters into customProgramCacheKey, cutting 4+ shader compiles down to 1.
 */
export function applyUnifiedFoliageSSS(
  mat: THREE.MeshStandardMaterial,
  tintHex = '#8eb555',
  strength = 0.52,
): void {
  const sssColor = new THREE.Color(tintHex);
  mat.userData.sssColor = sssColor;
  mat.userData.sssStrength = strength;
  foliageProgramKeySet.add(UNIFIED_FOLIAGE_SSS_KEY);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sharedAtmosphereUniforms.uSunDir;
    shader.uniforms.uSunColor = sharedAtmosphereUniforms.uSunColor;
    shader.uniforms.uTime = sharedAtmosphereUniforms.uTime;
    shader.uniforms.uNightFactor = sharedAtmosphereUniforms.uNightFactor;
    shader.uniforms.uSssColor = { value: mat.userData.sssColor as THREE.Color };
    shader.uniforms.uSssStrength = { value: mat.userData.sssStrength as number };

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
        `vec3 sssViewDir = normalize(cameraPosition - vSssWorldPos);
        float sssBack = pow(clamp(dot(sssViewDir, -normalize(uSunDir)), 0.0, 1.0), 2.6);
        float sssWrap = clamp(0.35 + 0.65 * dot(normal, normalize(uSunDir)), 0.0, 1.0);
        float sssPower = (sssBack * 0.85 + sssWrap * 0.18) * uSssStrength * (1.0 - uNightFactor * 0.82);
        gl_FragColor.rgb += uSssColor * uSunColor * sssPower;
        #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => UNIFIED_FOLIAGE_SSS_KEY;
}

const UNIFIED_CLOTH_SSS_KEY = 'mirzapur_cloth_sss_v1';

/**
 * Lightweight backlit Subsurface Scattering (SSS) shader approximation for thin
 * woven cotton bazaar awnings & clotheslines. Not path tracing — uses view-vs-sun
 * wrap translucency tied to sharedAtmosphereUniforms with a single cached program key.
 */
export function applyUnifiedClothSSS(
  mat: THREE.MeshStandardMaterial,
  tintHex = '#ffdf9e',
  strength = 0.42,
): void {
  mat.userData.clothSssColor = new THREE.Color(tintHex);
  mat.userData.clothSssStrength = strength;
  foliageProgramKeySet.add(UNIFIED_CLOTH_SSS_KEY);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sharedAtmosphereUniforms.uSunDir;
    shader.uniforms.uSunColor = sharedAtmosphereUniforms.uSunColor;
    shader.uniforms.uNightFactor = sharedAtmosphereUniforms.uNightFactor;
    shader.uniforms.uClothSssColor = { value: mat.userData.clothSssColor as THREE.Color };
    shader.uniforms.uClothSssStrength = { value: mat.userData.clothSssStrength as number };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vClothWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 clothWp = modelMatrix * vec4(transformed, 1.0);
        vClothWorldPos = clothWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform vec3 uClothSssColor;
        uniform float uClothSssStrength;
        varying vec3 vClothWorldPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `// Backlit cloth translucency approximation (thin cotton awnings in low sun)
        vec3 clothV = normalize(cameraPosition - vClothWorldPos);
        vec3 clothL = normalize(uSunDir);
        float clothBack = pow(clamp(dot(clothV, -clothL), 0.0, 1.0), 2.1);
        float clothWrap = clamp(0.4 + 0.6 * abs(dot(normal, clothL)), 0.0, 1.0);
        float clothTrans = (clothBack * 0.72 + clothWrap * 0.28) * uClothSssStrength * (1.0 - uNightFactor * 0.88);
        gl_FragColor.rgb += uClothSssColor * uSunColor * gl_FragColor.rgb * clothTrans * 1.15;
        #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => UNIFIED_CLOTH_SSS_KEY;
}

const UNIFIED_SKIN_SSS_KEY = 'mirzapur_skin_sss_v1';

/**
 * Subtle warm skin subsurface wrap approximation for sunlit North Indian characters.
 * Uses a single cached GLSL program key and shared atmosphere uniforms (zero allocations).
 */
export function applyUnifiedSkinSSS(
  mat: THREE.MeshStandardMaterial,
  strength = 0.22,
): void {
  mat.userData.skinSssStrength = strength;
  foliageProgramKeySet.add(UNIFIED_SKIN_SSS_KEY);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sharedAtmosphereUniforms.uSunDir;
    shader.uniforms.uSunColor = sharedAtmosphereUniforms.uSunColor;
    shader.uniforms.uNightFactor = sharedAtmosphereUniforms.uNightFactor;
    shader.uniforms.uSkinSssStrength = { value: mat.userData.skinSssStrength as number };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSkinWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 skinWp = modelMatrix * vec4(transformed, 1.0);
        vSkinWorldPos = skinWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform float uSkinSssStrength;
        varying vec3 vSkinWorldPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `// Subtle warm skin wrap / rim approximation in sunlight (non-path-traced)
        vec3 skinV = normalize(cameraPosition - vSkinWorldPos);
        vec3 skinL = normalize(uSunDir);
        float skinRim = pow(1.0 - clamp(dot(normal, skinV), 0.0, 1.0), 2.4);
        float skinWrap = clamp(1.0 - abs(dot(normal, skinL)), 0.0, 1.0) * clamp(dot(normal, skinL) + 0.55, 0.0, 1.0);
        float skinAmt = (skinWrap * 0.65 + skinRim * 0.35) * uSkinSssStrength * (1.0 - uNightFactor * 0.85);
        gl_FragColor.rgb += vec3(0.95, 0.42, 0.24) * uSunColor * skinAmt;
        #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => UNIFIED_SKIN_SSS_KEY;
}

const ROAD_WETNESS_SHADER_KEY = 'mirzapur_road_wetness_v2';

/**
 * Links paved road materials to weatherSystem wetness (`sharedAtmosphereUniforms.uWetness`).
 * Dry roads remain completely matte; rain progressively darkens asphalt and lowers roughness
 * with soft patch variation for plausible damp specular sheen (never mirrors dry roads).
 */
export function applyRoadWetnessShader(mat: THREE.MeshStandardMaterial): void {
  foliageProgramKeySet.add(ROAD_WETNESS_SHADER_KEY);
  mat.userData.batchWetRoad = true;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = sharedAtmosphereUniforms.uWetness;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vWetWorldXZ;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wetWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wetWp = instanceMatrix * wetWp;
        #endif
        vWetWorldXZ = (modelMatrix * wetWp).xz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        varying vec2 vWetWorldXZ;
        float wetPatchHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float wetPatchNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wetPatchHash(i), wetPatchHash(i + vec2(1.0, 0.0)), f.x),
            mix(wetPatchHash(i + vec2(0.0, 1.0)), wetPatchHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wetPuddlePatch = 0.0;
        if (uWetness > 0.0) wetPuddlePatch = smoothstep(0.28, 0.72, wetPatchNoise(vWetWorldXZ * 0.14) * 0.65 + wetPatchNoise(vWetWorldXZ * 0.37) * 0.35);
        float localWet = uWetness * (0.48 + 0.52 * wetPuddlePatch);
        diffuseColor.rgb *= mix(1.0, 0.62, localWet);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetRoughPatch = wetPuddlePatch;
        float localWetR = uWetness * (0.45 + 0.55 * wetRoughPatch);
        roughnessFactor = mix(roughnessFactor, 0.22, localWetR);`,
      );
  };
  mat.customProgramCacheKey = () => ROAD_WETNESS_SHADER_KEY;
}

/**
 * Exact JS cache counts for runtime inspection (no speculative VRAM estimates).
 */
export function getMaterialRegistryStats(): MaterialRegistryStats {
  return {
    standardMaterials: standardMatCache.size,
    basicMaterials: basicMatCache.size + cachedContactShadowMats.size,
    physicalMaterials: physicalMatCache.size,
    texturedMaterials: texturedMatCache.size,
    sharedGeometries: sharedGeoCache.size,
    foliageProgramKeys: foliageProgramKeySet.size,
    totalDisposed: totalDisposedCount,
  };
}

/**
 * Marks cached materials as needing shader/texture re-upload after WebGL context restoration.
 */
export function markRegistryMaterialsNeedsUpdate(): void {
  standardMatCache.forEach((m) => { m.needsUpdate = true; });
  basicMatCache.forEach((m) => { m.needsUpdate = true; });
  physicalMatCache.forEach((m) => { m.needsUpdate = true; });
  texturedMatCache.forEach((m) => { m.needsUpdate = true; });
  cachedContactShadowMats.forEach((m) => { m.needsUpdate = true; });
}

/**
 * Disposes all registry-owned materials and shared geometries (call on full teardown only).
 */
export function disposeMaterialRegistry(): void {
  standardMatCache.forEach((m) => { m.dispose(); totalDisposedCount++; });
  basicMatCache.forEach((m) => { m.dispose(); totalDisposedCount++; });
  physicalMatCache.forEach((m) => { m.dispose(); totalDisposedCount++; });
  texturedMatCache.forEach((m) => { m.dispose(); totalDisposedCount++; });
  cachedContactShadowMats.forEach((m) => { m.dispose(); totalDisposedCount++; });
  sharedGeoCache.forEach((g) => { g.dispose(); totalDisposedCount++; });

  standardMatCache.clear();
  basicMatCache.clear();
  physicalMatCache.clear();
  texturedMatCache.clear();
  cachedContactShadowMats.clear();
  sharedGeoCache.clear();
  foliageProgramKeySet.clear();
}
