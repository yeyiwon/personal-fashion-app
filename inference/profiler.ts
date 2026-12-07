// Performance Profiler (STEP 05). Records what actually happened in each inference on this device.
// Values that cannot be measured here are null and shown as "미측정", never estimated.
// Developer access only: window.__belloVision (with ?debug=vision or localStorage bello.debug=vision);
// nothing is shown in the normal UI. Stays on the device.
export interface InferenceRecord {
  /** inference job id, for future remote logs (docs/ai/on-device-vision.md, AWS contract) */
  job: string;
  at: number;
  task: string;
  model: string;
  modelVersion: string;
  modelBytes: number | null;
  backend: string;
  quantization: string;
  cached: boolean | null;
  loadMs: number | null;
  preMs: number | null;
  inferMs: number | null;
  postMs: number | null;
  totalMs: number;
  /** JS heap in MB where the browser reports it (Chromium performance.memory); null elsewhere */
  heapMB: number | null;
  /** main-thread frames longer than 50 ms while the job ran (Long Animation Frames / Long Tasks) */
  longFrames: number | null;
  worstFrameMs: number | null;
  outcome: 'ok' | 'fallback' | 'error' | 'cancelled' | 'superseded';
  error?: string;
  /** requests that left the device for this job (always 0 for on-device inference) */
  externalCalls: number;
}

const KEY = 'bello.vision.profile', LIMIT = 200;
let memory: InferenceRecord[] = [];
function store(): Pick<Storage, 'getItem' | 'setItem'> | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }

export function recordInference(r: InferenceRecord) {
  const s = store();
  try { const list: InferenceRecord[] = s ? JSON.parse(s.getItem(KEY) ?? '[]') : memory; list.push(r); const next = list.slice(-LIMIT); if (s) s.setItem(KEY, JSON.stringify(next)); else memory = next; }
  catch { memory = [...memory, r].slice(-LIMIT); }
}
export function inferenceRecords(): InferenceRecord[] {
  const s = store();
  try { return s ? JSON.parse(s.getItem(KEY) ?? '[]') : memory; } catch { return memory; }
}
export const heapMB = () => { const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory; return m ? Math.round(m.usedJSHeapSize / 2 ** 20) : null; };

/** Watches main-thread long frames while a job runs. Returns null counts where the browser has no API. */
export function watchFrames() {
  let count = 0, worst = 0, supported = false;
  let observer: PerformanceObserver | undefined;
  try {
    const types = typeof PerformanceObserver !== 'undefined' ? PerformanceObserver.supportedEntryTypes ?? [] : [];
    const type = types.includes('long-animation-frame') ? 'long-animation-frame' : types.includes('longtask') ? 'longtask' : '';
    if (type) {
      observer = new PerformanceObserver(list => { for (const e of list.getEntries()) { count++; worst = Math.max(worst, e.duration); } });
      observer.observe({ type, buffered: false }); supported = true;
    }
  } catch { supported = false; }
  return () => { observer?.disconnect(); return supported ? { longFrames: count, worstFrameMs: Math.round(worst) } : { longFrames: null, worstFrameMs: null }; };
}

/** Summary per model/backend for the developer console. */
export function profileSummary(rows = inferenceRecords()) {
  const groups = new Map<string, InferenceRecord[]>();
  for (const r of rows) { const k = `${r.task}·${r.model}·${r.backend}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const med = (a: number[]) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : null; };
  return [...groups].map(([key, list]) => ({
    key, runs: list.length,
    ok: list.filter(r => r.outcome === 'ok').length, fallbacks: list.filter(r => r.outcome === 'fallback').length, errors: list.filter(r => r.outcome === 'error').length,
    cacheHits: list.filter(r => r.cached).length,
    medianTotalMs: med(list.map(r => r.totalMs)), medianInferMs: med(list.map(r => r.inferMs ?? NaN)), medianLoadMs: med(list.filter(r => r.loadMs !== null && !r.cached).map(r => r.loadMs!)),
    longFrames: list.some(r => r.longFrames === null) ? '미측정' : list.reduce((n, r) => n + (r.longFrames ?? 0), 0),
    heapMB: list.some(r => r.heapMB !== null) ? Math.max(...list.map(r => r.heapMB ?? 0)) : '미측정',
    externalCalls: list.reduce((n, r) => n + r.externalCalls, 0),
  }));
}
