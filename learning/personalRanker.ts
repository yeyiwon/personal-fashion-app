// PRODUCT · Personal ranking model: Bayesian pairwise logistic (core/ml) trained on this person's own records,
// evaluated against the production rule order on LATER sessions only, and gated before it may reorder anything.
// Hybrid roles: the rule engine still builds every candidate (owned pieces, pins, constraints); this model only
// re-orders candidates the engine already accepted. Explicit dislikes always lose (applied in rerank()).
import { fit, prior, update, type Pair, type Posterior } from '../core/ml/bayesPairwise';
import { standardizer } from '../core/ml/linalg';
import { bootstrapLower, pairwiseAccuracy, reciprocalRank, ndcgAt, order, timeSplit } from '../core/ml/rankMetrics';
import { FEATURE_NAMES } from './features';
import { FEATURE_VERSION, type LearningEvent, type LearningSession } from './contract';
import type { PreferenceModel } from './scorer';
import type { ModelEntry } from './registry';
import { chosen, describe, sessionPairs, toRankingSessions, type RankingSession } from './rankingData';

export const RULE = FEATURE_NAMES.indexOf('rule_score');
/** Below this the model is not even trained: the rule engine stays as it is (cold start). */
export const MIN = { trainChoices: 12, testChoices: 5, testPairs: 8 };
/** A candidate must beat the rules on held-out later sessions: mean pairwise lift ≥ 3%p, the session-bootstrap 97.5%
 *  lower bound of that lift above 0 (so a lucky split does not pass), and no loss in hit@1. */
export const GATE = { pairwiseLift: .03, lowerBound: 0 };

export interface Evaluation {
  sessions: number; trainSessions: number; testSessions: number; trainPairs: number; testPairs: number;
  rule: Metrics; model: Metrics; liftLower: number; passed: boolean; reason: string;
}
interface Metrics { pairwiseAcc: number; hit1: number; mrr: number; ndcg3?: number }

function metrics(sessions: readonly RankingSession[], scoreOf: (s: RankingSession) => number[]): Metrics {
  const pairs: [number, number][] = [], scores: number[] = []; let hit = 0, hitN = 0, rr = 0, nd = 0, ndN = 0;
  for (const s of sessions) {
    const sc = scoreOf(s), base = scores.length; scores.push(...sc);
    for (const [w, l] of sessionPairs(s)) pairs.push([base + w, base + l]);
    const ch = chosen(s), ex = s.candidates.map((c, i) => [c, i] as const).filter(([c]) => s.exposed.has(c));
    if (ch.size && ex.length > 1) {
      hitN++; const exScores = ex.map(([, i]) => sc[i]!); const best = ex[order(exScores)[0]!]![0]; if (ch.has(best)) hit++;
      rr += reciprocalRank(exScores, new Set(ex.flatMap(([c], k) => (ch.has(c) ? [k] : []))));
    }
    if (s.truth) { const rel = rankRel(s.truth); nd += ndcgAt(sc, rel, 3); ndN++; }
  }
  return { pairwiseAcc: pairwiseAccuracy(pairs, scores), hit1: hitN ? hit / hitN : NaN, mrr: hitN ? rr / hitN : NaN, ...(ndN ? { ndcg3: nd / ndN } : {}) };
}
const rankRel = (t: readonly number[]) => { const o = order(t); const rel = new Array(t.length).fill(0); o.forEach((i, r) => { rel[i] = Math.floor((1 - r / Math.max(1, t.length - 1)) * 3.999); }); return rel; };

function toPairs(sessions: readonly RankingSession[], z: (x: readonly number[]) => number[]): Pair[] {
  const out: Pair[] = [];
  for (const s of sessions) { const Z = s.features.map(z); for (const [w, l, weight] of sessionPairs(s)) out.push({ d: Z[w]!.map((x, k) => x - Z[l]![k]!), weight }); }
  return out;
}

export interface TrainResult { evaluation: Evaluation; entry: ModelEntry | null; posterior?: Posterior }

/** Train on the earlier 70% of sessions, evaluate on the later 30%, then (if it passes) refit on everything. */
export function trainPersonalRanker(raw: { sessions: LearningSession[]; events: LearningEvent[] }, opts: { now?: string; data?: 'real' | 'synthetic'; sigma0?: number; seed?: number } = {}): TrainResult {
  const t0 = performance.now();
  const all = toRankingSessions(raw.sessions, raw.events).filter(s => s.features[0]?.length === FEATURE_NAMES.length);
  const { train, test } = timeSplit(all, s => s.at, .3);
  const trainInfo = describe(train), testInfo = describe(test);
  const ruleOf = (s: RankingSession) => s.rule;
  const empty: Metrics = { pairwiseAcc: NaN, hit1: NaN, mrr: NaN };
  const evaluation: Evaluation = { sessions: all.length, trainSessions: train.length, testSessions: test.length, trainPairs: trainInfo.pairs, testPairs: testInfo.pairs,
    rule: empty, model: empty, liftLower: NaN, passed: false, reason: '' };
  if (trainInfo.withChoice < MIN.trainChoices || testInfo.withChoice < MIN.testChoices || testInfo.pairs < MIN.testPairs) {
    evaluation.reason = `기록이 더 필요해요 (고른 코디 ${trainInfo.withChoice + testInfo.withChoice}회 / 필요 ${MIN.trainChoices + MIN.testChoices}회)`;
    return { evaluation, entry: null };
  }
  const sigma0 = opts.sigma0 ?? 1;
  const fitOn = (rows: readonly RankingSession[]) => {
    const z = standardizer(rows.flatMap(s => s.features));
    const post = fit(toPairs(rows, z.apply), prior(FEATURE_NAMES.length, { anchor: RULE, trust: 1, sigma0 }));
    return { z, post };
  };
  const held = fitOn(train);
  const modelOf = (s: RankingSession) => s.features.map(x => { const v = held.z.apply(x); let a = 0; for (let k = 0; k < v.length; k++) a += v[k]! * held.post.mean[k]!; return a; });
  evaluation.rule = metrics(test, ruleOf); evaluation.model = metrics(test, modelOf);
  const lift = evaluation.model.pairwiseAcc - evaluation.rule.pairwiseAcc;
  // Per-session lift (model correct − rule correct, over that session's pairs), resampled by session.
  const perSession = test.flatMap(s => { const p = sessionPairs(s); if (!p.length) return []; const m = modelOf(s), r = s.rule;
    const ok = (sc: number[], w: number, l: number) => (sc[w]! > sc[l]! ? 1 : sc[w] === sc[l] ? .5 : 0);
    return [p.reduce((t, [w, l]) => t + ok(m, w, l) - ok(r, w, l), 0) / p.length]; });
  evaluation.liftLower = bootstrapLower(perSession, .025, 2000, test.length);
  evaluation.passed = lift >= GATE.pairwiseLift && evaluation.liftLower > GATE.lowerBound && !(evaluation.model.hit1 < evaluation.rule.hit1);
  evaluation.reason = evaluation.passed ? `나중 기록 ${test.length}회에서 기존보다 ${(lift * 100).toFixed(0)}%p 더 맞혔어요`
    : lift > 0 ? `차이가 작아요 (+${(lift * 100).toFixed(1)}%p). 기존 추천을 유지해요` : '기존 추천이 더 잘 맞아요. 기존 추천을 유지해요';
  if (!evaluation.passed) return { evaluation, entry: null, posterior: held.post };
  const final = fitOn(all);
  const at = opts.now ?? new Date().toISOString();
  const model: PreferenceModel = { version: 'pr-' + at.slice(0, 10), featureNames: FEATURE_NAMES, mean: final.z.mean, std: final.z.std,
    layers: [{ W: final.post.mean.map(w => [w]), b: [0] }] };
  const entry: ModelEntry = { key: '', name: 'personal-ranker', version: at.replace(/[-:.TZ]/g, '').slice(0, 14), previous: null,
    datasetVersion: `${all[0]!.at.slice(0, 10)}..${all.at(-1)!.at.slice(0, 10)}:${all.length}`, featureVersion: FEATURE_VERSION,
    trainingConfig: { method: 'bayes-pairwise-laplace', sigma0, anchor: 'rule_score', split: 'time 70/30', precisionDiag: final.post.precision.map((r, i) => r[i]) },
    seed: opts.seed ?? 0, trainedAt: at, trainingMs: Math.round(performance.now() - t0),
    metrics: { testSessions: test.length, liftLower: evaluation.liftLower, testPairs: testInfo.pairs, rulePairwise: evaluation.rule.pairwiseAcc, modelPairwise: evaluation.model.pairwiseAcc,
      ruleHit1: evaluation.rule.hit1, modelHit1: evaluation.model.hit1, ruleMrr: evaluation.rule.mrr, modelMrr: evaluation.model.mrr },
    data: opts.data ?? 'real', sizeBytes: 0, runtime: 'ts-linear', status: 'shadow', active: false, model };
  return { evaluation, entry, posterior: final.post };
}
export { update as updatePosterior };
