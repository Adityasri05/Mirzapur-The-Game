export interface WebGlDiagnostics {
  available: boolean;
  version: 'webgl2' | 'webgl1' | 'none';
  isSoftwareGl: boolean;
  isLowEndGpu: boolean;
  renderer: string;
  maxTextureSize: number;
  reason: string;
}

let cachedIsSoftwareGl: boolean | null = null;
let cachedIsLowEndGpu: boolean | null = null;
let cachedWebGlAvailable: boolean | null = null;
let cachedWebGlVersion: 'webgl2' | 'webgl1' | 'none' = 'none';
let cachedRendererInfo = '';
let cachedMaxTextureSize = 4096;
let cachedReason = '';

function probeWebGl() {
  if (
    cachedIsSoftwareGl !== null &&
    cachedIsLowEndGpu !== null &&
    cachedWebGlAvailable !== null
  ) {
    return;
  }
  if (typeof document === 'undefined') {
    cachedWebGlAvailable = true;
    cachedWebGlVersion = 'webgl2';
    cachedIsSoftwareGl = false;
    cachedIsLowEndGpu = false;
    cachedRendererInfo = 'headless';
    cachedMaxTextureSize = 4096;
    cachedReason = 'Non-browser environment (probe skipped).';
    return;
  }
  try {
    const canvas = document.createElement('canvas');
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    let ver: 'webgl2' | 'webgl1' | 'none' = 'none';

    try {
      gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
      if (gl) ver = 'webgl2';
    } catch {
      gl = null;
    }

    if (!gl) {
      try {
        gl =
          canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
          (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
        if (gl) ver = 'webgl1';
      } catch {
        gl = null;
      }
    }

    if (!gl) {
      cachedWebGlAvailable = false;
      cachedWebGlVersion = 'none';
      cachedIsSoftwareGl = true;
      cachedIsLowEndGpu = true;
      cachedRendererInfo = 'unavailable';
      cachedMaxTextureSize = 0;
      cachedReason =
        'Browser returned no WebGL2 or WebGL1 context. Hardware acceleration may be disabled, blocked by browser policy, or unavailable in this preview container.';
      return;
    }

    cachedWebGlAvailable = true;
    cachedWebGlVersion = ver;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || 'unknown');
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
    cachedRendererInfo = gpu;
    cachedMaxTextureSize = maxTex;
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    const lowGpuPattern =
      /Intel.*(HD|UHD|Iris|Graphics)|Mesa.*Intel|Mali|Adreno\s*[23456]|PowerVR|VideoCore|V3D|virgl/i.test(
        gpu,
      );
    const lowCpuCores =
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency > 0 &&
      navigator.hardwareConcurrency <= 4;

    cachedIsSoftwareGl = isSw;
    cachedIsLowEndGpu = isSw || lowGpuPattern || maxTex <= 4096 || lowCpuCores;
    cachedReason = isSw
      ? `Software WebGL renderer active (${gpu}). Visual quality scaled down for responsiveness.`
      : lowGpuPattern
        ? `Integrated/mobile GPU detected (${gpu}). Balanced budget defaults applied.`
        : `Hardware ${ver.toUpperCase()} ready (${gpu}).`;
  } catch (err) {
    console.warn('[MIRZAPUR] WebGL capability probe threw:', err);
    cachedWebGlAvailable = false;
    cachedWebGlVersion = 'none';
    cachedIsSoftwareGl = true;
    cachedIsLowEndGpu = true;
    cachedRendererInfo = 'probe-error';
    cachedMaxTextureSize = 0;
    cachedReason =
      err instanceof Error
        ? `WebGL probe failed: ${err.message}`
        : 'WebGL probe threw an unexpected browser exception.';
  }
}

export function resetWebGlProbe(): void {
  cachedIsSoftwareGl = null;
  cachedIsLowEndGpu = null;
  cachedWebGlAvailable = null;
  cachedWebGlVersion = 'none';
  cachedRendererInfo = '';
  cachedMaxTextureSize = 4096;
  cachedReason = '';
}

export function getWebGlDiagnostics(): WebGlDiagnostics {
  probeWebGl();
  return {
    available: Boolean(cachedWebGlAvailable),
    version: cachedWebGlVersion,
    isSoftwareGl: Boolean(cachedIsSoftwareGl),
    isLowEndGpu: Boolean(cachedIsLowEndGpu),
    renderer: cachedRendererInfo,
    maxTextureSize: cachedMaxTextureSize,
    reason: cachedReason,
  };
}

export function isWebGlAvailable(): boolean {
  probeWebGl();
  return Boolean(cachedWebGlAvailable);
}

export function getWebGlRendererInfo(): string {
  probeWebGl();
  return cachedRendererInfo;
}

export function getMaxWebGlTextureSize(): number {
  probeWebGl();
  return cachedMaxTextureSize;
}

/**
 * Probes the WebGL2 unmasked renderer string to detect software rasterizers
 * (SwiftShader, llvmpipe, WARP) for rendering-cost scaling only.
 * Never changes scene geometry, objects, layout, or game logic.
 */
export function detectSoftwareWebGl(): boolean {
  probeWebGl();
  return Boolean(cachedIsSoftwareGl);
}

/**
 * Detects integrated/low-end GPUs (Intel HD/UHD/Iris, mobile Mali/Adreno, <=4K texture limit)
 * to tune soft-shadow resolution, DPR, and heavy post-FX without altering gameplay or geometry.
 */
export function detectLowEndGpu(): boolean {
  probeWebGl();
  return Boolean(cachedIsLowEndGpu);
}
