import { useSyncExternalStore } from 'react';
import type { RendererTierConfig } from '../engine/rendererConfig';

/**
 * Visible build tag for the Final Rendering Quality Pass.
 * Stored purely in code (zero changes to Save System v2 schema).
 */
export const BUILD_ID = 'MZ-ART-20261229-R9';

export type DynamicScaleFloor = 0.75 | 0.85 | 1.0;

export interface RenderEffectSettings {
  /** Planar river reflections & rain-gated wet-road puddle sheen */
  reflectionsEnabled: boolean;
  /** Local atmospheric shafts, streetlamp cones & headlight beams (mesh approx.) */
  volumetricsEnabled: boolean;
  /** Subtle screen-space contact AO approximation (active only on capable high tier) */
  ssaoEnabled: boolean;
  /** Optional edge-masked speed blur during fast vehicle travel (> 14 m/s) */
  motionBlurEnabled: boolean;
  /** Minimum dynamic render scale floor before reducing detail density */
  dynamicScaleFloor: DynamicScaleFloor;
  /** Pooled tire-dust, exhaust puffs & ambient pollen/firefly particles */
  dustParticlesEnabled: boolean;
}

const DEFAULT_SETTINGS: RenderEffectSettings = {
  reflectionsEnabled: false,
  volumetricsEnabled: true,
  ssaoEnabled: false,
  motionBlurEnabled: false,
  dynamicScaleFloor: 0.75,
  dustParticlesEnabled: true,
};

let currentSettings: RenderEffectSettings = { ...DEFAULT_SETTINGS };
let userOverrodeKeys = new Set<keyof RenderEffectSettings>();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((cb) => cb());
}

/**
 * Applies tier-appropriate defaults without clobbering explicit runtime toggles
 * the player changed during this session (unless `force` is true).
 */
export function applyRenderTierDefaults(tierConfig: RendererTierConfig, force = false): void {
  const isHigh = tierConfig.tier === 'high' && !tierConfig.isLowEndGpu && !tierConfig.isSoftwareGl;
  const isBalancedDedicated =
    tierConfig.tier === 'balanced' && !tierConfig.isLowEndGpu && !tierConfig.isSoftwareGl;

  const tierDefaults: RenderEffectSettings = {
    reflectionsEnabled: tierConfig.enableReflector,
    volumetricsEnabled: !tierConfig.isSoftwareGl,
    ssaoEnabled: isHigh,
    motionBlurEnabled: isHigh,
    dynamicScaleFloor: isHigh ? 1.0 : isBalancedDedicated ? 0.85 : 0.75,
    dustParticlesEnabled: !tierConfig.isSoftwareGl,
  };

  if (force) {
    userOverrodeKeys = new Set();
    currentSettings = { ...tierDefaults };
    emit();
    return;
  }

  let changed = false;
  const next: RenderEffectSettings = { ...currentSettings };
  (Object.keys(tierDefaults) as Array<keyof RenderEffectSettings>).forEach((key) => {
    if (!userOverrodeKeys.has(key) && next[key] !== tierDefaults[key]) {
      (next as Record<keyof RenderEffectSettings, boolean | DynamicScaleFloor>)[key] =
        tierDefaults[key];
      changed = true;
    }
  });

  if (changed) {
    currentSettings = next;
    emit();
  }
}

export function updateRenderSettings(patch: Partial<RenderEffectSettings>): void {
  let changed = false;
  const next: RenderEffectSettings = { ...currentSettings };
  (Object.keys(patch) as Array<keyof RenderEffectSettings>).forEach((key) => {
    const val = patch[key];
    if (val !== undefined && next[key] !== val) {
      (next as Record<keyof RenderEffectSettings, boolean | DynamicScaleFloor>)[key] = val;
      userOverrodeKeys.add(key);
      changed = true;
    }
  });
  if (changed) {
    currentSettings = next;
    emit();
  }
}

export function resetRenderSettingsForTier(tierConfig: RendererTierConfig): void {
  applyRenderTierDefaults(tierConfig, true);
}

/**
 * Pure snapshot reader safe for Three.js `useFrame` loops (zero React subscriptions).
 */
export function getRenderSettingsSnapshot(): RenderEffectSettings {
  return currentSettings;
}

export function subscribeRenderSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRenderSettings(): RenderEffectSettings {
  return useSyncExternalStore(
    subscribeRenderSettings,
    getRenderSettingsSnapshot,
    getRenderSettingsSnapshot,
  );
}
