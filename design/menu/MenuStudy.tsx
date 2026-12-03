import { useLayoutEffect, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Icon } from '../../presentation';
import NavigationRail from '../../NavigationRail';
import { sections, titles } from '../../routes';
import { base, type Design } from '../tokens';
import { design as live, inFrame } from '../runtime';
import { chapters, directory, alias, clothImages } from './catalog';
import FabricLens from './FabricLens';
import MenuInspector, { defaultStudy, type StudySettings } from './MenuInspector';
import './menu.css';

const key = 'bello.menu-study.v1';
const normalize = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s/g, '');
function loadStudy(): StudySettings {
  try { return { ...defaultStudy, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return defaultStudy; }
}

export default function MenuStudy({ follow }: { follow: (event: MouseEvent<HTMLAnchorElement>, id: string) => void }) {
  const [settings, setSettings] = useState(() => inFrame ? defaultStudy : loadStudy());
  const [d, setDesign] = useState<Design>({ ...base, ...live });
  const [index, setIndex] = useState(0), [pulse, setPulse] = useState(0);
  const [panel, setPanel] = useState<'search' | 'directory' | 'edit' | null>(null);
  const [query, setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null), search = useRef<HTMLInputElement>(null);
  const down = useRef<{ x: number; y: number } | null>(null), suppressClick = useRef(false);
  const chapter = chapters[index];
  useEffect(() => {
    const sync = () => setDesign({ ...base, ...live });
    window.addEventListener('bello-design-change', sync);
    return () => window.removeEventListener('bello-design-change', sync);
  }, []);
  useLayoutEffect(() => {
    if (!panel) return;
    const el = dialog.current!;
    el.showModal();
    if (panel === 'search') search.current?.focus();
    return () => el.close();
  }, [panel]);
  function update(next: StudySettings) {
    setSettings(next);
    try { if (!inFrame) localStorage.setItem(key, JSON.stringify(next)); } catch { /* In-memory settings still work. */ }
  }
  const style = { ...d, ...settings.optics, finishes: { ...d.finishes, ...settings.optics.finishes } };
  const autoLayout = d.menuLayout ?? (d.interaction === 'looks' ? 'index' : 'fan');
  const structure = settings.layout === 'auto' ? autoLayout : settings.layout;
  function choose(next: number) {
    if (next === index) return;
    setIndex(next); setPulse(n => n + 1);
  }
  function show(kind: typeof panel) { setQuery(''); setPanel(kind); }
  function link(id: string, label: string = titles[id]) {
    return <a key={id} href={'#/' + id} onClick={e => follow(e, id)}><span>{label}</span><Icon name="diagonal" size={15} /></a>;
  }
  const matches = directory.filter(([id, name]) => normalize(name + (alias[id] ?? '')).includes(normalize(query)));
  const css = {
    '--ms-gap': settings.spacing ?? d.headerPad, '--ms-proportion': settings.proportion,
    '--ms-title': settings.textSize ?? d.titleSize + 14, '--ms-icon': settings.iconSize ?? d.tabFont + 9,
    '--ms-stroke': settings.stroke, '--ms-time': style.duration + 'ms', '--ms-curve': settings.shape,
    '--ms-light': (settings.light ?? d.lightX) + '%', '--ms-tilt': style.fanSpread,
    '--ms-font': (settings.font ?? d.font) === 'serif' ? "'AppleMyungjo','Noto Serif CJK KR',serif" : (settings.font ?? d.font) === 'system' ? 'system-ui,sans-serif' : "'Pretendard Variable','Apple SD Gothic Neo',sans-serif",
  } as CSSProperties;
  const action = <a className="ms-enter" href={'#/' + chapter.entry} onClick={e => {
    if (suppressClick.current) { e.preventDefault(); suppressClick.current = false; } else follow(e, chapter.entry);
  }} aria-label={chapter.action}><span>{chapter.action}</span><Icon name="diagonal" size={18} /></a>;
  const gestures = {
    onPointerDown: (e: React.PointerEvent) => { suppressClick.current = false; down.current = { x: e.clientX, y: e.clientY }; },
    onPointerUp: (e: React.PointerEvent) => {
      if (!down.current) return;
      const dx = e.clientX - down.current.x, dy = e.clientY - down.current.y;
      down.current = null;
      if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        suppressClick.current = true; choose((index + (dx < 0 ? 1 : -1) + chapters.length) % chapters.length);
      }
    },
    onPointerCancel: () => { down.current = null; },
  };
  return <div className="ms" style={css} data-layout={structure}>
    <main className="ms-page" aria-label="전체 메뉴 시안">
      <header className="ms-mast"><a className="ms-logo" href="#/home" onClick={e => follow(e,'home')} aria-label="BELLO 홈">bello</a>
        {link('account', '마이페이지')}</header>
      <div className="ms-title"><h1>전체 메뉴</h1><button onClick={() => show('search')}><Icon name="search" size={17} />메뉴 검색</button></div>
      {structure === 'fan' ? <>
        <div className="ms-stage" {...gestures}>
          <div className="ms-folio" key={index}>
            {[2,1].map((offset, i) => <i key={offset} className={'ms-back ms-back-' + i} style={{backgroundImage: 'url("' + clothImages[chapters[(index+offset)%3].cloth] + '")'}} />)}
            <div className={'ms-front ms-cloth-' + chapter.cloth}>
              <FabricLens cloth={chapter.cloth} design={style} pulse={pulse} />
              {action}
            </div>
            <span className="ms-eyelet" aria-hidden="true"><i/></span>
          </div>
        </div>
        <nav className="ms-chapters" aria-label="작업 공간 선택">{chapters.map((c,i) => <button key={c.entry} aria-pressed={i===index} onClick={()=>choose(i)}>
          <i aria-hidden="true" />{c.name}</button>)}</nav>
      </> : <div className="ms-index" aria-label="펼친 색인">{chapters.map((c,i) => <section key={c.entry} data-selected={i===index}>
        <button aria-expanded={i===index} onClick={()=>choose(i)} style={{backgroundImage:'url("' + clothImages[c.cloth] + '")'}}>
          <span>{c.name}</span><Icon name={i===index?'down':'plus'} size={17}/></button>
        {i===index && <div className={'ms-index-art ms-cloth-'+chapter.cloth}><FabricLens cloth={chapter.cloth} design={style} pulse={pulse}/>{action}</div>}
      </section>)}</div>}
      <section className="ms-related" aria-label={chapter.name+' 바로가기'}>
        <h2>{chapter.name} 바로가기</h2><div>{chapter.shortcuts.map(id=>link(id))}</div>
      </section>
      <div className="ms-footlinks"><button onClick={()=>show('directory')}>모든 기능 보기 <Icon name="plus" size={16}/></button>
        <button onClick={()=>show('edit')}><Icon name="settings" size={14}/>시안 편집</button></div>
    </main>
    <div className="ms-nav"><NavigationRail active="tools" follow={follow}/></div>
    {panel && <dialog ref={dialog} className="ms-sheet" data-panel={panel} aria-labelledby="ms-sheet-title" onCancel={() => setPanel(null)}
      onClick={e=>{if(e.target===e.currentTarget) {const r=e.currentTarget.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)setPanel(null);}}}>
      <header><h2 id="ms-sheet-title">{panel==='search'?'메뉴 검색':panel==='edit'?'시안 편집':'모든 기능'}</h2>
        <button aria-label="닫기" onClick={()=>setPanel(null)}>닫기</button></header>
      {panel==='edit'?<><MenuInspector settings={settings} update={update} design={d}/>{!inFrame && <a className="ms-studio-link" href="#/design-studio?surface=menu-study">디자인 스튜디오에서 비교 <Icon name="diagonal" size={15}/></a>}</> : panel==='directory'?
        sections.map(group=><section className="ms-group" key={group.title}><h3>{group.title}</h3>{Object.entries(group.pages).map(([id,label])=>link(id,label))}</section>):
        <><label className="ms-input"><Icon name="search" size={18}/><input ref={search} type="search" placeholder="기능 이름 찾기" aria-label="기능 이름 찾기" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <div className="ms-group"><p role="status">{query ? matches.length ? matches.length+'개 기능' : '일치하는 기능이 없어요.' : '자주 찾는 기능'}</p>
        {(query?matches:directory.filter(([id])=>['closet','register','direct','palette','fitting','wear'].includes(id))).map(([id,label])=>link(id,label))}</div></>}
    </dialog>}
  </div>;
}
