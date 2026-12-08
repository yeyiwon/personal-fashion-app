// Preference model registry (ML 02). Locally trained models live in the learning database, not in the
// STEP 05 registry (inference/registry.ts): that one pins downloadable ONNX files by hash and never changes
// at runtime; these are small JSON weight files trained from this person's data. The field names follow
// the STEP 05 entries where they overlap (id/version/bytes/runtime/status).
//
// Status flow: shadow → approved → retired. A model never changes what BELLO recommends in this stage:
// even 'approved' only means a person reviewed its evaluation. Rollback re-activates `previous`.
import type { LearningBackend } from './store';
import { score, type PreferenceModel } from './scorer';
import { FEATURE_VERSION } from './contract';

export interface ModelEntry {
  key: string;                    // name@version
  name: string; version: string; previous: string | null;
  datasetVersion: string;         // hash/date range of the training sessions
  featureVersion: string;
  trainingConfig: Record<string, unknown>; seed: number; trainedAt: string; trainingMs: number;
  metrics: Record<string, number>; data: 'real' | 'synthetic';
  sizeBytes: number; runtime: 'ts-linear' | 'ts-mlp';
  status: 'shadow' | 'approved' | 'retired';
  active: boolean;
  model: PreferenceModel;
}

export async function listModels(b: LearningBackend) {
  return (await b.all<ModelEntry>('models')).sort((x, y) => x.trainedAt.localeCompare(y.trainedAt));
}
export async function activeModel(b: LearningBackend) {
  return (await listModels(b)).find(m => m.active && m.status !== 'retired') ?? null;
}

/** Register an exported model (research/ml02 export). It starts as the active shadow model. */
export async function registerModel(b: LearningBackend, raw: unknown) {
  const e = raw as ModelEntry;
  if (!e?.name || !e.version || !e.model?.layers?.length) throw Error('모델 파일이 아니에요.');
  if (e.featureVersion !== FEATURE_VERSION) throw Error(`특징 버전이 달라요 (${e.featureVersion} ≠ ${FEATURE_VERSION}).`);
  if (e.model.featureNames.length !== e.model.mean.length) throw Error('모델 특징 수가 맞지 않아요.');
  // A model must score: a broken file is refused before it can be activated.
  if (!Number.isFinite(score(e.model, e.model.mean))) throw Error('모델 계산이 올바르지 않아요.');
  const current = await activeModel(b);
  const entry: ModelEntry = { ...e, key: e.name + '@' + e.version, previous: current?.key ?? null, status: 'shadow', active: true,
    sizeBytes: JSON.stringify(e.model).length };
  if (current) await b.put('models', { ...current, active: false });
  await b.put('models', entry);
  return entry;
}

export async function setStatus(b: LearningBackend, key: string, status: ModelEntry['status']) {
  const m = (await listModels(b)).find(x => x.key === key);
  if (!m) throw Error('모델이 없어요.');
  // A model trained only on simulated people never becomes a real personal model (ML 02 rule).
  if (status === 'approved' && m.data !== 'real') throw Error('합성 데이터로만 학습한 모델은 승인할 수 없어요.');
  await b.put('models', { ...m, status, active: status === 'retired' ? false : m.active });
}

/** Roll back: the active model is retired and the one it replaced becomes active again (if any). */
export async function rollback(b: LearningBackend) {
  const all = await listModels(b), current = all.find(m => m.active);
  if (!current) return null;
  await b.put('models', { ...current, active: false, status: 'retired' });
  const prior = all.find(m => m.key === current.previous);
  if (prior) await b.put('models', { ...prior, active: true, status: prior.status === 'retired' ? 'shadow' : prior.status });
  return prior?.key ?? null;
}
