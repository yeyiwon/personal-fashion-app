// The one entry point the screens use to record learning data. Recording never blocks a tap: snapshots
// are built when the browser is idle, writes are queued, and every failure is swallowed (learning is
// optional; the wardrobe is not). Off when the person turns "취향 학습 기록" off.
import { wardrobePrefix } from '../wardrobeKeys';
import { lookKey } from '../outfitHarmony';
import { SCHEMA_VERSION, type EventType, type LearningEvent, type LearningSession, type Surface } from './contract';
import { buildSession, addCandidate, type SnapshotInput } from './snapshot';
import { indexedDbBackend, memoryBackend, type LearningBackend } from './store';
import { activeModel } from './registry';
import { score } from './scorer';

const backends = new Map<string, LearningBackend>();
export function learningBackend(mode: string): LearningBackend {
  let b = backends.get(mode);
  if (!b) { b = typeof indexedDB === 'undefined' ? memoryBackend() : indexedDbBackend('bello-learning-' + wardrobePrefix + mode); backends.set(mode, b); }
  return b;
}
export function setBackendForTest(mode: string, b: LearningBackend) { backends.set(mode, b); }

const flagKey = (mode: string) => wardrobePrefix + mode + '.learning.collect';
export function learningEnabled(mode: string) { try { return localStorage.getItem(flagKey(mode)) !== 'off'; } catch { return false; } }
export function setLearningEnabled(mode: string, on: boolean) { try { localStorage.setItem(flagKey(mode), on ? 'on' : 'off'); } catch { /* storage off */ } }

export const learningStats = { sessions: 0, events: 0, duplicates: 0, failures: 0, buildMs: [] as number[], shadowMs: [] as number[] };

// Writes run in order so an event never lands before its session.
let queue: Promise<unknown> = Promise.resolve();
const enqueue = (job: () => Promise<unknown>) => { queue = queue.then(job).catch(() => { learningStats.failures++; }); return queue; };
const idle = (job: () => void) => {
  const w = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(job, { timeout: 1500 }); else setTimeout(job, 0);
};

/** The session a later edit belongs to, per screen group, for 30 minutes. */
const current = new Map<string, { mode:string; sessionId: string; at: number; session?: LearningSession; input?: Omit<SnapshotInput, 'candidates' | 'surface'> }>();
const GROUP = (s: Surface) => s.startsWith('home') || s === 'chat' ? 'home' : 'canvas';
const LIFETIME = 30 * 60_000;
export function currentSession(group: 'home' | 'canvas') {
  const c = current.get(group);
  return c && Date.now() - c.at < LIFETIME ? c : null;
}

async function shadowScores(mode: string, session: LearningSession) {
  const m = await activeModel(learningBackend(mode)).catch(() => null);
  if (!m) return session;
  const t = performance.now();
  const out = { ...session, modelVersion: m.key, candidates: session.candidates.map(c => ({ ...c, shadowScore: score(m.model, c.features) })) };
  learningStats.shadowMs.push(performance.now() - t); if (learningStats.shadowMs.length > 50) learningStats.shadowMs.shift();
  return out;
}

/** Start a recommendation session. Returns its id at once; the snapshot is built when idle. */
export function openSession(mode: string, input: SnapshotInput): string | null {
  if (!learningEnabled(mode) || !input.candidates.length) return null;
  const sessionId: string = crypto.randomUUID();
  const group = GROUP(input.surface);
  const { candidates: _c, surface: _s, ...rest } = input;
  current.set(group, { mode, sessionId, at: Date.now(), input: rest });
  const ready = new Promise<void>(resolve => idle(() => {
    enqueue(async () => {
      const t = performance.now();
      let session: LearningSession = { ...buildSession(input), sessionId };
      learningStats.buildMs.push(performance.now() - t); if (learningStats.buildMs.length > 50) learningStats.buildMs.shift();
      session = await shadowScores(mode, session);
      const c = current.get(group); if (c?.sessionId === sessionId) c.session = session;
      built.set(mode + ':' + sessionId, session);
      await learningBackend(mode).put('sessions', session); learningStats.sessions++;
    }).finally(resolve);
  }));
  pending.set(sessionId, ready);
  void ready.then(()=>pending.delete(sessionId));
  return sessionId;
}
const pending = new Map<string, Promise<void>>();
/** Built sessions by id (this page load), to check that an event's candidate belongs to its session. */
const built = new Map<string, LearningSession>();

/** A shuffle or a new chat proposal inside the same session: append the candidate, then mark it exposed. */
export function addToSession(mode: string, group: 'home' | 'canvas', ids: readonly string[]) {
  const c = currentSession(group);
  if (!c || c.mode!==mode || !learningEnabled(mode)) return null;
  const candidateId = lookKey([...ids]);
  void (pending.get(c.sessionId) ?? Promise.resolve()).then(() => enqueue(async () => {
    if (!c.session || !c.input) return;
    const next = addCandidate(c.session, ids, c.input).session;
    c.session = await shadowScores(mode, next);
    built.set(mode + ':' + c.sessionId, c.session);
    await learningBackend(mode).put('sessions', c.session);
  }));
  c.at = Date.now();
  return { sessionId: c.sessionId, candidateId };
}

export function record(mode: string, sessionId: string | null | undefined, type: EventType, extra: Omit<LearningEvent, 'schemaVersion' | 'eventId' | 'sessionId' | 'at' | 'type'> = {}) {
  if (!sessionId || !learningEnabled(mode)) return;
  // Exposure, selection and skips are facts about one candidate in one session: recording them twice is a no-op.
  const once = ['exposed', 'selected', 'skipped', 'saved', 'worn'].includes(type) && extra.candidateId;
  const event: LearningEvent = { schemaVersion: SCHEMA_VERSION, eventId: once ? `${sessionId}:${type}:${extra.candidateId}` : crypto.randomUUID(),
    sessionId, at: new Date().toISOString(), type, ...extra };
  void (pending.get(sessionId) ?? Promise.resolve()).then(() => enqueue(async () => {
    // An outcome for an outfit the session never offered (e.g. an edited look) keeps its ids but no candidate.
    const s = built.get(mode + ':' + sessionId);
    if(!s||!learningEnabled(mode))return;
    if (event.candidateId && s && !s.candidates.some(c => c.candidateId === event.candidateId)) {
      delete event.candidateId; if (once) event.eventId = crypto.randomUUID();
    }
    if (await learningBackend(mode).put('events', event)) learningStats.events++; else learningStats.duplicates++;
  }));
}

/** Edits and feedback attach to the current session of the group, if there is one. */
export function recordInGroup(mode: string, group: 'home' | 'canvas', type: EventType, extra: Parameters<typeof record>[3] = {}) {
  const c = currentSession(group);
  if (!c || c.mode!==mode) return;
  c.at = Date.now();
  record(mode, c.sessionId, type, extra);
}

/**
 * "Exposed" means seen: on screen for 600 ms while the app is in front. With an element, half of it
 * must be in view (IntersectionObserver); without one (the home stage) the page must stay visible.
 * Returns a cancel function (call it when the candidate leaves before the time is up).
 */
export function exposeWhenSeen(mode: string, sessionId: string | null, candidateId: string, element?: Element | null) {
  if (!sessionId || !learningEnabled(mode)) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined, done = false;
  const fire = () => { if (!done && document.visibilityState === 'visible') { done = true; record(mode, sessionId, 'exposed', { candidateId }); } };
  if (!element || typeof IntersectionObserver === 'undefined') {
    timer = setTimeout(fire, 600);
    return () => clearTimeout(timer);
  }
  const io = new IntersectionObserver(([e]) => {
    clearTimeout(timer);
    if (e?.isIntersecting && e.intersectionRatio >= .5) timer = setTimeout(() => { fire(); if (done) io.disconnect(); }, 600);
  }, { threshold: [0, .5] });
  io.observe(element);
  return () => { clearTimeout(timer); io.disconnect(); };
}

/** Wait for queued writes (tests, export). */
export async function flushLearning(){
  await Promise.all([...pending.values()])
  await queue
}

export async function clearRecords(mode:string){
  for(const [group,c] of current)if(c.mode===mode)current.delete(group)
  await flushLearning()
  const b=learningBackend(mode)
  for(const s of await b.all<LearningSession>('sessions'))built.delete(mode + ':' + s.sessionId)
  await Promise.all([b.clear('sessions'),b.clear('events')])
}
