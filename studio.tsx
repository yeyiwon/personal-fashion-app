import {withAvailability} from './availability';
import {localDate} from './lookEngine';
import type {Journey} from './journeys';
import {BrandWordmark} from './ui/BrandWordmark';
import {Spinner} from './ui/Spinner';
import { Toast } from './ui/controls';
import {
  createContext,
  useCallback,
  useMemo,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { itemName, outfitMembers, type Garment, type Outfit } from './domain';
import * as db from './storage';
import { sampleGarments, sampleOutfits } from './sample';

import { agentPreview } from './agent/preview';
import { wardrobePrefix } from './wardrobeKeys';
import { inFrame, menuReview, studioEnabled } from './design/runtime';

export const testWardrobe = studioEnabled && (menuReview || inFrame || new URLSearchParams(location.search).has('wardrobe-preview'));
export const productHome = !testWardrobe || !!agentPreview;
export type Mode = 'personal' | 'sample';
export interface StudioGarment extends Garment {
  image?: string;
  material?: string;
}
export interface PageProps {
  page: string;
  go: (page: string) => void;
}
type Setter<T> = Dispatch<SetStateAction<T>>;
interface Studio {
  mode: Mode;
  setMode: (value: Mode) => void;
  garments: StudioGarment[];
  stylingGarments: StudioGarment[];
  outfits: Outfit[];
  refresh: () => Promise<void>;
  saveLook: (name: string, ids: string[], id?: string) => Promise<Outfit>;
  removeLook: (id: string) => Promise<void>;
  selectedIds: string[];
  setSelectedIds: Setter<string[]>;
  activeGarmentId: string | null;
  setActiveGarmentId: Setter<string | null>;
  editLookId: string | null;
  setEditLookId: Setter<string | null>;
  notify: (message: string) => void;
}
const Context = createContext<Studio | null>(null);
export function useStudio() {
  const store = useContext(Context);
  if (!store) throw Error('옷장을 열 수 없어요.');
  return store;
}
export { wardrobePrefix };
const change = 'studio-scope-change';
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function subscribe(listener: () => void) {
  window.addEventListener(change, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(change, listener);
    window.removeEventListener('storage', listener);
  };
}
function parse<T>(raw: string | null, fallback: T): T {
  try {
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    throw Error('기기에 저장할 공간이 부족하거나 저장이 차단되었어요.');
  }
  window.dispatchEvent(new Event(change));
}
function useKey<T>(key: string, initial: T): [T, Setter<T>] {
  const raw = useSyncExternalStore(subscribe, () => read(key));
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const cache = useRef<{ key: string; raw: string | null; value: T } | null>(
    null,
  );
  if (!cache.current || cache.current.key !== key || cache.current.raw !== raw)
    cache.current = { key, raw, value: parse(raw, initial) };
  const set = useCallback<Setter<T>>(
    (update) => {
      const value =
        typeof update === 'function'
          ? (update as (v: T) => T)(parse(read(key), initialRef.current))
          : update;
      write(key, JSON.stringify(value));
    },
    [key],
  );
  return [cache.current.value, set];
}
export function useScopedState<T>(key: string, initial: T): [T, Setter<T>] {
  const { mode } = useStudio();
  return useKey(wardrobePrefix + mode + '.' + key, initial);
}
// Older profiles can predate the intro flag or contain only a fit or a diary entry.
export function hasStoredProfile(mode: Mode) {
  const keys = ['display-name', 'purchase.candidates', 'wishlist', 'profile.portrait', 'profile.bio', 'profile.types', 'body.fitProfile',
    'look.preferences', 'look.wear', 'agent.notes', 'agent.conversation', 'look.journeys'];
  return keys.some(key => {
    const value = parse<unknown>(read(wardrobePrefix + mode + '.' + key), null);
    if (typeof value === 'string') return Boolean(value.trim());
    return value !== null && typeof value === 'object' && Object.keys(value).length > 0;
  });
}
function rememberedMode(): Mode | null {
  if (agentPreview) return agentPreview === 'sample' ? 'sample' : 'personal';
  if (menuReview) return 'sample';
  if (!testWardrobe) return 'personal';
  const value = read(wardrobePrefix + 'preview.mode');
  return value === 'personal' || value === 'sample' ? value : null;
}
export function StudioProvider({ children }: { children: ReactNode }) {
  const [mode, choose] = useState<Mode>(rememberedMode() ?? 'sample');
  const [snapshot, setSnapshot] = useState<{
    garments: Garment[];
    outfits: Outfit[];
  }>({ garments: [], outfits: [] });
  const [ready, setReady] = useState(false),
    [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const timer = useRef(0),
    revision = useRef(0),
    initial = useRef(true);
  const notify = useCallback((message: string) => {
    window.clearTimeout(timer.current);
    setNotice(message);
    timer.current = window.setTimeout(() => setNotice(''), 3400);
  }, []);
  const refresh = useCallback(async () => {
    if (menuReview || agentPreview === 'sample') {
      setReady(true);
      return;
    }
    const seq = ++revision.current;
    try {
      const [garments, outfits] = await Promise.all([
        db.listGarments(),
        db.listOutfits(),
      ]);
      if (seq !== revision.current) return;
      setSnapshot({ garments, outfits });
      setError('');
      if (initial.current) {
        choose(
          rememberedMode() ?? 'sample',
        );
        initial.current = false;
      }
    } catch (err) {
      if (seq === revision.current)
        setError(
          err instanceof Error ? err.message : '옷장을 불러오지 못했어요.',
        );
    } finally {
      if (seq === revision.current) setReady(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('bello-photo-repaired',refresh);
    return () => {window.removeEventListener('focus',refresh);window.removeEventListener('bello-photo-repaired',refresh);};
  }, [refresh]);
  const setMode = (next: Mode) => {
    if (!testWardrobe || menuReview) return;
    choose(next);
    initial.current = false;
    try {
      write(wardrobePrefix + 'preview.mode', next);
    } catch (err) {
      notify(String(err));
    }
  };
  const scoped = wardrobePrefix + mode + '.';
  const [selectedIds, setSelectedIds] = useKey<string[]>(
    scoped + 'selection',
    [],
  );
  const [activeGarmentId, setActiveGarmentId] = useKey<string | null>(
    scoped + 'garment',
    null,
  );
  const [editLookId, setEditLookId] = useKey<string | null>(
    scoped + 'editor',
    null,
  );
  const [sampleLooks, setSampleLooks] = useKey<Outfit[]>(
    wardrobePrefix + 'sample.outfits',
    sampleOutfits,
  );
  const [sampleCandidates]=useKey<StudioGarment[]>(wardrobePrefix+'sample.shopping.candidates',[]);
  const [washing]=useKey<string[]>(scoped+'laundry',[]);
  const [trips]=useKey<Journey[]|null>(scoped+'look.journeys',null);
  const [today,setToday]=useState(()=>localDate());
  useEffect(()=>{
    const tick=()=>setToday(localDate());
    const timer=setInterval(tick,60000);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)};
  },[]);
  const stylingGarments=useMemo(()=>withAvailability(mode==='sample'?[...sampleGarments,...sampleCandidates]:snapshot.garments,washing,trips??[],today),[mode,sampleCandidates,snapshot.garments,washing,trips,today]);
  const garments=useMemo(()=>stylingGarments.filter(g=>!g.ownership||g.ownership==='owned'),[stylingGarments]);
  const outfits = mode === 'sample' ? sampleLooks : snapshot.outfits;
  async function saveLook(name: string, ids: string[], id?: string) {
    if (mode === 'personal') {
      const look = await db.saveOutfit(name, ids, id);
      await refresh();
      return look;
    }
    const members = outfitMembers(ids),
      title = itemName(name);
    if (members.some((i) => !stylingGarments.some((g) => g.id === i)))
      throw Error('샘플 옷장에서 의류를 다시 선택해 주세요.');
    const now = new Date().toISOString();
    const entry: Outfit = {
      id: id ?? 'look-' + crypto.randomUUID(),
      name: title,
      garmentIds: members,
      createdAt: now,
      updatedAt: now,
    };
    setSampleLooks((list) => {
      const prev = list.find((o) => o.id === id);
      if (id && !prev) throw Error('저장한 코디를 찾을 수 없어요.');
      entry.createdAt = prev?.createdAt ?? now;
      return [entry, ...list.filter((o) => o.id !== entry.id)];
    });
    return entry;
  }
  async function removeLook(id: string) {
    if (mode === 'sample')
      setSampleLooks((list) => list.filter((o) => o.id !== id));
    else {
      await db.deleteOutfit(id);
      await refresh();
    }
  }
  // STEP 09: a toast or a load flag used to hand every consumer a new value and re-render the whole app,
  // retained screens included. Functions go through a ref so their identity stays stable.
  const latest=useRef({setMode,saveLook,removeLook});latest.current={setMode,saveLook,removeLook};
  const stable=useMemo(()=>({
    setMode:(next:Mode)=>latest.current.setMode(next),
    saveLook:(name:string,ids:string[],id?:string)=>latest.current.saveLook(name,ids,id),
    removeLook:(id:string)=>latest.current.removeLook(id),
  }),[]);
  const value=useMemo<Studio>(()=>({
    mode,...stable,garments,outfits,stylingGarments,refresh,selectedIds,setSelectedIds,
    activeGarmentId,setActiveGarmentId,editLookId,setEditLookId,notify,
  }),[mode,stable,garments,outfits,stylingGarments,refresh,selectedIds,setSelectedIds,activeGarmentId,setActiveGarmentId,editLookId,setEditLookId,notify]);
  return (
    <Context.Provider
      value={value}
    >
      {ready ? children : <main className="bello-system-state" aria-busy="true"><BrandWordmark/><Spinner label="옷장을 여는 중"/></main>}
      {error && (
        <div className="store-error" role="alert">
          {error} <button onClick={() => void refresh()}>다시 열기</button>
        </div>
      )}
      <Toast message={notice}/>
    </Context.Provider>
  );
}
