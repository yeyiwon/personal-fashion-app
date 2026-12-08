// STEP 09 Performance Observatory — developer only (?debug=perf, or localStorage bello.debug=perf).
// Every value is read from a live source; anything the browser cannot report says 미측정/미지원.
// No photos, messages, body data or garment names are shown or kept: only counts, timings and hostnames.
import { useEffect, useState } from 'react';
import { qualityState, onQuality } from './adaptiveQuality';
import { hapticBackend, hapticLog, hapticsEnabled } from './haptics';
import { visionRouter } from '../inference/vision';
import { profileSummary, heapMB } from '../inference/profiler';
import { schedulerState, lastVisionInfo } from '../subjectMask';
import { pixelStats } from '../inference/pixels';
import { readUsage } from '../agent/llm/router';
import { intelligenceSnapshot } from './intelligence';


type Frames = { n: number; p50: number; p95: number; p99: number; over50: number; worst: number };
function useFrames() {
  const [s, set] = useState<Frames | null>(null);
  useEffect(() => {
    const gaps: number[] = []; let last = 0, raf = 0;
    const step = (t: number) => { if (last) { gaps.push(t - last); if (gaps.length > 600) gaps.shift(); } last = t; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    const tick = setInterval(() => {
      if (!gaps.length) return; const a = [...gaps].sort((x, y) => x - y), q = (p: number) => +a[Math.min(a.length - 1, Math.floor(a.length * p))]!.toFixed(1);
      set({ n: a.length, p50: q(.5), p95: q(.95), p99: q(.99), over50: a.filter(x => x > 50).length, worst: +a[a.length - 1]!.toFixed(0) });
    }, 1000);
    return () => { cancelAnimationFrame(raf); clearInterval(tick); };
  }, []);
  return s;
}
function useLongTasks() {
  const [n, set] = useState<number | null>(null);
  useEffect(() => {
    if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;
    let count = 0; set(0);
    const o = new PerformanceObserver(l => { count += l.getEntries().length; set(count); });
    o.observe({ type: 'longtask' }); return () => o.disconnect();
  }, []);
  return n;
}
function externalHosts() {
  const hosts = new Map<string, number>();
  for (const e of performance.getEntriesByType('resource')) {
    try { const u = new URL(e.name); if (u.origin !== location.origin && u.protocol.startsWith('http')) hosts.set(u.hostname, (hosts.get(u.hostname) ?? 0) + 1); } catch { /* blob:, data: */ }
  }
  return [...hosts].sort((a, b) => b[1] - a[1]);
}

export default function PerformanceObservatory() {
  const frames = useFrames(), longTasks = useLongTasks();
  const [, refresh] = useState(0);
  const [open, setOpen] = useState(true);
  useEffect(() => { const off = onQuality(() => refresh(x => x + 1)); const t = setInterval(() => refresh(x => x + 1), 2000); return () => { off(); clearInterval(t); }; }, []);
  const usage = readUsage().slice(-20), lastLlm = usage.at(-1);
  const vision = profileSummary(), sched = schedulerState(), heap = heapMB(), hosts = externalHosts();
  const cost = usage.reduce<number | null>((sum, u) => sum === null || u.costUSD === null ? null : sum + u.costUSD, 0);
  const n = navigator as Navigator & { deviceMemory?: number };
  if (!open) return <button className="perf-observatory-toggle" onClick={() => setOpen(true)}>perf</button>;
  return <aside className="perf-observatory" aria-label="성능 관측(개발자)">
    <header><b>Performance Observatory</b><button onClick={() => setOpen(false)} aria-label="닫기">×</button></header>
    <dl>
      <dt>환경</dt><dd>{n.hardwareConcurrency ?? '?'} cores · {n.deviceMemory ? n.deviceMemory + 'GB' : '메모리 미지원'} · backdrop {document.documentElement.dataset.backdrop}</dd>
      <dt>품질</dt><dd>{qualityState.tier} ({qualityState.choice}, {qualityState.reason}) · 변경 {qualityState.changes.length} · 창 {qualityState.windows}{qualityState.lastWindow ? ` · 최근 ${qualityState.lastWindow.slow}/${qualityState.lastWindow.frames} 느림, 최악 ${qualityState.lastWindow.worstMs}ms` : ''}</dd>
      <dt>프레임 10초</dt><dd>{frames ? `p50 ${frames.p50} · p95 ${frames.p95} · p99 ${frames.p99} · >50ms ${frames.over50} · 최악 ${frames.worst}ms` : '측정 중'}</dd>
      <dt>Long task</dt><dd>{longTasks ?? '미지원(이 브라우저)'}</dd>
      <dt>JS 메모리</dt><dd>{heap === null ? '미측정(이 브라우저는 제공하지 않음)' : heap + 'MB'}</dd>
      <dt>비전</dt><dd>{lastVisionInfo() ? `${lastVisionInfo()!.backend} · ${lastVisionInfo()!.model} · 마지막 ${lastVisionInfo()!.runMs ?? '?'}ms` : '실행 없음'} · 대기 {sched.waiting} · 실행 {sched.busy ? 1 : 0} · 미룸 {sched.deferrals}/강제 {sched.forced} · 픽셀 worker {pixelStats.worker}/inline {pixelStats.inline}</dd>
      <dt>비전 기록</dt><dd>{JSON.stringify(vision).slice(0, 220)}</dd>
      <dt>런타임</dt><dd>{visionRouter.status().map(r => `${r.id}:${r.available === null ? '미확인' : r.available ? '가능' : '불가'}`).join(' · ')}</dd>
      <dt>LLM</dt><dd>{lastLlm ? `${lastLlm.kind} · ${lastLlm.model} · 첫 글자 ${lastLlm.firstTextMs ?? '?'}ms · 전체 ${lastLlm.ms}ms · ${lastLlm.ok ? '성공' : '실패'}` : '이 기기에서 기록 없음(연결 상태는 대화를 열 때 확인)'}</dd>
      <dt>AI 상태</dt><dd>{intelligenceSnapshot().shown ?? '없음'}</dd>
      <dt>햅틱</dt><dd>{hapticBackend()} · {hapticsEnabled() ? '켜짐' : '꺼짐'} · 요청 {hapticLog.length} (API 호출 기록, 실제 진동 아님)</dd>
      <dt>외부 호출</dt><dd>{hosts.length ? hosts.map(([h, c]) => h + ' ' + c).join(' · ') : '없음'}</dd>
      <dt>확인된 비용</dt><dd>{cost === null ? '일부 알 수 없음' : '$' + cost.toFixed(4)} (최근 LLM {usage.length}건)</dd>
    </dl>
  </aside>;
}
