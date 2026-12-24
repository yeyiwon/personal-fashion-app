// Runs pixel jobs in one module worker so the UI keeps its frames while a photo is processed.
// One worker, created on first use, ended after 30 s idle. If it cannot start or crashes, the same
// functions run inline (the previous behaviour), so a photo never fails because of the worker.
import { prepareMatte, finishMatte, type PrepareIn, type PrepareOut, type FinishIn, type FinishOut } from './pixelJobs';

let worker: Worker | null = null, broken = false, idle: ReturnType<typeof setTimeout> | undefined, next = 0;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
export const pixelStats = { worker: 0, inline: 0, failures: 0 };

/** Phones can end a worker silently when memory runs low, so no answer counts as a crash too. */
const SILENT_MS = 20_000;
function drop() { broken = true; pixelStats.failures++; const jobs = [...pending.values()]; pending.clear(); worker?.terminate(); worker = null; for (const j of jobs) j.reject(Error('pixel worker crashed')); }

function start() {
  if (broken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./pixelWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; out?: unknown; error?: string }>) => {
      const job = pending.get(e.data.id); if (!job) return; pending.delete(e.data.id);
      if (e.data.error) job.reject(Error(e.data.error)); else job.resolve(e.data.out);
    };
    worker.onerror = drop;
    return worker;
  } catch { broken = true; return null; }
}
function run<T>(kind: 'prepare' | 'finish', input: PrepareIn | FinishIn, inline: () => T): Promise<T> {
  const w = start();
  if (!w) { pixelStats.inline++; return Promise.resolve(inline()); }
  clearTimeout(idle);
  const id = ++next; let timer: ReturnType<typeof setTimeout> | undefined;
  // Inputs are copied, not transferred (a few ms for a 1280px photo), so a crashed worker can fall back inline.
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    timer = setTimeout(drop, SILENT_MS);
    w.postMessage({ id, kind, input });
  }).then(out => { pixelStats.worker++; return out; }, () => { pixelStats.inline++; return inline(); }).finally(() => {
    clearTimeout(timer);
    if (!pending.size) idle = setTimeout(() => { worker?.terminate(); worker = null; }, 30_000);
  });
}
export const prepareInWorker = (input: PrepareIn) => run<PrepareOut>('prepare', input, () => prepareMatte(input));
export const finishInWorker = (input: FinishIn) => run<FinishOut>('finish', input, () => finishMatte(input));
