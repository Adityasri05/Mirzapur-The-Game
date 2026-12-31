import {setShadowView} from '../../world/occlusion';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { TimeOfDay, WeatherType } from '../../types/game';
import { STREET_LAMP_POSITIONS } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { liveWorld } from '../../systems/liveWorld';
import { sharedAtmosphereUniforms } from '../../systems/pbrMaps';
import { weatherSystem } from '../../systems/weatherSystem';
import {
  ATMOSPHERE_PALETTE,
  getToneMappingExposure,
  resolveRendererTierConfig,
  type RendererTierConfig,
  type ShadowQualityTier,
} from '../../engine/rendererConfig';
import { getSharedStandardMaterial } from '../../engine/materialRegistry';
import { worldBudget } from '../../engine/worldBudget';
import { HdriSkyDome } from './HdriSkyDome';
import { VolumetricLights } from './VolumetricLights';

export type { ShadowQualityTier };

interface LightingRigProps {
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  shadowsEnabled: boolean;
  shadowTier?: ShadowQualityTier;
  tierConfig?: RendererTierConfig;
  glRestoreCount?: number;
}

const LAMP_POOL_RANGE_SQ = 46 * 46;

const _cFogDay = new THREE.Color(ATMOSPHERE_PALETTE.fogDay);
const _cFogRise = new THREE.Color(ATMOSPHERE_PALETTE.fogRise);
const _cFogGold = new THREE.Color(ATMOSPHERE_PALETTE.fogGold);
const _cFogDusk = new THREE.Color(ATMOSPHERE_PALETTE.fogDusk);
const _cFogNight = new THREE.Color(ATMOSPHERE_PALETTE.fogNight);
const _cFogRain = new THREE.Color(ATMOSPHERE_PALETTE.fogRain);
const _cFogMonsoon = new THREE.Color(ATMOSPHERE_PALETTE.fogMonsoon);
const _cFogDense = new THREE.Color(ATMOSPHERE_PALETTE.fogDense);
const _cFogLightning = new THREE.Color(ATMOSPHERE_PALETTE.fogLightning);
const _cFogOut = new THREE.Color();

const _cSunDay = new THREE.Color(ATMOSPHERE_PALETTE.sunDay);
const _cSunLow = new THREE.Color(ATMOSPHERE_PALETTE.sunLow);
const _cMoon = new THREE.Color(ATMOSPHERE_PALETTE.moon);
const _cKeyOut = new THREE.Color();

const LAMP_WORLD_SPOTS = STREET_LAMP_POSITIONS.map((pos) => {
  const faceRoad = pos.z < 0 ? 1 : pos.z > 0 && Math.abs(pos.x - 11.4) > 1 ? -1 : 1;
  const rotY = Math.abs(pos.x - 11.4) < 1 ? 0 : faceRoad > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  return {
    x: pos.x + Math.sin(rotY) * 1.05,
    y: 5.35,
    z: pos.z + Math.cos(rotY) * 1.05,
  };
});

export function LightingRig({
  timeOfDay,
  weather,
  shadowsEnabled,
  shadowTier = 'medium',
  tierConfig,
  glRestoreCount = 0,
}: LightingRigProps) {
  const { gl, scene } = useThree();
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const targetRef = useRef<THREE.Object3D>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const bgColorRef = useRef(new THREE.Color(ATMOSPHERE_PALETTE.fogDay));
  const lampLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const bestIdxRef = useRef<number[]>([-1, -1, -1, -1]);
  const bestDistRef = useRef<number[]>([Infinity, Infinity, Infinity, Infinity]);

  const effectiveTier = useMemo(
    () =>
      tierConfig ??
      resolveRendererTierConfig(
        shadowTier === 'low' ? 'performance' : shadowTier === 'high' ? 'high' : 'auto',
        shadowTier === 'off',
        shadowTier === 'low',
      ),
    [tierConfig, shadowTier],
  );

  const lampOn =
    timeOfDay === 'dusk' ||
    timeOfDay === 'night' ||
    weather === 'rain' ||
    weather === 'monsoon' ||
    weather === 'fog';

  const shadowSize = effectiveTier.shadowMapSize;
  const shadowSpan = effectiveTier.shadowSpan;
  const shadowRadius = effectiveTier.shadowRadius;
  // Keep the shader light count constant across changes in weather and time.
  const activeLampBudget = effectiveTier.maxPooledLampLights;

  // Bind shadow camera target once so directional shadows track the player across all 8 districts
  useEffect(() => {
    if (keyRef.current && targetRef.current) {
      keyRef.current.target = targetRef.current;
    }
  }, []);

  // Sync shadow map configuration & dispose stale targets when quality tier or GL context changes
  useEffect(() => {
    const key = keyRef.current;
    if (!key) return;
    key.castShadow = shadowsEnabled;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.radius = shadowRadius;
    key.shadow.camera.left = -shadowSpan;
    key.shadow.camera.right = shadowSpan;
    key.shadow.camera.top = shadowSpan - 2;
    key.shadow.camera.bottom = -(shadowSpan - 2);
    key.shadow.camera.updateProjectionMatrix();
    if (key.shadow.map) {
      key.shadow.map.dispose();
      key.shadow.map = null;
    }
    key.shadow.needsUpdate = true;
    worldBudget.markShadowDirty();
  }, [shadowsEnabled, shadowSize, shadowSpan, shadowRadius, glRestoreCount]);

  // Continuous solar/lunar arc, dirty-triggered player-tracking soft shadows, pooled lamp rig & sky fog
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const hour = useGameStore.getState().gameClock.hour;
    const isNight = hour >= 19.75 || hour < 5.5;
    const isSunrise = hour >= 5.5 && hour < 7.5;
    const isSunset = hour >= 17.0 && hour < 19.75;

    let sunElevation = 0.7;
    if (hour >= 6 && hour <= 18.5) {
      const t = (hour - 6) / 12.5;
      sunElevation = Math.sin(t * Math.PI);
    }

    if (isNight) {
      _cFogOut.copy(_cFogNight);
      _cKeyOut.copy(_cMoon);
    } else if (isSunrise) {
      const f = (hour - 5.5) / 2.0;
      _cFogOut.lerpColors(_cFogNight, _cFogRise, Math.min(1, f * 1.4));
      if (f > 0.55) _cFogOut.lerp(_cFogDay, (f - 0.55) / 0.45);
      _cKeyOut.lerpColors(_cSunLow, _cSunDay, f);
    } else if (isSunset) {
      const f = (hour - 17.0) / 2.75;
      if (f < 0.42) {
        // Golden hour: warm amber market-avenue haze with crisp foreground contrast
        _cFogOut.lerpColors(_cFogDay, _cFogGold, f / 0.42);
      } else if (f < 0.72) {
        _cFogOut.lerpColors(_cFogGold, _cFogDusk, (f - 0.42) / 0.3);
      } else {
        _cFogOut.lerpColors(_cFogDusk, _cFogNight, (f - 0.72) / 0.28);
      }
      _cKeyOut.lerpColors(_cSunDay, _cSunLow, Math.min(1, f * 1.45));
    } else {
      _cFogOut.copy(_cFogDay);
      _cKeyOut.copy(_cSunDay);
    }

    const rainI = weatherSystem.rainIntensity;
    const stormI = weatherSystem.stormIntensity;
    const fogI = weatherSystem.fogDensity;
    const flash = weatherSystem.lightningFlash;

    // Visibility-driven scene distance fog (crisp foreground depth with natural warm golden haze)
    const isGoldenWindow = hour >= 16.9 && hour < 18.6;
    let fogNear = isNight ? 260 : isGoldenWindow ? 210 : 310;
    let fogFar = isNight ? 1120 : isGoldenWindow ? 1040 : 1380;

    if (fogI > 0.02) {
      _cFogOut.lerp(_cFogDense, fogI * (isNight ? 0.22 : 0.62) * (1 - stormI * 0.8));
      fogNear = THREE.MathUtils.lerp(fogNear, 28, fogI * 0.92);
      fogFar = THREE.MathUtils.lerp(
        fogFar,
        weatherSystem.visibilityMeters * 1.45,
        Math.min(1, fogI * 1.05),
      );
    }
    if (rainI > 0.02) {
      _cFogOut.lerp(_cFogRain, rainI * (isNight ? 0.22 : 0.55));
      fogNear = Math.min(fogNear, THREE.MathUtils.lerp(420, 42, rainI));
      fogFar = Math.min(fogFar, THREE.MathUtils.lerp(1380, 260, rainI));
    }
    if (stormI > 0.02) {
      _cFogOut.lerp(_cFogMonsoon, stormI * (isNight ? 0.35 : 0.72));
      fogNear = Math.min(fogNear, THREE.MathUtils.lerp(120, 20, stormI));
      fogFar = Math.min(fogFar, THREE.MathUtils.lerp(320, 175, stormI));
    }
    if (flash > 0.01) {
      _cFogOut.lerp(_cFogLightning, Math.min(0.75, flash * 0.78));
    }

    if (fogRef.current) {
      fogRef.current.color.copy(_cFogOut);
      fogRef.current.near = Math.max(12, fogNear);
      fogRef.current.far = Math.max(fogNear + 80, fogFar);
    }

    // Keep clear/background color synced with atmosphere so horizon never drops to black
    bgColorRef.current.copy(_cFogOut);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(bgColorRef.current);
    } else {
      scene.background = bgColorRef.current;
    }

    // Track player position for crisp Soft Shadows anywhere in the 1.2 km open world
    const px = liveWorld.playerPos.x;
    const pz = liveWorld.playerPos.z;
    if (targetRef.current) {
      targetRef.current.position.set(px, 0, pz);
      targetRef.current.updateMatrixWorld();
    }

    if (keyRef.current) {
      const angle = ((hour - 6) / 12) * Math.PI;
      const weatherDim = 1.0 - rainI * 0.28 - stormI * 0.26 - fogI * 0.14;
      if (isNight) {
        keyRef.current.position.set(px + 38, 62, pz - 36);
        keyRef.current.intensity = Math.max(0.4, 0.9 * weatherDim) + flash * 4.2;
      } else {
        keyRef.current.position.set(
          px + Math.cos(angle) * 78,
          Math.max(18, Math.sin(angle) * 74),
          pz + 32,
        );
        keyRef.current.intensity =
          (1.25 + sunElevation * 1.55) * Math.max(0.42, weatherDim) + flash * 4.6;
      }
      if (flash > 0.05) {
        keyRef.current.color.copy(_cKeyOut).lerp(_cFogLightning, Math.min(1, flash * 0.92));
      } else {
        keyRef.current.color.copy(_cKeyOut);
      }

      if (
        shadowsEnabled &&
        worldBudget.shouldUpdateShadowMap(
          dt,
          px,
          pz,
          keyRef.current.position.x - px,
          keyRef.current.position.y,
          keyRef.current.position.z - pz,
          effectiveTier,
          flash > 0.05,
        )
      ) {
        gl.shadowMap.needsUpdate = true;
      }
    }

    const sun=keyRef.current;
    if(shadowsEnabled&&sun){
      sun.updateWorldMatrix(true,false);
      sun.target.updateWorldMatrix(true,false);
      sun.shadow.updateMatrices(sun);
      setShadowView(sun.shadow.getFrustum());
    }else setShadowView();
    sharedAtmosphereUniforms.uSunColor.value.copy(_cKeyOut);

    if (hemiRef.current) {
      const baseHemi = isNight ? 0.52 : 0.76;
      hemiRef.current.intensity =
        baseHemi * (1.0 - stormI * 0.22 - rainI * 0.1) + flash * 1.65;
    }

    // Update pooled streetlamp point lights to only illuminate the closest lamps near player
    if(!lampOn){
      for(const light of lampLightRefs.current)if(light)light.intensity=0;
    }else if (activeLampBudget > 0) {
      const bestIdx = bestIdxRef.current;
      const bestDist = bestDistRef.current;
      for (let k = 0; k < activeLampBudget; k++) {
        bestIdx[k] = -1;
        bestDist[k] = LAMP_POOL_RANGE_SQ;
      }

      for (let i = 0; i < LAMP_WORLD_SPOTS.length; i++) {
        const spot = LAMP_WORLD_SPOTS[i];
        const dx = spot.x - px;
        const dz = spot.z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq >= bestDist[activeLampBudget - 1]) continue;

        let insertAt = activeLampBudget - 1;
        while (insertAt > 0 && dSq < bestDist[insertAt - 1]) {
          bestDist[insertAt] = bestDist[insertAt - 1];
          bestIdx[insertAt] = bestIdx[insertAt - 1];
          insertAt--;
        }
        bestDist[insertAt] = dSq;
        bestIdx[insertAt] = i;
      }

      const baseLampInt = isNight ? 32 : 18;
      for (let k = 0; k < activeLampBudget; k++) {
        const light = lampLightRefs.current[k];
        if (!light) continue;
        const chosen = bestIdx[k];
        if (chosen >= 0) {
          const spot = LAMP_WORLD_SPOTS[chosen];
          light.position.set(spot.x, spot.y, spot.z);
          const edgeFade = 1 - Math.max(0, (bestDist[k] - 32 * 32) / (46 * 46 - 32 * 32));
          light.intensity = baseLampInt * THREE.MathUtils.clamp(edgeFade, 0.15, 1);
        } else {
          light.intensity = 0;
        }
      }
    }

    gl.toneMappingExposure = getToneMappingExposure(isNight, isSunrise || isSunset, flash);
  });

  // High-poly sculpted streetlamp geometries (16-segment tapered poles + smooth lamp hoods)
  const poleGeo = useMemo(() => new THREE.CylinderGeometry(0.065, 0.11, 6.2, 16), []);
  const armGeo = useMemo(() => new THREE.CylinderGeometry(0.04, 0.05, 1.2, 12), []);
  const hoodGeo = useMemo(() => new THREE.CylinderGeometry(0.18, 0.34, 0.16, 16), []);
  const bulbGeo = useMemo(() => new THREE.SphereGeometry(0.16, 16, 12), []);
  const lampPoleMat = useMemo(
    () => getSharedStandardMaterial({ color: '#2f353d', metalness: 0.78, roughness: 0.34 }),
    [],
  );
  const lampHoodMat = useMemo(
    () => getSharedStandardMaterial({ color: '#242930', metalness: 0.82, roughness: 0.28 }),
    [],
  );
  const lampBulbMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: lampOn ? '#ffe3a8' : '#7b8085',
        emissive: lampOn ? '#ffb048' : '#000000',
        emissiveIntensity: lampOn ? 3.2 : 0,
        roughness: 0.18,
        toneMapped: !lampOn,
      }),
    [lampOn],
  );

  useEffect(() => {
    return () => {
      poleGeo.dispose();
      armGeo.dispose();
      hoodGeo.dispose();
      bulbGeo.dispose();
    };
  }, [poleGeo, armGeo, hoodGeo, bulbGeo]);

  return (
    <group>
      {/* Procedural Day HDRI & Night HDRI sky dome + resilient PMREM / RoomEnvironment IBL */}
      <HdriSkyDome restoreKey={glRestoreCount} />

      {/* Distance-matched horizon fog */}
      <fog ref={fogRef} attach="fog" args={[ATMOSPHERE_PALETTE.fogDay, 660, 1850]} />

      <hemisphereLight ref={hemiRef} args={[ATMOSPHERE_PALETTE.hemiSky, ATMOSPHERE_PALETTE.hemiGround, 0.78]} />

      {/* Dynamic player-following Soft Shadow target */}
      <object3D ref={targetRef} />

      {/* Primary directional key light with GPU-scaled PCFSoftShadowMap */}
      <directionalLight
        ref={keyRef}
        position={[42, 58, 28]}
        intensity={2.4}
        color="#ffe8c4"
        castShadow={shadowsEnabled}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-radius={shadowRadius}
        shadow-camera-left={-shadowSpan}
        shadow-camera-right={shadowSpan}
        shadow-camera-top={shadowSpan - 2}
        shadow-camera-bottom={-(shadowSpan - 2)}
        shadow-camera-near={8}
        shadow-camera-far={185}
        shadow-bias={-0.0003}
        shadow-normalBias={0.028}
      />

      {/* Subtle cool/warm back rim light for crisp silhouette separation */}
      <directionalLight
        position={[-48, 28, -42]}
        intensity={lampOn ? 0.38 : 0.48}
        color={lampOn ? ATMOSPHERE_PALETTE.rimNight : ATMOSPHERE_PALETTE.rimDay}
      />

      {/* Pooled proximity streetlamp point lights (max 2 on low-end/performance, 4 on medium/high) */}
      {Array.from({ length: activeLampBudget }).map((_, idx) => (
        <pointLight
          key={`pooled_lamp_${idx}`}
          ref={(el) => {
            lampLightRefs.current[idx] = el;
          }}
          position={[0, 5.35, 0]}
          color="#ffb45c"
          intensity={0}
          distance={24}
          decay={2}
        />
      ))}

      {/* High-poly street lamps with emissive glass globes */}
      {STREET_LAMP_POSITIONS.map((pos, idx) => {
        const faceRoad = pos.z < 0 ? 1 : pos.z > 0 && Math.abs(pos.x - 11.4) > 1 ? -1 : 1;
        const rotY = Math.abs(pos.x - 11.4) < 1 ? 0 : faceRoad > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        return (
          <group key={idx} position={[pos.x, 0, pos.z]} rotation={[0, rotY, 0]}>
            <mesh geometry={poleGeo} material={lampPoleMat} position={[0, 3.1, 0]} castShadow={shadowsEnabled} />
            <mesh
              geometry={armGeo}
              material={lampPoleMat}
              position={[0.55, 6.08, 0]}
              rotation={[0, 0, Math.PI * 0.5]}
            />
            <mesh geometry={hoodGeo} material={lampHoodMat} position={[1.05, 6.04, 0]} />
            <mesh geometry={bulbGeo} material={lampBulbMat} position={[1.05, 5.9, 0]} />
          </group>
        );
      })}

      {/* Volumetric sun/moon god rays & streetlamp light cones */}
      <VolumetricLights timeOfDay={timeOfDay} weather={weather} tierConfig={effectiveTier} />
    </group>
  );
}
