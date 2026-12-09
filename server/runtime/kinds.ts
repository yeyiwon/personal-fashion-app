// BELLO-specific job kinds. The queue (jobs.ts) is generic; this file is where BELLO plugs in.
import { executeOutfit } from '../../agent/outfitAgent';
import { firstConditions } from '../../lookEngine';
import { PermanentError, type KindSpec } from './jobs';

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

export const kinds: Record<string, KindSpec> = {
  // The real outfit agent (same code the app runs on the device), executed server-side on a given inventory.
  'agent.outfit': {
    timeoutMs: 20000,
    async run(p: { question?: string; inventory?: unknown[]; lockedIds?: string[] }) {
      if (typeof p?.question !== 'string' || !Array.isArray(p.inventory) || p.inventory.length > 2000) throw new PermanentError('question and inventory[] required');
      const memory = { style: '', color: '', signals: {} };
      const r = executeOutfit(p.question, p.inventory as never, firstConditions, memory, { lockedIds: p.lockedIds ?? [] });
      return { ids: r.ids, message: r.message, calls: r.calls };
    },
  },
};

// Lab-only kinds for failure drills (timeouts, crashes, cancellation). Never registered unless JOBS_LAB=1.
export const labKinds: Record<string, KindSpec> = {
  'lab.sleep': {
    timeoutMs: 60000,
    async run(p: { ms?: number; steps?: number }, ctx) {
      const steps = Math.min(50, p?.steps ?? 5), each = Math.min(10000, p?.ms ?? 500);
      for (let i = 0; i < steps; i++) { await sleep(each, ctx.signal); await ctx.progress({ step: i + 1, of: steps }); }
      return { slept: steps * each };
    },
  },
  'lab.fail': { timeoutMs: 5000, maxAttempts: 3, async run() { throw new Error('lab failure'); } },
  // Grows the heap until the container's memory limit kills the process (OOM drill). The lease makes it recoverable.
  'lab.alloc': { timeoutMs: 60000, maxAttempts: 2, async run(p: { mb?: number }, ctx) {
    const keep: Buffer[] = [];
    for (let i = 0; i < Math.min(4096, p?.mb ?? 1024); i += 16) { keep.push(Buffer.alloc(16 * 1024 * 1024, 1)); await sleep(20, ctx.signal); }
    return { allocatedMb: keep.length * 16 };
  } },
  'lab.timeout': { timeoutMs: 1000, maxAttempts: 2, async run(_p, ctx) { await sleep(5000, ctx.signal); } },
};
