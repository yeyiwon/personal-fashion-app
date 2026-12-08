// YEIWON CORE · Natural-language shopping constraints (Korean). The vocabulary comes from the
// product; this module only knows how constraints are phrased: price ranges, "말고/빼고/제외",
// "내가 가진 X에 어울리는", "겹치지 않는". What it cannot read stays in `unparsed`; nothing is guessed.

export interface QueryVocab {
  categories: Record<string, string>;   // word → category id
  colors: Record<string, string>;       // word → colour name
  materials?: string[];
  styles?: string[];
  occasions?: Record<string, string>;   // word → occasion id
  brands?: string[];
}
export interface ShoppingConstraints {
  category: string | null;
  colors: string[];
  priceMin: number | null;
  priceMax: number | null;
  materials: string[];
  styles: string[];
  occasion: string | null;
  brands: string[];
  /** relation to what the person owns */
  relation: { kind: 'goes_with' | 'not_duplicate'; category: string | null; colors: string[] } | null;
  excludes: { categories: string[]; colors: string[]; materials: string[]; brands: string[] };
  unparsed: string[];
}

const won = (n: string, unit?: string) => {
  const v = Number(n.replace(/,/g, ''));
  return unit === '만' ? v * 10000 : unit === '천' ? v * 1000 : v;
};
export function parsePriceRange(text: string): { min: number | null; max: number | null } {
  const t = text.replace(/\s+/g, '');
  let m = t.match(/(\d[\d,]*)(만|천)?원?[~\-–](\d[\d,]*)(만|천)?원/);
  if (m) return { min: won(m[1], m[2] ?? m[4]), max: won(m[3], m[4]) };
  m = t.match(/(\d[\d,]*)(만|천)?원?(이하|미만|아래|안쪽|까지|내)/);
  if (m) return { min: null, max: won(m[1], m[2]) - (m[3] === '미만' ? 1 : 0) };
  m = t.match(/(\d[\d,]*)(만|천)?원?(이상|넘는|부터)/);
  if (m) return { min: won(m[1], m[2]), max: null };
  m = t.match(/(\d+)만원대/);
  if (m) return { min: +m[1] * 10000, max: (+m[1] + (+m[1] >= 10 ? 10 : 1)) * 10000 - 1 };
  return { min: null, max: null };
}

export function parseShoppingQuery(text: string, v: QueryVocab): ShoppingConstraints {
  const out: ShoppingConstraints = { category: null, colors: [], priceMin: null, priceMax: null, materials: [], styles: [], occasion: null, brands: [], relation: null,
    excludes: { categories: [], colors: [], materials: [], brands: [] }, unparsed: [] };
  const t = text.normalize('NFC');
  const price = parsePriceRange(t); out.priceMin = price.min; out.priceMax = price.max;
  const find = (s: string, words: Record<string, string>) => Object.keys(words).filter(w => s.includes(w)).sort((a, b) => b.length - a.length);
  // Exclusions: "<word> 말고 / 빼고 / 제외 / 아닌" scope the word just before.
  const excluded = new Set<string>();
  for (const m of t.matchAll(/([가-힣A-Za-z]+)\s*(?:은|는|이|가)?\s*(말고|빼고|제외|아닌)/g)) {
    const w = m[1];
    for (const k of find(w, v.categories)) { out.excludes.categories.push(v.categories[k]); excluded.add(k); }
    for (const k of find(w, v.colors)) { out.excludes.colors.push(v.colors[k]); excluded.add(k); }
    for (const k of v.materials ?? []) if (w.includes(k)) { out.excludes.materials.push(k); excluded.add(k); }
    for (const k of v.brands ?? []) if (w.includes(k)) { out.excludes.brands.push(k); excluded.add(k); }
  }
  // Relation to owned clothes: "내가 가진 검은색 바지에 어울리는 재킷" → goes_with(하의, 블랙), wanted = 아우터.
  const rel = t.match(/(?:내가\s*가진|갖고\s*있는|보유한|내)\s*(.+?)(?:에|이랑|랑|와|과)\s*(?:어울리는|맞는|같이\s*입을)/);
  let rest = t;
  if (rel) {
    const part = rel[1];
    const cats = find(part, v.categories), cols = find(part, v.colors);
    out.relation = { kind: 'goes_with', category: cats[0] ? v.categories[cats[0]] : null, colors: cols.map(c => v.colors[c]) };
    rest = t.replace(rel[0], ' ');
  } else if (/(?:기존|가진|보유한)\s*옷(?:과|이랑|하고)?\s*(?:겹치지|중복되지)\s*않/.test(t)) {
    out.relation = { kind: 'not_duplicate', category: null, colors: [] };
  }
  // Wanted category: the category word outside the relation phrase (the last one mentioned is the object).
  const cats = find(rest, v.categories).filter(k => !excluded.has(k));
  if (cats.length) { const last = cats.map(k => [rest.lastIndexOf(k), k] as const).sort((a, b) => b[0] - a[0])[0][1]; out.category = v.categories[last]; }
  out.colors = [...new Set(find(rest, v.colors).filter(k => !excluded.has(k)).map(k => v.colors[k]))];
  out.materials = (v.materials ?? []).filter(k => rest.includes(k) && !excluded.has(k));
  out.styles = (v.styles ?? []).filter(k => rest.includes(k));
  const occ = find(t, v.occasions ?? {}); out.occasion = occ[0] ? v.occasions![occ[0]] : null;
  out.brands = (v.brands ?? []).filter(k => rest.includes(k) && !excluded.has(k));
  if (/좋아하는\s*스타일|내\s*취향/.test(t)) out.styles.push('@preference');
  const known = [...Object.keys(v.categories), ...Object.keys(v.colors), ...(v.materials ?? []), ...(v.styles ?? []), ...Object.keys(v.occasions ?? {}), ...(v.brands ?? [])];
  out.unparsed = t.split(/[\s,]+/).filter(w => w.length >= 2 && !known.some(k => w.includes(k)) && !/[0-9]|원|이하|이상|말고|빼고|제외|어울리|찾아|추천|보여|내가|가진|있는|기존|겹치지|않는|중복|좋아하는|스타일이면서|면서|입을|수|때|할|을|를/.test(w));
  return out;
}
