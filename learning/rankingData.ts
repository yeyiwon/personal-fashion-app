// PRODUCT · Learning records → labelled ranking sessions (TS port of research/ml02 dataset.py, parity-tested).
// What counts as evidence:
//   chosen     selected, saved or worn (selected 0.6, +saved/worn 0.4; saved/worn alone 0.4)
//   negative   only an explicit 'rejected' (or 'disliked') on that candidate
//   pairs      chosen > every OTHER candidate that was actually exposed in the same session
//   ignored    listed-but-unseen candidates, sessions with no choice — moving on is not a dislike
import type { LearningEvent, LearningSession } from './contract';

export interface RankingSession {
  id: string; at: string; candidates: string[]; features: number[][]; rule: number[];
  exposed: Set<string>; selected: Set<string>; saved: Set<string>; worn: Set<string>; rejected: Set<string>; edits: number;
  truth?: number[];
}
export const chosen = (s: RankingSession) => new Set([...s.selected, ...s.saved, ...s.worn]);
export function pairWeight(s: RankingSession, cid: string) {
  return ((s.selected.has(cid) ? .6 : 0) + (s.saved.has(cid) || s.worn.has(cid) ? .4 : 0)) || .4;
}
export function toRankingSessions(sessions: readonly LearningSession[], events: readonly LearningEvent[]) {
  const by = new Map<string, LearningEvent[]>();
  for (const e of events) (by.get(e.sessionId) ?? by.set(e.sessionId, []).get(e.sessionId)!).push(e);
  const out: RankingSession[] = [];
  for (const s of sessions) {
    if (!s.candidates.length) continue;
    const r: RankingSession = { id: s.sessionId, at: s.createdAt, candidates: s.candidates.map(c => c.candidateId), features: s.candidates.map(c => c.features),
      rule: s.candidates.map(c => c.ruleScore), exposed: new Set(), selected: new Set(), saved: new Set(), worn: new Set(), rejected: new Set(), edits: 0,
      truth: (s as LearningSession & { _truth?: number[] })._truth };
    for (const e of [...(by.get(s.sessionId) ?? [])].sort((a, b) => a.at.localeCompare(b.at))) {
      const c = e.candidateId;
      if (c && e.type === 'exposed') r.exposed.add(c); else if (c && e.type === 'selected') r.selected.add(c);
      else if (c && e.type === 'saved') r.saved.add(c); else if (c && e.type === 'worn') r.worn.add(c);
      else if (c && (e.type === 'rejected' || e.type === 'disliked')) r.rejected.add(c);
      else if (e.type === 'swapped' || e.type === 'removed' || e.type === 'edited' || e.type === 'undo') r.edits++;
    }
    for (const c of [...chosen(r), ...r.rejected]) r.exposed.add(c); // anything acted on was seen
    out.push(r);
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
/** (winner index, loser index, weight) inside each session. */
export function sessionPairs(s: RankingSession) {
  const ix = new Map(s.candidates.map((c, i) => [c, i])), ch = chosen(s), out: [number, number, number][] = [];
  for (const w of ch) for (const l of s.exposed) if (!ch.has(l)) out.push([ix.get(w)!, ix.get(l)!, pairWeight(s, w)]);
  for (const r of s.rejected) for (const o of s.exposed) if (!s.rejected.has(o) && !ch.has(o)) out.push([ix.get(o)!, ix.get(r)!, .3]);
  return out;
}
export function describe(sessions: readonly RankingSession[]) {
  return { sessions: sessions.length, withChoice: sessions.filter(s => chosen(s).size).length, withReject: sessions.filter(s => s.rejected.size).length,
    pairs: sessions.reduce((n, s) => n + sessionPairs(s).length, 0) };
}
