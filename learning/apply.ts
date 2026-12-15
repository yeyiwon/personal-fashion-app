// PRODUCT · Continuous personal learning, applied.
// collect (recorder) → train on device (personalRanker, time split) → compare with the rules → gate → the person
// turns it on in MY → it re-orders the engine's own candidates. Never retrains on every tap: at most once per
// MIN_GAP new sessions. A new model replaces the applied one only if it also passes the gate; otherwise the
// previous model stays. Off = rules immediately (and the model is kept for rollback).
import { wardrobePrefix } from '../wardrobeKeys';
import { comparisonStats } from './comparisons';
import { FEATURES } from './features';
import { learningBackend, learningEnabled, flushLearning, clearRecords } from './recorder';
import { readDataset } from './store';
import { listModels, type ModelEntry } from './registry';
import { trainPersonalRanker, type Evaluation } from './personalRanker';
import { score } from './scorer';
import { buildSession, type SnapshotInput } from './snapshot';

const MIN_GAP = 5;
const applyKey = (mode: string) => wardrobePrefix + mode + '.learning.apply';
const cache = new Map<string, ModelEntry | null>();
const listeners = new Set<() => void>();
export const onRankerChange = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach(f => f());

export function applying(mode: string) { try { return localStorage.getItem(applyKey(mode)) === 'on'; } catch { return false; } }
export const appliedModel = (mode: string) => (applying(mode) ? cache.get(mode) ?? null : null);

export interface RankerStatus { comparison:ReturnType<typeof comparisonStats>; evaluation: Evaluation | null; latest: ModelEntry | null; applied: ModelEntry | null; on: boolean; sessions: number }

/** Train if enough new sessions arrived since the last model, store a passing model, keep the cache fresh. */
// Serialize training, rollback and reset per wardrobe, including in-flight reads.
const jobs=new Map<string,Promise<unknown>>()
function serial<T>(mode:string,run:()=>Promise<T>){
  const task=(jobs.get(mode)??Promise.resolve()).then(run,run)
  jobs.set(mode,task.then(()=>{},()=>{}))
  return task
}
export function resetRanker(mode:string){
  return serial(mode,async()=>{
    const b=learningBackend(mode)
    localStorage.removeItem(applyKey(mode))
    cache.delete(mode)
    emit()
    await clearRecords(mode)
    for(const m of await listModels(b))if(m.name==='personal-ranker')await b.delete('models',m.key)
  })
}
export function refreshRanker(mode:string,force=false){
  return serial(mode,()=>refresh(mode,force))
}
async function refresh(mode:string,force:boolean): Promise<RankerStatus> {
  await flushLearning()
  const b = learningBackend(mode);
  const [data, models] = await Promise.all([readDataset(b, mode), listModels(b)]);
  const mine = models.filter(m => m.name === 'personal-ranker' && m.status !== 'retired');
  const latest = mine.at(-1) ?? null;
  const seenAt = Number(String(latest?.datasetVersion ?? '').split(':').at(-1)) || 0;
  let evaluation: Evaluation | null = null, stored = latest;
  if (learningEnabled(mode)&&(force || data.sessions.length - seenAt >= MIN_GAP || !latest)) {
    const r = trainPersonalRanker(data);
    evaluation = r.evaluation;
    if (r.entry) {
      const entry: ModelEntry = { ...r.entry, key: r.entry.name + '@' + r.entry.version, previous: latest?.key ?? null,
        status: applying(mode) ? 'approved' : 'shadow', active: true, sizeBytes: JSON.stringify(r.entry.model).length };
      if (latest) await b.put('models', { ...latest, active: false });
      await b.put('models', entry); stored = entry;
    }
  }
  const applied = applying(mode) ? (stored?.active && stored.status==='approved' && stored.data==='real' ? stored : null) : null;
  cache.set(mode, applied ?? null); emit();
  return { comparison:comparisonStats(data), evaluation: evaluation ?? (latest ? fromMetrics(latest) : null), latest: stored, applied, on: applying(mode), sessions: data.sessions.length };
}
const fromMetrics = (m: ModelEntry): Evaluation => ({ sessions: Number(String(m.datasetVersion).split(':').at(-1)), trainSessions: 0, testSessions: m.metrics.testSessions ?? 0,
  trainPairs: 0, testPairs: m.metrics.testPairs ?? 0, liftLower: m.metrics.liftLower ?? NaN, passed: true, reason: '마지막으로 검증한 모델',
  rule: { pairwiseAcc: m.metrics.rulePairwise!, hit1: m.metrics.ruleHit1!, mrr: m.metrics.ruleMrr! }, model: { pairwiseAcc: m.metrics.modelPairwise!, hit1: m.metrics.modelHit1!, mrr: m.metrics.modelMrr! } });

/** The person's switch. On approves the latest passing model; off goes back to the rules at once. */
export const setApplying=(mode:string,on:boolean)=>serial(mode,()=>apply(mode,on))
async function apply(mode: string, on: boolean) {
  try { localStorage.setItem(applyKey(mode), on ? 'on' : 'off'); } catch { /* storage off */ }
  const b = learningBackend(mode), mine = (await listModels(b)).filter(m => m.name === 'personal-ranker' && m.status !== 'retired');
  const latest = mine.find(m => m.active) ?? mine.at(-1);
  if (on && latest && latest.data === 'real') { await b.put('models', { ...latest, status: 'approved', active: true }); cache.set(mode, { ...latest, status: 'approved' }); }
  else cache.set(mode, null);
  emit();
}
/** Undo the last model: retire it, re-activate the one it replaced (if any). */
export const rollbackRanker=(mode:string)=>serial(mode,()=>rollback(mode))
async function rollback(mode: string) {
  const b = learningBackend(mode), mine = (await listModels(b)).filter(m => m.name === 'personal-ranker');
  const cur = mine.find(m => m.active && m.status !== 'retired'); if (!cur) return null;
  await b.put('models', { ...cur, active: false, status: 'retired' });
  const prev = mine.find(m => m.key === cur.previous && m.status !== 'retired') ?? null;
  if (prev) await b.put('models', { ...prev, active: true });
  cache.set(mode, applying(mode) && prev?.status === 'approved' ? prev : null); emit();
  return prev?.key ?? null;
}

/** Re-order candidate outfits the engine produced. Without an applied model the order is unchanged. */
export function personalOrder(mode: string, candidates: readonly (readonly string[])[], input: Omit<SnapshotInput, 'candidates' | 'surface'>) {
  const m = appliedModel(mode);
  if (!input.personalize || !learningEnabled(mode) || !m || candidates.length < 2) return { order: candidates.map(c => [...c]), model: null as string | null };
  const s = buildSession({ ...input, surface: 'home-auto', candidates: candidates.map(c => [...c]) });
  const scored = s.candidates.map((c, i) => ({ ids: c.ids, i, v: score(m.model, c.features) })).sort((a, b) => b.v - a.v || a.i - b.i);
  const winner=scored[0]!
  const baseline=s.candidates[0]!
  let reason:string|undefined
  if(winner.i>0&&m.model.layers.length===1){
    // For the linear ranker, grouped contributions sum to the score difference.
    const sums=new Map<string,number>()
    s.candidates[winner.i]!.features.forEach((value,i)=>{
      const group=FEATURES[i].group
      const gain=(value-baseline.features[i])/m.model.std[i]*m.model.layers[0].W[i][0]
      sums.set(group,(sums.get(group)??0)+gain)
    })
    reason=[...sums].sort((a,b)=>b[1]-a[1])[0]?.[0]
  }
  return { order: scored.map(x => x.ids), model: m.key, promotedFrom:winner.i+1,reason };
}
