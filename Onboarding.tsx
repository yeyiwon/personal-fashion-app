import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BrandWordmark } from './ui/BrandWordmark';
import { BelloMotion } from './ui/BelloMotion';
import { BelloSymbol } from './ui/BelloSymbol';
import { Icon, message } from './presentation';
import { useScopedState, useStudio, type PageProps } from './studio';
import './ui/welcome.css';

export default function Onboarding({ go }: Pick<PageProps, 'go'>) {
  const [, complete] = useScopedState('intro.complete', false);
  const [name, saveName] = useScopedState('display-name', '');
  const [naming, setNaming] = useState(false);
  const [draft, setDraft] = useState(name);
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const { notify } = useStudio();

  function finish(skip: boolean) {
    try {
      if (!skip && draft.trim()) saveName(draft.trim());
      complete(true);
      go('home');
    } catch (error) {
      notify(message(error));
    }
  }

  return <main className="welcome-space" data-step={naming ? 'name' : 'hello'}>
    <header className="welcome-header">
      <BrandWordmark />
      {naming && <button className="welcome-skip" type="button" onClick={() => finish(true)}>건너뛰기</button>}
    </header>
    <form className="welcome-body" onSubmit={event => {
      event.preventDefault();
      if (composing.current) return;
      if (naming) finish(false);
      else {
        // Keep focus in the initiating touch event for mobile keyboards.
        flushSync(() => setNaming(true));
        input.current?.focus({ preventScroll: true });
      }
    }}>
      <div className="welcome-stage">
        <div className="welcome-figure" aria-hidden="true">
          <div className="welcome-pearl">{naming ? <BelloSymbol/> : <BelloMotion/>}</div>
        </div>
        <div className="welcome-copy">
          <h1><span hidden={naming}>만나서 반가워요.</span><label hidden={!naming} htmlFor="welcome-nickname">어떻게 불러드릴까요?</label></h1>
          <div className="welcome-field" inert={!naming} aria-hidden={!naming}><div>
            <input ref={input} id="welcome-nickname" aria-label="이름 또는 닉네임" autoComplete="nickname" enterKeyHint="done" type="text"
              placeholder="이름 또는 닉네임" maxLength={24} value={draft} onChange={e => setDraft(e.target.value)}
              onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
              onKeyDown={e => { if (e.key === 'Enter' && (composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)) e.preventDefault(); }} />
          </div></div>
        </div>
      </div>
      <footer className="welcome-footer"><button type="submit" className="welcome-continue">
        {naming ? '홈으로' : '시작하기'}<Icon name="arrow" size={17} />
      </button></footer>
    </form>
  </main>;
}
