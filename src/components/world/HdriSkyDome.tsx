import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useGameStore } from '../../store/useGameStore';
import { liveWorld } from '../../systems/liveWorld';
import { sharedAtmosphereUniforms } from '../../systems/pbrMaps';

/**
 * Generates an original procedural equirectangular HDR-like DataTexture for Image-Based
 * Lighting (IBL) via PMREMGenerator (explicitly procedural — no external HDRI downloads).
 * Prefers HalfFloatType (WebGL2 core & low-end GPU safe) over raw FloatType so
 * GPUs without OES_texture_float_linear never produce black PMREM cubemaps, with
 * an UnsignedByteType fallback for restricted contexts.
 */
function buildProceduralHdri(
  mode: 'day' | 'golden' | 'night',
  useHalfFloat: boolean,
): THREE.DataTexture {
  const width = 256;
  const height = 128;
  const halfData = useHalfFloat ? new Uint16Array(width * height * 4) : null;
  const byteData = !useHalfFloat ? new Uint8Array(width * height * 4) : null;

  const sunDir = new THREE.Vector3(0.55, 0.42, 0.72).normalize();
  const goldSunDir = new THREE.Vector3(-0.92, 0.16, 0.34).normalize();
  const moonDir = new THREE.Vector3(0.45, 0.56, -0.69).normalize();
  const dir = new THREE.Vector3();

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const phi = (1.0 - v) * Math.PI; // 0 = zenith, PI = nadir
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const theta = u * Math.PI * 2;
      dir.set(sinPhi * Math.cos(theta), cosPhi, sinPhi * Math.sin(theta));
      const idx = (y * width + x) * 4;

      let r = 0;
      let g = 0;
      let b = 0;

      if (mode === 'day') {
        const up = Math.max(0, dir.y);
        const horiz = Math.pow(1 - up, 3.2);
        if (dir.y >= 0) {
          r = THREE.MathUtils.lerp(0.24, 0.92, horiz);
          g = THREE.MathUtils.lerp(0.58, 1.04, horiz);
          b = THREE.MathUtils.lerp(1.25, 1.18, horiz);
          const sunDot = Math.max(0, dir.dot(sunDir));
          const mie = Math.pow(sunDot, 12) * 1.4;
          const disc = Math.pow(sunDot, 220) * 9.5;
          r += mie * 1.1 + disc * 1.4;
          g += mie * 0.92 + disc * 1.25;
          b += mie * 0.65 + disc * 0.95;
        } else {
          const down = Math.min(1, -dir.y * 2.5);
          r = THREE.MathUtils.lerp(0.45, 0.16, down);
          g = THREE.MathUtils.lerp(0.52, 0.24, down);
          b = THREE.MathUtils.lerp(0.46, 0.13, down);
        }
      } else if (mode === 'golden') {
        const up = Math.max(0, dir.y);
        const horiz = Math.pow(1 - up, 2.3);
        if (dir.y >= 0) {
          r = THREE.MathUtils.lerp(0.24, 1.18, horiz);
          g = THREE.MathUtils.lerp(0.36, 0.68, horiz);
          b = THREE.MathUtils.lerp(0.68, 0.34, horiz);
          const sunDot = Math.max(0, dir.dot(goldSunDir));
          const mie = Math.pow(sunDot, 9) * 1.9;
          const disc = Math.pow(sunDot, 190) * 10.5;
          r += mie * 1.35 + disc * 1.65;
          g += mie * 0.78 + disc * 1.05;
          b += mie * 0.32 + disc * 0.48;
        } else {
          const down = Math.min(1, -dir.y * 2.4);
          r = THREE.MathUtils.lerp(0.48, 0.15, down);
          g = THREE.MathUtils.lerp(0.34, 0.12, down);
          b = THREE.MathUtils.lerp(0.22, 0.11, down);
        }
      } else {
        const up = Math.max(0, dir.y);
        const horiz = Math.pow(1 - up, 3.5);
        if (dir.y >= 0) {
          r = THREE.MathUtils.lerp(0.018, 0.14, horiz);
          g = THREE.MathUtils.lerp(0.032, 0.13, horiz);
          b = THREE.MathUtils.lerp(0.095, 0.24, horiz);

          const band = Math.exp(-Math.pow((dir.x * 0.65 - dir.y * 0.45 + dir.z * 0.25) * 4.5, 2));
          r += band * 0.045;
          g += band * 0.06;
          b += band * 0.12;

          const mDot = Math.max(0, dir.dot(moonDir));
          const mHalo = Math.pow(mDot, 14) * 0.55;
          const mDisc = Math.pow(mDot, 260) * 5.2;
          r += mHalo * 0.72 + mDisc * 1.05;
          g += mHalo * 0.85 + mDisc * 1.15;
          b += mHalo * 1.15 + mDisc * 1.35;

          const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
          const f = hash - Math.floor(hash);
          if (f > 0.9965 && up > 0.08) {
            const bright = ((f - 0.9965) / 0.0035) * 4.5;
            r += bright * 0.9;
            g += bright * 0.95;
            b += bright * 1.1;
          }
        } else {
          r = 0.05;
          g = 0.048;
          b = 0.055;
        }
      }

      if (halfData) {
        halfData[idx] = THREE.DataUtils.toHalfFloat(Math.min(16, Math.max(0, r)));
        halfData[idx + 1] = THREE.DataUtils.toHalfFloat(Math.min(16, Math.max(0, g)));
        halfData[idx + 2] = THREE.DataUtils.toHalfFloat(Math.min(16, Math.max(0, b)));
        halfData[idx + 3] = THREE.DataUtils.toHalfFloat(1.0);
      } else if (byteData) {
        // Tone-compress HDR into sRGB byte fallback when half-float linear filtering is unavailable
        byteData[idx] = Math.min(255, Math.round((r / (1 + r)) * 255));
        byteData[idx + 1] = Math.min(255, Math.round((g / (1 + g)) * 255));
        byteData[idx + 2] = Math.min(255, Math.round((b / (1 + b)) * 255));
        byteData[idx + 3] = 255;
      }
    }
  }

  const tex = halfData
    ? new THREE.DataTexture(halfData, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
    : new THREE.DataTexture(byteData!, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  if (!halfData) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNightFactor;
  uniform float uTwilight;
  uniform float uRainFactor;
  uniform float uStormFactor;
  uniform float uLightningFlash;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  varying vec3 vWorldDir;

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
      s += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, 0.0, 1.0);
    float horiz = pow(1.0 - up, 3.0);

    vec3 dayZenith = vec3(0.18, 0.48, 0.88);
    vec3 dayHoriz = vec3(0.68, 0.84, 0.96);
    vec3 daySky = mix(dayZenith, dayHoriz, horiz);

    vec3 twiZenith = vec3(0.22, 0.31, 0.56);
    vec3 twiHoriz = vec3(0.98, 0.62, 0.32);
    vec3 twiSky = mix(twiZenith, twiHoriz, pow(1.0 - up, 2.0));

    vec3 nightZenith = vec3(0.015, 0.032, 0.085);
    vec3 nightHoriz = vec3(0.068, 0.095, 0.165);
    vec3 nightSky = mix(nightZenith, nightHoriz, horiz);

    vec3 sky = mix(daySky, twiSky, uTwilight);
    sky = mix(sky, nightSky, uNightFactor);

    vec3 overcastCol = mix(vec3(0.36, 0.42, 0.48), vec3(0.14, 0.18, 0.25), uStormFactor);
    sky = mix(sky, overcastCol * (1.0 - uNightFactor * 0.68), clamp(uRainFactor * 0.58 + uStormFactor * 0.34, 0.0, 0.92));

    if (dir.y > 0.015) {
      vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * (0.012 + uStormFactor * 0.025), uTime * 0.005);
      float c = fbm(cloudUv);
      float cloudMask = smoothstep(0.46 - uRainFactor * 0.22 - uStormFactor * 0.14, 0.78, c) * smoothstep(0.015, 0.22, dir.y);
      vec3 cloudDay = vec3(0.98, 0.97, 0.95);
      vec3 cloudTwi = vec3(1.0, 0.72, 0.48);
      vec3 cloudNight = vec3(0.14, 0.18, 0.28);
      vec3 cloudCol = mix(cloudDay, cloudTwi, uTwilight);
      cloudCol = mix(cloudCol, cloudNight, uNightFactor);
      cloudCol = mix(cloudCol, vec3(0.18, 0.22, 0.28), uStormFactor * 0.78);
      cloudCol += vec3(0.75, 0.88, 1.0) * uLightningFlash * (0.55 + c * 0.9);
      sky = mix(sky, cloudCol, clamp(cloudMask * (0.58 + uRainFactor * 0.26 + uStormFactor * 0.18), 0.0, 0.96));
    }

    sky += vec3(0.55, 0.72, 0.95) * uLightningFlash * 0.42 * (0.35 + up * 0.65);

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunVisibility = (1.0 - uNightFactor * 0.95) * (1.0 - uRainFactor * 0.72) * (1.0 - uStormFactor * 0.85);
    vec3 sunCol = mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.62, 0.28), uTwilight);
    sky += sunCol * (pow(sunDot, 10.0) * 0.28 + pow(sunDot, 420.0) * 2.8) * sunVisibility;

    if (uNightFactor > 0.02 && dir.y > 0.01) {
      float mw = exp(-pow((dir.x * 0.65 - dir.y * 0.4 + dir.z * 0.22) * 5.0, 2.0));
      float mwTex = fbm(dir.xz * 4.5 + dir.y * 3.0);
      sky += vec3(0.055, 0.075, 0.15) * mw * (0.4 + mwTex * 0.8) * uNightFactor * (1.0 - uRainFactor * 0.88);

      float mDot = max(dot(dir, normalize(uMoonDir)), 0.0);
      sky += vec3(0.76, 0.85, 1.0) * (pow(mDot, 22.0) * 0.24 + pow(mDot, 680.0) * 2.4) * uNightFactor * (1.0 - uStormFactor * 0.7);

      vec2 starCell = floor(dir.xz / (dir.y + 0.12) * 65.0);
      float sr = hash(starCell);
      if (sr > 0.986) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + sr * 120.0);
        float starBright = smoothstep(0.986, 1.0, sr) * twinkle * smoothstep(0.02, 0.25, dir.y);
        sky += vec3(0.88, 0.92, 1.0) * starBright * 1.35 * uNightFactor * (1.0 - uRainFactor * 0.95);
      }
    }

    if (dir.y < 0.0) {
      vec3 below = mix(vec3(0.32, 0.44, 0.26), vec3(0.04, 0.06, 0.08), uNightFactor);
      sky = mix(sky, below, smoothstep(0.0, -0.25, dir.y));
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export function HdriSkyDome({ restoreKey = 0 }: { restoreKey?: number }) {
  const { gl, scene } = useThree();
  const domeRef = useRef<THREE.Mesh>(null);
  const envModeRef = useRef<'day' | 'golden' | 'night' | null>(null);

  const envTargets = useMemo(() => {
    const rawCtx = gl.getContext();
    if (!rawCtx || rawCtx.isContextLost()) return null;

    const pmrem = new THREE.PMREMGenerator(gl);
    try {
      const canHalfFloatLinear =
        gl.capabilities.isWebGL2 || Boolean(rawCtx.getExtension('OES_texture_half_float_linear'));
      pmrem.compileEquirectangularShader();
      const dayHdri = buildProceduralHdri('day', canHalfFloatLinear);
      const goldenHdri = buildProceduralHdri('golden', canHalfFloatLinear);
      const nightHdri = buildProceduralHdri('night', canHalfFloatLinear);
      const dayRT = pmrem.fromEquirectangular(dayHdri);
      const goldenRT = pmrem.fromEquirectangular(goldenHdri);
      const nightRT = pmrem.fromEquirectangular(nightHdri);
      dayHdri.dispose();
      goldenHdri.dispose();
      nightHdri.dispose();
      return { day: dayRT, golden: goldenRT, night: nightRT };
    } catch (err) {
      console.warn('[MIRZAPUR] Equirectangular PMREM failed, falling back to RoomEnvironment:', err);
      try {
        const roomEnv = new RoomEnvironment();
        const fallbackRT = pmrem.fromScene(roomEnv, 0.04);
        roomEnv.dispose();
        return { day: fallbackRT, golden: fallbackRT, night: fallbackRT };
      } catch {
        return null;
      }
    } finally {
      pmrem.dispose();
    }
  }, [gl, restoreKey]);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNightFactor: { value: 0 },
          uTwilight: { value: 0 },
          uRainFactor: { value: 0 },
          uStormFactor: { value: 0 },
          uLightningFlash: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
          uMoonDir: { value: new THREE.Vector3(0.45, 0.56, -0.69).normalize() },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  useEffect(() => {
    if (envTargets) {
      scene.environment = envTargets.day.texture;
      envModeRef.current = 'day';
    }
    return () => {
      scene.environment = null;
      if (envTargets) {
        envTargets.day.dispose();
        if (envTargets.golden !== envTargets.day) {
          envTargets.golden.dispose();
        }
        if (envTargets.night !== envTargets.day && envTargets.night !== envTargets.golden) {
          envTargets.night.dispose();
        }
      }
    };
  }, [envTargets, scene]);

  useEffect(() => {
    return () => {
      skyMat.dispose();
    };
  }, [skyMat]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    skyMat.uniforms.uTime.value += dt;
    sharedAtmosphereUniforms.uTime.value += dt;

    const st = useGameStore.getState();
    const hour = st.gameClock.hour;
    const isNight = hour >= 19.6 || hour < 5.4;
    const targetNight = isNight
      ? 1.0
      : hour >= 18.0
        ? (hour - 18.0) / 1.6
        : hour < 6.6
          ? 1.0 - (hour - 5.4) / 1.2
          : 0.0;
    const targetTwi =
      hour >= 16.8 && hour < 19.6
        ? Math.sin(((hour - 16.8) / 2.8) * Math.PI)
        : hour >= 5.2 && hour < 7.6
          ? Math.sin(((hour - 5.2) / 2.4) * Math.PI)
          : 0.0;

    skyMat.uniforms.uNightFactor.value = THREE.MathUtils.lerp(
      skyMat.uniforms.uNightFactor.value,
      THREE.MathUtils.clamp(targetNight, 0, 1),
      Math.min(1, dt * 3),
    );
    skyMat.uniforms.uTwilight.value = THREE.MathUtils.lerp(
      skyMat.uniforms.uTwilight.value,
      THREE.MathUtils.clamp(targetTwi, 0, 1),
      Math.min(1, dt * 3),
    );
    skyMat.uniforms.uRainFactor.value = sharedAtmosphereUniforms.uRainIntensity.value;
    skyMat.uniforms.uStormFactor.value = sharedAtmosphereUniforms.uStormIntensity.value;
    skyMat.uniforms.uLightningFlash.value = sharedAtmosphereUniforms.uLightningFlash.value;

    sharedAtmosphereUniforms.uNightFactor.value = skyMat.uniforms.uNightFactor.value;

    const angle = ((hour - 6) / 12) * Math.PI;
    skyMat.uniforms.uSunDir.value
      .set(Math.cos(angle) * 0.9, Math.max(0.08, Math.sin(angle) * 0.85), 0.35)
      .normalize();
    sharedAtmosphereUniforms.uSunDir.value.copy(
      targetNight > 0.65 ? skyMat.uniforms.uMoonDir.value : skyMat.uniforms.uSunDir.value,
    );

    if (envTargets) {
      const desiredMode: 'day' | 'golden' | 'night' =
        targetNight > 0.56 ? 'night' : targetTwi > 0.34 ? 'golden' : 'day';
      if (desiredMode !== envModeRef.current) {
        envModeRef.current = desiredMode;
        scene.environment = envTargets[desiredMode].texture;
      }
    }

    if (domeRef.current) {
      domeRef.current.position.set(liveWorld.playerPos.x, 0, liveWorld.playerPos.z);
    }
  });

  return (
    <mesh ref={domeRef} material={skyMat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1280, 40, 22]} />
    </mesh>
  );
}
