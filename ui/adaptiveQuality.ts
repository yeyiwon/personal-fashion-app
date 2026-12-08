// STEP 09 Adaptive Graphics Quality. Three tiers that keep BELLO's look and only trade the costly parts:
//   precision  — everything, incl. SVG backdrop refraction where the browser supports it (Chromium)
//   balanced   — refraction falls back to the CSS diffusion glass (what Safari always shows)
//   efficiency — lighter blur on floating glass, no Fresnel ring, no finger-following light
// Accessibility (reduced motion/transparency, more contrast) is the system's choice and is applied by the
// existing media-query CSS on top of any tier.
// Auto mode watches frames only for a moment after each touch or scroll (no permanent rAF loop) and steps
// down after two bad windows in a row, back up after a long calm. A person can fix the tier in Settings.

export type Tier = 'precision' | 'balanced' | 'efficiency';
export type QualityChoice = 'auto' | Tier;
const KEY = 'bello.quality';
const ORDER: Tier[] = ['efficiency', 'balanced', 'precision'];

export const qualityState = {
  tier: 'precision' as Tier, choice: 'auto' as QualityChoice, reason: 'start',
  windows: 0, badWindows: 0, changes: [] as { at: number; from: Tier; to: Tier; reason: string }[],
  lastWindow: null as null | { frames: number; slow: number; worstMs: number },
};
const listeners = new Set<() => void>();
export const onQuality = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export function readQualityChoice(): QualityChoice {
  try { const v = localStorage.getItem(KEY); return v === 'precision' || v === 'balanced' || v === 'efficiency' ? v : 'auto'; } catch { return 'auto'; }
}
export function setQualityChoice(choice: QualityChoice) {
  try { if (choice === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* storage unavailable */ }
  qualityState.choice = choice;
  apply(choice === 'auto' ? deviceHint().tier : choice, choice === 'auto' ? deviceHint().reason : 'user');
}

function deviceHint(): { tier: Tier; reason: string } {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (n.connection?.saveData) return { tier: 'efficiency', reason: 'save-data' };
  if (matchMedia('(update: slow)').matches) return { tier: 'efficiency', reason: 'slow display' };
  if ((n.deviceMemory ?? 8) <= 2 || (n.hardwareConcurrency ?? 8) <= 2) return { tier: 'balanced', reason: 'small device' };
  return { tier: 'precision', reason: 'device' };
}

let backdropSupported: string | undefined;
function apply(tier: Tier, reason: string) {
  const root = document.documentElement;
  if (backdropSupported === undefined) backdropSupported = root.dataset.backdrop ?? 'diffusion';
  const from = qualityState.tier;
  qualityState.tier = tier; qualityState.reason = reason;
  root.dataset.quality = tier;
  // Refraction is the single most expensive layer; below precision every browser gets the diffusion glass.
  root.dataset.backdrop = tier === 'precision' ? backdropSupported : 'diffusion';
  if (from !== tier) { qualityState.changes.push({ at: Math.round(performance.now()), from, to: tier, reason }); if (qualityState.changes.length > 20) qualityState.changes.shift(); }
  for (const f of listeners) f();
}

// ── watching ──────────────────────────────────────────────────────────────────────────────────────
const WINDOW_MS = 1500, SLOW_MS = 34, BAD_SHARE = .15, MIN_FRAMES = 30;
const COOLDOWN_MS = 20_000, CALM_TO_RISE_MS = 60_000;
let watching = false, lastChange = -Infinity, lastBad = -Infinity;
let ceiling = () => deviceHint().tier; // auto never rises above what the device started with
export function resetQualityForTest(top: Tier) { lastChange = -Infinity; lastBad = -Infinity; ceiling = () => top; qualityState.badWindows = 0; }

function watchWindow() {
  if (watching || document.hidden) return;
  watching = true;
  let frames = 0, slow = 0, worst = 0, last = 0, startAt = 0;
  const step = (t: number) => {
    if (!startAt) { startAt = t; last = t; requestAnimationFrame(step); return; }
    const gap = t - last; last = t; frames++;
    if (gap > SLOW_MS) slow++; if (gap > worst) worst = gap;
    if (t - startAt < WINDOW_MS) { requestAnimationFrame(step); return; }
    watching = false;
    judge({ frames, slow, worstMs: Math.round(worst) });
  };
  requestAnimationFrame(step);
}
export function judge(w: { frames: number; slow: number; worstMs: number }, now = performance.now()) {
  qualityState.lastWindow = w; qualityState.windows++;
  if (w.frames < MIN_FRAMES * .5) return; // tab throttled or the page was busy elsewhere: no verdict
  const bad = w.slow / w.frames > BAD_SHARE;
  if (bad) { qualityState.badWindows++; lastBad = now; } else qualityState.badWindows = 0;
  if (qualityState.choice !== 'auto' || now - lastChange < COOLDOWN_MS) return;
  const i = ORDER.indexOf(qualityState.tier);
  if (qualityState.badWindows >= 2 && i > 0) { lastChange = now; qualityState.badWindows = 0; apply(ORDER[i - 1]!, 'slow frames'); }
  else if (!bad && now - lastBad > CALM_TO_RISE_MS && i < ORDER.indexOf(ceiling())) { lastChange = now; apply(ORDER[i + 1]!, 'calm'); }
}

export function installAdaptiveQuality() {
  if (typeof document === 'undefined') return;
  qualityState.choice = readQualityChoice();
  const start = qualityState.choice === 'auto' ? deviceHint() : { tier: qualityState.choice, reason: 'user' };
  apply(start.tier, start.reason);
  const kick = () => watchWindow();
  addEventListener('pointerdown', kick, { passive: true, capture: true });
  addEventListener('scroll', kick, { passive: true, capture: true });
  addEventListener('keydown', kick, { passive: true, capture: true });
}
