import { useMemo, useRef, useState } from 'react';
import { Preview, type Player, type Device } from './Preview';
import { base, type Design } from './tokens';
import './studio.css';
import './homeReview.css';
const empty = () => {};
const modes = { lens: '탭해서 선택', pull: '쓸어서 선택' } as const;

export default function HomeInteractionReview({ edit }: { edit: () => void }) {
  const [mode, setMode] = useState<keyof typeof modes>('lens');
  const [device, setDevice] = useState<Device>('390');
  const [route, setRoute] = useState('home');
  const player = useRef<Player>(null);
  const config = useMemo<Design>(
    () => ({ ...base, homeControls: mode }),
    [mode],
  );
  return (
    <main className="home-review">
      <aside className="hr-controls">
        <header>
          <b className="hr-brand">bello</b>
          <h1>홈 인터랙션</h1>
        </header>
        <fieldset>
          <legend>상단 메뉴 조작</legend>
          <div className="hr-switch">
            {(Object.keys(modes) as (keyof typeof modes)[]).map((k) => (
              <button
                aria-pressed={mode === k}
                key={k}
                onClick={() => setMode(k)}
              >
                {modes[k]}
              </button>
            ))}
          </div>
        </fieldset>
        {route !== 'home' && (
          <button
            className="hr-back"
            onClick={() => player.current?.navigate('home')}
          >
            ← 코디 홈으로 돌아가기
          </button>
        )}
        <div className="hr-tools">
          <label>
            화면 너비
            <select
              value={device}
              onChange={(e) => setDevice(e.target.value as Device)}
            >
              {['375', '390', '430'].map((w) => (
                <option key={w} value={w}>
                  {w} px
                </option>
              ))}
            </select>
          </label>
          <button onClick={edit}>디자인 에디터 ↗</button>
        </div>
      </aside>
      <section className="hr-stage" aria-label="조작 미리보기">
        <Preview
          ref={player}
          surface="home"
          design={config}
          section="motion"
          tool="use"
          device={device}
          label="인터랙션 비교"
          notes={[]}
          look={null}
          onWorn={empty}
          onOptics={empty}
          onRoute={(value) => setRoute(value.replace(/^#\/?/, '') || 'home')}
          onPick={empty}
          onNote={empty}
          onEdit={empty}
        />
      </section>
    </main>
  );
}
