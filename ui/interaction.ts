// STEP 09 Resource scheduling: touch, scroll, drag and typing come first. Background work (photo repair,
// pre-processing) asks here before starting and waits until input has been quiet for a moment, but never
// longer than a cap, so nothing the person asked for is delayed forever. Work already running is not paused.
const QUIET_MS = 300;
let lastInput = -Infinity, installed = false;
function install() {
  if (installed || typeof addEventListener === 'undefined') return;
  installed = true;
  const mark = () => { lastInput = performance.now(); };
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'scroll', 'keydown', 'touchmove'])
    addEventListener(type, mark, { passive: true, capture: true });
}
install();
/** ms until input has been quiet for QUIET_MS (0 = now). */
export function quietIn(now = performance.now()) { return Math.max(0, lastInput + QUIET_MS - now); }
export function markInputForTest(at: number) { lastInput = at; }
