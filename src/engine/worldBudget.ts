import * as THREE from 'three';
import type { RendererTierConfig } from './rendererConfig';

export interface DisposableResource {
  dispose: () => void;
}

/**
 * Coordinates conservative adaptive DPR, dirty-triggered shadow-map updates,
 * and bounded per-frame resource disposal to prioritize stable frame times
 * on Intel integrated GPUs. Uses only real renderer telemetry (no fake VRAM guesses).
 */
class WorldBudgetController {
  private currentDpr = 1;
  private slowWindows = 0;
  private fastWindows = 0;
  private lastDprChangeMs = 0;

  private lastShadowX = Number.NaN;
  private lastShadowZ = Number.NaN;
  private lastSunX = Number.NaN;
  private lastSunY = Number.NaN;
  private lastSunZ = Number.NaN;
  private lastShadowUpdateSec = -1;
  private shadowElapsedSec = 0;
  private shadowDirty = true;

  private disposalQueue: DisposableResource[] = [];
  private disposedCount = 0;

  resetForConfig(config: RendererTierConfig, initialDpr: number): void {
    this.currentDpr = THREE.MathUtils.clamp(
      initialDpr,
      config.adaptiveDprMin,
      config.adaptiveDprMax,
    );
    this.slowWindows = 0;
    this.fastWindows = 0;
    this.shadowDirty = true;
    this.lastShadowUpdateSec = -1;
  }

  getCurrentDpr(): number {
    return this.currentDpr;
  }

  markShadowDirty(): void {
    this.shadowDirty = true;
  }

  /**
   * Evaluates a 500ms frame-time sample and conservatively adjusts pixel ratio
   * with wide hysteresis & cooldowns so resolution never oscillates mid-play.
   * Returns the new DPR if changed, otherwise null.
   */
  sampleAdaptiveDpr(
    avgFrameMs: number,
    nowMs: number,
    config: RendererTierConfig,
  ): number | null {
    if (config.isSoftwareGl || config.adaptiveDprMax <= config.adaptiveDprMin + 0.01) {
      return null;
    }

    // Ignore paused/backgrounded spikes over 250ms
    if (avgFrameMs <= 0 || avgFrameMs > 250) return null;

    if (avgFrameMs > 38) {
      this.slowWindows += 1;
      this.fastWindows = 0;
    } else if (avgFrameMs < 21) {
      this.fastWindows += 1;
      this.slowWindows = 0;
    } else {
      this.slowWindows = 0;
      this.fastWindows = 0;
    }

    // Scale down after ~2.0s of sustained >38ms frames (below ~26 FPS), cooldown 4s
    if (
      this.slowWindows >= 4 &&
      this.currentDpr > config.adaptiveDprMin + 0.01 &&
      nowMs - this.lastDprChangeMs > 4000
    ) {
      const next = Math.max(config.adaptiveDprMin, Number((this.currentDpr - 0.125).toFixed(3)));
      if (Math.abs(next - this.currentDpr) > 0.01) {
        this.currentDpr = next;
        this.slowWindows = 0;
        this.lastDprChangeMs = nowMs;
        return next;
      }
    }

    // Scale back up conservatively after ~5.0s of sustained <21ms frames (>47 FPS), cooldown 8s
    if (
      this.fastWindows >= 10 &&
      this.currentDpr < config.adaptiveDprMax - 0.01 &&
      nowMs - this.lastDprChangeMs > 8000
    ) {
      const next = Math.min(config.adaptiveDprMax, Number((this.currentDpr + 0.125).toFixed(3)));
      if (Math.abs(next - this.currentDpr) > 0.01) {
        this.currentDpr = next;
        this.fastWindows = 0;
        this.lastDprChangeMs = nowMs;
        return next;
      }
    }

    return null;
  }

  /**
   * Decides whether the directional PCFSoftShadowMap should re-render this frame.
   * Balances crisp dynamic shadows (player/NPC/vehicle movement) against GPU cost.
   */
  shouldUpdateShadowMap(
    dt: number,
    px: number,
    pz: number,
    sunX: number,
    sunY: number,
    sunZ: number,
    config: RendererTierConfig,
    force = false,
  ): boolean {
    if (!config.shadowsEnabled) return false;
    this.shadowElapsedSec += Math.max(0, dt);

    const moved =
      Number.isNaN(this.lastShadowX) ||
      Math.hypot(px - this.lastShadowX, pz - this.lastShadowZ) >= config.shadowMoveThresholdM;

    const sunChanged =
      Number.isNaN(this.lastSunX) ||
      Math.abs(sunX - this.lastSunX) +
        Math.abs(sunY - this.lastSunY) +
        Math.abs(sunZ - this.lastSunZ) >=
        0.04;

    const intervalElapsed =
      this.lastShadowUpdateSec < 0 ||
      this.shadowElapsedSec - this.lastShadowUpdateSec >= config.shadowMaxIntervalSec;

    if (force || this.shadowDirty || moved || sunChanged || intervalElapsed) {
      this.shadowDirty = false;
      this.lastShadowX = px;
      this.lastShadowZ = pz;
      this.lastSunX = sunX;
      this.lastSunY = sunY;
      this.lastSunZ = sunZ;
      this.lastShadowUpdateSec = this.shadowElapsedSec;
      return true;
    }

    return false;
  }

  /**
   * Queues a geometry/material/texture for spread-out disposal so unmounts avoid frame spikes.
   */
  enqueueDisposal(resource: DisposableResource | null | undefined): void {
    if (!resource) return;
    this.disposalQueue.push(resource);
  }

  flushDisposalQueue(budgetPerFrame = 4): number {
    let processed = 0;
    while (processed < budgetPerFrame && this.disposalQueue.length > 0) {
      const item = this.disposalQueue.shift();
      if (item) {
        try {
          item.dispose();
          this.disposedCount += 1;
        } catch {
          // Ignore already-disposed or context-lost handles safely
        }
      }
      processed += 1;
    }
    return processed;
  }

  getDisposedCount(): number {
    return this.disposedCount;
  }

  getPendingDisposalCount(): number {
    return this.disposalQueue.length;
  }
}

export const worldBudget = new WorldBudgetController();

export function readRendererMemoryMetrics(gl: THREE.WebGLRenderer): {
  geometries: number;
  textures: number;
  shaderPrograms: number;
} {
  return {
    geometries: gl.info.memory.geometries ?? 0,
    textures: gl.info.memory.textures ?? 0,
    shaderPrograms: gl.info.programs ? gl.info.programs.length : 0,
  };
}
