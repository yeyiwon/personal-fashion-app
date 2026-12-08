// YEIWON CORE · Task State Machine (no product imports).
// An agent task is a record with an explicit state, its executed steps and an idempotency key.
// Transitions are checked; a finished task never runs again; an interrupted one can be retried
// from the first step that did not complete.

export type TaskState = 'pending' | 'planning' | 'running' | 'waiting_input' | 'completed' | 'failed' | 'cancelled';

const NEXT: Record<TaskState, readonly TaskState[]> = {
  pending: ['planning', 'running', 'cancelled'],
  planning: ['running', 'waiting_input', 'failed', 'cancelled'],
  running: ['running', 'waiting_input', 'completed', 'failed', 'cancelled'],
  waiting_input: ['running', 'cancelled', 'failed'],
  completed: [],
  failed: ['pending'],
  cancelled: ['pending'],
};
export const FINAL: ReadonlySet<TaskState> = new Set(['completed', 'failed', 'cancelled']);

export interface TaskStep {
  /** tool or action name */
  name: string;
  /** stable JSON of the arguments; equal name+args = the same step */
  args: string;
  status: 'done' | 'failed' | 'skipped';
  /** short machine code for failures (unknown_garment, pin_violation, timeout, …) */
  code?: string;
  /** what a person reads in the task stack */
  label: string;
  ms: number;
}

export interface TaskRecord<Result = unknown> {
  id: string;
  /** same request on the same screen revision → same key; a completed key is not executed again */
  key: string;
  title: string;
  state: TaskState;
  steps: TaskStep[];
  createdAt: number;
  updatedAt: number;
  /** what the task is waiting for, when state is waiting_input */
  question?: string;
  error?: string;
  result?: Result;
  /** set on restore when the app closed while the task was planning or running */
  interrupted?: boolean;
  attempts: number;
}

export class TaskTransitionError extends Error {}

export function createTask<R>(key: string, title: string, now = Date.now(), id = 't_' + now.toString(36) + Math.random().toString(36).slice(2, 6)): TaskRecord<R> {
  return { id, key, title, state: 'pending', steps: [], createdAt: now, updatedAt: now, attempts: 0 };
}

export function canTransition(from: TaskState, to: TaskState) { return NEXT[from].includes(to); }

/** Returns a new record in state `to`; throws on a transition the machine does not allow. */
export function transition<R>(task: TaskRecord<R>, to: TaskState, patch: Partial<Pick<TaskRecord<R>, 'question' | 'error' | 'result'>> = {}, now = Date.now()): TaskRecord<R> {
  if (!canTransition(task.state, to)) throw new TaskTransitionError(`${task.state} → ${to}`);
  const attempts = to === 'running' && task.state !== 'running' && task.state !== 'waiting_input' ? task.attempts + 1 : task.attempts;
  const next: TaskRecord<R> = { ...task, ...patch, state: to, updatedAt: now, attempts };
  if (to !== 'waiting_input') delete next.question;
  if (to === 'pending') { delete next.error; delete next.interrupted; }
  return next;
}

export const stepKey = (name: string, args: unknown) => name + ':' + stableJson(args);
/** Key-sorted JSON so {a,b} and {b,a} are the same step. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value as object).sort().map(k => JSON.stringify(k) + ':' + stableJson((value as Record<string, unknown>)[k])).join(',') + '}';
  return JSON.stringify(value ?? null);
}

export function addStep<R>(task: TaskRecord<R>, step: TaskStep, now = Date.now()): TaskRecord<R> {
  return { ...task, steps: [...task.steps, step], updatedAt: now };
}

/** Steps that already succeeded; a retry skips them instead of executing them twice. */
export const doneSteps = (task: TaskRecord) => new Set(task.steps.filter(s => s.status === 'done').map(s => s.name + ':' + s.args));

/**
 * After an app restart: tasks that were planning/running were cut off. They become `failed` with
 * `interrupted` so the UI can offer a retry; nothing is resumed automatically (a write could repeat).
 * Waiting tasks keep waiting. Finished tasks are kept as they are.
 */
export function restoreTasks<R>(saved: unknown, now = Date.now(), keep = 20): TaskRecord<R>[] {
  if (!Array.isArray(saved)) return [];
  return saved.filter(isTask).slice(-keep).map(t => (t.state === 'planning' || t.state === 'running' || t.state === 'pending')
    ? { ...t, state: 'failed' as const, interrupted: true, error: t.error ?? '앱이 닫혀 작업이 중단됐어요.', updatedAt: now } as TaskRecord<R>
    : t as TaskRecord<R>);
}
function isTask(t: unknown): t is TaskRecord {
  const r = t as TaskRecord;
  return !!r && typeof r === 'object' && typeof r.id === 'string' && typeof r.key === 'string' && typeof r.title === 'string' && r.state in NEXT && Array.isArray(r.steps);
}

/** The finished task for this key, if any: a caller returns its result instead of running again. */
export function completedFor<R>(tasks: readonly TaskRecord<R>[], key: string) {
  return tasks.find(t => t.key === key && t.state === 'completed');
}

// ---- Approval policy: some actions never run on a model's word alone.
export type Risk = 'read' | 'draft' | 'write' | 'destructive' | 'purchase' | 'external';
/** Which risks need an explicit approval from the person for the exact payload. */
export const NEEDS_APPROVAL: ReadonlySet<Risk> = new Set(['write', 'destructive', 'purchase', 'external']);
/** Destructive, purchase and external actions are not available to the agent at all; they stay in the screens. */
export const AGENT_FORBIDDEN: ReadonlySet<Risk> = new Set(['destructive', 'purchase', 'external']);
