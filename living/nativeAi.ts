// On-device language model for the Living composer, when BELLO runs as the iOS app on a device with Apple
// Intelligence (Foundation Models, iOS 26+). The model only UNDERSTANDS the request (structured output) and
// EXPLAINS the result (streamed text); choosing clothes stays with the wardrobe agent, so it can never invent a
// garment. Everywhere else (web, older iPhones, Apple Intelligence off) this returns null and the rule path runs.
import { BelloNative, isNativeApp } from '../nativeBridge/BelloNative';

let state: Promise<string> | null = null;
/** 'available' or the reason it is not (device-not-eligible · apple-intelligence-off · requires-ios-26 · web). */
export function deviceModel(): Promise<string> {
  if (!isNativeApp()) return Promise.resolve('web');
  state ??= BelloNative.capabilities().then(c => c.foundationModels).catch(() => 'unavailable');
  return state;
}
export async function understand(text: string) {
  if ((await deviceModel()) !== 'available') return null;
  try { return await BelloNative.structured({ text: text.slice(0, 280) }); } catch { return null; }
}
/** Streams the model's words into onText. Returns a cancel function (really stops the model task). */
export function explain(prompt: string, onText: (t: string, done: boolean) => void): () => void {
  const requestId = 'lv-' + Date.now().toString(36);
  let handle: { remove: () => Promise<void> } | null = null, live = true;
  void BelloNative.addListener('llm', e => {
    if (e.requestId !== requestId || !live) return;
    onText(e.text, e.done);
    if (e.done) { live = false; void handle?.remove(); }
  }).then(h => { handle = h; return BelloNative.chat({ requestId, prompt, instructions: '한국어로 한두 문장만 말한다. 주어진 옷 이름만 사용하고 새 옷을 지어내지 않는다.' }); })
    .catch(() => { live = false; onText('', true); });
  return () => { if (!live) return; live = false; void BelloNative.cancelChat({ requestId }); void handle?.remove(); };
}
export const occasionFrom = (o?: string) => (!o ? null : /출근|회사|오피스|비즈니스/.test(o) ? '출근' : /데이트|약속/.test(o) ? '데이트' : /여행/.test(o) ? '여행' : null);
