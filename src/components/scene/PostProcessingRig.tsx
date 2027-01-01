import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { liveWorld } from '../../systems/liveWorld';
import { sharedAtmosphereUniforms } from '../../systems/pbrMaps';
import { weatherSystem } from '../../systems/weatherSystem';
import { getRenderSettingsSnapshot } from '../../systems/renderSettings';
import { detectLowEndGpu, detectSoftwareWebGl } from '../../systems/softwareGl';
import { useGameStore } from '../../store/useGameStore';

/**
 * Combined post-processing shader pass:
 * 1. Optional lightweight depth-buffer contact AO approximation (8-tap spiral, high tier only).
 * 2. Optional speed-gated edge-masked motion blur (vehicle travel > 14 m/s only; HUD/center crisp).
 * 3. Filmic color grade paired with ACESFilmicToneMapping (neutral daylight, warm golden hour,
 *    cool shadow fill, restrained saturation, stable night visibility).
 */
const CINEMATIC_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.12 },
    uCameraFar: { value: 1800.0 },
    uAoEnabled: { value: 0.0 },
    uAoStrength: { value: 0.22 },
    uBlurAmount: { value: 0.0 },
    uBlurDir: { value: new THREE.Vector2(0.0, 0.0) },
    uNightFactor: { value: 0.0 },
    uGoldenFactor: { value: 0.0 },
    uWarmth: { value: 0.02 },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.04 },
    uVignette: { value: 0.14 },
    uWetness: { value: 0.0 },
    uWetReflections: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uAoEnabled;
    uniform float uAoStrength;
    uniform float uBlurAmount;
    uniform vec2 uBlurDir;
    uniform float uNightFactor;
    uniform float uGoldenFactor;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uWetness;
    uniform float uWetReflections;
    varying vec2 vUv;

    float linearizeDepth(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
    }

    float computeContactAo(vec2 uv) {
      float dCenter = linearizeDepth(texture2D(tDepth, uv).r);
      if (dCenter >= 105.0) return 1.0;
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      float radiusPx = clamp(24.0 / max(dCenter * 0.16, 1.0), 2.5, 11.0);
      float occ = 0.0;
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 0.78539816 + 0.35;
        vec2 off = vec2(cos(ang), sin(ang)) * texel * radiusPx * (0.65 + 0.35 * float(i & 1));
        float dSample = linearizeDepth(texture2D(tDepth, clamp(uv + off, 0.0, 1.0)).r);
        float diff = dCenter - dSample;
        // Clamp range check aggressively so foreground silhouettes never create dark halos
        float rangeOk = smoothstep(0.06, 0.22, diff) * (1.0 - smoothstep(1.35, 3.2, diff));
        occ += rangeOk;
      }
      float distFade = 1.0 - smoothstep(32.0, 105.0, dCenter);
      return 1.0 - (occ * 0.125) * uAoStrength * distFade;
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      // Subtle screen-space contact AO approximation (high tier only; off on low/auto)
      if (uAoEnabled > 0.5) {
        col *= computeContactAo(vUv);
      }

      // Rain-gated High-tier wet-road specular/sky sheen on lower foreground plane (never dry mirrors)
      if (uWetReflections > 0.5 && uWetness > 0.25 && vUv.y < 0.48) {
        float roadBand = 1.0 - smoothstep(0.14, 0.48, vUv.y);
        float dSurf = linearizeDepth(texture2D(tDepth, vUv).r);
        float distMask = smoothstep(2.0, 7.0, dSurf) * (1.0 - smoothstep(28.0, 62.0, dSurf));
        float ripple = 0.68 + 0.32 * sin(vUv.y * 145.0 + vUv.x * 24.0);
        vec3 mirrored = texture2D(tDiffuse, clamp(vec2(vUv.x, 0.88 - vUv.y * 0.58), 0.02, 0.98)).rgb;
        float wetStrength = clamp((uWetness - 0.25) / 0.75, 0.0, 1.0) * roadBand * distMask * ripple;
        vec3 skySheen = mix(vec3(0.42, 0.48, 0.56), vec3(0.32, 0.24, 0.16), uNightFactor);
        col += (mirrored * 0.24 + skySheen * 0.08) * wetStrength;
      }

      // Edge-masked speed blur active ONLY during fast vehicle travel (> 14 m/s)
      if (uBlurAmount > 0.0005) {
        float edgeMask = smoothstep(0.26, 0.80, length(vUv - 0.5));
        if (edgeMask > 0.002) {
          vec2 radial = (vUv - 0.5) * uBlurAmount * 1.35;
          vec2 vel = radial + uBlurDir * uBlurAmount * 0.6;
          vec2 stepVec = vel * edgeMask * 0.24;
          vec3 acc = col * 0.38;
          acc += texture2D(tDiffuse, clamp(vUv + stepVec * 1.0, 0.0, 1.0)).rgb * 0.19;
          acc += texture2D(tDiffuse, clamp(vUv - stepVec * 1.0, 0.0, 1.0)).rgb * 0.19;
          acc += texture2D(tDiffuse, clamp(vUv + stepVec * 2.0, 0.0, 1.0)).rgb * 0.12;
          acc += texture2D(tDiffuse, clamp(vUv - stepVec * 2.0, 0.0, 1.0)).rgb * 0.12;
          col = acc;
        }
      }

      // Neutral daylight white balance, cool sky shadow fill, warm golden sandstone highlights
      vec3 dayShadow = vec3(0.97, 0.99, 1.025);
      vec3 nightShadow = vec3(0.90, 0.95, 1.07);
      vec3 shadowTint = mix(dayShadow, nightShadow, uNightFactor);

      vec3 dayHigh = vec3(1.0 + uWarmth, 1.0 + uWarmth * 0.32, 1.0 - uWarmth * 0.28);
      vec3 goldHigh = vec3(1.08, 1.02, 0.92);
      vec3 nightHigh = vec3(0.98, 1.0, 1.05);
      vec3 highTint = mix(dayHigh, goldHigh, uGoldenFactor);
      highTint = mix(highTint, nightHigh, uNightFactor);

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 gradeTint = mix(shadowTint, highTint, smoothstep(0.18, 0.82, luma));
      col *= gradeTint;

      col = mix(vec3(luma), col, uSaturation);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 16.0);

      // Gentle filmic lift at night so shadows never crush to unreadable black
      col += vec3(0.008, 0.011, 0.018) * uNightFactor;

      float dist = length(vUv - 0.5);
      float vig = smoothstep(0.48, 0.96, dist);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Full-screen hardware post-processing pipeline with context-loss recovery & direct render fallback.
 * Skipped on software WebGL, low-end integrated GPUs, or 'performance' graphics preset.
 */
export function PostProcessingRig({
  enabled,
  restoreKey = 0,
}: {
  enabled: boolean;
  restoreKey?: number;
}) {
  const { gl, scene, camera, size } = useThree();
  const prevQuatRef = useRef(new THREE.Quaternion());
  const curDirRef = useRef(new THREE.Vector2());
  const blurSmoothRef = useRef(0);

  const isLowEnd = useMemo(() => detectLowEndGpu() || detectSoftwareWebGl(), []);

  const pipeline = useMemo(() => {
    const rawCtx = gl.getContext();
    if (!enabled || !rawCtx || rawCtx.isContextLost()) return null;
    try {
      const safeW = Math.max(2, size.width);
      const safeH = Math.max(2, size.height);
      const pr = Math.min(gl.getPixelRatio(), 2);
      const rtW = Math.max(2, Math.floor(safeW * pr));
      const rtH = Math.max(2, Math.floor(safeH * pr));
      const supportsHalfFloat =
        gl.capabilities.isWebGL2 || Boolean(rawCtx.getExtension('OES_texture_half_float_linear'));
      const supportsDepthTex = gl.capabilities.isWebGL2;

      const depthTexture = supportsDepthTex && !isLowEnd ? new THREE.DepthTexture(rtW, rtH) : null;
      if (depthTexture) {
        depthTexture.format = THREE.DepthFormat;
        depthTexture.type = THREE.UnsignedShortType;
      }

      const renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
        type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture: depthTexture ?? undefined,
      });

      const composer = new EffectComposer(gl, renderTarget);
      // Explicit targets are already in physical pixels. Avoid a second DPR multiplier.
      composer.setPixelRatio(1);
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, safeW * 0.5), Math.max(1, safeH * 0.5)),
        0.14,
        0.32,
        1.08,
      );
      const cinePass = new ShaderPass(CINEMATIC_SHADER);
      if (depthTexture) {
        cinePass.uniforms.tDepth.value = depthTexture;
      }
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(cinePass);
      composer.addPass(outputPass);
      return { composer, renderTarget, depthTexture, bloomPass, cinePass, outputPass };
    } catch (err) {
      console.warn('[MIRZAPUR] PostProcessingRig init failed, falling back to direct render:', err);
      return null;
    }
  }, [enabled, gl, scene, camera, restoreKey, isLowEnd]);

  const currentDpr = gl.getPixelRatio();
  useEffect(() => {
    if (!pipeline || size.width < 2 || size.height < 2) return;
    const pr = Math.min(gl.getPixelRatio(), 2);
    pipeline.composer.setSize(Math.max(2,Math.floor(size.width*pr)), Math.max(2,Math.floor(size.height*pr)));
    pipeline.bloomPass.resolution.set(
      Math.max(1, size.width * 0.5),
      Math.max(1, size.height * 0.5),
    );
    pipeline.cinePass.uniforms.uResolution.value.set(
      Math.max(2, Math.floor(size.width * pr)),
      Math.max(2, Math.floor(size.height * pr)),
    );
  }, [pipeline, gl, size.width, size.height, currentDpr]);

  useEffect(() => {
    return () => {
      pipeline?.depthTexture?.dispose();
      pipeline?.bloomPass.dispose();
      pipeline?.cinePass.dispose();
      pipeline?.outputPass.dispose();
      pipeline?.composer.dispose();
    };
  }, [pipeline]);

  // Run at priority 1 so EffectComposer owns the final frame when active
  useFrame((_, rawDelta) => {
    const rawCtx = gl.getContext();
    if (rawCtx && rawCtx.isContextLost()) return;
    if (!pipeline || size.width < 2 || size.height < 2) {
      gl.render(scene, camera);
      return;
    }

    const dt = Math.min(rawDelta, 0.05);
    const angDelta = Math.min(0.25, prevQuatRef.current.angleTo(camera.quaternion));
    prevQuatRef.current.copy(camera.quaternion);

    const rs = getRenderSettingsSnapshot();
    const st = useGameStore.getState();
    const speed = st.inVehicle ? Math.abs(liveWorld.bikeSpeed || 0) : 0;
    const targetBlur =
      rs.motionBlurEnabled && speed > 14
        ? THREE.MathUtils.clamp((speed - 14) / 36, 0, 1) * 0.0075
        : 0.0;

    blurSmoothRef.current = THREE.MathUtils.lerp(
      blurSmoothRef.current,
      targetBlur,
      Math.min(1, dt * 10),
    );
    curDirRef.current.set(angDelta > 0.002 ? 0.35 : 0, 0);

    const cine = pipeline.cinePass.uniforms;
    const nightF = sharedAtmosphereUniforms.uNightFactor.value;
    const hour = st.gameClock.hour;
    const isGoldenEvening = hour >= 16.7 && hour < 18.7;
    const isGoldenMorning = hour >= 5.6 && hour < 7.8;
    const goldenF = isGoldenEvening
      ? Math.sin(((hour - 16.7) / 2.0) * Math.PI)
      : isGoldenMorning
        ? Math.sin(((hour - 5.6) / 2.2) * Math.PI) * 0.65
        : 0.0;

    const allowAo = Boolean(pipeline.depthTexture) && rs.ssaoEnabled && st.settings.graphicsQuality === 'high';
    cine.uAoEnabled.value = allowAo ? 1.0 : 0.0;
    cine.uAoStrength.value = 0.22;
    if (camera instanceof THREE.PerspectiveCamera) {
      cine.uCameraNear.value = camera.near;
      cine.uCameraFar.value = camera.far;
    }

    cine.uBlurAmount.value = blurSmoothRef.current;
    cine.uBlurDir.value.copy(curDirRef.current);
    cine.uNightFactor.value = nightF;
    cine.uGoldenFactor.value = goldenF;
    cine.uWarmth.value = st.settings.timeOfDay === 'dusk' ? 0.07 : isGoldenEvening ? 0.05 : 0.015;

    const isWetOrFog =
      st.weather === 'rain' || st.weather === 'monsoon' || st.weather === 'fog';
    const flash = sharedAtmosphereUniforms.uLightningFlash.value;
    cine.uWetness.value = weatherSystem.wetness;
    cine.uWetReflections.value =
      Boolean(pipeline.depthTexture) &&
      rs.reflectionsEnabled &&
      st.settings.graphicsQuality === 'high' &&
      weatherSystem.wetness > 0.25
        ? 1.0
        : 0.0;
    cine.uSaturation.value =
      st.weather === 'monsoon' ? 0.89 : isWetOrFog ? 0.96 : nightF > 0.5 ? 1.02 : 1.05;
    cine.uContrast.value =
      (nightF > 0.5 ? 1.06 : 1.04) + sharedAtmosphereUniforms.uStormIntensity.value * 0.03;

    pipeline.bloomPass.strength = (nightF > 0.5 ? 0.24 : 0.14) + flash * 0.18;

    try {
      pipeline.composer.render();
    } catch {
      gl.render(scene, camera);
    }
  }, 1);

  return null;
}
