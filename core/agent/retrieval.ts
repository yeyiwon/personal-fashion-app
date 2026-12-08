// YEIWON CORE · Hybrid retrieval (no product imports, no model download).
// Documents are short records with weighted text fields and metadata. Lexical BM25 and a
// jamo-trigram vector (a cheap stand-in for embeddings; it catches Korean typos such as
// 가디간/카디건 and partial words, not meaning) are fused with Reciprocal Rank Fusion, filtered by
// metadata, optionally reranked, then compressed to the fields a model needs.

export interface RetrievalDoc<M = Record<string, unknown>> {
  id: string;
  /** text fields with weights, e.g. {name:[text,3], category:[text,2]} */
  fields: Record<string, [string, number]>;
  meta: M;
}
export interface Hit<M> { id: string; score: number; bm25: number; vector: number; doc: RetrievalDoc<M>; why: string[] }
export interface SearchOptions<M> {
  k?: number;
  /** keep only docs passing this (category, ownership, date range…) */
  filter?: (meta: M) => boolean;
  /** final ordering hook (e.g. a learned or rule score); receives fused hits */
  rerank?: (hits: Hit<M>[]) => Hit<M>[];
  /** 'bm25' | 'vector' | 'hybrid' (default) — kept for evaluation */
  mode?: 'bm25' | 'vector' | 'hybrid';
}

const JOSA = /(으로|에서|에게|하고|이랑|랑|이나|까지|부터|처럼|보다|은|는|이|가|을|를|도|만|의|에|와|과|로)$/;
/** Words with common Korean particles removed; Latin lower-cased. */
export function tokenize(text: string): string[] {
  return text.normalize('NFC').toLowerCase().split(/[^0-9a-z가-힣]+/).filter(Boolean)
    .map(w => (w.length > 2 ? w.replace(JOSA, '') : w)).filter(w => w.length > 0);
}
const L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', V = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', T = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
/** Hangul syllables split into jamo (카디건 → ㅋㅏㄷㅣㄱㅓㄴ), so a one-letter typo keeps most n-grams. */
export function jamo(text: string) {
  let out = '';
  for (const ch of text) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) { out += ch; continue; }
    out += L[Math.floor(c / 588)] + V[Math.floor((c % 588) / 28)] + (c % 28 ? T[c % 28] : '');
  }
  return out;
}
/** Jamo-level trigrams per word (spaces kept as boundaries). */
function grams(text: string) {
  const s = ' ' + jamo(text.normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣]+/g, ' ').trim()) + ' ';
  const m = new Map<string, number>();
  for (let i = 0; i + 3 <= s.length; i++) { const g = s.slice(i, i + 3); if (g.trim().length > 1) m.set(g, (m.get(g) ?? 0) + 1); }
  return m;
}
/** Cosine similarity of two short texts over jamo trigrams (0..1); typo-tolerant, not semantic. */
export function textSimilarity(a: string, b: string) {
  const x = grams(a), y = grams(b);
  let dot = 0; for (const [g, c] of x) dot += c * (y.get(g) ?? 0);
  return x.size && y.size ? dot / (norm(x) * norm(y)) : 0;
}
const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((a, v) => a + v * v, 0)) || 1;

export class HybridIndex<M = Record<string, unknown>> {
  private tf: Map<string, number>[] = [];
  private len: number[] = [];
  private df = new Map<string, number>();
  private avg = 1;
  /** per doc, per word: jamo-trigram vectors and their norms */
  private vec: { v: Map<string, number>; n: number }[][] = [];
  constructor(readonly docs: RetrievalDoc<M>[], private k1 = 1.2, private b = 0.75) {
    for (const d of docs) {
      const tf = new Map<string, number>();
      let n = 0;
      for (const [text, w] of Object.values(d.fields)) for (const t of tokenize(text)) { tf.set(t, (tf.get(t) ?? 0) + w); n += w; }
      this.tf.push(tf); this.len.push(n);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      const words = [...new Set(Object.values(d.fields).flatMap(([t]) => tokenize(t)))];
      this.vec.push(words.map(w => { const v = grams(w); return { v, n: norm(v) }; }));
    }
    this.avg = this.len.reduce((a, b) => a + b, 0) / Math.max(1, docs.length) || 1;
  }
  private idf(t: string) { const n = this.docs.length, df = this.df.get(t) ?? 0; return Math.log(1 + (n - df + 0.5) / (df + 0.5)); }
  /** BM25 with prefix matching (니트 ↔ 니트웨어), so short Korean stems still hit. */
  bm25(query: string) {
    const q = tokenize(query);
    return this.docs.map((_, i) => {
      let s = 0; const why: string[] = [];
      for (const t of q) {
        let f = this.tf[i].get(t) ?? 0, term = t;
        if (!f && t.length >= 2) for (const [k, v] of this.tf[i]) if (k.startsWith(t) || (k.length >= 2 && t.startsWith(k))) { f = v; term = k; break; }
        if (!f) continue;
        s += this.idf(term) * (f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + this.b * this.len[i] / this.avg));
        why.push(term);
      }
      return { s, why };
    });
  }
  /** For each query word, the closest word of the doc (cosine over jamo trigrams); the doc scores its best word. */
  vector(query: string) {
    const qs = tokenize(query).map(w => { const v = grams(w); return { v, n: norm(v) }; });
    return this.vec.map(words => {
      let best = 0;
      for (const q of qs) for (const d of words) { let dot = 0; for (const [g, c] of q.v) dot += c * (d.v.get(g) ?? 0); best = Math.max(best, dot / (q.n * d.n)); }
      return best;
    });
  }
  search(query: string, o: SearchOptions<M> = {}): Hit<M>[] {
    const mode = o.mode ?? 'hybrid', k = o.k ?? 8;
    const lex = this.bm25(query), vec = this.vector(query);
    const idx = this.docs.map((_, i) => i).filter(i => !o.filter || o.filter(this.docs[i].meta));
    const rank = (score: (i: number) => number) => new Map([...idx].filter(i => score(i) > 0).sort((a, b) => score(b) - score(a)).map((i, r) => [i, r]));
    const rl = rank(i => lex[i].s), rv = rank(i => (vec[i] >= 0.25 ? vec[i] : 0));
    // Reciprocal Rank Fusion (k=60): robust to the two scores' different scales.
    const fused = (i: number) => (mode !== 'vector' && rl.has(i) ? 1 / (60 + rl.get(i)!) : 0) + (mode !== 'bm25' && rv.has(i) ? 1 / (60 + rv.get(i)!) : 0);
    let hits = idx.filter(i => fused(i) > 0).sort((a, b) => fused(b) - fused(a) || a - b)
      .map(i => ({ id: this.docs[i].id, score: fused(i), bm25: lex[i].s, vector: vec[i], doc: this.docs[i], why: lex[i].why }));
    if (o.rerank) hits = o.rerank(hits);
    return hits.slice(0, k);
  }
}

/** Context compression: only the named fields, truncated, with the id kept for grounding. */
export function compress<M>(hits: Hit<M>[], fields: string[], maxChars = 600) {
  const rows: string[] = []; let used = 0;
  for (const h of hits) {
    const line = h.id + ' | ' + fields.map(f => h.doc.fields[f]?.[0] ?? '').filter(Boolean).join(' · ');
    if (used + line.length > maxChars) break;
    rows.push(line); used += line.length + 1;
  }
  return rows;
}

/** Recall@k and MRR for an evaluation set of {query, relevant ids}. */
export function evaluateRetrieval<M>(index: HybridIndex<M>, cases: { query: string; relevant: string[]; filter?: (m: M) => boolean }[], k = 5, mode: SearchOptions<M>['mode'] = 'hybrid') {
  let recall = 0, mrr = 0;
  for (const c of cases) {
    const ids = index.search(c.query, { k, mode, filter: c.filter }).map(h => h.id);
    const hit = ids.findIndex(id => c.relevant.includes(id));
    recall += c.relevant.filter(id => ids.includes(id)).length / c.relevant.length;
    mrr += hit >= 0 ? 1 / (hit + 1) : 0;
  }
  return { recall: recall / cases.length, mrr: mrr / cases.length };
}
