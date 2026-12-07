// BELLO Vision runtime (STEP 05): which backend serves each vision task on this device, the
// fallback controller, and the developer console. Selection runs on the shared runtime policy
// (inference/runtimeRouter.ts, also used by STEP 03 language models).
//
// subject-mask backends, in order:
//   apple-vision  native shell only (poc/native-capacitor); not in the web build
//   mac-local     Apple Vision through the Mac dev server (/api/room-vision); localhost only
//   wasm          U2NETP on ONNX Runtime Web in a worker (adopted, measured)
//   webgpu        registered but disabled: not measured on a real device (docs/ai/on-device-vision.md)
// When none is available, separatePhoto keeps its backdrop heuristic and asks the person to check.
// Photos never leave the device on any of these paths; an external backend would need consent.
import { RuntimeRouter, type RuntimeProfile } from './runtimeRouter';
import { detectCapabilities } from './capabilities';
import { MODELS, ORT_RUNTIME } from './registry';
import { inferenceRecords, profileSummary } from './profiler';
import type { VisionFailure } from '../subjectMask';

export interface VisionBackend { id: string; label: string; available(signal: AbortSignal): Promise<boolean> }
const onThisMac = () => typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);
const nativeVision = () => (globalThis as { Capacitor?: { Plugins?: Record<string, unknown> } }).Capacitor?.Plugins?.BelloVision;

const profiles: RuntimeProfile<VisionBackend>[] = [
  { kind: 'device-native', adapter: { id: 'apple-vision', label: 'Apple Vision (네이티브)', available: async () => !!nativeVision() }, cost: 'free', external: false, priority: 5 },
  { kind: 'mac-local', adapter: { id: 'mac-local', label: 'Mac Apple Vision', available: async signal => onThisMac() && await fetch('/api/room-vision', { signal }).then(r => r.json()).then(r => r.available === true).catch(() => false) }, cost: 'free', external: false, priority: 8 },
  { kind: 'browser', adapter: { id: 'u2netp-wasm', label: 'U2NETP · WASM', available: async () => { const c = await detectCapabilities(); return c.worker && c.wasm; } }, cost: 'free', external: false, priority: 10 },
  { kind: 'browser', adapter: { id: 'u2netp-webgpu', label: 'U2NETP · WebGPU', available: async () => (await detectCapabilities()).webgpu.adapter }, cost: 'free', external: false, priority: 9,
    disabled: '실기기(iPhone Safari) 측정 전. 이 환경에는 GPU가 없고, ORT WebGPU의 Safari 26.0.1 초기화 실패 보고가 있다.' },
];
export const visionRouter = new RuntimeRouter(profiles, { externalConsent: false });

/** The on-device mask model this request may use now, or null to go straight to the heuristic. */
export async function maskBackend(signal: AbortSignal) {
  const pick = await visionRouter.pick(signal, p => p.adapter.id.startsWith('u2netp'));
  return pick?.profile.adapter.id ?? null;
}

/**
 * Fallback controller: failures that will repeat right away (no memory, damaged or missing files,
 * unsupported runtime, crash) take the model out for a short while, so the next photo does not wait
 * for the same failure. Cancellation and a single slow run do not.
 */
export function reportMaskFailure(backend: string, code: VisionFailure | string) {
  if (['memory', 'integrity', 'unsupported', 'crash', 'download', 'offline'].includes(code)) visionRouter.markFailed(backend);
}

/** Developer console: window.__belloVision, enabled by ?debug=vision or localStorage bello.debug=vision. */
export function installVisionConsole() {
  if (typeof window === 'undefined') return;
  let enabled = false;
  try { enabled = new URLSearchParams(location.search).get('debug') === 'vision' || localStorage.getItem('bello.debug') === 'vision'; } catch { enabled = false; }
  if (!enabled) return;
  (window as unknown as { __belloVision: unknown }).__belloVision = {
    capabilities: () => detectCapabilities(true),
    backends: () => visionRouter.status(),
    models: () => MODELS.map(m => ({ id: m.id, task: m.task, status: m.status, mb: +(m.files.reduce((n, f) => n + f.bytes, 0) / 2 ** 20).toFixed(1), backends: m.backends, quantization: m.quantization, license: m.license, decision: m.decision })),
    runtimeMB: +(ORT_RUNTIME.reduce((n, f) => n + f.bytes, 0) / 2 ** 20).toFixed(1),
    records: inferenceRecords,
    summary: () => profileSummary(),
    cache: async () => {
      const out: { name: string; entries: number; mb: number }[] = [];
      for (const name of await caches.keys()) if (name.startsWith('bello-vision-')) {
        const c = await caches.open(name); let bytes = 0; const keys = await c.keys();
        for (const k of keys) bytes += (await (await c.match(k))?.arrayBuffer())?.byteLength ?? 0;
        out.push({ name, entries: keys.length, mb: +(bytes / 2 ** 20).toFixed(1) });
      }
      return out;
    },
  };
}
