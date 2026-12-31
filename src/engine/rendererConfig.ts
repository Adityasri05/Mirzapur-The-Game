import * as THREE from 'three';
import type { GraphicsQuality, TimeOfDay } from '../types/game';

// Three normally unrolls the full lighting calculation for each point light.
// For non-shadowing lamps use a uniform loop so inactive lights cost no BRDF
// evaluation and switching them on does not require compiling more programs.
// Leave the native path intact for point shadows and unknown Three versions.
const lighting=THREE.ShaderChunk.lights_fragment_begin;
const start=lighting.indexOf('for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ )');
const pre=lighting.lastIndexOf('#pragma unroll_loop_start',start);
const post=lighting.indexOf('#pragma unroll_loop_end',start);
if(start>0&&pre>=0&&post>start&&!lighting.includes('MIRZAPUR_LAMPS')){
  const end=post+'#pragma unroll_loop_end'.length;
  const loop=lighting.slice(start,post);
  const direct=loop.match(/RE_Direct\([^;]+;/)?.[0];
  if(direct&&loop.includes('pointLight = pointLights[ i ];')){
    THREE.ShaderChunk.lights_fragment_begin=lighting.slice(0,pre)+`
      // MIRZAPUR_LAMPS
      #if NUM_POINT_LIGHT_SHADOWS == 0
        // Fast path for daylight with no active lamps.
        bool anyPointLight=false;
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
          anyPointLight=anyPointLight||any(notEqual(pointLights[ i ].color,vec3(0.0)));
        }
        #pragma unroll_loop_end
        if(anyPointLight)for(int lamp=0;lamp<NUM_POINT_LIGHTS;++lamp){
          pointLight=pointLights[lamp];
          if(all(equal(pointLight.color,vec3(0.0))))continue;
          getPointLightInfo(pointLight,geometryPosition,directLight);
          if(directLight.visible){ ${direct} }
        }
      #else
        ${lighting.slice(pre,end)}
      #endif
    `+lighting.slice(end);
  }
}

/**
 * Engine-internal graphics tiers. Mapped cleanly from the existing Save v2
 * GraphicsQuality setting ('auto' | 'performance' | 'high') so Save v2 stays untouched.
 */
export type GraphicsTier = 'performance' | 'balanced' | 'high';
export type ShadowQualityTier = 'off' | 'low' | 'medium' | 'high';

export interface RendererTierConfig {
  tier: GraphicsTier;
  requestedQuality: GraphicsQuality;
  isSoftwareGl: boolean;
  isLowEndGpu: boolean;
  antialias: boolean;
  powerPreference: WebGLPowerPreference;
  shadowsEnabled: boolean;
  shadowTier: ShadowQualityTier;
  shadowMapSize: number;
  shadowSpan: number;
  shadowRadius: number;
  shadowMoveThresholdM: number;
  shadowMaxIntervalSec: number;
  dpr: number | [number, number];
  adaptiveDprMin: number;
  adaptiveDprMax: number;
  enablePostFx: boolean;
  enableReflector: boolean;
  clearcoatEnabled: boolean;
  maxPooledLampLights: number;
  textureAnisotropyCap: number;
  toneMapping: THREE.ToneMapping;
  toneMappingExposureBase: number;
}

/**
 * Single source of truth for sky, fog, sun/moon, and terrain tint colors.
 * Prevents divergence between GameScene fallback background, LightingRig, and TownWorld.
 */
export const ATMOSPHERE_PALETTE = {
  interiorBg: '#14110f',
  fogDay: '#dfd4c5',
  fogRise: '#d69c6d',
  fogGold: '#d89b6b',
  fogDusk: '#756684',
  fogNight: '#0c1424',
  fogRain: '#56687a',
  fogMonsoon: '#293645',
  fogDense: '#b5bec4',
  fogLightning: '#d8ecff',
  sunDay: '#ffdaa4',
  sunLow: '#ff9648',
  moon: '#9cbcf0',
  ambientDay: '#dde8f5',
  ambientNight: '#8ea8d8',
  hemiSky: '#7fb2e6',
  hemiGround: '#695b48',
  groundTint: '#a19b8e',
  rimDay: '#bcd8f7',
  rimNight: '#ffb870',
} as const;

export const SHARED_NORMAL_SCALES = {
  s032: new THREE.Vector2(0.32, 0.32),
  s045: new THREE.Vector2(0.45, 0.45),
  s055: new THREE.Vector2(0.55, 0.55),
  s060: new THREE.Vector2(0.6, 0.6),
  s070: new THREE.Vector2(0.7, 0.7),
  s075: new THREE.Vector2(0.75, 0.75),
  s090: new THREE.Vector2(0.9, 0.9),
} as const;

/**
 * Resolves the active engine rendering tier from Save v2 preset + detected GPU class.
 * Prioritizes stable frame pacing on Intel integrated GPUs (16 GB RAM, 720p @ 30 FPS target).
 */
export function resolveRendererTierConfig(
  requestedQuality: GraphicsQuality,
  isSoftwareGl: boolean,
  isLowEndGpu: boolean,
): RendererTierConfig {
  if (isSoftwareGl) {
    return {
      tier: 'performance',
      requestedQuality,
      isSoftwareGl: true,
      isLowEndGpu: true,
      antialias: false,
      powerPreference: 'default',
      shadowsEnabled: false,
      shadowTier: 'off',
      shadowMapSize: 512,
      shadowSpan: 34,
      shadowRadius: 1.5,
      shadowMoveThresholdM: 0.75,
      shadowMaxIntervalSec: 0.25,
      dpr: 1,
      adaptiveDprMin: 1,
      adaptiveDprMax: 1,
      enablePostFx: false,
      enableReflector: false,
      clearcoatEnabled: false,
      maxPooledLampLights: 2,
      textureAnisotropyCap: 1,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposureBase: 1.05,
    };
  }

  if (requestedQuality === 'performance') {
    return {
      tier: 'performance',
      requestedQuality,
      isSoftwareGl: false,
      isLowEndGpu,
      antialias: false,
      powerPreference: isLowEndGpu ? 'default' : 'high-performance',
      shadowsEnabled: true,
      shadowTier: 'low',
      shadowMapSize: 512,
      shadowSpan: 34,
      shadowRadius: 2,
      shadowMoveThresholdM: 0.5,
      shadowMaxIntervalSec: 0.16,
      dpr: 1,
      adaptiveDprMin: 0.75,
      adaptiveDprMax: 1,
      enablePostFx: false,
      enableReflector: false,
      clearcoatEnabled: false,
      maxPooledLampLights: 2,
      textureAnisotropyCap: 2,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposureBase: 1.05,
    };
  }

  if (requestedQuality === 'high' && !isLowEndGpu) {
    return {
      tier: 'high',
      requestedQuality,
      isSoftwareGl: false,
      isLowEndGpu: false,
      antialias: true,
      powerPreference: 'high-performance',
      shadowsEnabled: true,
      shadowTier: 'high',
      shadowMapSize: 2048,
      shadowSpan: 56,
      shadowRadius: 3.5,
      shadowMoveThresholdM: 0.2,
      shadowMaxIntervalSec: 0.08,
      dpr: [1, 2],
      adaptiveDprMin: 1,
      adaptiveDprMax: 2,
      enablePostFx: true,
      enableReflector: true,
      clearcoatEnabled: true,
      maxPooledLampLights: 4,
      textureAnisotropyCap: 8,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposureBase: 1.05,
    };
  }

  // Balanced tier:
  // - On Intel iGPU / low-end GPU: 'auto' and 'high' cap heavy post-FX/reflector/clearcoat
  //   to maintain stable frame time while retaining soft 1024px PCFSoftShadowMap shadows.
  // - On capable dedicated GPU: 'auto' enables balanced post-FX, reflector, and clearcoat.
  return {
    tier: 'balanced',
    requestedQuality,
    isSoftwareGl: false,
    isLowEndGpu,
    antialias: !isLowEndGpu,
    powerPreference: isLowEndGpu ? 'default' : 'high-performance',
    shadowsEnabled: true,
    shadowTier: 'medium',
    shadowMapSize: 1024,
    shadowSpan: isLowEndGpu ? 40 : 42,
    shadowRadius: 2.5,
    shadowMoveThresholdM: isLowEndGpu ? 0.38 : 0.28,
    shadowMaxIntervalSec: isLowEndGpu ? 0.14 : 0.1,
    dpr: isLowEndGpu ? [1, 1.25] : [1, 1.5],
    adaptiveDprMin: 0.85,
    adaptiveDprMax: isLowEndGpu ? 1.25 : 1.5,
    enablePostFx: !isLowEndGpu,
    enableReflector: !isLowEndGpu,
    clearcoatEnabled: !isLowEndGpu,
    maxPooledLampLights: isLowEndGpu ? 2 : 4,
    textureAnisotropyCap: isLowEndGpu ? 4 : 6,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposureBase: 1.05,
  };
}

/**
 * Applies centralized color-space, tone-mapping, and shadow settings to WebGLRenderer.
 * Safe to call on initial creation, tier changes, and WebGL context restoration.
 */
export function applyRendererConfig(
  gl: THREE.WebGLRenderer,
  config: RendererTierConfig,
  shadowAutoUpdate = false,
): void {
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = config.toneMapping;
  gl.toneMappingExposure = config.toneMappingExposureBase;
  gl.shadowMap.enabled = config.shadowsEnabled;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.shadowMap.autoUpdate = shadowAutoUpdate;
  gl.shadowMap.needsUpdate = config.shadowsEnabled;
}

export function getFallbackBackgroundHex(
  timeOfDay: TimeOfDay,
  activeInteriorId: string | null,
): string {
  if (activeInteriorId) return ATMOSPHERE_PALETTE.interiorBg;
  if (timeOfDay === 'night') return ATMOSPHERE_PALETTE.fogNight;
  if (timeOfDay === 'dusk') return ATMOSPHERE_PALETTE.fogDusk;
  return ATMOSPHERE_PALETTE.fogDay;
}

export function getToneMappingExposure(
  isNight: boolean,
  isTwilight: boolean,
  lightningFlash: number,
): number {
  const base = isNight ? 1.04 : isTwilight ? 1.05 : 1.06;
  return base + lightningFlash * 0.28;
}

export function getSafeTextureAnisotropy(
  gl: THREE.WebGLRenderer | null | undefined,
  cap = 4,
): number {
  if (!gl) return Math.min(4, cap);
  try {
    return Math.min(cap, Math.max(1, gl.capabilities.getMaxAnisotropy()));
  } catch {
    return Math.min(4, cap);
  }
}
