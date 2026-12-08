import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { listGarments } from '../storage';
import { BelloNative } from './BelloNative';
import { haptic, nativeTimings, type HapticEvent } from '../ui/haptics';

// PoC panel shown only inside the iOS shell. It does not change any BELLO screen or data.
function Panel() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [text, setText] = useState('비 오는 날 출근할 때 니트랑 뭐 입을까?');
  const [pinned, setPinned] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const cutFile = useRef<HTMLInputElement>(null), ocrFile = useRef<HTMLInputElement>(null);
  const [cut, setCut] = useState<string | null>(null);
  const [stream, setStream] = useState('');
  const add = (line: string) => setLog(l => [new Date().toLocaleTimeString('ko-KR') + ' ' + line, ...l].slice(0, 40));
  const run = async (label: string, job: () => Promise<unknown>) => {
    const t = performance.now();
    try { add(`${label} ✓ ${Math.round(performance.now() - t)}ms ${JSON.stringify(await job())}`); }
    catch (e) { add(`${label} ✗ ${String((e as Error).message ?? e)}`); }
  };
  useEffect(() => {
    // Model tool → React: answer wardrobe questions from the existing personal store (read-only).
    const a = BelloNative.addListener('wardrobeQuery', async ({ requestId, query }) => {
      const words = query.split(/\s+/).filter(w => w.length > 1);
      const found = (await listGarments()).filter(g => words.some(w => (g.name + ' ' + g.category).includes(w))).slice(0, 12)
        .map(g => ({ id: g.id, name: g.name, category: g.category }));
      add(`도구 호출 searchWardrobe("${query}") → ${found.length}벌`);
      await BelloNative.resolveWardrobeQuery({ requestId, json: JSON.stringify({ count: found.length, garments: found }) });
    });
    // Swift glass control → React state.
    const b = BelloNative.addListener('glassAction', ({ action, pinned }) => { setPinned(pinned); add(`유리 컨트롤 ${action} (pinned=${pinned})`); });
    // STEP 10: streamed answers and system signals.
    const c = BelloNative.addListener('llm', e => { setStream(e.text); if (e.done) add(`FM 스트림 끝 첫 글자 ${e.firstTokenMs}ms · 전체 ${e.ms ?? '?'}ms · 도구 ${JSON.stringify(e.toolCalls ?? [])}${e.error ? ' · 오류 ' + e.error : ''}${e.cancelled ? ' · 취소' : ''}`); });
    const d = BelloNative.addListener('thermal', e => add('열 상태 ' + e.state));
    const f = BelloNative.addListener('memoryWarning', () => add('메모리 경고'));
    const g = BelloNative.addListener('power', e => add('저전력 ' + e.lowPower));
    return () => { for (const h of [a, b, c, d, f, g]) void h.then(x => x.remove()); };
  }, []);
  const box: React.CSSProperties = { position: 'fixed', left: 12, right: 12, bottom: 'calc(env(safe-area-inset-bottom) + 84px)', zIndex: 9999, maxHeight: '60vh', overflow: 'auto',
    background: 'rgba(250,250,248,.96)', borderRadius: 18, padding: 12, font: '13px/1.45 system-ui', boxShadow: '0 12px 30px -12px rgba(36,38,40,.45)' };
  if (!open) return <button onClick={() => setOpen(true)} style={{ position: 'fixed', right: 12, top: 'calc(env(safe-area-inset-top) + 8px)', zIndex: 9999, padding: '8px 12px', borderRadius: 999, border: 0, background: '#242628', color: '#fafaf8', font: '12px system-ui' }}>Native PoC</button>;
  return <div style={box}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}><b>Native PoC</b><button onClick={() => setOpen(false)}>닫기</button></div>
    <textarea value={text} onChange={e => setText(e.target.value)} rows={2} style={{ width: '100%', fontSize: 16 }} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
      <button onClick={() => run('상태', () => BelloNative.status())}>1·2 상태·한국어</button>
      <button onClick={() => run('구조화', () => BelloNative.structured({ text }))}>3 구조화 응답</button>
      <button onClick={() => run('도구', () => BelloNative.toolDemo({ text }))}>3 Tool Calling</button>
      <button onClick={() => file.current?.click()}>4 Vision 분석</button>
      <button onClick={() => run('유리 표시', () => BelloNative.showGlassControl({ pinned }))}>5 유리 컨트롤</button>
      <button onClick={() => { const next = !pinned; setPinned(next); void run('React→Swift', () => BelloNative.setGlassState({ pinned: next })); }}>6 React→Swift 고정 {pinned ? '해제' : ''}</button>
      <button onClick={() => run('유리 숨김', () => BelloNative.hideGlassControl())}>유리 숨김</button>
      <button onClick={() => run('기능', () => BelloNative.capabilities())}>8 기기 기능</button>
      <button onClick={() => { const seq: HapticEvent[] = ['selection', 'lightImpact', 'commit', 'success', 'warning', 'error'];
        seq.forEach((ev, i) => setTimeout(() => { haptic(ev); add('햅틱 요청 ' + ev); }, i * 1200));
        setTimeout(() => add('햅틱 시간 ' + JSON.stringify(nativeTimings.slice(-6))), seq.length * 1200 + 300); }}>9 햅틱 6종(1.2초 간격)</button>
      <button onClick={() => { setStream(''); void run('FM 스트림 시작', () => BelloNative.chat({ requestId: 'diag-' + Date.now(), prompt: text })); }}>10 FM 스트리밍+도구</button>
      <button onClick={() => cutFile.current?.click()}>11 Vision 배경 제거</button>
      <button onClick={() => ocrFile.current?.click()}>12 Vision 글자</button>
      <button onClick={() => run('저장소', async () => ({ garments: (await listGarments()).length, persisted: await navigator.storage?.persisted?.(), estimate: await navigator.storage?.estimate?.() }))}>7 저장소</button>
    </div>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader();
      r.onload = () => run('Vision', () => BelloNative.analyzeImage({ base64: String(r.result).split(',')[1] ?? '' })); r.readAsDataURL(f); e.target.value = ''; }} />
    <input ref={cutFile} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader();
      r.onload = () => run('배경 제거', async () => { const o = await BelloNative.cutout({ base64: String(r.result).split(',')[1] ?? '' }); setCut(o.png ? 'data:image/png;base64,' + o.png : null); return { instances: o.instances, size: o.width + 'x' + o.height, ms: o.ms }; }); r.readAsDataURL(f); e.target.value = ''; }} />
    <input ref={ocrFile} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader();
      r.onload = () => run('글자', async () => { const o = await BelloNative.recognizeText({ base64: String(r.result).split(',')[1] ?? '' }); return { ms: o.ms, lines: o.lines.slice(0, 10).map(l => l.text) }; }); r.readAsDataURL(f); e.target.value = ''; }} />
    {stream && <p style={{ background: '#f1efec', padding: 8, borderRadius: 10, whiteSpace: 'pre-wrap' }}>{stream}</p>}
    {cut && <img src={cut} alt="배경 제거 결과" style={{ maxWidth: '100%', background: 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0/16px 16px', borderRadius: 10 }} />}
    <ol style={{ margin: 0, paddingLeft: 16, wordBreak: 'break-all' }}>{log.map((l, i) => <li key={i}>{l}</li>)}</ol>
  </div>;
}

export function mountNativePoc() {
  const host = document.createElement('div');
  document.body.append(host);
  createRoot(host).render(<Panel />);
}
