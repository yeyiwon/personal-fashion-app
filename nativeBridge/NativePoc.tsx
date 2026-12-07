import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { listGarments } from '../storage';
import { BelloNative } from './BelloNative';

// PoC panel shown only inside the iOS shell. It does not change any BELLO screen or data.
function Panel() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [text, setText] = useState('비 오는 날 출근할 때 니트랑 뭐 입을까?');
  const [pinned, setPinned] = useState(false);
  const file = useRef<HTMLInputElement>(null);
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
    return () => { void a.then(h => h.remove()); void b.then(h => h.remove()); };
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
      <button onClick={() => run('저장소', async () => ({ garments: (await listGarments()).length, persisted: await navigator.storage?.persisted?.(), estimate: await navigator.storage?.estimate?.() }))}>7 저장소</button>
    </div>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader();
      r.onload = () => run('Vision', () => BelloNative.analyzeImage({ base64: String(r.result).split(',')[1] ?? '' })); r.readAsDataURL(f); e.target.value = ''; }} />
    <ol style={{ margin: 0, paddingLeft: 16, wordBreak: 'break-all' }}>{log.map((l, i) => <li key={i}>{l}</li>)}</ol>
  </div>;
}

export function mountNativePoc() {
  const host = document.createElement('div');
  document.body.append(host);
  createRoot(host).render(<Panel />);
}
