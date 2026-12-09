// Morphing composer. One glass body that changes shape with its state:
//   compact (a short pill) → expanded (full width, suggestions grow out of it) → typing → processing (the real
//   steps the outfit agent ran, as they are reported — no invented progress) → result (the body opens into an
//   action row: compare · edit · apply · save · undo).
// It sits above the dock and rides on top of the on-screen keyboard (visualViewport), so the look stays visible.
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PiArrowUpLight, PiMicrophoneLight, PiSparkleLight, PiXLight } from 'react-icons/pi';

export type AskState = 'compact' | 'expanded' | 'processing' | 'result';
export default function Ask({ state, setState, onSubmit, onCancel, engine, steps, message, actions, suggestions, placeholder }: {
  state: AskState; setState: (s: AskState) => void; onSubmit: (q: string) => void; onCancel?: () => void; engine?: string; steps: string[]; message?: string;
  actions?: ReactNode; suggestions: string[]; placeholder: string;
}) {
  const [text, setText] = useState(''), input = useRef<HTMLInputElement>(null), reduced = useReducedMotion();
  const [kb, setKb] = useState(0);
  // Voice: WebKit speech recognition where the engine offers it (Safari, and the iOS app's WKWebView when allowed);
  // the button does not appear where it is missing. Interim words go into the field; nothing is sent by itself.
  type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
  const Speech = typeof window !== 'undefined' ? ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition) : undefined;
  const rec = useRef<Rec | null>(null), [listening, setListening] = useState(false);
  const listen = () => {
    if (!Speech) return; if (listening) { rec.current?.stop(); return; }
    const r = new Speech(); r.lang = 'ko-KR'; r.interimResults = true; r.continuous = false;
    r.onresult = e => setText(Array.from(e.results).map(x => x[0]?.transcript ?? '').join(''));
    r.onend = () => { setListening(false); rec.current = null; }; r.onerror = () => { setListening(false); rec.current = null; };
    rec.current = r; setListening(true); r.start();
  };
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setKb(Math.max(0, innerHeight - v.height - v.offsetTop)); v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); }; }, []);
  useEffect(() => { if (state === 'expanded') input.current?.focus(); }, [state]);
  const send = (q: string) => { const v = q.trim(); if (!v) return; setText(''); input.current?.blur(); onSubmit(v); };
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 380, damping: 30 };
  const open = state !== 'compact';
  return <LayoutGroup>
    <div className="lv-askwrap" data-state={state} style={{ bottom: kb ? kb + 8 : undefined }}>
      <motion.div layout className="lv-askbody" transition={spring} data-state={state} onClick={() => state === 'compact' && setState('expanded')}>
        <AnimatePresence initial={false}>
          {state === 'expanded' && engine && <motion.p key="eng" className="lv-ask-engine" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{engine}</motion.p>}
          {state === 'expanded' && suggestions.length > 0 && <motion.div key="sug" layout className="lv-ask-sug" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            {suggestions.map((s, i) => <motion.button key={s} type="button" initial={{ opacity: 0, y: 8, scale: .9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 22, delay: .04 + i * .04 }} onClick={() => send(s)}>{s}</motion.button>)}
          </motion.div>}
          {state === 'processing' && <motion.ol key="steps" layout className="lv-ask-steps" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {steps.map((s, i) => <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}>{s}</motion.li>)}
          </motion.ol>}
          {state === 'result' && <motion.div key="res" layout className="lv-ask-result" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {message && <p role="status">{message}</p>}
            {onCancel && <button type="button" className="lv-ask-stop" onClick={onCancel}>멈추기</button>}
            {actions && <div className="lv-ask-actions">{actions}</div>}
          </motion.div>}
        </AnimatePresence>
        <motion.form layout="position" className="lv-ask-row" onSubmit={e => { e.preventDefault(); send(text); }}>
          <PiSparkleLight className="lv-ask-mark" aria-hidden="true" />
          {open ? <input ref={input} value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label="bello에게 요청" autoComplete="off" enterKeyHint="send"
            onFocus={() => setState('expanded')} />
            : <span className="lv-ask-ph">bello에게 요청하기</span>}
          {open && Speech && !text.trim() && <button type="button" className="lv-ask-mic" data-on={listening || undefined} aria-pressed={listening} aria-label={listening ? '듣기 멈추기' : '말로 요청하기'} onClick={e => { e.stopPropagation(); listen(); }}><PiMicrophoneLight /></button>}
          {open && (text.trim() ? <motion.button key="send" type="submit" aria-label="보내기" initial={{ scale: .4 }} animate={{ scale: 1 }}><PiArrowUpLight /></motion.button>
            : <button type="button" className="lv-ask-close" aria-label="접기" onClick={e => { e.stopPropagation(); setText(''); setState('compact'); }}><PiXLight /></button>)}
        </motion.form>
      </motion.div>
    </div>
  </LayoutGroup>;
}
