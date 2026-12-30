import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STREET_LAMP_POSITIONS } from '../../data/worldLayout';
import { liveWorld } from '../../systems/liveWorld';
import { sharedAtmosphereUniforms } from '../../systems/pbrMaps';
import { useRenderSettings } from '../../systems/renderSettings';
import { useGameStore } from '../../store/useGameStore';
import type { RendererTierConfig } from '../../engine/rendererConfig';
import type { TimeOfDay, WeatherType } from '../../types/game';

const CONE_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CONE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    vec3 V = normalize(vViewPos);
    float edgeFade = pow(abs(dot(normalize(vNormalView), V)), 1.65);
    float verticalFade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float shimmer = 0.92 + 0.08 * sin(uTime * 1.8 + vUv.y * 10.0);
    float alpha = edgeFade * verticalFade * uOpacity * shimmer;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const SHAFT_POSITIONS: Array<[number, number, number, number]> = [
  [-18, 22, -6, 0],
  [8, 24, -18, 0.6],
  [36, 22, -12, 1.4],
  [-42, 24, 14, 2.1],
];

const LAMP_CONE_COORDS = STREET_LAMP_POSITIONS.map((pos) => {
  const faceRoad = pos.z < 0 ? 1 : pos.z > 0 && Math.abs(pos.x - 11.4) > 1 ? -1 : 1;
  const rotY = Math.abs(pos.x - 11.4) < 1 ? 0 : faceRoad > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  return {
    x: pos.x + Math.sin(rotY) * 1.0,
    z: pos.z + Math.cos(rotY) * 1.0,
  };
});

/**
 * Local atmospheric volumetric approximation (Fresnel-faded mesh cones/shafts — no raymarch fog):
 * - Diagonal golden-hour & daylight sun shafts (skipped on performance/iGPU)
 * - Distance-culled warm streetlamp pools at dusk, night, fog, and rain
 * - Active player vehicle soft headlight beam cone at dusk/night/fog/rain
 */
export function VolumetricLights({
  timeOfDay,
  weather,
  tierConfig,
}: {
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  tierConfig?: RendererTierConfig;
}) {
  const renderSettings = useRenderSettings();
  const lampOn =
    timeOfDay === 'dusk' ||
    timeOfDay === 'night' ||
    weather === 'rain' ||
    weather === 'monsoon' ||
    weather === 'fog';
  const isHigh = tierConfig?.tier === 'high' && !tierConfig?.isLowEndGpu;
  const isCheap = !tierConfig || tierConfig.tier === 'performance' || tierConfig.isLowEndGpu;
  const showShafts = renderSettings.volumetricsEnabled && !isCheap;
  const showLampCones = renderSettings.volumetricsEnabled && lampOn;
  const coneCullDist = isHigh ? 145 : isCheap ? 62 : 95;
  const coneCullDistSq = coneCullDist * coneCullDist;

  const shaftGroupRef = useRef<THREE.Group>(null);
  const headlightBeamRef = useRef<THREE.Mesh>(null);
  const lampConeRefs = useRef<Array<THREE.Mesh | null>>([]);

  const lampConeGeo = useMemo(() => new THREE.ConeGeometry(3.2, 5.8, 20, 1, true), []);
  const headlightGeo = useMemo(() => new THREE.ConeGeometry(1.75, 11.5, 16, 1, true), []);
  const shaftGeo = useMemo(() => new THREE.CylinderGeometry(1.8, 6.2, 48, 16, 1, true), []);

  const lampConeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CONE_VERT,
        fragmentShader: CONE_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color('#ffbe66') },
          uOpacity: { value: 0.16 },
          uTime: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const headlightMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CONE_VERT,
        fragmentShader: CONE_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color('#fff0c8') },
          uOpacity: { value: 0.11 },
          uTime: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const shaftMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CONE_VERT,
        fragmentShader: CONE_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color('#ffe8b6') },
          uOpacity: { value: 0.042 },
          uTime: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      lampConeGeo.dispose();
      headlightGeo.dispose();
      shaftGeo.dispose();
      lampConeMat.dispose();
      headlightMat.dispose();
      shaftMat.dispose();
    };
  }, [lampConeGeo, headlightGeo, shaftGeo, lampConeMat, headlightMat, shaftMat]);

  useFrame((_, rawDelta) => {
    if (!renderSettings.volumetricsEnabled) return;

    const dt = Math.min(rawDelta, 0.05);
    lampConeMat.uniforms.uTime.value += dt;
    headlightMat.uniforms.uTime.value += dt;
    shaftMat.uniforms.uTime.value += dt;

    const st = useGameStore.getState();
    const hour = st.gameClock.hour;
    const isGoldenWindow = hour >= 16.8 && hour < 18.7;
    const nightF = sharedAtmosphereUniforms.uNightFactor.value;
    const rainI = sharedAtmosphereUniforms.uRainIntensity.value;
    const fogI = sharedAtmosphereUniforms.uFogDensity.value;
    const stormI = sharedAtmosphereUniforms.uStormIntensity.value;

    lampConeMat.uniforms.uOpacity.value = Math.min(
      0.26,
      (timeOfDay === 'night' ? 0.16 : 0.1) + rainI * 0.05 + fogI * 0.06,
    );

    const weatherGate = Math.max(0.14, 1.0 - stormI * 0.85 - rainI * 0.48);
    const baseShaftOp = isGoldenWindow ? 0.062 : THREE.MathUtils.lerp(0.032, 0.018, nightF);
    shaftMat.uniforms.uOpacity.value = baseShaftOp * weatherGate;
    shaftMat.uniforms.uColor.value.set(
      nightF > 0.6 ? '#9cbbe8' : isGoldenWindow ? '#ffca78' : '#fff0cf',
    );

    // Align atmospheric volumetric rays gently with live sun/moon azimuth
    if (showShafts && shaftGroupRef.current) {
      const sd = sharedAtmosphereUniforms.uSunDir.value;
      shaftGroupRef.current.rotation.z = THREE.MathUtils.clamp(-sd.x * 0.55, -0.58, 0.58);
      shaftGroupRef.current.rotation.x = THREE.MathUtils.clamp(sd.z * 0.25, -0.3, 0.3);
    }

    // Distance-cull volumetric streetlamp cones around player (zero allocations)
    if (showLampCones) {
      const px = liveWorld.playerPos.x;
      const pz = liveWorld.playerPos.z;
      for (let i = 0; i < LAMP_CONE_COORDS.length; i++) {
        const mesh = lampConeRefs.current[i];
        if (!mesh) continue;
        const c = LAMP_CONE_COORDS[i];
        const dx = c.x - px;
        const dz = c.z - pz;
        mesh.visible = dx * dx + dz * dz <= coneCullDistSq;
      }
    }

    // Subtle soft headlight beam cone only when driving at night / dusk / rain / fog
    const beam = headlightBeamRef.current;
    if (beam) {
      const activeBeam = st.inVehicle && lampOn;
      beam.visible = activeBeam;
      if (activeBeam) {
        const yaw = liveWorld.playerYaw;
        const fx = -Math.sin(yaw);
        const fz = -Math.cos(yaw);
        beam.position.set(
          liveWorld.playerPos.x + fx * 6.9,
          liveWorld.playerPos.y + 0.72,
          liveWorld.playerPos.z + fz * 6.9,
        );
        beam.rotation.set(-Math.PI * 0.5 + 0.08, 0, yaw);
        headlightMat.uniforms.uOpacity.value = Math.min(
          0.18,
          (nightF > 0.5 ? 0.11 : 0.07) + fogI * 0.05 + rainI * 0.04,
        );
      }
    }
  });

  if (!renderSettings.volumetricsEnabled) return null;

  return (
    <group name="volumetric_lights">
      {/* Sun / Moon diagonal volumetric light shafts (mesh approximation; skipped on iGPU/perf) */}
      {showShafts && (
        <group ref={shaftGroupRef}>
          {SHAFT_POSITIONS.map(([x, y, z], i) => (
            <mesh key={`shaft_${i}`} geometry={shaftGeo} material={shaftMat} position={[x, y, z]} />
          ))}
        </group>
      )}

      {/* Distance-culled streetlamp volumetric cones */}
      {showLampCones &&
        LAMP_CONE_COORDS.map((c, idx) => (
          <mesh
            key={`lamp_cone_${idx}`}
            ref={(el) => {
              lampConeRefs.current[idx] = el;
            }}
            geometry={lampConeGeo}
            material={lampConeMat}
            position={[c.x, 2.95, c.z]}
          />
        ))}

      {/* Player vehicle soft Fresnel headlight beam cone (dusk/night/fog/rain only) */}
      <mesh
        ref={headlightBeamRef}
        geometry={headlightGeo}
        material={headlightMat}
        visible={false}
      />
    </group>
  );
}
