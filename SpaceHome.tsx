import {dailyLooks} from './dailyLooks';
import {plansForDate,type OutfitPlan} from './styleJournal';
import LookThumbnail from './LookThumbnail';
import {freshReading,weatherSource,type Source} from './homeWeatherData';
import './ui/dailyLooks.css';
import {canWear,unavailable} from "./availability.ts";
import './ui/flatHome.css';
import {PiCheckBold,PiPushPinFill} from 'react-icons/pi';
import {useOutfitHistory,type Layouts} from './outfitHistory';
import {OutfitTools} from './ui/OutfitTools';
import {BelloMotion} from './ui/BelloMotion';
import {BelloSymbol, ProfilePortrait} from './ui/BelloSymbol';
import { Button, IconButton, SegmentedControl } from "./ui/controls";
import { frameLook } from './design/bridge';
import { design, inFrame } from './design/runtime';
import {useSyncExternalStore,useLayoutEffect, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {BrandWordmark} from './ui/BrandWordmark';
import './spaceHome.css';
import { useScopedState, useStudio, productHome } from './studio';
import {BottomSheet} from './ui/choices';
import { GarmentPhoto, Icon, haptic, message } from './presentation';
import { haptic as tactile } from './ui/haptics';
import {
  Space,
  slotName,
  slotOrder,
  type Mode,
  type Slot,
} from './spaceEngine';
import { readPhoto } from './outfitLayout';
import HomeCommandsView from './HomeCommandsView';
import SearchField from './ui/SearchField';
import { matchesGarment } from './fashionColors';
import { firstConditions, arrange, suggestions, shuffleLook,localDate,dayText,type Feedback,type Conditions,type LookOptions } from './lookEngine';
import { lookKey as outfitKey, type WearRow } from './outfitHarmony';
import {onRankerChange,appliedModel, personalOrder, refreshRanker } from './learning/apply';
import { openSession, addToSession, record, recordInGroup, exposeWhenSeen, currentSession } from './learning/recorder';
import { recordSwap } from './styleMemory';
import { useStyleMemory } from './useStyleMemory';
import { requestGarmentChat, takeHomeSelection } from './agent/homeSelection';
import {homeClimate} from './homeWeatherData';
import HomeWeather, { type Reading } from './HomeWeather';
import { agentPreview, trialWorkspace } from './agent/preview';
const ColorWorkbench=lazy(()=>import('./ColorWorkbench'));
const AgentBrief = lazy(() => import('./agent/AgentBrief'));
import { Hud } from './spaceHud';

// 홈: 옷장과 오늘의 코디가 한 평면에 이어진 공간.
// 의류와 유리 조작부는 하나의 좌표계를 공유한다.

const lookKey = trialWorkspace ? 'bello.ia.trial.look.v1' : 'wardrobe.stage.look.v1';
const lookActions = [['wear-add','착장으로 기록','calendar'], ['fitting','가상 피팅','fit']] as const;
const drawerActions = [['register','옷 등록','camera']] as const;
const firstActions = [['preferences','스타일 취향','settings']] as const;
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장 공간을 쓸 수 없어도 화면은 계속 동작한다.
  }
};

// 메뉴 판이 다 자랐을 때의 높이
const MENU_H = 565;
const slotOfCategory: Record<string, Slot> = {
  아우터: 'outer',
  상의: 'top',
  원피스: 'top',
  하의: 'bottom',
  신발: 'shoes',
  가방: 'bag',
  기타: 'etc',
};

export default function SpaceHome({ go, paletteOpen=false, active=true, directSlot=null }: { go: (page: string) => void; paletteOpen?: boolean; active?:boolean;directSlot?:HTMLDivElement|null }) {
  const {
    garments,stylingGarments,
    outfits,
    selectedIds,
    setSelectedIds,
    saveLook, removeLook,
    notify,
    mode: wardrobeMode,
  } = useStudio();
  const items = useMemo(()=>[...garments,...stylingGarments.filter(g=>g.ownership&&g.ownership!=='owned'&&selectedIds.includes(g.id))],[garments,stylingGarments,selectedIds]);
  const [dailyOpen,setDailyOpen]=useState(false);
  const [plans]=useScopedState<OutfitPlan[]>('look.plans',[]);
  const [source]=useScopedState<Source|null>('home.weather.source',null);
  const [observed, setWeather] = useState<Reading | null>(null);
  const weather=freshReading(observed,weatherSource(source))?observed:null;
  const [portrait]=useScopedState('profile.portrait','');
  const [preferences]=useScopedState<{style?:string;color?:string}>('look.preferences',{});
  const [fitProfile]=useScopedState<{fit?:string}>('body.fitProfile',{});
  const [inChat,setInChat]=useState(window.history.state?.belloFocus==='home');
  const [conditions]=useScopedState('look.conditions',firstConditions);
  const [,setAnchor]=useScopedState('agent.anchor','');
  const [,setOutfitFocus]=useScopedState('look.focus','');
  const automatic=useRef<string|null>(null);
  const dayKey=lookKey+'.'+wardrobeMode+'.daily';
  const date=localDate();
  const [,setLookColor]=useScopedState('look.color','');
  const [,setColorSource]=useScopedState('look.color.source','');
  const [,setLayouts]=useScopedState<Layouts>('look-layouts',{});
  const history=useOutfitHistory('home');
  const [pins,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [personalize]=useScopedState('agent.personalize',true);
  const [learnEdits] = useScopedState('agent.learnEdits',false);
  const [,setManual] = useScopedState<Record<string,number>>('agent.manual',{});
  const [feedbackRows,setFeedback] = useScopedState<Feedback[]>('look.feedback',[]);
  const [wearRows] = useScopedState<WearRow[]>('look.wear',[]);
  const { memory: homeMemory } = useStyleMemory(personalize);
  // ML 02 learning log (learning/recorder.ts): what was recommended, what was actually seen, what the person did.
  const learnInput=(cond:Conditions,options:LookOptions,weatherSource:'forecast'|'default')=>({garments:items,conditions:cond,weatherSource,options,
    wear:wearRows,feedback:feedbackRows,tastePoints:homeMemory?.inferred??{},personalize});
  const stageExposure=useRef<(()=>void)|null>(null);
  const showOnStage=(sessionId:string|null,ids:readonly string[])=>{stageExposure.current?.();stageExposure.current=exposeWhenSeen(wardrobeMode,sessionId,outfitKey([...ids]));};
  const homeOptions=(climate?:string):LookOptions=>({...(personalize?preferences:{}),fit:personalize?fitProfile.fit:undefined,locked:pins,useWeather:!!climate,memory:homeMemory});
  const rankKey=useSyncExternalStore(onRankerChange,()=>appliedModel(wardrobeMode)?.key??null)
  const comparison=useRef<string|null>(null)
  const daily=useMemo(()=>{
    if(!active||!productHome)return null;
    const climate=weather?homeClimate(weather):undefined;
    const cond={...conditions,weather:climate??conditions.weather};
    const planned=plansForDate(date,plans,outfits).flatMap(o=>o.garmentIds);
    const options={...homeOptions(climate),planned};
    const input=learnInput(cond,options,climate?'forecast':'default');
    let modelVersion:string|null=null,promotedFrom:number|undefined,reason:string|undefined;
    const selection=dailyLooks(garments,cond,options,date,personalize?wearRows:[],planned,ids=>{
      const ranked=personalOrder(wardrobeMode,ids,input);
      modelVersion=ranked.model;
      promotedFrom=ranked.promotedFrom;
      reason=ranked.reason;
      return ranked.order;
    });
    return {...selection,input,modelVersion,promotedFrom,reason};
  },[active,garments,items,weather,conditions,date,plans,outfits,pins,personalize,wearRows,feedbackRows,homeMemory,preferences,fitProfile,wardrobeMode,rankKey]);
  const [list,setList]=useState<HTMLDivElement|null>(null)
  const comparisonKey=dailyOpen&&daily?JSON.stringify([wardrobeMode,date,daily.modelVersion,daily.choices.map(c=>c.look.ids)]):null
  useLayoutEffect(()=>{
    if(!list||!daily||!comparisonKey||!daily.choices.length)return
    const candidates=daily.choices.map(c=>c.look.ids)
    const sid=openSession(wardrobeMode,{...daily.input,surface:'home-strip',candidates,modelVersion:daily.modelVersion,
      comparison:{ids:candidates.map(outfitKey),promotedFrom:daily.promotedFrom}})
    comparison.current=sid
    const stop=Array.from(list.querySelectorAll('button[data-choice]'),el=>exposeWhenSeen(wardrobeMode,sid,el.getAttribute('data-choice')!,el))
    return ()=>{comparison.current=null;stop.forEach(cancel=>cancel())}
  },[comparisonKey,list]);
  useEffect(()=>{if(!active)setDailyOpen(false)},[active]);
  /** A new outfit shown on the stage outside the daily recommendation (shuffle, chat): add it to the open session or start one. */
  function learnShown(surface:'home-shuffle'|'chat',ids:string[],previous?:string[]){
    if(!productHome||!ids.length)return;
    const climate=weather?homeClimate(weather):undefined;
    const cond={...conditions,weather:climate??conditions.weather};
    const added=currentSession('home')?addToSession(wardrobeMode,'home',ids):null;
    if(previous?.length&&added)record(wardrobeMode,added.sessionId,'skipped',{candidateId:outfitKey(previous)});
    const sid=added?.sessionId??openSession(wardrobeMode,{surface,candidates:previous?.length?[previous,ids]:[ids],...learnInput(cond,homeOptions(climate),climate?'forecast':'default')});
    showOnStage(sid,ids);
  }
  const recordChoice = useRef<(id:string)=>void>(()=>{});
  recordChoice.current = id => {
    automatic.current=null;
    if(productHome && !inFrame) {
      const category=items.find(g=>g.id===id)?.category;
      if(category)setPins(prev=>[...prev.filter(pin=>items.some(g=>g.id===pin && g.category!==category)),id]);
    }
    if (personalize && learnEdits && !inFrame) {
      setManual(counts=>({...counts,[id]:Math.min(20,(counts[id]??0)+1)}));
      // The piece it replaced, with the rest of the outfit, becomes pair feedback for the look engine.
      const chosen=items.find(g=>g.id===id),before=worn.find(w=>w!==id&&items.find(g=>g.id===w)?.category===chosen?.category);
      if(before)setFeedback(list=>recordSwap(list,worn,before,id));
    }
  };
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    glass = useRef<HTMLCanvasElement>(null),
    dock = useRef<HTMLButtonElement>(null),
    keep = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    tabs = useRef<HTMLDivElement>(null),
    menuBox = useRef<HTMLDivElement>(null),
    engine = useRef<Space | null>(null),
    hud = useRef<Hud | null>(null),
    nodes = useRef(new Map<string, HTMLElement>()),
    wornNow = useRef<string[] | null>(null);
  const [worn, setWorn] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('near');
  const [held, setHeld] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState('');
  const [shelf, setShelf] = useState(false);
  const [focus, setFocus] = useState<Slot | null>(null);
  const [control, setControl] = useState(design.interaction ?? 'handle');

  const [pieces, setPieces] = useState(false);
  const [target, setTarget] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const hasItems = items.length > 0;
  const choices = useMemo(
    () => suggestions(items, firstConditions, {}),
    [items],
  );
  const showLooks =
    control === 'looks' && !pieces && mode === 'closet' && choices.length > 0;
  // The look strip lists several candidates at once: each counts as exposed only when it was in view.
  const stripSession=useRef<string|null>(null);
  const choiceKeys=choices.map(c=>outfitKey(c.map(g=>g.id))).join(',');
  // Personal ranking: load the applied model (and retrain when enough new records arrived) without blocking the page.
  useEffect(()=>{if(productHome)void refreshRanker(wardrobeMode).catch(()=>{});},[productHome,wardrobeMode]);
  useEffect(()=>{
    stripSession.current=showLooks?openSession(wardrobeMode,{surface:'home-strip',candidates:choices.map(c=>c.map(g=>g.id)),...learnInput(firstConditions,{},'default')}):null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[showLooks,choiceKeys]);
  function openNearby(id: string) {
    const el = nodes.current.get(id);
    if ((!productHome && design.interaction !== 'nearby') || !el || !root.current) return false;
    if(productHome){setOutfitFocus(id);setTarget(old=>old?.id===id?null:{id,x:0,y:0});return true;}
    const box = el.getBoundingClientRect(),
      stage = root.current.getBoundingClientRect();
    setTarget({
      id,
      x: Math.max(
        12,
        Math.min(
          stage.width - 244,
          box.left - stage.left + box.width / 2 - 100,
        ),
      ),
      y: Math.max(
        104,
        Math.min(stage.height - 202, box.top - stage.top + box.height * 0.68),
      ),
    });
    return true;
  }
  const [menu, setMenu] = useState(false);
  const [savedLook, setSavedLook] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (
      !root.current ||
      !canvas.current ||
      !glass.current ||
      !dock.current ||
      !keep.current ||
      !panel.current ||
      !tabs.current
    )
      return;
    const space = new Space(root.current, canvas.current, {
      worn: (ids) => {
        // 처음 구성된 코디를 저장된 상태의 기준으로 삼는다.
        if (
          !wornNow.current &&
          outfits.some(
            (o) =>
              ids.length === o.garmentIds.length &&
              ids.every((id) => o.garmentIds.includes(id)),
          )
        )
          setSavedLook(ids.join('|'));
        if (
          inFrame &&
          wornNow.current &&
          wornNow.current.join('|') !== ids.join('|')
        )
          window.dispatchEvent(
            new CustomEvent('bello-worn', {
              detail: { mode: wardrobeMode, ids },
            }),
          );
        if(productHome && !inFrame){
          if(automatic.current!==[...ids].sort().join('|'))automatic.current=null;
          write(dayKey,JSON.stringify({date:localDate(),automatic:automatic.current!==null}));
        }
        wornNow.current = ids;
        setWorn(ids);
      },
      inspect: openNearby,
      manualWear: id=>recordChoice.current(id),
      mode: setMode,
      hold: setHeld,
      focus: setFocus,
      view: (v) => {
        hud.current?.setView(v);
      },
      over: (inside, onShelf) => {
        if (inside || onShelf) tactile('snap'); // entering a drop target; repeats are folded by the adapter
        setShelf(onShelf);
      },
      // 옷이 움직이면 유리 아래 그림도 다시 읽는다.
      tick: () => hud.current?.kick(),
    });
    engine.current = space;
    hud.current = new Hud(
      {
        root: root.current,
        canvas: glass.current,
        dock: dock.current,
        keep: keep.current,
        panel: panel.current,
        tabs: tabs.current,
      },
      {
        scrub: (v) => space.scrub(v),
        end: (v) => space.scrubEnd(v),
        tray: (bar) => space.setTray(bar),
        paint: (ctx, rects) => space.paintScene(ctx, rects),
      },
    );
    const repaint = () => {
      setControl(design.interaction ?? 'handle');

      setTarget(null);
      space.resize();
      hud.current?.resize();
    };
    const cue = (ev: Event) => {
      const { track, value } = (ev as CustomEvent).detail;
      if (track === 'release') {
        hud.current?.releaseSample();
        space.scrubEnd(space.viewProgress());
        return;
      }
      if (track === 'drawer') space.scrub(value);
      if (track === 'drawer' || track === 'save') setMenu(false);
      if (track === 'menu') setMenu(value > 0.02);
      if (track === 'save' || track === 'menu') hud.current?.seek(track, value);
    };
    const release = () => hud.current?.releaseSample();
    window.addEventListener('bello-design-change', repaint);
    if (inFrame) {
      window.addEventListener('bello-design-cue', cue);
      root.current.addEventListener('pointerdown', release, true);
    }
    const surface = root.current;
    return () => {
      window.removeEventListener('bello-design-change', repaint);
      window.removeEventListener('bello-design-cue', cue);
      surface.removeEventListener('pointerdown', release, true);
      space.destroy();
      hud.current?.destroy();
      engine.current = hud.current = null;
    };
  }, [hasItems, wardrobeMode]);

  useEffect(() => {
    if (!active)return;
    if (productHome && !items.length) {
      engine.current?.setItems([], nodes.current, []);
      wornNow.current = null;
      return;
    }
    const incoming=items.length?takeHomeSelection(wardrobeMode):null;
    let previousDay:{date?:string;automatic?:boolean}={};
    try{previousDay=JSON.parse(read(dayKey)??'{}')??{};}catch{}
    let ids = incoming ?? wornNow.current ?? (productHome && selectedIds.length ? selectedIds : null);
    if (!ids) {
      const raw = read(lookKey + '.' + wardrobeMode);
      const allowed = new Set(items.map((g) => g.id));
      try {
        const value: unknown = JSON.parse(raw ?? read(lookKey) ?? 'null');
        if (Array.isArray(value)) ids = value.filter((id) => allowed.has(id));
        if (
          !ids?.length &&
          !(raw !== null && Array.isArray(value) && !value.length)
        )
          ids = null;
      } catch {
        ids = null;
      }
      if(!productHome)ids??=outfits[0]?.garmentIds??arrange(items,firstConditions).map(g=>g.id);
    }
    const shouldRecommend=productHome && !incoming && (ids===null || items.some(g=>ids?.includes(g.id)&&!canWear(g)) || (!!previousDay.date&&previousDay.date!==date) || previousDay.automatic===true);
    if(shouldRecommend&&daily){
      const blocked=items.find(g=>pins.includes(g.id)&&!canWear(g));
      if(blocked)notify(blocked.name+' · '+unavailable(blocked)+'. 가능한 옷으로 추천할게요.');
      const candidates=daily.choices.map(c=>c.look.ids);
      ids=candidates[0]??[];
      if(ids.length){
        showOnStage(openSession(wardrobeMode,{surface:'home-auto',candidates,...daily.input,modelVersion:daily.modelVersion}),ids);
      }else if(daily.notes.length)notify(daily.notes[0]);
      automatic.current=outfitKey(ids);
    }else if(incoming)automatic.current=null;
    engine.current?.setItems(items, nodes.current, ids??[],productHome);
    // 옷 목록이 바뀔 때만 다시 구성한다. 저장된 코디는 첫 구성에만 쓴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active,items,weather,date,conditions,personalize,preferences,fitProfile,wardrobeMode,plans,outfits,rankKey]);

  useEffect(() => {
    if (!inFrame) return;
    const update = () => {
      if (
        frameLook?.mode === wardrobeMode &&
        frameLook.ids.join('|') !== wornNow.current?.join('|')
      )
        engine.current?.setItems(items, nodes.current, frameLook.ids);
    };
    update();
    window.addEventListener('bello-frame-look', update);
    return () => window.removeEventListener('bello-frame-look', update);
  }, [items, wardrobeMode]);
  const look = worn.join('|');
  useEffect(() => {
    if (!inFrame && hasItems && wornNow.current?.join('|') === look) {
      write(lookKey + '.' + wardrobeMode, JSON.stringify(worn));
      const sameSelection = selectedIds.length === worn.length && worn.every(id => selectedIds.includes(id));
      if (productHome && active && !sameSelection) {
        setSelectedIds(worn);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look]);
  const canSave = worn.length >= 2 || (productHome && worn.length===1 && items.some(g=>g.id===worn[0] && g.category==='원피스'));
  const matchingLook=outfits.find(o=>o.garmentIds.length===worn.length&&worn.every(id=>o.garmentIds.includes(id)));
  const changed = look !== savedLook && canSave;
  const byId = (id: string | null) => items.find((g) => g.id === id);
  function updateOutfit(next:string[],label='코디 변경',record=true){
    if(record && (next.length!==worn.length||next.some(id=>!worn.includes(id))))history.checkpoint(label);
    const added=next.filter(id=>!worn.includes(id));
    const removed=worn.filter(id=>!next.includes(id));
    if(added.length&&removed.length){
      // Carry the user's draft position to a replacement in the same garment category.
      setLayouts(previous=>{
        if(!previous.draft)return previous;
        const draft={...previous.draft},remaining=[...added];
        for(const id of removed){
          const index=remaining.findIndex(other=>byId(other)?.category===byId(id)?.category);
          if(index<0)continue;
          const [replacement]=remaining.splice(index,1);
          if(draft[id]){draft[replacement]=draft[id];delete draft[id];}
        }
        return {...previous,draft};
      });
    }
    automatic.current=null;
    if(productHome)setSelectedIds(next);
    engine.current?.setItems(items,nodes.current,next,true);
  }

  const holding = byId(held);

  // 유리 조작부에 지금 상태를 알린다.
  useEffect(() => {
    hud.current?.setCarry(!!holding, shelf, holding?.color);
  }, [holding, shelf]);
  useEffect(() => {
    if (worn.length === wornNow.current?.length)
      hud.current?.setSave(canSave, saved);
  }, [canSave, worn.length, saved, hasItems, wardrobeMode]);
  useEffect(() => {
    hud.current?.setMenu(
      menu,
      Math.min(MENU_H, (root.current?.clientHeight ?? 650) - 84),
    );
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (menuBox.current?.contains(e.target as Node)) return;
      // 바깥을 누른 것은 메뉴를 닫는 데만 쓰고, 공간으로 넘기지 않는다.
      e.stopPropagation();
      setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        menuBox.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', esc);
    };
  }, [menu]);

  function openCommand(id: string) {
    if(id==='palette'){
      const current=worn.flatMap(id=>byId(id)??[]);
      const garment=current.find(g=>g.category==='상의'||g.category==='원피스')??current[0];
      if(garment){setLookColor(garment.color);setColorSource(garment.id);}
    }
    if ((productHome && ['fitting','wear-add','direct'].includes(id)) || (id === 'direct' && !selectedIds.length && worn.length)) {
      setSelectedIds(worn);
    }
    setMenu(false);
    go(id);
  }
  async function save() {
    if (saving || (!productHome && saved) || !canSave) return;
    setSaving(true);
    try {
      if(productHome && matchingLook){
        await removeLook(matchingLook.id);
        setSaved(false);setSavedLook(null);notify('코디 저장을 해제했어요.');return;
      }
      const now = new Date();
      await saveLook(`${now.getMonth() + 1}월 ${now.getDate()}일 코디`, worn);
      haptic('success');
      recordInGroup(wardrobeMode,'home','saved',{ids:worn,candidateId:outfitKey(worn)});
      setSavedLook(look);
      engine.current?.stamp();
      // 저장한 표시는 방울에서 잠깐 보여 주고 거둔다.
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      notify(message(err));
    } finally {
      setSaving(false);
    }
  }

  let line: [string, string?] | null = null;
  if (holding)
    line = [
      holding.name,
      shelf
        ? '놓으면 옷장으로 돌아가요'
        : worn.includes(holding.id)
          ? '아래 유리에 놓으면 옷장으로 가요'
          : '놓으면 입어요',
    ];
  // 서랍에 자리 이름으로 보여 줄 것: 옷이 한 벌이라도 있는 자리
  const slots = slotOrder.filter((slot) =>
    items.some((g) => slotOfCategory[g.category] === slot),
  );
  const matches = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ko');
    return q
      ? new Set(items.filter((g) => matchesGarment(g, q)).map((g) => g.id))
      : null;
  }, [query, items]);
  useEffect(() => {
    engine.current?.setFilter(matches);
  }, [matches]);
  useEffect(() => {
    if (mode === 'near') {
      setPieces(false);
      setFinding(false);
      setQuery('');
    }
  }, [mode]);
  useEffect(() => {
    if (!target) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {setTarget(null);nodes.current.get(target.id)?.focus({preventScroll:true});}
    };
    const dismiss = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.nearby-picker,.flat-editor,[data-tool-target]')) setTarget(null);
    };
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', dismiss, true);
    return () => {
      window.removeEventListener('keydown', close);
      window.removeEventListener('pointerdown', dismiss, true);
    };
  }, [target]);
  const today = dayText(localDate());

  return (
    <div
      className={
        'space' +
        (mode === 'closet' ? ' far' : '') +
        (holding ? ' carrying' : '')
      }
      data-agent-home={productHome || (paletteOpen && inFrame) ? agentPreview ?? 'personal' : undefined}
      data-flat-home={productHome&&!paletteOpen&&mode==='near'&&!inChat&&!directSlot&&hasItems||undefined}
      data-palette-sheet={paletteOpen || undefined}
      data-empty={!hasItems || undefined}
      data-looks={showLooks || undefined}
      data-searching={finding || undefined}
      ref={root}
      style={
        {
          '--cloth': holding?.color ?? byId(worn[0] ?? null)?.color,
        } as React.CSSProperties
      }
    >

      <canvas ref={canvas} aria-hidden="true" />
      {(!productHome || !hasItems) && <h1 className="sr-only">오늘의 코디</h1>}
      <span className="home-wordmark bello-mark" aria-hidden={inChat||undefined} data-hud>
        <BrandWordmark/>{productHome && active && saved && !inChat && <BelloMotion gesture/>}{agentPreview==='sample' && <small className="sample-label">체험</small>}
      </span>
      {productHome && <Button variant="custom" className="home-profile profile-link" inert={inChat||undefined} data-hud aria-label="내 프로필" onClick={()=>go('account')}><ProfilePortrait photo={portrait}/></Button>}
      <HomeWeather inert={inChat} date={today} inline={productHome} onReading={setWeather}/>
      {(productHome || (paletteOpen && inFrame)) && <>
        <div className="home-look-surface" aria-hidden="true"><div className="home-look-bounds"/></div>
        <Suspense fallback={null}><AgentBrief key={wardrobeMode}
          choices={daily?.choices.map(c=>outfitKey(c.look.ids))??[]} currentChoice={outfitKey(worn)}
          editor={mode==='near'&&!directSlot&&!dailyOpen&&productHome && active && !inChat && !paletteOpen && target && worn.includes(target.id) && byId(target.id) && nodes.current.has(target.id) &&
        <OutfitTools key={target.id} item={byId(target.id)!} anchor={nodes.current.get(target.id)!} pinned={pins.includes(target.id)}
          choices={garments.filter(g=>g.category===byId(target.id)!.category&&!worn.includes(g.id)&&canWear(g))}
          close={()=>setTarget(null)}
          pin={()=>{history.checkpoint('의류 고정');recordInGroup(wardrobeMode,'home',pins.includes(target.id)?'unpinned':'pinned',{ids:[target.id]});setPins(old=>old.includes(target.id)?old.filter(id=>id!==target.id):[...old,target.id]);}}
          replace={next=>{const after=worn.map(id=>id===target.id?next:id);recordInGroup(wardrobeMode,'home','swapped',{from:target.id,to:next,ids:after});updateOutfit(after);setOutfitFocus(next);setTarget({id:next,x:0,y:0});haptic('selection');}}
          remove={()=>{history.checkpoint('의류 제거');recordInGroup(wardrobeMode,'home','removed',{ids:worn.filter(id=>id!==target.id),from:target.id});automatic.current=null;engine.current?.unwear(target.id);setTarget(null);}}
          ask={()=>{setAnchor(target.id);requestGarmentChat(wardrobeMode,target.id);setTarget(null);}}/>}
          directSlot={directSlot} expanded={inChat && (active||!!directSlot)} setExpanded={setInChat} palette={paletteOpen} canSave={canSave&&!saving} saved={!!matchingLook} save={()=>void save()}
          shuffle={()=>setDailyOpen(true)}
          weather={weather} worn={worn} compact={mode==='closet'}
          setDrawer={open=>open ? engine.current?.toCloset() : engine.current?.toNear()}
          apply={(ids,record)=>{updateOutfit(ids,'스타일링 적용',record);engine.current?.toNear();setTarget(null);learnShown('chat',ids);}}
          navigate={openCommand} resize={()=>engine.current?.resize()}/></Suspense>
      </>}
      {dailyOpen&&daily&&<BottomSheet title="오늘의 코디" onClose={()=>setDailyOpen(false)}>
        <div ref={setList} className="day-options">
          <p>{dayText(date)} · {conditions.occasion} · {weather?weather.degrees+'° '+weather.condition:'날씨 미반영'}</p>
          {daily.promotedFrom&&daily.promotedFrom>1&&<p>내 선택을 반영해 {daily.promotedFrom}위에서 1위로 올렸어요.{daily.reason?' 가장 큰 차이는 '+daily.reason+' 항목이에요.':''}</p>}
          {daily.choices.map(({title,detail,look})=>{
            const current=outfitKey(worn)===outfitKey(look.ids);
            return <button key={outfitKey(look.ids)} data-choice={outfitKey(look.ids)} type="button" aria-pressed={current} onClick={()=>{
              record(wardrobeMode,comparison.current,'selected',{candidateId:outfitKey(look.ids)});
              setDailyOpen(false);
              if(!current){updateOutfit(look.ids,'오늘의 코디 선택');haptic('selection');learnShown('home-shuffle',look.ids,worn);}
              engine.current?.toNear();
            }}>
              <LookThumbnail items={look.items}/>
              <span><strong>{title}</strong><small>{detail}</small></span>
              <span aria-label={current?'현재 코디':'적용'}>{current?'✓':'›'}</span>
            </button>
          })}
          {daily.notes.map(note=><p key={note}>{note}</p>)}
          {daily.choices.length>0&&<Button onClick={()=>{
            setDailyOpen(false);

            automatic.current=null;
            const current=worn.flatMap(id=>byId(id)??[]);
            const next=shuffleLook(current.filter(g=>!g.ownership||g.ownership==='owned'),garments,pins).map(g=>g.id);
            if(next.join('|')===worn.join('|'))notify('지금 옷장에서 교체할 수 있는 다른 옷이 없어요.');
            else {updateOutfit(next);haptic('selection');learnShown('home-shuffle',next,worn);}
          }}><Icon name="shuffle"/>무작위로 바꾸기</Button>}
        </div>
      </BottomSheet>}
      {paletteOpen && <BottomSheet adaptive title="컬러 스타일링" onClose={()=>go('home')}><Suspense fallback={null}><ColorWorkbench worn={worn} apply={ids=>{updateOutfit(ids,'스타일링 적용');engine.current?.toNear();go('home');}}/></Suspense></BottomSheet>}
      {items.map((g) => (
        <Button variant="custom"
          key={g.id}
          className="g"
          data-gid={g.id} data-tool-target=""
          data-inspected={target?.id===g.id || undefined}
          data-garment-category={g.category} data-material={g.material}
          data-pinned={pins.includes(g.id)||undefined}
          inert={inChat || paletteOpen || undefined}
          ref={(el) => {
            if (el) nodes.current.set(g.id, el);
            else nodes.current.delete(g.id);
          }}
          aria-pressed={productHome&&worn.includes(g.id)?target?.id===g.id:worn.includes(g.id)}
          aria-label={`${g.name}, ${g.category}, ${worn.includes(g.id) ? '입는 중' : '옷장'}${pins.includes(g.id)?', 고정됨':''}`}
          onClick={(e) => {
            // 손가락과 마우스는 공간 쪽에서 처리하고, 여기서는 키보드로 누른 경우만 받는다.
            if (e.detail === 0 && !(worn.includes(g.id) && openNearby(g.id)))
              engine.current?.activate(g.id);
          }}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible'))
              engine.current?.reveal(g.id);
          }}
          onLoadCapture={(e) => {
            const img = e.target as HTMLImageElement;
            if (img.naturalWidth)
              readPhoto(img, () => engine.current?.setAspect(
                g.id,
                img.naturalWidth / img.naturalHeight,
              ));
            hud.current?.kick();
          }}
        >
          <GarmentPhoto item={g} cutout shared={worn.includes(g.id)} />
          {productHome&&worn.includes(g.id)&&<>
            {target?.id===g.id&&<span aria-hidden="true" className="flat-check"><PiCheckBold/></span>}
            {pins.includes(g.id)&&<span aria-hidden="true" className="flat-pin"><PiPushPinFill/></span>}
          </>}
        </Button>
      ))}

      <span className="sr-only" role="status">
        {saved ? '코디를 저장했어요' : ''}
      </span>
      {/* 유리: 옷 위에 놓인 조작부만 그린다. */}
      <canvas className="space-glass" ref={glass} aria-hidden="true" />

      <HomeCommandsView actions={productHome ? !hasItems ? firstActions : mode==='closet' ? drawerActions : lookActions : undefined} open={menu} setOpen={next=>{setTarget(null);setMenu(next)}} choose={openCommand} box={menuBox} panel={panel}/>
      {!productHome && target && byId(target.id) && (
        <div
          className="nearby-picker"
          data-hud
          style={{ left: target.x, top: target.y }}
          role="group"
          aria-label="같은 자리의 옷"
        >
          <div>
            <strong>{byId(target.id)!.name}</strong>
            <IconButton aria-label="교체 닫기" onClick={() => setTarget(null)}>
              <Icon name="close" size={16} />
            </IconButton>
          </div>
          <section>
            {items
              .filter(
                (g) =>
                  g.id !== target.id &&
                  slotOfCategory[g.category] ===
                    slotOfCategory[byId(target.id)!.category],
              )
              .map((g) => (
                <IconButton
                  key={g.id}
                  aria-label={g.name + ' 교체'}
                  onClick={() => {
                    engine.current?.wear(g.id);
                    setTarget(null);
                    haptic('selection');
                  }}
                >
                  <GarmentPhoto item={g} />
                </IconButton>
              ))}
          </section>
          <Button variant="custom"
            className="remove-piece"
            onClick={() => {
              engine.current?.unwear(target.id);
              setTarget(null);
            }}
          >
            이 옷 벗기
          </Button>
        </div>
      )}

      {hasItems && mode === 'near' && !productHome && (
        <Button variant="custom"
          className="change-look"
          aria-label="전체 코디 변경"
          data-hud
          onClick={() => {
            engine.current?.shuffle();
            haptic('selection');
          }}
        >
          <Icon name="shuffle" size={18} />
        </Button>
      )}
      <p className="space-line" aria-live="polite">
        {line && (
          <span className="line-in" key={line.join('|')}>
            <strong>{line[0]}</strong>
            {line[1] && <span>{line[1]}</span>}
          </span>
        )}
      </p>
      <Button variant="custom"
        className="keep"
        data-saved={saved || undefined}
        data-hud
        ref={keep}
        aria-label={saved || (!changed && canSave) ? '코디 저장됨' : '코디 저장'}
        title="코디 저장"
        disabled={saving || !changed}
        tabIndex={changed ? 0 : -1}
        aria-hidden={!canSave}
        onClick={() => void save()}
      >
        <Icon name={saved || (!changed && canSave) ? 'saved-mark' : 'save'} size={18} />
      </Button>
      <div
        id="home-drawer-categories" className="tray-tabs"
        data-hud
        ref={tabs}
      >
        {!finding && <div className="tray-categories"><SegmentedControl label="옷장에서 볼 자리"
          value={focus ?? ''} options={slots.map(slot=>({value:slot,label:slotName[slot]}))}
          change={value=>{const slot=slots.find(item=>item===value);if(slot){haptic('selection');engine.current?.setCategory(slot);}}}/></div>}
          <SearchField open={finding} setOpen={setFinding} value={query} change={setQuery} label="서랍에서 검색" placeholder={(focus ? slotName[focus] : '의류')+'에서 검색'}/>
      </div>
      {showLooks && (
        <section className="look-strip" aria-label="보유 옷 코디 선택" data-hud>
          {choices.map((choice, i) => (
            <Button
              key={choice.map((g) => g.id).join('|')}
              ref={el=>{if(!el)return;const stop=exposeWhenSeen(wardrobeMode,stripSession.current,outfitKey(choice.map(g=>g.id)),el);return ()=>stop();}}
              onClick={() => {
                record(wardrobeMode,stripSession.current,'selected',{candidateId:outfitKey(choice.map(g=>g.id))});
                engine.current?.setItems(
                  items,
                  nodes.current,
                  choice.map((g) => g.id),
                );
                engine.current?.toNear();
                haptic('selection');
              }}
              aria-label={'조합 ' + (i + 1) + ' 입기'}
            >
              <span>
                {choice.slice(0, 3).map((g) => (
                  <GarmentPhoto item={g} key={g.id} />
                ))}
              </span>
              <small>조합 {i + 1}</small>
            </Button>
          ))}
        </section>
      )}
      {showLooks && (
        <Button variant="custom"
          className="drawer-pieces"
          data-hud
          onClick={() => setPieces(true)}
        >
          낱벌 선택
        </Button>
      )}
      {mode === 'closet' && !showLooks && (
        <>
          {matches &&
            !items.some(
              (g) =>
                matches.has(g.id) &&
                !worn.includes(g.id) &&
                slotOfCategory[g.category] === focus,
            ) && (
              <span className="drawer-empty" role="status">
                이 분류에 일치하는 옷이 없어요
              </span>
            )}
        </>
      )}
      <Button variant="custom" type="button"
        className="gdock"
        data-hud
        ref={dock}
        aria-label={mode === 'near' ? '옷장 열기' : '옷장 닫기'}
        aria-expanded={mode==='closet'}
        aria-controls="home-drawer-categories"
        onClick={e=>{if(e.detail===0){if(mode==='near')engine.current?.toCloset();else engine.current?.toNear()}}}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            if (mode === 'near') engine.current?.toCloset();
            else engine.current?.toNear();
          } else if (
            e.key === 'ArrowLeft' ||
            e.key === 'ArrowDown' ||
            e.key === 'Home'
          )
            engine.current?.toNear();
          else if (
            e.key === 'ArrowRight' ||
            e.key === 'ArrowUp' ||
            e.key === 'End'
          )
            engine.current?.toCloset();
          else return;
          e.preventDefault();
        }}
      >
        <span className="drawer-toggle">
          {mode === 'near' ? (control === 'looks' ? '코디 고르기' : '옷장 열기') : '옷장 닫기'}
          <Icon name="down" size={14} />
        </span>
        <span className="gdock-drop">옷장에 넣기</span>
      </Button>

      {!items.length && (
        <section className="home-empty" data-hud inert={inChat||paletteOpen||undefined}>
          <div>
            {productHome && <BelloSymbol/>}
            <Button onClick={() => go('register')}>
              <Icon name="plus" size={16} /> 첫 옷 등록
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
