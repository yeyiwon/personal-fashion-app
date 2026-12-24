import {ContextChat} from './agent/ContextChat';
import {PullToRefresh} from './ui/PullToRefresh';
import {ProfilePortrait} from './ui/BelloSymbol';
import {AppAtmosphere} from './ui/AppAtmosphere';
import {IconContext} from 'react-icons';
import {BrandWordmark} from './ui/BrandWordmark';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { Button, Disclosure } from "./ui/controls";
import { Tabs } from './ui/choices';
import {
  Component,
  createElement,
  lazy,
  memo,
  Suspense,
  useEffect,
  useState,
  useRef,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import { installVisionConsole } from './inference/vision';
import { flushSync } from 'react-dom';
import './style.css';
import NavigationRail from './NavigationRail';
import { agentPreview } from './agent/preview';
import FlowLinks from './agent/FlowLinks';
import Closet from './Closet';
import Looks from './Looks';
// A split screen whose download failed (offline before the idle prefetch) can be retried: React.lazy keeps
// a failed load forever, so the boundary below swaps in a fresh lazy component.
const retryables:(()=>void)[]=[];
function retryable<P extends object>(load:()=>Promise<{default:ComponentType<P>}>){
  let current=lazy(load);
  retryables.push(()=>{current=lazy(load);});
  return function Screen(props:P){return createElement(current,props);};
}
class RouteBoundary extends Component<{page:string;children:ReactNode},{failed:boolean;page:string}>{
  state={failed:false,page:this.props.page};
  static getDerivedStateFromError(){return {failed:true};}
  // Moving to another screen clears the error without remounting the screens that did load.
  static getDerivedStateFromProps(props:{page:string},state:{page:string}){return props.page!==state.page?{failed:false,page:props.page}:null;}
  render(){
    if(!this.state.failed)return this.props.children;
    return <section className="notfound" role="alert"><h1>화면을 불러오지 못했어요</h1><p>연결을 확인하고 다시 시도해 주세요. 옷장과 작업 중인 내용은 그대로예요.</p>
      <Button variant="primary" className="action" onClick={()=>{for(const r of retryables)r();this.setState({failed:false});}}>다시 시도</Button></section>;
  }
}
const Observatory=observatoryEnabled()?lazy(()=>import('./ui/PerformanceObservatory')):null;
const loadAtelier=()=>import('./Atelier');
const Atelier=retryable(loadAtelier);
const loadSettings=()=>import('./Settings');
const Settings=retryable(loadSettings);
import Onboarding from './Onboarding';
import Home from './Home';
const loadStage=()=>import('./Stage');
const Stage=retryable(loadStage);
import SpaceHome from './SpaceHome';
const loadLookbook=()=>import('./Lookbook');
const Lookbook=retryable(loadLookbook);
const loadDirectory=()=>import('./Directory');
const Directory=retryable(loadDirectory);
import { providerDirectory } from './provider-contracts';
import { StudioProvider, useScopedState, useStudio, testWardrobe, hasStoredProfile } from './studio';
import { Icon } from './presentation';
import {
  titles,
  closetPages,
  lookPages,
  atelierPages,
  activeTab, canonicalRoute,
  navItems,
} from './routes';
import { studioEnabled, inFrame, menuReview } from './design/runtime';
import { bindFrame } from './design/bridge';
import './optical.css';
import './interface.css';
import './glass.css';
import './navigation.css';
import './homeInteraction.css';
import './mobileSystem.css';
import './ui/system.css';
import './ui/adaptive.css';
import './ui/fashionWorkspace.css';
import { PageHeader } from './ui/controls';
import {garmentTransition} from './ui/garmentTransition';
import { MotionConfig } from 'motion/react';
import {installGlassSurfaces} from './glassSurfaces';
import {installAdaptiveQuality} from './ui/adaptiveQuality';
import {observatoryEnabled} from './ui/observatoryFlag';
const DesignStudio =
  import.meta.env.DEV || import.meta.env.VITE_BELLO_DESIGN_STUDIO === '1'
    ? lazy(() => import('./design/DesignStudio'))
    : null;
const Living = lazy(() => import('./living/Living'));
const DesignLab = lazy(() => import('./living/lab/Lab'));
const HomeReview =
  import.meta.env.DEV || import.meta.env.VITE_BELLO_DESIGN_STUDIO === '1'
    ? lazy(() => import('./design/HomeInteractionReview')) : null;
const MenuStudy =
  import.meta.env.DEV || import.meta.env.VITE_BELLO_DESIGN_STUDIO === '1'
    ? lazy(() => import('./design/menu/MenuStudy'))
    : null;
if (inFrame) bindFrame();
// Vite serves this module at the app root in development and in assets/ in the build.
const modulePath = new URL(import.meta.url).pathname;
const appDirectory = modulePath.slice(0, import.meta.env.DEV
  ? modulePath.lastIndexOf('/') + 1
  : modulePath.lastIndexOf('/assets/') + 1);
function route() {
  const start = (window as Window & { belloStart?: string }).belloStart;
  if (studioEnabled && start && !location.hash) return start;
  if (!location.hash && /^https?:$/.test(location.protocol) &&
    location.pathname!==appDirectory && location.pathname!==appDirectory+'index.html') return 'not-found';
  const path = location.hash.replace(/^#\/?/, '').split('?')[0] || 'home';
  const replacement = canonicalRoute(path, testWardrobe);
  if (replacement !== path) {
    history.replaceState(history.state, '', '#/' + replacement);
    return replacement;
  }
  return path;
}
const recordPages=['wear','saved','travel'];
// Screens without their own conversation surface get the shared one (agent/ContextChat).
const contextChatPages=['closet','candidates','saved','wear','travel'];
const profilePages=new Set(['account','preferences','memory','data','privacy','model']);
function App() {
  const { mode, editLookId, selectedIds, stylingGarments,outfits } = useStudio();
  const [,setBaseColor]=useScopedState('look.color','');
  const [,setBaseSource]=useScopedState('look.color.source','');
  const [portrait]=useScopedState('profile.portrait','');
  const [introDone]=useScopedState('intro.complete',false);
  const [screens,setScreens]=useState(()=>{
    const entry = route();
    if (!['home','onboarding'].includes(entry) || inFrame || testWardrobe) return [entry];
    const returning = introDone || mode !== 'personal' || stylingGarments.length > 0 || outfits.length > 0 || hasStoredProfile(mode);
    if (entry === 'onboarding' && agentPreview === 'first') return [entry];
    if (entry === 'onboarding' && returning) history.replaceState(history.state, '', '#/home');
    return [returning ? 'home' : 'onboarding'];
  });
  const page=screens[screens.length-1];
  const routeRef=useRef(page);routeRef.current=page;
  const positions=useRef(new Map<string,{y:number;inner:number;focus:Element|null}>());
  const visitedChats=useRef(new Set<string>());
  const lastRecord=useRef('wear');
  if(recordPages.includes(page))lastRecord.current=page;
  const chatRoute=(p:string)=>!testWardrobe&&recordPages.includes(p)?'records':p==='palette'&&!testWardrobe?'home':p;
  // STEP 09: the wardrobe is retained too. Remounting it was the costliest Dock switch (~200ms at 4x CPU).
  if(['home','records','closet'].includes(chatRoute(page)))visitedChats.current.add(chatRoute(page));
  if(page==='direct'||page==='edit-look')visitedChats.current.add('home');
  const retained=[...visitedChats.current].filter(p=>!screens.some(s=>chatRoute(s)===p));
  function setPage(next:string){
    setScreens(old=>{
      const index=old.indexOf(next);
      return index>=0?old.slice(0,index+1):(profilePages.has(next)||['garment','fitting'].includes(next))?[...old,next]:[next];
    });
  }
  const [directSlot,setDirectSlot]=useState<HTMLDivElement|null>(null);
  const main = useRef<HTMLElement>(null);
  const navigation = useRef(0);
  useEffect(()=>{
    const html=document.documentElement;
    const keyboard=(e:KeyboardEvent)=>{if(e.key==='Tab')html.dataset.keyNavigation='';};
    const pointer=()=>{delete html.dataset.keyNavigation;};
    window.addEventListener('keydown',keyboard);window.addEventListener('pointerdown',pointer,true);
    return ()=>{window.removeEventListener('keydown',keyboard);window.removeEventListener('pointerdown',pointer,true);pointer();};
  },[]);
  useEffect(()=>{
    const view=window.visualViewport, root=document.getElementById('root');
    if(!view || !root)return;
    const measure=()=>{
      const editing=document.activeElement?.matches('input:not([type=file]),textarea,[contenteditable=true]');
      const inset=editing && view.scale===1 ? Math.max(0,innerHeight-view.height-view.offsetTop) : 0;
      root.style.setProperty('--home-keyboard',inset+'px');
      const opened=inset>70&&!root.hasAttribute('data-keyboard');
      root.toggleAttribute('data-keyboard',inset>70);
      // The page just got shorter; a field low on it would stay out of sight.
      if(opened)document.activeElement?.closest('main.page-frame')&&document.activeElement.scrollIntoView({block:'nearest'});
      root.querySelector('.space')?.toggleAttribute('data-keyboard',inset>70);
    };
    measure();
    view.addEventListener('resize',measure);view.addEventListener('scroll',measure);
    document.addEventListener('focusin',measure);document.addEventListener('focusout',measure);
    return ()=>{view.removeEventListener('resize',measure);view.removeEventListener('scroll',measure);document.removeEventListener('focusin',measure);document.removeEventListener('focusout',measure);};
  },[]);
  useEffect(() => {
    const update = () => {
      const next=route();
      if(next===routeRef.current)return;
      navigation.current++;
      const animateGarment=garmentTransition(next);
      flushSync(()=>setPage(next));
      const previous=positions.current.get(next);
      window.scrollTo(0,previous?.y??0);
      main.current?.scrollTo(0,previous?.inner??0);
      if(previous?.focus instanceof HTMLElement && previous.focus.isConnected)previous.focus.focus({preventScroll:true});
      animateGarment?.();
    };
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, []);
  useEffect(() => {
    document.title =
      (page === 'design-studio' && studioEnabled
        ? '디자인 스튜디오'
        : page === 'menu-study' ? '전체 메뉴 시안' : titles[page] ?? '페이지를 찾을 수 없어요') + ' · bello';
    if (inFrame) window.dispatchEvent(new Event('bello-route'));
  }, [page]);
  function go(next: string, colorSource?:string) {
    next = canonicalRoute(next, testWardrobe);
    if(page==='palette' && next==='home' && history.state?.from==='home'){history.back();return;}
    if(page==='home' && next==='palette'){
      const pieces=selectedIds.flatMap(id=>stylingGarments.find(g=>g.id===id)??[]);
      const base=pieces.find(g=>g.id===colorSource)??pieces.find(g=>g.category==='상의'||g.category==='원피스')??pieces[0];
      if(base){setBaseColor(base.color);setBaseSource(base.id);}
    }
    positions.current.set(page,{y:window.scrollY,inner:main.current?.scrollTop??0,focus:document.activeElement});
    const revision = ++navigation.current;
    if (next === page) {
      main.current?.scrollTo(0, 0);
      window.scrollTo({ top: 0 });
      return;
    }
    const change = () => {
      if (revision !== navigation.current) return;
      if (location.protocol === 'about:') location.hash = '/' + next;
      else if(page==='not-found'&&next==='home')history.replaceState(null,'',appDirectory+location.search+'#/home');
      else if(page==='onboarding')history.replaceState(null,'','#/'+next);
      else history.pushState({ wardrobe: true, from: page }, '', '#/' + next);
      flushSync(() => {
        setPage(next);
      });
      const previous=positions.current.get(next);
      main.current?.scrollTo(0,previous?.inner??0);
      window.scrollTo(0,previous?.y??0);
      if (!(['wear','saved','travel'].includes(page) && ['wear','saved','travel'].includes(next))) main.current?.focus({ preventScroll: true });
    };
    const animateGarment=garmentTransition(next);
    change();
    animateGarment?.();
    // STEP 08: no haptic for every route change. It fired after the next page rendered (late) and for
    // programmatic moves too; the Dock fires its own tick at the tap.
  }
  const items = navItems,
    tab = activeTab(page);
  function follow(e: MouseEvent<HTMLAnchorElement>, to: string) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    go(to);
  }
  function back() {
    if (history.state?.wardrobe) history.back();
    else if(profilePages.has(page) && page!=='account')go('account');
    else go(items.some(([path]) => path === tab) && tab !== page ? tab : 'home');
  }
  // 이전 버전은 지우지 않았다: #/home-reel(옆으로 넘기는 홈), #/home-classic(처음의 홈).
  if(page.startsWith('living/lab'))return <Suspense fallback={null}><DesignLab/></Suspense>;
  if(page==='living'||page.startsWith('living/'))return <Suspense fallback={null}><Living/></Suspense>;
  if(page==='home-interactions' && HomeReview && !inFrame)
    return <Suspense fallback={<p>홈을 여는 중…</p>}><HomeReview edit={()=>go('design-studio')}/></Suspense>;
  if (page === 'design-studio' && DesignStudio && !inFrame)
    return (
      <Suspense fallback={<p>디자인 스튜디오를 여는 중…</p>}>
        <DesignStudio />
      </Suspense>
    );
  if (MenuStudy && (page === 'menu-study' || (menuReview && page === 'tools')))
    return <Suspense fallback={<p>전체 메뉴를 여는 중…</p>}><MenuStudy follow={follow} /></Suspense>;
  if(!Object.hasOwn(titles,page)&&!['home','onboarding','lookbook','home-classic','home-reel'].includes(page)){
    return <main className="bello-system-state"><h1>404</h1><p>페이지를 찾을 수 없어요.</p><Button variant="primary" onClick={()=>go('home')}>홈으로 돌아가기</Button></main>;
  }
  if (page==='onboarding')return <Onboarding go={go}/>;
  if (page === 'home-reel') return <RouteBoundary page={page}><Suspense fallback={null}><Stage go={go} /></Suspense></RouteBoundary>;
  function frame(page:string,visible:boolean) {
    const props={page,go,active:visible};
  let content =
    page === 'edit-look' && editLookId ? <Closet page="direct" go={go}/> : page === 'memory' ? <FlowLinks {...props}/> : page === 'home-classic' ? (
      <Home {...props} />
    ) : page === 'connections' ? (
      <section className="connections">
        <h1>외부 서비스 연결</h1>
        <p>
          현재 옷장에서 할 수 있는 일과 실제 서비스 연결에 필요한 권한을
          확인하세요.
        </p>
        <div>
          {Object.values(providerDirectory).map((provider) => (
            <Disclosure title={<> <b>{provider.name}</b><small>외부 API 연동 필요</small> </>} key={provider.name}>

              <dl>
                <dt>필요한 권한</dt>
                <dd>{provider.requires}</dd>
                <dt>현재 이용 가능</dt>
                <dd>{provider.local}</dd>
              </dl>
              <Button variant="secondary" className="quiet" onClick={() => go(provider.page)}>
                기능 열기 <Icon name="arrow" size={15} />
              </Button>
            </Disclosure>
          ))}
        </div>
      </section>
    ) : page === 'lookbook' ? (
      <Lookbook {...props} />
    ) : page === 'tools' && testWardrobe ? (
      <Directory go={go} />
    ) : page === 'onboarding' ? (
      <Onboarding go={go} />
    ) : closetPages.includes(page) ? (
      <Closet {...props} />
    ) : lookPages.includes(page) ? (
      <Looks key={mode + ':looks'} {...props} />
    ) : atelierPages.includes(page) ? (
      <Atelier key={mode + ':atelier'} {...props} />
    ) : ['account', 'preferences', 'data', 'privacy'].includes(page) ? (
      <Settings {...props} />
    ) : (
      <section className="notfound">
        <h1>이 화면을 찾을 수 없어요</h1>
        <Button variant="primary" className="action" onClick={() => go('home')}>
          홈으로
        </Button>
      </section>
    );
  return (
    <>
      {page === 'home' || (page==='palette' && (!testWardrobe || inFrame)) ? <SpaceHome active={visible} directSlot={page==='home'&&['direct','edit-look'].includes(routeRef.current)?directSlot:null} go={go} paletteOpen={page==='palette'} /> : <>
      <a
        className="skip"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        본문으로 건너뛰기
      </a>
      {['garment','model','fitting'].includes(page)?<PageHeader className="masthead detail-mast"><div className="mast-inner">
        <Button variant="custom" className="head-back" aria-label="뒤로 가기" onClick={back}><Icon name="back"/></Button>
        {page==='garment'?<span className="bello-mark"><BrandWordmark/></span>:<h1>{page==='model'?'체형·핏 프로필':'가상 피팅'}</h1>}
        <div id={page+'-header-tools'}/>
      </div></PageHeader>:<PageHeader className="masthead">
        <div className="mast-inner">
          <div className="head-identity">
            {!['saved','travel','candidates','closet-empty'].includes(page) && !items.some(([path]) => page === path) && (
              <Button variant="custom" className="head-back" aria-label="뒤로 가기" onClick={back}>
                <Icon name="back" size={19} />
              </Button>
            )}
            <a
              href="#/home"
              className="wordmark bello-mark"
              aria-label="bello 홈"
              onClick={e => follow(e, 'home')}
            >
              <BrandWordmark/>
            </a>
          </div>
          {agentPreview==='sample' && <span className="preview-context">체험</span>}
          {page==='account'&&<div id="account-tools"/>}
          {!profilePages.has(page) && <a className="profile-link" href="#/account" onClick={e=>follow(e,'account')} aria-label="내 프로필"><ProfilePortrait photo={portrait}/></a>}
        </div>
      </PageHeader>}
      <main
        id={visible ? "main-content" : undefined}
        tabIndex={-1}
        ref={visible ? main : undefined}
        className={'page-frame page-' + page}
      >
        {!testWardrobe && ['wear','saved','travel'].includes(page) ?
          <Tabs heading="기록"  label="기록 보기" value={page} change={go} items={[{value:'wear',label:'캘린더',icon:<PiCalendarBlank/>},{value:'saved',label:'저장한 코디',icon:<PiBookmarkSimple/>},{value:'travel',label:'여행',icon:<PiSuitcaseRolling/>}]}>
            {id=>id==='saved'?<Closet page={id} go={go}/>:<Looks key={mode} page={id} go={go} active={visible&&page===id}/>}
          </Tabs> : <RouteBoundary page={page}><Suspense fallback={<div className="route-pending" aria-busy="true"/>}>{content}</Suspense></RouteBoundary>}
      </main>
      {recordPages.includes(page)&&<div id="travel-composer-slot" hidden={page!=='travel'}/>}
      {['direct','edit-look'].includes(page)&&<div id="direct-composer-slot" ref={setDirectSlot}/>}
      {contextChatPages.includes(page)&&<ContextChat page={page} go={go}/>}
      </>}
    </>);
  }
  return <>{[...retained,...screens].map(screen=><div className="route-layer" hidden={screen!==page} key={screen==='candidates'?'closet':chatRoute(screen)}><RouteLayer active={screen===page} watch={chatRoute(screen)==='home'&&['direct','edit-look'].includes(page)?directSlot:null} render={()=>frame(screen==='records'?lastRecord.current:screen,screen===page)}/></div>)}
    <PullToRefresh/>
    {!profilePages.has(page) && !['garment','fitting'].includes(page) && <NavigationRail hidden={page==='palette'||['direct','edit-look'].includes(page)} active={tab} follow={follow} openColor={id=>go('palette',id)} homePieces={page==='home'||page==='palette' ? selectedIds.flatMap(id=>stylingGarments.find(g=>g.id===id)??[]) : []}/>}
  </>;
}
import './ui/productJournal.css';


installGlassSurfaces();
installAdaptiveQuality(); // after glass surfaces: it reads which backdrop the browser supports
installLivingOptics();
installVisionConsole();
createRoot(document.getElementById('root')!).render(
  <StudioProvider>
    <IconContext.Provider value={{className:"soft-icon"}}><MotionConfig reducedMotion="user"><AppAtmosphere/><App />{Observatory&&<Suspense fallback={null}><Observatory/></Suspense>}</MotionConfig></IconContext.Provider>
  </StudioProvider>,
);
prefetchScreens();

import './ui/brand.css';
import './ui/focused.css';
// STEP 09: a hidden, retained screen (home, records, a page under a profile page) keeps its own state and
// effects but does not re-render with the app on every navigation, toast or store change. It renders again
// with the current state the moment it becomes the active screen.
// `watch` is what a hidden layer still serves: the hidden home renders the direct-coordination composer
// into #direct-composer-slot, so it re-renders when that slot appears or goes.
// STEP 09: secondary screens are split out of the first download and fetched once the app is idle, so the
// first visit to them rarely waits.
function prefetchScreens(){
  const run=()=>{for(const load of [loadAtelier,loadSettings,loadLookbook,loadDirectory,loadStage])void load().catch(()=>{});};
  const w=window as Window&{requestIdleCallback?:(cb:()=>void,o?:{timeout:number})=>number};
  if(w.requestIdleCallback)w.requestIdleCallback(run,{timeout:4000});else setTimeout(run,2500);
}
const RouteLayer=memo(function RouteLayer({render}:{active:boolean;watch:unknown;render:()=>ReactNode}){return <>{render()}</>;},
  (before,after)=>!before.active&&!after.active&&before.watch===after.watch);
import './ui/reactive.css';
import './ui/appSurface.css';
import {PiCalendarBlank,PiBookmarkSimple,PiSuitcaseRolling} from 'react-icons/pi';
import './ui/wardrobeSpace.css';
import './ui/fieldMaterial.css';
import './ui/opticalMaterial.css';
import './ui/tactileMaterial.css';
import './ui/qualityTiers.css';
import './ui/liquidGlass.css';
import './ui/archive.css';
import './ui/living.css';
import {installLivingOptics} from './ui/livingOptics';

// iOS shell PoC (poc/native-capacitor): loads only inside the Capacitor app, never on the web.
// The native shell injects window.Capacitor before the page runs, so the web never downloads this code.
if((window as Window&{Capacitor?:{isNativePlatform?:()=>boolean}}).Capacitor?.isNativePlatform?.())
  void import('./nativeBridge/NativePoc').then(m=>m.mountNativePoc());
