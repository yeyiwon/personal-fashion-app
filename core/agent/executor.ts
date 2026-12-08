// YEIWON CORE · Plan executor + result validator (no product imports).
// A planner proposes steps; each step is checked against a registry before it runs; results feed
// the next planning round. Hard limits stop loops: max steps, wall time, retries, and cost.
// The same step (name + args) never executes twice in one run.

import { stepKey, type TaskStep } from './taskState';

export interface PlannedStep { name: string; args: Record<string, unknown>; label: string }
export interface StepOutcome { ok: boolean; code?: string; data?: unknown; error?: string; cost?: number }
export interface ExecutorLimits { maxSteps: number; maxMs: number; maxRetries: number; maxCost: number }
export const DEFAULT_LIMITS: ExecutorLimits = { maxSteps: 8, maxMs: 15000, maxRetries: 1, maxCost: 0 };

export interface ExecutorHooks {
  /** returns false for a name the registry does not have */
  known: (name: string) => boolean;
  run: (step: PlannedStep, signal: AbortSignal) => Promise<StepOutcome>;
  /** next steps given everything so far; [] ends the plan */
  next: (history: { step: PlannedStep; outcome: StepOutcome }[]) => PlannedStep[];
  /** transient failures worth one more try (timeout…); validation errors are not */
  retryable?: (o: StepOutcome) => boolean;
  onStep?: (s: TaskStep) => void;
}
export type StopReason = 'done' | 'step_limit' | 'time_limit' | 'cost_limit' | 'cancelled' | 'stuck';

export async function executePlan(hooks: ExecutorHooks, signal: AbortSignal, limits: Partial<ExecutorLimits> = {}, now = () => Date.now()) {
  const L = { ...DEFAULT_LIMITS, ...limits };
  const t0 = now();
  const seen = new Map<string, StepOutcome>();
  const history: { step: PlannedStep; outcome: StepOutcome }[] = [];
  const steps: TaskStep[] = [];
  let cost = 0, reason: StopReason = 'done', idle = 0;
  outer: while (true) {
    const batch = hooks.next(history);
    if (!batch.length) break;
    let fresh = 0;
    for (const step of batch) {
      if (signal.aborted) { reason = 'cancelled'; break outer; }
      if (steps.length >= L.maxSteps) { reason = 'step_limit'; break outer; }
      if (now() - t0 > L.maxMs) { reason = 'time_limit'; break outer; }
      const key = stepKey(step.name, step.args);
      // Duplicate in this run: reuse the earlier outcome, never execute again.
      if (seen.has(key)) { history.push({ step, outcome: seen.get(key)! }); continue; }
      fresh++;
      const started = now();
      let outcome: StepOutcome;
      if (!hooks.known(step.name)) outcome = { ok: false, code: 'unknown_tool', error: `없는 도구: ${step.name}` };
      else {
        let tries = 0;
        do { outcome = await hooks.run(step, signal).catch(e => ({ ok: false, code: signal.aborted ? 'cancelled' : 'exception', error: String(e) })); tries++; }
        while (!outcome.ok && tries <= L.maxRetries && hooks.retryable?.(outcome) && !signal.aborted);
      }
      cost += outcome.cost ?? 0;
      seen.set(key, outcome);
      history.push({ step, outcome });
      const rec: TaskStep = { name: step.name, args: key.slice(step.name.length + 1), status: outcome.ok ? 'done' : 'failed', code: outcome.code, label: step.label, ms: now() - started };
      steps.push(rec); hooks.onStep?.(rec);
      if (outcome.code === 'cancelled') { reason = 'cancelled'; break outer; }
      if (cost > L.maxCost) { reason = 'cost_limit'; break outer; }
    }
    // A planner that only repeats finished steps is stuck; two such rounds end the run.
    idle = fresh ? 0 : idle + 1;
    if (idle >= 2) { reason = 'stuck'; break; }
  }
  return { history, steps, reason, cost, ms: now() - t0 };
}

// ---- Result validation: deterministic checks over a result, independent of the model's own claims.
export interface Issue { code: string; message: string; severity: 'block' | 'fix' | 'warn' }
export type Check<T> = (value: T) => Issue[];
export function validateResult<T>(value: T, checks: Check<T>[]) {
  const issues = checks.flatMap(c => c(value));
  return { ok: !issues.some(i => i.severity === 'block'), issues };
}
/** Words that claim an action happened. A claim without a matching successful step is a false report. */
export function claimsWithoutAction(text: string, claims: { pattern: RegExp; done: boolean; message: string }[]): Issue[] {
  return claims.filter(c => !c.done && c.pattern.test(text)).map(c => ({ code: 'false_claim', message: c.message, severity: 'fix' as const }));
}
