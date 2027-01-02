import {grassMaterial} from '../world/Undergrowth';
import {routePrograms} from '../../engine/routePrograms';
import {RegionalLine} from '../world/RegionalLine';
import {primeChowk,useGameModel} from '../../engine/modelAssets';
import { OuterWorld } from '../world/OuterWorld';
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics, useRapier } from '@react-three/rapier';
import * as THREE from 'three';
import { LightingRig, type ShadowQualityTier } from '../world/LightingRig';
import { TownWorld } from '../world/TownWorld';
import { ChunkStreamer } from '../world/ChunkStreamer';
import { SeatingProps } from '../world/SeatingProps';
import { InteriorRealm } from '../world/InteriorRealm';
import { WeatherEffects } from '../world/WeatherEffects';
import { PostProcessingRig } from './PostProcessingRig';
import { PlayerController } from '../actors/PlayerController';
import { VehicleFleetSystem } from '../actors/VehicleFleetSystem';
import { TrafficSystem } from '../actors/TrafficSystem';
import { NpcSystem } from '../actors/NpcSystem';
import { PolicePursuitSystem } from '../actors/PolicePursuitSystem';
import { CombatEffects } from '../actors/CombatEffects';
import { MissionMarker } from '../actors/MissionMarker';
import { BazaarCastCheck, HumanArtTourStage } from '../world/HumanArtTourStage';
import { useGameStore } from '../../store/useGameStore';
import { MISSIONS } from '../../data/missions';
import { soundEngine } from '../../systems/audio';
import {
  applyRenderTierDefaults,
  getRenderSettingsSnapshot,
} from '../../systems/renderSettings';
import { weatherSystem } from '../../systems/weatherSystem';
import {
  setPbrAnisotropyCap,
  setDeferredPbrSize,
  sharedAtmosphereUniforms,
} from '../../systems/pbrMaps';
import {
  ATMOSPHERE_PALETTE,
  applyRendererConfig,
  getFallbackBackgroundHex,
  resolveRendererTierConfig,
  type RendererTierConfig,
} from '../../engine/rendererConfig';
import {
  getMaterialRegistryStats,
  markRegistryMaterialsNeedsUpdate,
  setClearcoatEnabled,
} from '../../engine/materialRegistry';
import { readRendererMemoryMetrics, worldBudget } from '../../engine/worldBudget';
import {
  detectLowEndGpu,
  detectSoftwareWebGl,
  getWebGlDiagnostics,
  getWebGlRendererInfo,
  isWebGlAvailable,
  resetWebGlProbe,
} from '../../systems/softwareGl';
import { liveWorld } from '../../systems/liveWorld';
import { inputManager } from '../../systems/input';
import { isDevToolsEnabled } from '../../systems/devMode';

/**
 * Atmospheric sweeping camera pan shown behind the full-viewport Title Screen.
 */
function TitleCameraDirector() {
  const { camera } = useThree();
  const phase = useGameStore((s) => s.phase);
  const tRef = useRef(0);

  useFrame((_, rawDelta) => {
    if (phase !== 'title') return;
    const dt = Math.min(rawDelta, 0.05);
    tRef.current += dt * 0.14;
    const a = tRef.current;

    const camX = -16 + Math.sin(a) * 24;
    const camY = 11.5 + Math.sin(a * 0.7) * 1.8;
    const camZ = 17 + Math.cos(a * 0.8) * 6;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(8 + Math.sin(a * 0.5) * 6, 2.8, -5);
  });

  return null;
}

/**
 * Watches mission step proximity triggers using data-driven triggerRadius fields.
 */
function MissionWatcher() {
  const accRef = useRef(0);

  useFrame((_, rawDelta) => {
    accRef.current += Math.min(rawDelta, 0.05);
    if (accRef.current < 0.25) return;
    accRef.current = 0;

    const st = useGameStore.getState();
    if (st.phase !== 'playing') return;

    const mission = MISSIONS[st.activeMissionId];
    const stepIdx = mission?.steps.findIndex((s) => s.id === st.missionStepId) ?? -1;
    if (!mission || stepIdx < 0) return;

    const step = mission.steps[stepIdx];
    const nextStep = mission.steps[stepIdx + 1];
    if (step.triggerRadius && step.markerPos && nextStep) {
      const d = Math.hypot(
        liveWorld.playerPos.x - step.markerPos.x,
        liveWorld.playerPos.z - step.markerPos.z,
      );
      if (d < step.triggerRadius) {
        st.advanceMissionStep(nextStep.id);
      }
    }
  });

  return null;
}

/**
 * Lightweight open-world game clock driver (syncs store once per real second).
 */
function GameClockDriver() {
  const accRef = useRef(0);

  useFrame((_, rawDelta) => {
    const st = useGameStore.getState();
    if (st.phase !== 'playing' || st.gameClock.paused) return;
    accRef.current += Math.min(rawDelta, 0.1);
    if (accRef.current < 1.0) return;
    const elapsedSec = accRef.current;
    accRef.current = 0;
    const deltaHours = (elapsedSec * st.gameClock.timeScale) / 60;
    st.advanceGameClock(deltaHours);
    soundEngine.updateAmbience(st.weather, Boolean(st.activeInteriorId), st.settings.timeOfDay);
  });

  return null;
}

/**
 * Advances continuous dynamic weather cycles, storm lightning, delayed thunder,
 * road wetness/traction, and shared GLSL atmosphere uniforms with zero frame allocations.
 */
function WeatherCycleDriver() {
  useFrame((_, rawDelta) => {
    const st = useGameStore.getState();
    const isPlaying = st.phase === 'playing';
    weatherSystem.tick(
      rawDelta,
      liveWorld.playerPos.x,
      liveWorld.playerPos.z,
      st.weather,
      isPlaying,
      Boolean(st.activeInteriorId),
      (nextWeather) => {
        st.setWeather(nextWeather);
        soundEngine.updateAmbience(nextWeather, Boolean(st.activeInteriorId), st.settings.timeOfDay);
        if (nextWeather === 'monsoon') {
          st.pushToast('Monsoon storm rolling in — watch road traction.', 'info');
        } else if (nextWeather === 'fog') {
          st.pushToast('Dense ground fog reducing visibility.', 'info');
        } else if (nextWeather === 'rain') {
          st.pushToast('Rain moving across Mirzapur.', 'info');
        } else if (nextWeather === 'clear') {
          st.pushToast('Skies clearing over Mirzapur.', 'info');
        }
      },
    );

    sharedAtmosphereUniforms.uRainIntensity.value = weatherSystem.rainIntensity;
    sharedAtmosphereUniforms.uStormIntensity.value = weatherSystem.stormIntensity;
    sharedAtmosphereUniforms.uFogDensity.value = weatherSystem.fogDensity;
    sharedAtmosphereUniforms.uLightningFlash.value = weatherSystem.lightningFlash;
    sharedAtmosphereUniforms.uWetness.value = weatherSystem.wetness;
    sharedAtmosphereUniforms.uWindStrength.value = 0.65 + weatherSystem.windStrength * 1.9;
  });

  return null;
}

/**
 * Keeps the Three.js WebGLRenderer alive across GPU context loss & recovery.
 * Restores soft shadows, color management, ACES tone mapping, and forces a redraw.
 */
function WebGlContextGuard({
  tierConfig,
  onLost,
  onRestored,
  onRendererReady,
}: {
  tierConfig: RendererTierConfig;
  onLost: () => void;
  onRestored: () => void;
  onRendererReady: (gl: THREE.WebGLRenderer) => void;
}) {
  const { gl, invalidate } = useThree();

  const applyRendererDefaults = useCallback(() => {
    setClearcoatEnabled(tierConfig.clearcoatEnabled);
    applyRendererConfig(gl, tierConfig, false);
    worldBudget.resetForConfig(tierConfig, gl.getPixelRatio());
  }, [gl, tierConfig]);

  useEffect(() => {
    onRendererReady(gl);
    applyRendererDefaults();
  }, [gl, onRendererReady, applyRendererDefaults]);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleLost = (e: Event) => {
      e.preventDefault();
      console.error('[MIRZAPUR] WebGL context lost — awaiting automatic GPU recovery.');
      onLost();
    };
    const handleRestored = () => {
      console.info('[MIRZAPUR] WebGL context restored — reinitializing lighting & soft shadows.');
      applyRendererDefaults();
      markRegistryMaterialsNeedsUpdate();
      worldBudget.markShadowDirty();
      invalidate();
      onRestored();
    };
    canvas.addEventListener('webglcontextlost', handleLost, false);
    canvas.addEventListener('webglcontextrestored', handleRestored, false);
    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
    };
  }, [gl, applyRendererDefaults, invalidate, onLost, onRestored]);

  return null;
}

/**
 * Ensures camera aspect stays exact across browser window or iframe resizes.
 */
function CanvasResizeGuard() {
  const { gl, camera, size } = useThree();

  useEffect(() => {
    const syncAspect = () => {
      const parent = gl.domElement.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      if (w <= 0 || h <= 0) return;
      if (camera instanceof THREE.PerspectiveCamera) {
        const nextAspect = w / h;
        if (Math.abs(camera.aspect - nextAspect) > 0.001) {
          camera.aspect = nextAspect;
          camera.updateProjectionMatrix();
        }
      }
    };
    syncAspect();
    window.addEventListener('resize', syncAspect);
    const ro =
      typeof ResizeObserver !== 'undefined' && gl.domElement.parentElement
        ? new ResizeObserver(syncAspect)
        : null;
    if (ro && gl.domElement.parentElement) {
      ro.observe(gl.domElement.parentElement);
    }
    return () => {
      window.removeEventListener('resize', syncAspect);
      ro?.disconnect();
    };
  }, [gl, camera, size.width, size.height]);

  return null;
}

// Prepare the two wheel variants while the opening scene is loading.
// Waiting for the first visible jeep otherwise stalls the render thread twice.
function FleetWarmup(){
  const jeep=useGameModel('jeep');
  const prepared=useRef<unknown>(null);
  const routes=useRef<ReturnType<typeof routePrograms>|null>(null);
  useEffect(()=>()=>{routes.current?.dispose();routes.current=null;prepared.current=null},[]);
  useFrame(({gl,scene,camera})=>{
    if(prepared.current===jeep||!scene.environment||!scene.getObjectByName('vehicle_fleet_system'))return;
    prepared.current=jeep;
    const variants=new THREE.Group();
    jeep?.scene.traverse(node=>{
      if(variants.children.length||!(node instanceof THREE.Mesh)||node.material.name!=='tyre')return;
      variants.add(new THREE.Mesh(node.geometry,node.material),new THREE.InstancedMesh(node.geometry,node.material,1));
    });
    if(variants.children.length)gl.compile(variants,camera,scene);
    if(!routes.current&&gl.extensions.has('KHR_parallel_shader_compile')){
      const cache=routePrograms(grassMaterial);
      routes.current=cache;
      // Keep one reference to each program until the canvas unmounts.
      // Streaming out the last matching street material can otherwise evict it.
      void cache.prepare(gl,camera,scene).catch(error=>{
        console.warn('Route shader preparation failed',error);
      });
    }
  });
  return null;
}

/**
 * Zero-allocation 500ms performance sampler + conservative adaptive DPR & disposal flush.
 */
function PerfSampler({ tierConfig }: { tierConfig: RendererTierConfig }) {
  const { gl, setDpr } = useThree();
  useEffect(() => {
    const resetSample = () => {
      lastNowRef.current = performance.now();
      framesRef.current = 0;
      accMsRef.current = 0;
    };
    document.addEventListener('visibilitychange', resetSample);
    return () => document.removeEventListener('visibilitychange', resetSample);
  }, []);
  const framesRef = useRef(0);
  const accMsRef = useRef(0);
  const lastNowRef = useRef(performance.now());

  useFrame(() => {
    worldBudget.flushDisposalQueue(4);

    const now = performance.now();
    const dtMs = Math.max(0, now - lastNowRef.current);
    lastNowRef.current = now;
    framesRef.current += 1;
    accMsRef.current += dtMs;

    if (accMsRef.current >= 500) {
      const avgMs = accMsRef.current / Math.max(1, framesRef.current);
      const mem = readRendererMemoryMetrics(gl);
      const reg = getMaterialRegistryStats();

      liveWorld.frameMs = avgMs;
      liveWorld.fps = avgMs > 0 ? Math.round(1000 / avgMs) : 0;
      liveWorld.drawCalls = gl.info.render.calls;
      liveWorld.triangles = gl.info.render.triangles;
      liveWorld.geometries = mem.geometries;
      liveWorld.textures = mem.textures;
      liveWorld.shaderPrograms = mem.shaderPrograms;
      liveWorld.cachedMaterials =
        reg.standardMaterials + reg.basicMaterials + reg.physicalMaterials + reg.texturedMaterials;
      liveWorld.cachedGeometries = reg.sharedGeometries;
      liveWorld.activeTier = tierConfig.tier;
      liveWorld.activeDpr = gl.getPixelRatio();

      const scaleFloor = getRenderSettingsSnapshot().dynamicScaleFloor;
      const effectiveConfig: RendererTierConfig =
        !tierConfig.isSoftwareGl && scaleFloor !== tierConfig.adaptiveDprMin
          ? { ...tierConfig, adaptiveDprMin: scaleFloor }
          : tierConfig;
      const nextDpr = worldBudget.sampleAdaptiveDpr(avgMs, now, effectiveConfig);
      if (nextDpr !== null) {
        // Fiber applies renderer pixel ratio and canvas size in its viewport subscription.
        if (Math.abs(gl.getPixelRatio()-nextDpr)>.001) setDpr(nextDpr);
        liveWorld.activeDpr = nextDpr;
      }

      framesRef.current = 0;
      accMsRef.current = 0;
    }
  });

  return null;
}

/**
 * Lightweight R3F error boundary isolating optional rendering pipelines
 * (HDRI/PMREM, PostProcessing, Physics WASM) so a GPU driver quirk never
 * tears down the whole game.
 */
class SceneSectionBoundary extends Component<
  { fallback?: ReactNode; onError?: (err: Error) => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.warn('[MIRZAPUR] Scene section fallback activated:', error.message);
    this.props.onError?.(error);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

/**
 * Signals when Rapier physics WASM has mounted and is ready for gameplay.
 */
// Keep slow frames in sync with the 50 ms movement and traffic simulation cap.
// Rapier still integrates at 60 Hz, with at most three substeps per frame.
function BoundedPhysicsStep() {
  const { step } = useRapier();
  useFrame((_, delta) => {
    const phase = useGameStore.getState().phase;
    if (phase !== 'paused' && phase !== 'dead' && phase !== 'title') step(Math.min(delta, 0.05));
  }, -1);
  return null;
}

function PhysicsReadySignal() {
  useEffect(() => {
    useGameStore.getState().setPhysicsReady(true);
    useGameStore.getState().setPhysicsError(null);
    console.info('[MIRZAPUR] Rapier physics initialized.');
    return () => {
      useGameStore.getState().setPhysicsReady(false);
    };
  }, []);
  return null;
}

interface GameSceneProps {
  probeKey?: number;
  onWebGlUnavailable?: (unavailable: boolean) => void;
  onRetryWebGl?: () => void;
}

export function GameScene({
  probeKey = 0,
  onWebGlUnavailable,
  onRetryWebGl,
}: GameSceneProps = {}) {
  const [contextLost, setContextLost] = useState(false);
  const [glRestoreCount, setGlRestoreCount] = useState(0);
  const [localProbeKey, setLocalProbeKey] = useState(0);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const timeOfDay = useGameStore((s) => s.settings.timeOfDay);
  const weather = useGameStore((s) => s.weather);
  const activeInteriorId = useGameStore((s) => s.activeInteriorId);
  const graphicsQuality = useGameStore((s) => s.settings.graphicsQuality);
  const phase = useGameStore((s) => s.phase);
  const [stalled, setStalled] = useState(false);
  // Check actual renderer progress independently of the WebGL animation loop.
  // A thrown frame callback can leave the DOM and its timers running normally.
  useEffect(() => {
    if (contextLost || (phase !== 'playing' && phase !== 'dialogue')) {
      setStalled(false);
      return;
    }
    let lastFrame = -1;
    let lastProgress = performance.now();
    let reported = false;
    const reset = () => {
      lastProgress = performance.now();
      lastFrame = -1;
    };
    const timer = window.setInterval(() => {
      const renderer = rendererRef.current;
      if (!renderer || document.hidden || renderer.getContext().isContextLost()) {
        reset();
        return;
      }
      const frame = renderer.info.render.frame;
      const now = performance.now();
      if (frame !== lastFrame) {
        lastFrame = frame;
        lastProgress = now;
        if (reported) {
          reported = false;
          setStalled(false);
        }
      } else if (!reported && now - lastProgress >= 6000) {
        reported = true;
        console.error('[MIRZAPUR] Scene stopped rendering', { frame, phase, district: useGameStore.getState().chunkStats.districtId });
        setStalled(true);
      }
    }, 1000);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [phase, contextLost]);
  const physicsDebug = useGameStore((s) => s.physicsDebug);

  const combinedProbeKey = probeKey + localProbeKey;
  const webglSupported = useMemo(() => {
    void combinedProbeKey;
    return isWebGlAvailable();
  }, [combinedProbeKey]);
  const webglDiagnostics = useMemo(() => {
    void combinedProbeKey;
    return getWebGlDiagnostics();
  }, [combinedProbeKey]);
  const isSoftwareGl = useMemo(() => {
    void combinedProbeKey;
    return detectSoftwareWebGl();
  }, [combinedProbeKey]);
  const isLowEndGpu = useMemo(() => {
    void combinedProbeKey;
    return detectLowEndGpu();
  }, [combinedProbeKey]);
  const devEnabled = useMemo(() => isDevToolsEnabled(), []);

  useEffect(() => {
    onWebGlUnavailable?.(!webglSupported);
    // Let the menu and GPU probe finish before requesting the spawn models.
    if(webglSupported && !document.head.querySelector('link[data-spawn-model]')){
      for(const name of ['walker','crowd','elder','cruiser','scooter','auto']){
        const link=document.createElement('link');
        link.dataset.spawnModel=name;
        link.rel='preload';
        link.as='fetch';
        link.crossOrigin='anonymous';
        link.href='/assets/models/'+name+'.glb';
        document.head.appendChild(link);
      }
    }
    if (!webglSupported) {
      console.warn(
        `[MIRZAPUR] WebGL unavailable in this browser/GPU environment: ${
          webglDiagnostics.reason ?? 'no WebGL context returned'
        }`,
      );
      return;
    }
    const timer = window.setTimeout(() => {
      const st = useGameStore.getState();
      if (!st.physicsReady && !st.physicsError) {
        st.setPhysicsError('Physics engine took too long to start. Retry or switch to Performance mode.');
      }
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [webglSupported, webglDiagnostics.reason, onWebGlUnavailable]);

  const tierConfig = useMemo(
    () => resolveRendererTierConfig(graphicsQuality, isSoftwareGl, isLowEndGpu),
    [graphicsQuality, isSoftwareGl, isLowEndGpu],
  );

  useEffect(() => {
    setClearcoatEnabled(tierConfig.clearcoatEnabled);
    setPbrAnisotropyCap(tierConfig.textureAnisotropyCap);
    setDeferredPbrSize(tierConfig.tier === 'performance' || tierConfig.isLowEndGpu ? 64 : 128);
    applyRenderTierDefaults(tierConfig);
    worldBudget.markShadowDirty();
  }, [tierConfig, activeInteriorId, timeOfDay]);

  const shadowsEnabled = tierConfig.shadowsEnabled;
  const shadowTier: ShadowQualityTier = tierConfig.shadowTier;
  const dpr = tierConfig.dpr;
  const enablePostFx = tierConfig.enablePostFx;

  const fallbackBgHex = getFallbackBackgroundHex(timeOfDay, activeInteriorId);

  const handleContextLost = useCallback(() => {
    setContextLost(true);
  }, []);

  const handleContextRestored = useCallback(() => {
    setContextLost(false);
    setGlRestoreCount((c) => c + 1);
  }, []);

  const handleRendererReady = useCallback((gl: THREE.WebGLRenderer) => {
    rendererRef.current = gl;
  }, []);

  const handleManualRestore = useCallback(() => {
    const gl = rendererRef.current;
    try {
      const ctx = gl?.getContext();
      if (ctx && ctx.isContextLost()) {
        ctx.getExtension('WEBGL_lose_context')?.restoreContext();
      } else if (gl) {
        applyRendererConfig(gl, tierConfig, false);
        markRegistryMaterialsNeedsUpdate();
        worldBudget.markShadowDirty();
        setContextLost(false);
        setGlRestoreCount((c) => c + 1);
      }
    } catch {
      window.location.reload();
    }
  }, [tierConfig]);

  const handleRetryProbe = useCallback(() => {
    resetWebGlProbe();
    setLocalProbeKey((k) => k + 1);
    onRetryWebGl?.();
  }, [onRetryWebGl]);

  if (!webglSupported) {
    return (
      <div
        className="fixed inset-0 w-full h-full flex items-center justify-center lg:justify-end p-6 lg:pr-16 xl:pr-24 text-[#f2e8d5]"
        style={{
          background:
            'radial-gradient(ellipse at 72% 38%, rgba(168,104,42,0.22) 0%, rgba(28,23,19,0.92) 48%, rgba(14,12,10,1) 100%)',
        }}
      >
        {phase !== 'title' && (
          <div className="max-w-md w-full space-y-4 border border-[#d9a441]/30 bg-[#1a1613]/95 p-6 rounded-md">
            <div className="text-[11px] font-mono tracking-[0.2em] text-[#d9a441]">
              ENVIRONMENT DIAGNOSTIC · NO WEBGL
            </div>
            <h2 className="font-display text-3xl tracking-wide text-[#f2e8d5]">
              3D Graphics Context Unavailable
            </h2>
            <p className="text-sm text-[#c7bca9] leading-relaxed">
              This browser or preview window could not initialize WebGL. This is a browser/GPU
              limitation rather than a gameplay script crash.
            </p>
            <div className="text-xs font-mono text-[#a99c85] bg-[#12100e] border border-white/10 rounded p-3 space-y-1">
              <div>Probe: {webglDiagnostics.version}</div>
              <div>Reason: {webglDiagnostics.reason ?? 'Context creation returned null'}</div>
            </div>
            <ul className="text-xs text-[#c7bba6] space-y-1 list-disc list-inside leading-relaxed">
              <li>Enable hardware acceleration in browser settings.</li>
              <li>Inspect chrome://gpu (or about:support) for blocked WebGL drivers.</li>
              <li>Update Intel/GPU drivers or open in desktop Chromium/Firefox.</li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleRetryProbe}
                className="px-3.5 py-2 bg-[#c8372d] hover:bg-[#b52f26] text-white text-xs font-semibold rounded cursor-pointer"
              >
                Retry WebGL Check
              </button>
              <button
                type="button"
                onClick={() => useGameStore.getState().setSettingsOpen(true)}
                className="px-3.5 py-2 border border-white/20 bg-[#241f1b] hover:bg-[#2f2822] text-[#f2e8d5] text-xs font-medium rounded cursor-pointer"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-2 border border-white/20 bg-[#241f1b] hover:bg-[#2f2822] text-[#f2e8d5] text-xs font-medium rounded cursor-pointer"
              >
                Reload Game
              </button>
            </div>
            <div className="pt-2 border-t border-white/10 text-[11px] font-mono text-[#b9ab94]">
              Controls: WASD Move · Shift Sprint · E Interact · F Enter/Exit vehicle · Space Jump/Brake · V Camera · M Map · Esc Pause
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 w-full h-full overflow-hidden bg-[#182433] ${
        phase === 'playing' ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      onMouseDown={(e) => {
        if (phase === 'playing' && e.button === 0) {
          inputManager.beginDrag(e.clientX, e.clientY);
        }
      }}
    >
      {/* Keep Canvas mounted during WebGL context loss so webglcontextrestored can fire automatically */}
      <Canvas
        shadows={shadowsEnabled ? 'soft' : false}
        dpr={dpr}
        camera={{ fov: 60, near: 0.12, far: 1800, position: [-14, 10, 26] }}
        gl={{
          antialias: tierConfig.antialias,
          powerPreference: tierConfig.powerPreference,
          alpha: false,
          stencil: false,
          depth: true,
          failIfMajorPerformanceCaveat: false,
          toneMapping: tierConfig.toneMapping,
          toneMappingExposure: tierConfig.toneMappingExposureBase,
        }}
        frameloop="always"
        onCreated={({ gl }) => {
          primeChowk(gl);
          setClearcoatEnabled(tierConfig.clearcoatEnabled);
          applyRendererConfig(gl, tierConfig, false);
          worldBudget.resetForConfig(tierConfig, gl.getPixelRatio());
          const rendererInfo = getWebGlRendererInfo();
          liveWorld.webglRenderer = rendererInfo;
          liveWorld.activeTier = tierConfig.tier;
          liveWorld.activeDpr = gl.getPixelRatio();
          console.info(
            `[MIRZAPUR] WebGL ready (${gl.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1'}) · ${rendererInfo}${
              isSoftwareGl ? ' [software]' : isLowEndGpu ? ' [low-end-gpu]' : ''
            } · tier=${tierConfig.tier} · shadows=${shadowTier}`,
          );
        }}
      >
        {/* Guaranteed non-black background & safety ambient fill even before HDRI/sky settles */}
        <color attach="background" args={[fallbackBgHex]} />
        <ambientLight
          intensity={activeInteriorId ? 0.22 : timeOfDay === 'night' ? 0.2 : 0.22}
          color={timeOfDay === 'night' ? ATMOSPHERE_PALETTE.ambientNight : ATMOSPHERE_PALETTE.ambientDay}
        />

        <WebGlContextGuard
          tierConfig={tierConfig}
          onLost={handleContextLost}
          onRestored={handleContextRestored}
          onRendererReady={handleRendererReady}
        />
        <CanvasResizeGuard />
        <PerfSampler tierConfig={tierConfig} />
        <GameClockDriver />
        <WeatherCycleDriver />
        <TitleCameraDirector />
        <FleetWarmup/>
        <MissionWatcher />

        {!activeInteriorId && (
          <SceneSectionBoundary
            fallback={
              <>
                <hemisphereLight args={[ATMOSPHERE_PALETTE.hemiSky, ATMOSPHERE_PALETTE.hemiGround, 0.9]} />
                <directionalLight position={[42, 58, 28]} intensity={1.8} color={ATMOSPHERE_PALETTE.sunDay} />
              </>
            }
          >
            <LightingRig
              timeOfDay={timeOfDay}
              weather={weather}
              shadowsEnabled={shadowsEnabled}
              shadowTier={shadowTier}
              tierConfig={tierConfig}
              glRestoreCount={glRestoreCount}
            />
          </SceneSectionBoundary>
        )}

        <SceneSectionBoundary
          onError={(err) => {
            useGameStore.getState().setPhysicsError(err.message || 'Physics engine failed to start.');
          }}
        >
          <Suspense fallback={null}>
            <Physics
              gravity={[0, -20, 0]}
              timeStep={1 / 60}
              paused={isLowEndGpu || phase === 'dead' || phase === 'paused' || phase === 'title'}
              interpolate={!isLowEndGpu}
              debug={devEnabled && physicsDebug}
            >
              {isLowEndGpu && <BoundedPhysicsStep />}
              <PhysicsReadySignal />
              <ChunkStreamer shadowsEnabled={shadowsEnabled} />
              {activeInteriorId ? (
                <InteriorRealm interiorId={activeInteriorId} />
              ) : (
                <>
                  <OuterWorld/><RegionalLine/>
                  <TownWorld shadowsEnabled={shadowsEnabled} timeOfDay={timeOfDay} />
                  <SeatingProps shadowsEnabled={shadowsEnabled} />
                  <VehicleFleetSystem shadowsEnabled={shadowsEnabled} timeOfDay={timeOfDay} />
                  <TrafficSystem timeOfDay={timeOfDay} />
                  <NpcSystem shadowsEnabled={shadowsEnabled} />
                  <PolicePursuitSystem />
                </>
              )}
              <PlayerController shadowsEnabled={shadowsEnabled} />
            </Physics>
          </Suspense>
        </SceneSectionBoundary>

        {devEnabled && <><HumanArtTourStage /><BazaarCastCheck /></>}

        {!activeInteriorId && (
          <>
            <CombatEffects />
            <MissionMarker />
            <WeatherEffects weather={weather} tierConfig={tierConfig} />
            {enablePostFx && (
              <SceneSectionBoundary>
                <PostProcessingRig enabled restoreKey={glRestoreCount} />
              </SceneSectionBoundary>
            )}
          </>
        )}
      </Canvas>

      {/* Non-destructive overlay shown only while WebGL context is recovering */}
      {stalled && !contextLost && (
        <div role="alertdialog" aria-labelledby="stall-title" className="fixed inset-0 z-[999] grid place-items-center bg-black/80 p-6"
          onMouseDown={event => event.stopPropagation()}>
          <div className="max-w-sm rounded border border-white/15 bg-[#1f1c1a] p-6 text-[#f2e8d5]">
            <h2 id="stall-title" className="text-xl font-semibold">The game stopped responding</h2>
            <p className="my-4 text-sm">You can wait for the scene to recover or reload and choose Continue. Unsaved progress may be lost.</p>
            <button type="button" className="rounded bg-[#d9a441] px-4 py-2 font-semibold text-black"
              onClick={() => window.location.reload()}>Reload game</button>
          </div>
        </div>
      )}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181615]/90 text-[#f2e8d5] p-6">
          <div className="max-w-md text-center space-y-4 border border-white/15 bg-[#1f1c1a] p-6 rounded">
            <h2 className="font-display text-2xl tracking-wide text-[#e5a93c]">
              Restoring Graphics Context
            </h2>
            <p className="text-sm text-[#c7bca9] leading-relaxed">
              The GPU paused WebGL rendering. Waiting for automatic recovery — you can also retry
              restore or reload the page.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleManualRestore}
                className="px-4 py-2 bg-[#d9a441] hover:bg-[#c89333] text-[#141210] text-xs font-semibold rounded cursor-pointer"
              >
                Retry Restore
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#c8372d] hover:bg-[#b02d24] text-white text-xs font-semibold rounded cursor-pointer"
              >
                Reload Game
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
