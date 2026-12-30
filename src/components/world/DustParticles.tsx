import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveWorld } from '../../systems/liveWorld';
import { weatherSystem } from '../../systems/weatherSystem';
import { useRenderSettings } from '../../systems/renderSettings';
import { useGameStore } from '../../store/useGameStore';
import { getParticleSpriteTexture, sharedAtmosphereUniforms } from '../../systems/pbrMaps';

const MOTES_COUNT = 220;
const TRAIL_POOL_SIZE = 96;

interface TrailParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  kind: 0 | 1 | 2 | 3; // 0 = dust, 1 = exhaust, 2 = wet tire spray, 3 = rain ground splash
}

/**
 * Coherent atmospheric & gameplay-driven particle system (single pooled draw call per layer):
 * - Ambient: sunlit pollen motes by day / twinkling fireflies at dusk & night
 * - Dynamic trail pool: bounded 64-particle tire dust (suppressed when roads are wet!),
 *   light exhaust puffs while driving, and subtle sprint footsteps on dry earth.
 */
export function DustParticles() {
  const renderSettings = useRenderSettings();
  const pointsRef = useRef<THREE.Points>(null);
  const trailRef = useRef<THREE.Points>(null);
  const spriteTex = useMemo(() => getParticleSpriteTexture(), []);
  const spawnAccRef = useRef(0);
  const writeIdxRef = useRef(0);

  const poolRef = useRef<TrailParticle[]>(
    Array.from({ length: TRAIL_POOL_SIZE }, () => ({
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 99,
      life: 1,
      kind: 0,
    })),
  );

  const { geo, velocities, baseOffsets } = useMemo(() => {
    const positions = new Float32Array(MOTES_COUNT * 3);
    const colors = new Float32Array(MOTES_COUNT * 3);
    const vels = new Float32Array(MOTES_COUNT * 3);
    const bases = new Float32Array(MOTES_COUNT * 3);

    for (let i = 0; i < MOTES_COUNT; i++) {
      const rx = ((i * 73.13) % 100) / 100;
      const ry = ((i * 29.71) % 100) / 100;
      const rz = ((i * 41.37) % 100) / 100;
      const bx = (rx - 0.5) * 86;
      const by = 0.8 + ry * 9.5;
      const bz = (rz - 0.5) * 86;

      bases[i * 3] = bx;
      bases[i * 3 + 1] = by;
      bases[i * 3 + 2] = bz;

      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;

      vels[i * 3] = 0.45 + (i % 5) * 0.14;
      vels[i * 3 + 1] = 0.35 + (i % 7) * 0.09;
      vels[i * 3 + 2] = 0.4 + (i % 4) * 0.12;

      colors[i * 3] = 1.0;
      colors[i * 3 + 1] = 0.94;
      colors[i * 3 + 2] = 0.72;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geo: g, velocities: vels, baseOffsets: bases };
  }, []);

  const trailGeo = useMemo(() => {
    const positions = new Float32Array(TRAIL_POOL_SIZE * 3);
    const colors = new Float32Array(TRAIL_POOL_SIZE * 3);
    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      positions[i * 3 + 1] = -999;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: spriteTex,
        size: 0.48,
        vertexColors: true,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [spriteTex],
  );

  const trailMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: spriteTex,
        size: 0.92,
        vertexColors: true,
        transparent: true,
        opacity: 0.38,
        blending: THREE.NormalBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [spriteTex],
  );

  useEffect(() => {
    return () => {
      geo.dispose();
      trailGeo.dispose();
      mat.dispose();
      trailMat.dispose();
    };
  }, [geo, trailGeo, mat, trailMat]);

  useFrame(({ clock }, rawDelta) => {
    if (!renderSettings.dustParticlesEnabled) return;
    const pts = pointsRef.current;
    if (!pts) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const px = liveWorld.playerPos.x;
    const py = liveWorld.playerPos.y;
    const pz = liveWorld.playerPos.z;
    const nightF = sharedAtmosphereUniforms.uNightFactor.value;

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const colAttr = geo.attributes.color as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;

    for (let i = 0; i < MOTES_COUNT; i++) {
      const i3 = i * 3;
      const vx = velocities[i3];
      const vy = velocities[i3 + 1];
      const vz = velocities[i3 + 2];

      posArr[i3] = px + baseOffsets[i3] + Math.sin(t * vx + i * 0.7) * 2.4;
      posArr[i3 + 1] = baseOffsets[i3 + 1] + Math.sin(t * vy + i * 1.3) * 0.9;
      posArr[i3 + 2] = pz + baseOffsets[i3 + 2] + Math.cos(t * vz + i * 0.5) * 2.4;

      if (nightF > 0.35) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * (1.8 + (i % 5) * 0.4) + i * 2.1)), 2.2);
        colArr[i3] = 0.92 * pulse;
        colArr[i3 + 1] = 1.0 * pulse;
        colArr[i3 + 2] = 0.45 * pulse;
      } else {
        const glint = 0.5 + 0.5 * Math.sin(t * 0.8 + i);
        colArr[i3] = 0.95 * glint;
        colArr[i3 + 1] = 0.88 * glint;
        colArr[i3 + 2] = 0.65 * glint;
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    mat.size = THREE.MathUtils.lerp(0.32, 0.68, nightF);
    mat.opacity = THREE.MathUtils.lerp(0.3, 0.78, nightF);

    // Update bounded tire-dust, exhaust wisp, wet tire water spray & rain splash pool (zero runtime allocations)
    const st = useGameStore.getState();
    const wetness = weatherSystem.wetness;
    const rainI = weatherSystem.rainIntensity;
    const isDry = wetness < 0.35 && rainI < 0.15;
    const isWet = wetness >= 0.3;
    const vSpeed = st.inVehicle ? Math.abs(liveWorld.bikeSpeed || 0) : 0;
    const fSpeed = !st.inVehicle ? Math.abs(liveWorld.playerSpeed || 0) : 0;
    const yaw = liveWorld.playerYaw;
    const bx = Math.sin(yaw);
    const bz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const pool = poolRef.current;
    if (st.phase === 'playing') {
      const dustOrSprayRate =
        st.inVehicle && vSpeed > 3.2
          ? Math.min(34, vSpeed * (isWet ? 1.45 : 1.1))
          : st.inVehicle && vSpeed <= 3.2
            ? 2.2 // idle exhaust wisps
            : !st.inVehicle && fSpeed > 5.2 && isDry
              ? 4.5 // subtle sprint footstep dust
              : 0;
      const rainSplashRate = rainI > 0.2 ? rainI * 26 : 0;
      const totalRate = dustOrSprayRate + rainSplashRate;
      if (totalRate > 0) {
        spawnAccRef.current += dt * totalRate;
        let safety = 0;
        while (spawnAccRef.current >= 1 && safety < 6) {
          spawnAccRef.current -= 1;
          safety++;
          const slot = pool[writeIdxRef.current];
          writeIdxRef.current = (writeIdxRef.current + 1) % TRAIL_POOL_SIZE;
          const idxSeed = writeIdxRef.current;
          const jitter = Math.sin(t * 27.1 + idxSeed * 4.3);
          const jitter2 = Math.cos(t * 19.7 + idxSeed * 6.1);

          // Decide whether this particle is a ground raindrop splash vs vehicle/foot trail
          const emitRainSplash =
            rainSplashRate > 0 && (dustOrSprayRate <= 0 || idxSeed % 3 === 0);

          if (emitRainSplash) {
            const ang = (idxSeed * 2.39996 + t * 0.7) % (Math.PI * 2);
            const rad = 1.6 + ((idxSeed * 0.37 + Math.abs(jitter)) % 1) * 13.5;
            slot.kind = 3;
            slot.x = px + Math.cos(ang) * rad;
            slot.y = 0.05;
            slot.z = pz + Math.sin(ang) * rad;
            slot.vx = jitter * 0.45;
            slot.vy = 1.05 + Math.abs(jitter2) * 0.65;
            slot.vz = jitter2 * 0.45;
            slot.age = 0;
            slot.life = 0.28 + Math.abs(jitter) * 0.14;
          } else {
            const isExhaust = st.inVehicle && (vSpeed <= 3.2 || (isDry && idxSeed % 3 === 0));
            const isWetSpray = !isExhaust && st.inVehicle && isWet && vSpeed > 3.2;
            slot.kind = isExhaust ? 1 : isWetSpray ? 2 : 0;
            slot.x =
              px +
              bx * (st.inVehicle ? 1.38 : 0.25) +
              rx * (isExhaust ? 0.38 : jitter * (isWetSpray ? 0.68 : 0.52));
            slot.y = py + (isExhaust ? 0.34 : isWetSpray ? 0.18 : 0.14);
            slot.z =
              pz +
              bz * (st.inVehicle ? 1.38 : 0.25) +
              rz * (isExhaust ? 0.38 : jitter * (isWetSpray ? 0.68 : 0.52));
            slot.vx =
              bx * (isExhaust ? 0.8 : isWetSpray ? 1.65 : 0.45) +
              rx * jitter * (isWetSpray ? 0.95 : 0.4);
            slot.vy = isExhaust
              ? 0.52
              : isWetSpray
                ? 1.15 + Math.abs(jitter) * 0.55
                : 0.38 + Math.abs(jitter) * 0.28;
            slot.vz =
              bz * (isExhaust ? 0.8 : isWetSpray ? 1.65 : 0.45) +
              rz * jitter * (isWetSpray ? 0.95 : 0.4);
            slot.age = 0;
            slot.life = isExhaust ? 0.72 : isWetSpray ? 0.46 : 0.88;
          }
        }
      }
    }

    const tPosAttr = trailGeo.attributes.position as THREE.BufferAttribute;
    const tColAttr = trailGeo.attributes.color as THREE.BufferAttribute;
    const tPos = tPosAttr.array as Float32Array;
    const tCol = tColAttr.array as Float32Array;

    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      const p = pool[i];
      const i3 = i * 3;
      if (p.age >= p.life) {
        tPos[i3 + 1] = -999;
        tCol[i3] = 0;
        tCol[i3 + 1] = 0;
        tCol[i3 + 2] = 0;
        continue;
      }
      p.age += dt;
      const frac = Math.min(1, p.age / p.life);
      if (p.kind === 2 || p.kind === 3) {
        p.vy -= 4.2 * dt; // water spray & rain splash arc under gravity
      }
      p.x += p.vx * dt;
      p.y = Math.max(0.02, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.vx *= 0.94;
      p.vz *= 0.94;
      const fade = (1 - frac) * (p.kind === 1 ? 0.65 : p.kind === 3 ? 0.78 : 0.92);
      tPos[i3] = p.x;
      tPos[i3 + 1] = p.y;
      tPos[i3 + 2] = p.z;
      if (p.kind === 1) {
        // Cool faint exhaust wisp
        tCol[i3] = 0.62 * fade;
        tCol[i3 + 1] = 0.64 * fade;
        tCol[i3 + 2] = 0.68 * fade;
      } else if (p.kind === 2) {
        // Silvery translucent wet-road tire water spray
        tCol[i3] = 0.74 * fade;
        tCol[i3 + 1] = 0.82 * fade;
        tCol[i3 + 2] = 0.92 * fade;
      } else if (p.kind === 3) {
        // Crisp cool raindrop ground splash puff
        tCol[i3] = 0.78 * fade;
        tCol[i3 + 1] = 0.86 * fade;
        tCol[i3 + 2] = 0.95 * fade;
      } else {
        // Warm tan North Indian road dust
        tCol[i3] = 0.82 * fade;
        tCol[i3 + 1] = 0.71 * fade;
        tCol[i3 + 2] = 0.56 * fade;
      }
    }
    tPosAttr.needsUpdate = true;
    tColAttr.needsUpdate = true;
  });

  if (!renderSettings.dustParticlesEnabled) return null;

  return (
    <group name="coherent_particles">
      <points ref={pointsRef} geometry={geo} material={mat} frustumCulled={false} />
      <points ref={trailRef} geometry={trailGeo} material={trailMat} frustumCulled={false} />
    </group>
  );
}
