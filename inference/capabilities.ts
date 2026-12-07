// Device Capability Detector (STEP 05). Reports what this browser can run; it decides nothing by
// itself. "WebGPU present" does not mean every model runs on it: backends are enabled per model
// only after measurement (inference/registry.ts).
export interface DeviceCapabilities {
  worker: boolean;
  wasm: boolean;
  simd: boolean;
  /** multi-threaded WASM needs cross-origin isolation (SharedArrayBuffer) */
  threads: boolean;
  webgpu: { present: boolean; adapter: boolean; fallbackAdapter?: boolean; maxBufferMB?: number; shaderF16?: boolean } ;
  offscreenCanvas: boolean;
  cores: number;
  /** navigator.deviceMemory (Chromium only, rounded); null = not reported */
  memoryGB: number | null;
  storage: { quotaMB: number | null; usageMB: number | null; persisted: boolean | null };
  network: { online: boolean; saveData: boolean; effectiveType: string | null };
  platform: { iOS: boolean; safari: boolean; standalone: boolean };
}

// One v128 instruction: the same probe ONNX Runtime uses.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
let cached: Promise<DeviceCapabilities> | undefined;

export function detectCapabilities(refresh = false): Promise<DeviceCapabilities> {
  if (cached && !refresh) return cached;
  return cached = (async () => {
    const nav = (typeof navigator === 'undefined' ? {} : navigator) as Navigator & {
      gpu?: { requestAdapter(o?: object): Promise<null | { isFallbackAdapter?: boolean; features: Set<string>; limits: { maxBufferSize?: number } ; info?: { isFallbackAdapter?: boolean } }> };
      deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string }; standalone?: boolean;
    };
    const wasm = typeof WebAssembly === 'object';
    let simd = false;
    try { simd = wasm && WebAssembly.validate(SIMD_PROBE); } catch { simd = false; }
    const webgpu: DeviceCapabilities['webgpu'] = { present: !!nav.gpu, adapter: false };
    if (nav.gpu) {
      try {
        const adapter = await Promise.race([nav.gpu.requestAdapter(), new Promise<null>(r => setTimeout(() => r(null), 1500))]);
        if (adapter) {
          webgpu.adapter = true;
          webgpu.fallbackAdapter = adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter ?? false;
          webgpu.maxBufferMB = adapter.limits.maxBufferSize ? Math.round(adapter.limits.maxBufferSize / 2 ** 20) : undefined;
          webgpu.shaderF16 = adapter.features.has('shader-f16');
        }
      } catch { /* adapter refused */ }
    }
    let storage: DeviceCapabilities['storage'] = { quotaMB: null, usageMB: null, persisted: null };
    try {
      const est = await nav.storage?.estimate?.();
      storage = { quotaMB: est?.quota ? Math.round(est.quota / 2 ** 20) : null, usageMB: est?.usage !== undefined ? Math.round(est.usage / 2 ** 20) : null,
        persisted: (await nav.storage?.persisted?.()) ?? null };
    } catch { /* not available */ }
    const ua = nav.userAgent ?? '';
    const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
    return {
      worker: typeof Worker !== 'undefined', wasm, simd,
      threads: typeof SharedArrayBuffer !== 'undefined' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true,
      webgpu, offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
      cores: nav.hardwareConcurrency ?? 0, memoryGB: nav.deviceMemory ?? null, storage,
      network: { online: nav.onLine ?? true, saveData: nav.connection?.saveData ?? false, effectiveType: nav.connection?.effectiveType ?? null },
      platform: { iOS, safari: /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg\//.test(ua), standalone: nav.standalone === true || (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches) },
    };
  })();
}
