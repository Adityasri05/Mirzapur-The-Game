import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveWorld } from '../../systems/liveWorld';
import { weatherSystem } from '../../systems/weatherSystem';
import { sharedAtmosphereUniforms } from '../../systems/pbrMaps';
import type { RendererTierConfig } from '../../engine/rendererConfig';
import type { WeatherType } from '../../types/game';

const _dummy = new THREE.Object3D();

const GROUND_FOG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GROUND_FOG_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec2 uOffset;
  uniform int uOctaves;
  uniform int uUseWarp;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      if (i >= uOctaves) break;
      s += a * noise(p);
      p = p * 2.07 + vec2(3.1, 7.4);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float radial = smoothstep(1.0, 0.22, length(centered));
    vec2 flowUv = vUv * 5.2 + uOffset + vec2(uTime * 0.022, -uTime * 0.011);
    float wisp = fbm(flowUv);
    float density;
    if (uUseWarp > 0) {
      float wisp2 = fbm(flowUv * 1.9 - vec2(uTime * 0.018, uTime * 0.014));
      density = smoothstep(0.32, 0.78, wisp * 0.65 + wisp2 * 0.35);
    } else {
      density = smoothstep(0.24, 0.72, wisp);
    }
    float alpha = radial * density * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function buildLightningGeometry(seed: number): Float32Array {
  const pts: number[] = [];
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const segments = 14;
  let x = 0;
  let y = 145;
  let z = 0;
  for (let i = 0; i < segments; i++) {
    const tNext = (i + 1) / segments;
    const nx = x + (rand() - 0.5) * 18 * (1 - tNext * 0.35);
    const ny = 145 * (1 - tNext);
    const nz = z + (rand() - 0.5) * 18 * (1 - tNext * 0.35);
    pts.push(x, y, z, nx, ny, nz);

    // Side branches shooting off main bolt
    if (i >= 2 && i <= segments - 3 && rand() > 0.45) {
      let bx = nx;
      let by = ny;
      let bz = nz;
      const bSteps = 3 + Math.floor(rand() * 3);
      for (let b = 0; b < bSteps; b++) {
        const bnx = bx + (rand() - 0.5) * 14;
        const bny = Math.max(4, by - (8 + rand() * 11));
        const bnz = bz + (rand() - 0.5) * 14;
        pts.push(bx, by, bz, bnx, bny, bnz);
        bx = bnx;
        by = bny;
        bz = bnz;
      }
    }

    x = nx;
    y = ny;
    z = nz;
  }
  return new Float32Array(pts);
}

/**
 * Dynamic Weather VFX System:
 * - Scales rain streak density & wind slant continuously from light drizzle to heavy monsoon downpour
 * - Expands wet ground splash ripples on roads and plazas
 * - Renders branching 3D sky-to-ground lightning bolts aligned with flash + delayed thunder
 * - Layers multi-height drifting GLSL volumetric ground fog planes across streets & lawns
 */
export function WeatherEffects({
  weather,
  tierConfig,
}: {
  weather: WeatherType;
  tierConfig?: RendererTierConfig;
}) {
  void weather;
  const rainOrigin=useRef<{x:number;z:number}|null>(null);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const rippleRef = useRef<THREE.InstancedMesh>(null);
  const fogGroupRef = useRef<THREE.Group>(null);
  const boltRef = useRef<THREE.LineSegments>(null);
  const boltCoreRef = useRef<THREE.Mesh>(null);
  const lastBoltSeedRef = useRef(-1);

  const isHigh = tierConfig?.tier === 'high' && !tierConfig?.isLowEndGpu;
  const isCheap = !tierConfig || tierConfig.tier === 'performance' || tierConfig.isLowEndGpu;
  const maxRainCount = isHigh ? 850 : isCheap ? 320 : 550;
  const maxRippleCount = isHigh ? 140 : isCheap ? 48 : 90;
  const fogOctaves = isHigh ? 4 : isCheap ? 2 : 3;
  const fogUseWarp = isCheap ? 0 : 1;

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: maxRainCount }, (_, i) => ({
        ox: (((i * 73 + (i % 13) * 19) % 100) / 100) * 58 - 29,
        oy: (((i * 29 + (i % 7) * 11) % 100) / 100) * 28,
        oz: (((i * 41 + (i % 17) * 7) % 100) / 100) * 58 - 29,
        speed: 21 + (i % 8) * 2.4,
      })),
    [maxRainCount],
  );

  const rippleSeeds = useMemo(
    () =>
      Array.from({ length: maxRippleCount }, (_, i) => ({
        ox: (((i * 59 + (i % 11) * 13) % 100) / 100) * 42 - 21,
        oz: (((i * 37 + (i % 9) * 17) % 100) / 100) * 42 - 21,
        phase: (i / maxRippleCount) * Math.PI * 2,
      })),
    [maxRippleCount],
  );

  const rainGeo = useMemo(() => new THREE.CylinderGeometry(0.011, 0.019, 1.15, 5), []);
  const rainMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#d8eafc',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
    [],
  );
  const rippleGeo = useMemo(() => new THREE.RingGeometry(0.28, 0.37, 16), []);
  const rippleMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#dfeffc',
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const boltGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(buildLightningGeometry(1), 3));
    return g;
  }, []);
  const boltMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#e8f4ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const boltGlowGeo = useMemo(() => new THREE.CylinderGeometry(0.6, 2.2, 145, 8, 1, true), []);
  const boltGlowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#cfe8ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const fogGeo = useMemo(() => new THREE.PlaneGeometry(180, 180), []);
  const fogLayers = useMemo(() => {
    if (isHigh) {
      return [
        { y: 0.42, baseOp: 0.32, ox: 0.0, oz: 0.0 },
        { y: 1.45, baseOp: 0.25, ox: 1.7, oz: 2.3 },
        { y: 2.9, baseOp: 0.19, ox: 3.1, oz: 0.9 },
        { y: 4.8, baseOp: 0.12, ox: 5.4, oz: 3.8 },
      ];
    }
    if (isCheap) {
      return [
        { y: 0.55, baseOp: 0.38, ox: 0.0, oz: 0.0 },
        { y: 2.25, baseOp: 0.26, ox: 2.3, oz: 1.6 },
      ];
    }
    return [
      { y: 0.45, baseOp: 0.34, ox: 0.0, oz: 0.0 },
      { y: 1.6, baseOp: 0.25, ox: 1.9, oz: 2.1 },
      { y: 3.25, baseOp: 0.16, ox: 3.6, oz: 1.1 },
    ];
  }, [isHigh, isCheap]);
  const fogMats = useMemo(
    () =>
      fogLayers.map(
        (l) =>
          new THREE.ShaderMaterial({
            vertexShader: GROUND_FOG_VERT,
            fragmentShader: GROUND_FOG_FRAG,
            uniforms: {
              uTime: { value: 0 },
              uOpacity: { value: 0 },
              uColor: { value: new THREE.Color('#c8d4df') },
              uOffset: { value: new THREE.Vector2(l.ox, l.oz) },
              uOctaves: { value: fogOctaves },
              uUseWarp: { value: fogUseWarp },
            },
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [fogLayers, fogOctaves, fogUseWarp],
  );

  useEffect(() => {
    return () => {
      rainGeo.dispose();
      rainMat.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
      boltGeo.dispose();
      boltMat.dispose();
      boltGlowGeo.dispose();
      boltGlowMat.dispose();
      fogGeo.dispose();
      fogMats.forEach((m) => m.dispose());
    };
  }, [
    rainGeo,
    rainMat,
    rippleGeo,
    rippleMat,
    boltGeo,
    boltMat,
    boltGlowGeo,
    boltGlowMat,
    fogGeo,
    fogMats,
  ]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const px = liveWorld.playerPos.x;
    const pz = liveWorld.playerPos.z;

    const rain = weatherSystem.rainIntensity;
    const storm = weatherSystem.stormIntensity;
    const fogD = weatherSystem.fogDensity;
    const wind = weatherSystem.windStrength;
    const wdx = weatherSystem.windDirX;
    const wdz = weatherSystem.windDirZ;
    const flash = weatherSystem.lightningFlash;
    const nightF = sharedAtmosphereUniforms.uNightFactor.value;

    // 1. Dynamic Rain Streak InstancedMesh (tier-capped)
    if (rainRef.current) {
      const activeRain = Math.round(rain * maxRainCount);
      rainRef.current.count = activeRain;
      rainRef.current.visible = activeRain > 0;
      if (activeRain > 0) {
        const speedMul = 1.0 + storm * 0.45;
        const gust=1+.18*Math.sin(t*.93)+.09*Math.sin(t*2.4);
        const stretch = 0.85 + storm * 0.65;
        const windDrift = (2.8 + wind * 9.5)*gust;
        const last=rainOrigin.current??{x:px,z:pz};
        const dx=(px-last.x)%58,dz=(pz-last.z)%58;
        last.x=px;last.z=pz;rainOrigin.current=last;
        rainMat.opacity = 0.34 + rain * 0.26 + flash * 0.28;

        for (let i = 0; i < activeRain; i++) {
          const s = rainSeeds[i];
          s.oy -= s.speed * speedMul * dt;
          s.ox += wdx * windDrift * dt-dx;
          s.oz += wdz * windDrift * dt-dz;
          if (s.oy < 0) s.oy += 28;
          if (s.ox < -29) s.ox += 58;
          if (s.ox > 29) s.ox -= 58;
          if (s.oz < -29) s.oz += 58;
          if (s.oz > 29) s.oz -= 58;

          _dummy.position.set(px + s.ox, s.oy, pz + s.oz);
          const slope=windDrift/(s.speed*speedMul);
          _dummy.rotation.set(-wdz*slope,0,wdx*slope);
          const width=.52+(i%7)*.071;
          _dummy.scale.set(width,stretch*s.speed/34,width);
          _dummy.updateMatrix();
          rainRef.current.setMatrixAt(i, _dummy.matrix);
        }
        rainRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Ground Splash Ripples (tier-capped)
    if (rippleRef.current) {
      const activeRipples = Math.round(rain * maxRippleCount);
      rippleRef.current.count = activeRipples;
      rippleRef.current.visible = activeRipples > 0;
      if (activeRipples > 0) {
        rippleMat.opacity = 0.24 + rain * 0.22;
        const rate = 1.8 + storm * 1.4;
        for (let i = 0; i < activeRipples; i++) {
          const r = rippleSeeds[i];
          const age=t*rate+r.phase,cycle=age%1;
          const seed=Math.floor(age)*13.713+i*37.19;
          const x=r.ox+7*Math.sin(seed),z=r.oz+7*Math.cos(seed*1.7);
          const scale=.08+Math.sqrt(cycle)*(.68+storm*.42);
          _dummy.position.set(x+42*Math.round((px-x)/42),.055,z+42*Math.round((pz-z)/42));
          _dummy.rotation.set(-Math.PI * 0.5, 0, 0);
          _dummy.scale.set(scale, scale, 1);
          _dummy.updateMatrix();
          rippleRef.current.setMatrixAt(i, _dummy.matrix);
        }
        rippleRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Branching 3D Lightning Bolt
    if (boltRef.current && boltCoreRef.current) {
      const visible = flash > 0.14;
      boltRef.current.visible = visible;
      boltCoreRef.current.visible = visible;
      if (visible) {
        if (lastBoltSeedRef.current !== weatherSystem.lightningSeed) {
          lastBoltSeedRef.current = weatherSystem.lightningSeed;
          boltGeo.setAttribute(
            'position',
            new THREE.BufferAttribute(buildLightningGeometry(weatherSystem.lightningSeed), 3),
          );
        }
        boltRef.current.position.set(
          weatherSystem.lightningStrikeX,
          0,
          weatherSystem.lightningStrikeZ,
        );
        boltCoreRef.current.position.set(
          weatherSystem.lightningStrikeX,
          72.5,
          weatherSystem.lightningStrikeZ,
        );
        boltMat.opacity = Math.min(1, flash * 1.25);
        boltGlowMat.opacity = Math.min(0.45, flash * 0.42);
      }
    }

    // 4. Multi-layer Volumetric Ground Fog anchored around player
    if (fogGroupRef.current) {
      fogGroupRef.current.visible = fogD > 0.03;
      if (fogD > 0.03) {
        fogGroupRef.current.position.set(px, 0, pz);
        const dayFogR = THREE.MathUtils.lerp(0.84, 0.52, storm);
        const dayFogG = THREE.MathUtils.lerp(0.88, 0.58, storm);
        const dayFogB = THREE.MathUtils.lerp(0.92, 0.66, storm);
        const fr = THREE.MathUtils.lerp(dayFogR, 0.11, nightF) + flash * 0.45;
        const fg = THREE.MathUtils.lerp(dayFogG, 0.15, nightF) + flash * 0.48;
        const fb = THREE.MathUtils.lerp(dayFogB, 0.24, nightF) + flash * 0.55;

        for (let i = 0; i < fogMats.length; i++) {
          const fm = fogMats[i];
          fm.uniforms.uTime.value += dt * (0.7 + wind * 1.1 + i * 0.12);
          fm.uniforms.uOpacity.value = fogLayers[i].baseOp * fogD;
          fm.uniforms.uColor.value.setRGB(fr, fg, fb);
        }
      }
    }
  });

  return (
    <group name="weather_particle_system">
      <instancedMesh
        key={`rain_${maxRainCount}`}
        ref={rainRef}
        args={[rainGeo, rainMat, maxRainCount]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`ripple_${maxRippleCount}`}
        ref={rippleRef}
        args={[rippleGeo, rippleMat, maxRippleCount]}
        frustumCulled={false}
      />

      {/* Branching 3D lightning strike bolt & soft atmospheric shaft glow */}
      <lineSegments
        ref={boltRef}
        geometry={boltGeo}
        material={boltMat}
        visible={false}
        frustumCulled={false}
      />
      <mesh
        ref={boltCoreRef}
        geometry={boltGlowGeo}
        material={boltGlowMat}
        visible={false}
        frustumCulled={false}
      />

      {/* Multi-layered drifting GLSL volumetric ground fog */}
      <group ref={fogGroupRef} name="volumetric_ground_fog" visible={false}>
        {fogLayers.map((layer, idx) => (
          <mesh
            key={`fog_layer_${idx}`}
            geometry={fogGeo}
            material={fogMats[idx]}
            position={[0, layer.y, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            renderOrder={2 + idx}
          />
        ))}
      </group>
    </group>
  );
}
