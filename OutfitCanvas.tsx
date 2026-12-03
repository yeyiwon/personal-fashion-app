import {GarmentTools} from './ui/GarmentTools';
import {PiPushPin,PiArrowsClockwise,PiMinus} from 'react-icons/pi';
import {motion,useReducedMotion,LayoutGroup} from 'motion/react';
import {tryOnHome} from './agent/homeSelection';
import {lookTitle} from './styleJournal';
import {localDate} from './lookEngine';
import {PiSortAscending,PiDotsThree} from 'react-icons/pi';
import { Button, TextField } from "./ui/controls";
import { BottomSheet, DropdownMenu } from './ui/choices';
import LookThumbnail from './LookThumbnail';
import { composeLayout, silhouette, type Silhouette } from './outfitLayout';
import { design } from './design/runtime';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { useStudio, useScopedState, type PageProps } from './studio';
import { GarmentPhoto, Icon, Sheet, message } from './presentation';
import { WardrobeGrid } from './WardrobeGrid';

interface Spot {
  x: number;
  y: number;
  scale?: number;
  angle?: number;
  layer?: number;
}
type Layout = Record<string, Spot>;
type Layouts = Record<string, Layout>;
const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));
import {useGarmentStyling} from './ui/GarmentActions';
export function SavedOutfits({go}:PageProps){
  const {outfits,stylingGarments:garments,mode,setSelectedIds,setEditLookId,removeLook,saveLook,notify}=useStudio();
  const [selected,setSelected]=useState(''),[reverse,setReverse]=useState(false),[removing,setRemoving]=useState(false);
  const [renaming,setRenaming]=useState(false),[newName,setNewName]=useState('');
  const [day,setDay]=useScopedState('look.day',localDate()),[,setDraft]=useScopedState('look.wearDraftId','');
  const style=useGarmentStyling(go);
  const [tool,setTool]=useState<{id:string;el:HTMLElement}|null>(null);
  const sorted=[...outfits].sort((a,b)=>(reverse?1:-1)*a.createdAt.localeCompare(b.createdAt));
  const reduced=useReducedMotion();
  const currentIndex=sorted.findIndex(o=>o.id===selected),current=sorted[currentIndex];
  const itemsOf=(look:typeof outfits[number])=>look.garmentIds.flatMap(id=>garments.find(g=>g.id===id)??[]);
  const visibleItems=current?itemsOf(current):[];
  const activeItem=visibleItems.find(g=>g.id===tool?.id);
  const allOwned=visibleItems.every(g=>!g.ownership||g.ownership==='owned');
  const spring=reduced?{duration:0}:{type:'spring' as const,stiffness:365,damping:38};
  function move(step:number){
    const next=sorted[currentIndex+step];
    if(next){setSelected(next.id);setRemoving(false);setRenaming(false);}
  }
  return <LayoutGroup><section className="collection">
    <div className="saved-toolbar"><span>저장한 코디 {outfits.length}개</span><div>
      <Button onClick={()=>setReverse(!reverse)} aria-label="저장한 코디 정렬"><PiSortAscending/>{reverse?'오래된순':'최근 저장순'}</Button>
      <DropdownMenu label="컬렉션 관리" trigger={<PiDotsThree/>} items={[{label:'새 코디',action:()=>go('home')},...(outfits.length?[{label:'룩북 이미지 만들기',action:()=>go('lookbook')}]:[])]}/></div></div>
    <div className="saved-gallery">{sorted.map(o=>{
      const items=itemsOf(o);
      return <article key={o.id}>
        <Button variant="custom" className="collection-look" aria-haspopup="dialog" onClick={()=>{setSelected(o.id);setRemoving(false);setRenaming(false);}}>
          <motion.div layoutId={reduced?undefined:'saved-image-'+o.id} transition={spring}><LookThumbnail items={items} portrait/></motion.div>
          <strong>{lookTitle(o)}</strong><span className="mini-colors" aria-hidden="true">{[...new Set(items.map(g=>g.color))].slice(0,5).map(hex=><i key={hex} style={{background:hex}}/>)}</span></Button>
      </article>;
    })}</div>
    {current&&<BottomSheet title={lookTitle(current)} onClose={()=>setSelected('')}>
      <div className="collection-detail" onKeyDown={e=>{
        if(e.key==='ArrowLeft')move(-1);else if(e.key==='ArrowRight')move(1);
      }}>
        <motion.div key={current.id} className="collection-stage" layoutId={reduced?undefined:'saved-image-'+current.id} transition={spring}
          drag={sorted.length>1?'x':false} dragConstraints={{left:0,right:0}} dragMomentum={false} dragElastic={.14}
          onDragEnd={(_,info)=>{if(Math.abs(info.offset.x)>45&&Math.abs(info.offset.x)>Math.abs(info.offset.y))move(info.offset.x<0?1:-1);}}>
          <LookThumbnail items={visibleItems} portrait select={(id,el)=>setTool({id,el})} selected={tool?.id}/>
        </motion.div>
        {tool?.el.isConnected&&activeItem&&<GarmentTools anchor={tool.el} close={()=>setTool(null)} label={activeItem.name+' 도구'}>
          <button aria-label="이 옷으로 AI 코디" onClick={()=>{setSelected('');style(activeItem,true,current.garmentIds);}}><Icon name="ai"/></button>
          <button aria-label="직접 코디" onClick={()=>{setSelected('');style(activeItem,false,current.garmentIds);}}><Icon name="closet"/></button>
        </GarmentTools>}
        {sorted.length>1&&<nav className="collection-pager" aria-label="코디 넘기기">
          <Button aria-label="이전 코디" disabled={currentIndex===0} onClick={()=>move(-1)}><Icon name="back"/></Button>
          <span aria-live="polite">{currentIndex+1} / {sorted.length}</span>
          <Button aria-label="다음 코디" disabled={currentIndex===sorted.length-1} onClick={()=>move(1)}><Icon name="right"/></Button>
        </nav>}
        <div className="look-detail-tones" aria-label="코디 색상">{[...new Set(visibleItems.map(g=>g.color))].slice(0,6).map(hex=><i key={hex} style={{background:hex}}/>)}</div>
        {!allOwned&&<small>위시리스트 또는 임시 의류가 있는 코디예요. 보유한 뒤 홈과 착장 기록에 적용할 수 있어요.</small>}
        <div className="collection-actions">
          <Button variant="primary" disabled={!visibleItems.length||!allOwned} onClick={()=>{tryOnHome(mode,visibleItems.map(g=>g.id));go('home');}}>코디 적용<Icon name="check"/></Button>
          <Button disabled={!visibleItems.length||!allOwned} onClick={()=>{setDraft(current.id);if(!day||day>localDate())setDay(localDate());go('wear');}}>착장 기록</Button>
          <DropdownMenu label="코디 관리" trigger={<PiDotsThree/>} items={[
            {label:'이름 변경',action:()=>{setNewName(current.name);setRenaming(true);setRemoving(false);}},
            {label:'코디 수정',action:()=>{setSelectedIds(visibleItems.map(g=>g.id));setEditLookId(current.id);go('edit-look');}},
            {label:'저장 해제',action:()=>setRemoving(true)}]}/>
          {renaming&&<form className="look-rename" onSubmit={async e=>{e.preventDefault();if(!newName.trim())return;try{await saveLook(newName.trim(),current.garmentIds,current.id);setRenaming(false);}catch(err){notify(message(err));}}}><TextField autoFocus aria-label="새 코디 이름" maxLength={60} value={newName} onChange={e=>setNewName(e.target.value)}/><Button type="submit" disabled={!newName.trim()}>이름 저장</Button><Button type="button" onClick={()=>setRenaming(false)}>취소</Button></form>}
          {removing&&<div><span>이 코디의 저장을 해제할까요?</span><Button onClick={()=>setRemoving(false)}>취소</Button><Button onClick={async()=>{try{await removeLook(current.id);setSelected('');notify('저장을 해제했어요.');}catch(err){notify(message(err));}}}>해제 확인</Button></div>}
        </div>
      </div>
    </BottomSheet>}
    {!outfits.length&&<div className="wc-empty"><Icon name="outfit"/><h2>저장한 코디가 없어요</h2><Button onClick={()=>go('home')}>코디 만들기</Button></div>}
  </section></LayoutGroup>;
}
export default function OutfitCanvas({ go }: PageProps) {
  const style=useGarmentStyling(go);
  const {
    stylingGarments:garments,mode,
    outfits,
    selectedIds: ids,
    setSelectedIds: setIds,
    setActiveGarmentId,
    editLookId,
    setEditLookId,
    saveLook,
    removeLook,
    notify,
  } = useStudio();
  useEffect(()=>{
    const id=sessionStorage.getItem('bello.intake.try');
    if(id&&garments.some(item=>item.id===id)){sessionStorage.removeItem('bello.intake.try');setEditLookId(null);setIds(prev=>Array.from(new Set([...prev,id])));}
  },[garments,setEditLookId,setIds]);
  useEffect(()=>{
    if(!editLookId)tryOnHome(mode,ids);
  },[editLookId,mode,ids]);
  const members = useMemo(
    () =>
      ids
        .map((id) => garments.find((g) => g.id === id))
        .filter((g) => g !== undefined),
    [ids, garments],
  );
  const look = outfits.find((o) => o.id === editLookId);
  const [layouts, setLayouts] = useScopedState<Layouts>('look-layouts', {});
  const key = editLookId ?? 'draft';
  const [liveLayout, setLiveLayout] = useState<{
    key: string;
    positions: Layout;
  } | null>(null);
  const layout =
    liveLayout?.key === key ? liveLayout.positions : (layouts[key] ?? {});
  const [active, setActive] = useState('');
  const [drawer,setDrawer]=useState(false);
  const [allLocks, setAllLocks] = useScopedState<Record<string, string[]>>(
    'canvas-locks',
    {},
  );
  const [sharedPins,setSharedPins]=useScopedState<string[]>('look.pinned',[]);
  // Move previous draft locks to the shared draft once. Saved looks retain their own locks.
  useEffect(()=>{
    if(!allLocks.draft)return;
    const previous=allLocks.draft;
    setSharedPins(pins=>Array.from(new Set([...pins,...previous])));
    setAllLocks(current=>{const savedLocks={...current};delete savedLocks.draft;return savedLocks;});
  },[allLocks,setAllLocks,setSharedPins]);
  const locked=editLookId?(allLocks[key]??[]):sharedPins.filter(id=>ids.includes(id));
  const [toolAnchor,setToolAnchor]=useState<HTMLButtonElement|null>(null);
  const focused = members.find((g) => g.id === active);
  const alternatives = focused
    ? garments.filter(
        (g) =>
          g.category === focused.category &&
          !ids.includes(g.id) &&
          g.condition !== '수선 필요',
      )
    : [];
  function toggleLock() {
    if (!focused) return;
    if (!locked.includes(focused.id))
      setLiveLayout({
        key,
        positions: { ...layout, [focused.id]: arranged(focused.id) },
      });
    if(!editLookId){
      setSharedPins(prev=>prev.includes(focused.id)?prev.filter(id=>id!==focused.id):[...prev,focused.id]);
      return;
    }
    setAllLocks((old) => ({
      ...old,
      [key]: locked.includes(focused.id)
        ? locked.filter((id) => id !== focused.id)
        : [...locked, focused.id],
    }));
  }
  function swap(next: string) {
    if (
      !focused ||
      locked.includes(focused.id) ||
      !alternatives.some((g) => g.id === next)
    )
      return;
    const positions = { ...layout };
    if (layout[focused.id]) positions[next] = layout[focused.id]!;
    delete positions[focused.id];
    setIds(ids.map((id) => (id === focused.id ? next : id)));
    setLiveLayout({ key, positions });
    setActive(next);
    setSheet(null);
  }
  const [sheet, setSheet] = useState<
    null | 'save' | 'delete' | 'reset' | 'swap'
  >(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const board = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({
    w: 340,
    h: 410,
    spread: design.spread,
    scale: design.scale,
  });
  const [shapes, setShapes] = useState<Record<string, Silhouette>>({});
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const measure = () =>
      setStage({
        w: el.clientWidth || 340,
        h: el.clientHeight || 410,
        spread: design.spread,
        scale: design.scale,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('bello-design-change', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('bello-design-change', measure);
    };
  }, []);
  const auto = useMemo(
    () =>
      composeLayout(
        members.map((g) => ({ ...g, shape: shapes[g.id] })),
        stage.w,
        stage.h,
        stage.spread,
        Object.fromEntries(
          Object.entries(layout).map(([id, p]) => [
            id,
            { x: (p.x * stage.w) / 100, y: (p.y * stage.h) / 100 },
          ]),
        ),
      ),
    [members, shapes, stage, layout],
  );
  useEffect(()=>{
    if(liveLayout?.key===key)setLayouts(old=>({...old,[key]:liveLayout.positions}));
  },[liveLayout,key,setLayouts]);
  function arranged(id: string): Spot {
    return (
      layout[id] ?? {
        x: (100 * auto[id]!.x) / stage.w,
        y: (100 * auto[id]!.y) / stage.h,
      }
    );
  }
  function arrangeAgain(includeFixed = false) {
    const positions: Layout = {};
    for (const id of locked)
      if (!includeFixed && auto[id]) positions[id] = arranged(id);
    if (includeFixed) {
      if (editLookId) setAllLocks(old=>({...old,[editLookId]:[]}));
      else setSharedPins([]);
    }
    setLiveLayout({ key, positions });
  }
  const drag = useRef<{ id: string; x: number; y: number; spot: Spot } | null>(
    null,
  );
  function move(id: string, pos: Spot) {
    if (locked.includes(id)) return;
    const pose = auto[id];
    if (!pose) return;
    const scale = pos.scale ?? arranged(id).scale ?? 1,
      angle = ((pos.angle ?? arranged(id).angle ?? pose.angle) * Math.PI) / 180;
    const marginX = Math.min(
      49,
      (50 *
        scale *
        (Math.abs(Math.cos(angle)) * pose.width +
          Math.abs(Math.sin(angle)) * pose.height)) /
        stage.w,
    );
    const marginY = Math.min(
      49,
      (50 *
        scale *
        (Math.abs(Math.sin(angle)) * pose.width +
          Math.abs(Math.cos(angle)) * pose.height)) /
        stage.h,
    );
    const point = {
      ...arranged(id),
      ...pos,
      x: clamp(pos.x, marginX, 100 - marginX),
      y: clamp(pos.y, marginY, 100 - marginY),
    };
    setLiveLayout((previous) => ({
      key,
      positions: {
        ...(previous?.key === key ? previous.positions : layout),
        [id]: point,
      },
    }));
  }
  function pointerDown(
    e: PointerEvent<HTMLButtonElement>,
    id: string,
    spot: Spot,
  ) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, x: e.clientX, y: e.clientY, spot };
    setActive(id);
  }
  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || !board.current) return;
    const { width, height } = board.current.getBoundingClientRect();
    move(d.id, {
      x: d.spot.x + ((e.clientX - d.x) * 100) / width,
      y: d.spot.y + ((e.clientY - d.y) * 100) / height,
    });
  }
  function toggle(id: string) {
    if (ids.includes(id) && locked.includes(id)) {
      notify('고정을 풀면 이 옷을 뺄 수 있어요.');
      return;
    }
    if (ids.includes(id)) {
      setIds(ids.filter((member) => member !== id));
      if (active === id) setActive('');
    } else if (ids.length < 32) {
      setIds([...ids, id]);
      setActive(id);
    } else notify('코디 한 개에 32벌까지 담을 수 있어요.');
  }
  async function commit(remove = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (remove && editLookId) {
        await removeLook(editLookId);
        setLayouts((prev) =>
          Object.fromEntries(
            Object.entries(prev).filter(([id]) => id !== editLookId),
          ),
        );
        setIds([]);
        setEditLookId(null);
        go('saved');
        notify('코디를 삭제했어요.');
      } else {
        const saved = await saveLook(name, ids, editLookId ?? undefined);
        const positions: Layout = Object.fromEntries(
          Object.entries(layout).filter(([id]) => ids.includes(id)),
        );
        setLayouts((prev) => ({ ...prev, [saved.id]: positions }));
        setAllLocks((old) => ({
          ...old,
          [saved.id]: locked.filter((id) => ids.includes(id)),
        }));
        setEditLookId(saved.id);
        setLiveLayout({ key: saved.id, positions });
        notify('코디를 저장했어요.');
      }
      setSheet(null);
    } catch (err) {
      setError(message(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function newLook() {
    setSharedPins([]);
    setIds([]);
    setEditLookId(null);
    setActive('');
    setLiveLayout({ key: 'draft', positions: {} });
    setSheet(null);
  }
  return (
    <div className="wc">
      <div className="wc-title">
        <div>
          <h1>직접 코디</h1>
          <p>
            {look?.name || '새 조합'} <span>·</span>{' '}
            옷장
          </p>
        </div>
        <Button variant="custom"
          className="wc-icon"
          aria-label={'저장한 코디 ' + outfits.length}
          onClick={() => go('saved')}
        >
          <Icon name="save" />
        </Button>
      </div>
      <div className="wc-editor">
        <div>
          <div
            className="wc-board composed-board"
            ref={board}
            aria-label="코디 캔버스" data-drawer={drawer}
          >
            <div className="wc-board-label">
              <Icon name="layer" size={14} />
              {members.length}벌
            </div>
            {members.length ? (
              members.map((g) => {
                const spot = arranged(g.id),
                  pose = auto[g.id]!;
                return (
                  <Button variant="custom"
                    key={g.id}
                    className={'wc-cutout' + (active === g.id ? ' active' : '')}
                    aria-label={g.name + ' 위치 조절'}
                    aria-pressed={active === g.id}
                    style={
                      {
                        left: spot.x + '%',
                        top: spot.y + '%',
                        width: pose.width * (spot.scale ?? 1) * stage.scale,
                        height: pose.height * (spot.scale ?? 1) * stage.scale,
                        '--layer': spot.layer ?? pose.layer,
                        '--piece-angle': (spot.angle ?? pose.angle) + 'deg',
                      } as CSSProperties
                    }
                    onLoadCapture={(e) => {
                      const img = e.target as HTMLImageElement;
                      if (img.naturalWidth) {
                        const shape = silhouette(img);
                        setShapes((old) =>
                          old[g.id] === shape ? old : { ...old, [g.id]: shape },
                        );
                      }
                    }}
                    onPointerDown={(e) => pointerDown(e, g.id, spot)}
                    onPointerMove={pointerMove}
                    onPointerUp={() => {
                      drag.current = null;
                    }}
                    onPointerCancel={() => {
                      drag.current = null;
                    }}
                    onClick={e=>{setActive(g.id);setToolAnchor(e.currentTarget);}} onFocus={e=>{setActive(g.id);setToolAnchor(e.currentTarget);}}
                    onKeyDown={(e) => {
                      const d: Record<string, [number, number]> = {
                        ArrowLeft: [-3, 0],
                        ArrowRight: [3, 0],
                        ArrowUp: [0, -3],
                        ArrowDown: [0, 3],
                      };
                      if (d[e.key]) {
                        e.preventDefault();
                        move(g.id, {
                          x: spot.x + d[e.key]![0],
                          y: spot.y + d[e.key]![1],
                        });
                      }
                    }}
                  >
                    <GarmentPhoto item={g} cutout shared />
                  </Button>
                );
              })
            ) : (
              <div className="wc-board-empty">
                <Icon name="layer" size={44} />
                <strong>함께 입을 옷을 골라 주세요</strong>
              </div>
            )}
          </div>
          <p className="wc-hint">
            옷을 끌어 위치를 조정해요. 키보드에서는 방향키를 사용하세요.
          </p>
          {focused && (
            <div className="canvas-context">
              <b>{focused.name}</b>
              {focused.ownership && focused.ownership!=='owned' && <Button onClick={()=>{setActiveGarmentId(focused.id);go('garment');}}>의류 상세</Button>}
              {(['작게', '크게', '회전', '맨 앞으로'] as const).map(
                (action) => (
                  <Button
                    key={action}
                    disabled={locked.includes(focused.id)}
                    onClick={() => {
                      const p = arranged(focused.id),
                        pose = auto[focused.id]!;
                      if (action === '회전')
                        move(focused.id, {
                          ...p,
                          angle: ((p.angle ?? pose.angle) + 15) % 360,
                        });
                      else if (action === '맨 앞으로')
                        move(focused.id, {
                          ...p,
                          layer:
                            1 +
                            Math.max(
                              ...members.map(
                                (g) => layout[g.id]?.layer ?? auto[g.id]!.layer,
                              ),
                            ),
                        });
                      else
                        move(focused.id, {
                          ...p,
                          scale: clamp(
                            (p.scale ?? 1) + (action === '크게' ? 0.1 : -0.1),
                            0.55,
                            1.45,
                          ),
                        });
                    }}
                  >
                    {action}
                  </Button>
                ),
              )}
            </div>
          )}
          {focused&&toolAnchor?.isConnected&&!sheet&&<GarmentTools anchor={toolAnchor} close={()=>setToolAnchor(null)} label={focused.name+' 도구'}>
            <button aria-label={locked.includes(focused.id)?'고정 풀기':'이 옷 고정'} aria-pressed={locked.includes(focused.id)} onClick={toggleLock}><PiPushPin/></button>
            <button aria-label="같은 분류로 교체" disabled={locked.includes(focused.id)||!alternatives.length} onClick={()=>setSheet('swap')}><PiArrowsClockwise/></button>
            <button aria-label="이 조합으로 BELLO에게 묻기" title="이 조합으로 묻기" onClick={()=>{setToolAnchor(null);style(focused,true,ids);}}><Icon name="ai"/></button>
            <button aria-label="선택한 옷 빼기" disabled={locked.includes(focused.id)} onClick={()=>toggle(focused.id)}><PiMinus/></button>
          </GarmentTools>}
          {!!members.length && (
            <div className="wc-subactions">
              <Button onClick={() => arrangeAgain()}>자동 배치</Button>
              {Object.keys(layout).length > 0 && (
                <Button onClick={() => arrangeAgain(true)}>배치 초기화</Button>
              )}
            </div>
          )}
          <div className="wc-actions">
            <Button variant="primary"
              className="wc-solid"
              disabled={!members.length}
              onClick={() => {
                setError('');
                setName(look?.name ?? '');
                setSheet('save');
              }}
            >
              <Icon name="save" size={16} />
              코디 저장
            </Button>
            <Button variant="secondary"
              className="wc-outline"
              disabled={!members.length}
              onClick={() => go('fitting')}
            >
              피팅으로 보기
            </Button>
          </div>
          <div className="wc-subactions">
            <Button
              className="wc-text"
              onClick={() => (ids.length ? setSheet('reset') : newLook())}
            >
              새 코디
            </Button>
            {look && (
              <Button
                className="wc-text"
                onClick={() => {
                  setError('');
                  setSheet('delete');
                }}
              >
                저장한 코디 삭제
              </Button>
            )}
          </div>
        </div>
        <section>
          <Button className="wardrobe-tray-trigger" aria-expanded={drawer} onClick={()=>setDrawer(!drawer)}><Icon name="closet"/>{drawer?'옷장 접기':'옷장에서 고르기'} <Icon name="down"/></Button>
          {drawer&&<WardrobeGrid items={garments}
            onPick={(item) => toggle(item.id)}
            marked={ids}
            compact
          />}
          {!garments.length && (
            <Button variant="secondary" className="wc-outline" onClick={() => go('register')}>
              옷 등록
            </Button>
          )}
        </section>
      </div>
      {sheet === 'swap' && (
        <Sheet title="교체할 의류" onClose={() => setSheet(null)}>
          <div className="swap-choices">
            {alternatives.map((g) => (
              <Button key={g.id} onClick={() => swap(g.id)}>
                <GarmentPhoto item={g} />
                <span>{g.name}</span>
              </Button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'save' && (
        <Sheet
          title="코디 저장"
          onClose={() => {
            if (!busy) setSheet(null);
          }}
        >
          <form
            className="wc-fields"
            onSubmit={(e) => {
              e.preventDefault();
              void commit();
            }}
          >
            <label>
              코디 이름
              <TextField
                required
                autoFocus
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 금요일 출근"
              />
            </label>
            {error && (
              <p role="alert" className="wc-alert">
                {error}
              </p>
            )}
            <Button variant="primary" className="wc-solid full" disabled={busy || !name.trim()}>
              {busy ? '저장 중' : '저장하기'}
            </Button>
          </form>
        </Sheet>
      )}
      {(sheet === 'delete' || sheet === 'reset') && (
        <Sheet
          title={
            sheet === 'delete'
              ? '이 코디를 삭제할까요?'
              : '새 조합을 시작할까요?'
          }
          onClose={() => {
            if (!busy) setSheet(null);
          }}
        >
          <p>
            {sheet === 'delete'
              ? '옷장에 있는 개별 의류는 보관돼요.'
              : '저장하지 않은 캔버스 편집은 사라져요.'}
          </p>
          {error && (
            <p role="alert" className="wc-alert">
              {error}
            </p>
          )}
          <div className="wc-actions">
            <Button variant="secondary" className="wc-outline" onClick={() => setSheet(null)}>
              취소
            </Button>
            <Button variant="primary"
              className="wc-solid"
              disabled={busy}
              onClick={() =>
                sheet === 'delete' ? void commit(true) : newLook()
              }
            >
              {sheet === 'delete' ? '삭제하기' : '새 코디 시작'}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
