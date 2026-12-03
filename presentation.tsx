import { mediaUrl } from './media';
import {
  useEffect,
  useState,
  type CSSProperties } from 'react';
import { getImage } from './storage';
import type { Garment } from './domain';

import { PiStarFourFill, PiArrowsClockwise, PiMicrophone, PiStop, PiArrowUp, PiCalendarDots, PiTrash, PiArrowRight, PiArrowUpRight, PiBookmarkSimple, PiBookmarkSimpleFill, PiCamera, PiCaretDown, PiCaretLeft, PiCaretRight, PiChatCircleDots, PiCheck, PiCloudSun, PiCoatHanger, PiDotsThree, PiHouse, PiImage, PiMagnifyingGlass, PiPalette, PiPencilSimple, PiPerson, PiPlus, PiPushPin, PiScan, PiShoppingBag, PiSlidersHorizontal, PiSparkle, PiSquaresFour, PiStack, PiTShirt, PiUser, PiX } from 'react-icons/pi';
import type { IconType } from 'react-icons';
const glyphs: Record<string, IconType> = {
  'message': PiChatCircleDots,
  'shirt': PiTShirt,
  'saved-mark': PiBookmarkSimpleFill,
  'calendar': PiCalendarDots,
  'ai': PiStarFourFill, 'mic': PiMicrophone, 'send': PiArrowUp, 'stop': PiStop, 'delete': PiTrash,
  'weather': PiCloudSun,
  'shuffle': PiArrowsClockwise,
  'pin': PiPushPin,
  'home': PiHouse,
  'studio': PiSparkle,
  'model': PiPerson,
  'shop': PiShoppingBag,
  'grid': PiSquaresFour,
  'menu': PiDotsThree,
  'user': PiUser,
  'arrow': PiArrowRight,
  'diagonal': PiArrowUpRight,
  'fit': PiScan,
  'palette': PiPalette,
  'closet': PiCoatHanger,
  'outfit': PiStack,
  'plus': PiPlus,
  'right': PiCaretRight,
  'back': PiCaretLeft,
  'settings': PiSlidersHorizontal,
  'photo': PiImage,
  'camera': PiCamera,
  'search': PiMagnifyingGlass,
  'close': PiX,
  'check': PiCheck,
  'save': PiBookmarkSimple,
  'down': PiCaretDown,
  'edit': PiPencilSimple,
  'layer': PiStack,
  'layers': PiStack,
};
const opticalPaths: Record<string, string> = {
  ai:'M10.7 4.1q.6-.1 1 1.6c.9 4 2.1 5.3 5.8 6.2 1.4.3 1.5 1.1.1 1.5-3.7 1-5 2.5-6 6.2-.4 1.5-1.1 1.4-1.5 0-.9-3.8-2.2-5.2-6-6.1-1.4-.4-1.4-1.1 0-1.5 3.8-1 5.2-2.3 6-6.2q.3-1.6.6-1.7ZM18.9 2.9q.5 2.5 3 3-2.5.6-3 3.1-.6-2.5-3-3.1 2.4-.5 3-3Z',
  calendar:'M4 7.1q0-2.1 2.2-2.1h11.6Q20 5 20 7.1v11.4q0 2-2.2 2H6.2q-2.2 0-2.2-2ZM4 9.3h16M8 3v4m8-4v4M8.4 13h.2m3.3 0h.2m3.3 0h.2m-7.2 3.6h.2m3.3 0h.2',
  mic:'M9 6.4a3 3 0 0 1 6 0v5.2a3 3 0 0 1-6 0ZM5.9 11.6a6.1 6.1 0 0 0 12.2 0M12 18v3m-3.1 0h6.2',
  user:'M15.5 7.4a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM4.9 20q.4-6.5 7.1-6.5t7.1 6.5',
  send:'M12 20V4.7m-6.6 6.6L12 4.7l6.6 6.6',
  closet: 'M9.5 6a2.5 2.5 0 1 1 4.2 1.8L12 9.4v1.1L2.9 17a1.2 1.2 0 0 0 .7 2.2h16.8a1.2 1.2 0 0 0 .7-2.2L12 10.5',
  search: 'M16.6 10.2a6.4 6.4 0 1 1-12.8 0 6.4 6.4 0 0 1 12.8 0ZM15 15l5.5 5.5',
  save: 'M6 4.8q0-1.5 1.5-1.5h9q1.5 0 1.5 1.5v15.4l-6-3.5-6 3.5Z',
  plus:'M12 4v16M4 12h16',
  settings:'M3 7h5m6 0h7M3 17h9m6 0h3M14 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
};
export function Icon({name, size = 21}: {name: string; size?: number}) {
  const path = opticalPaths[name === 'saved-mark' ? 'save' : name];
  if (path) return <svg className="soft-icon" data-glyph={name} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d={path} fill={name==='saved-mark'?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    <path d={path} fill="none" stroke="currentColor" opacity=".22" strokeWidth=".5" transform="translate(.12 -.5)" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
  const Glyph = glyphs[name];
  return Glyph ? <Glyph className="soft-icon" data-glyph={name} size={size} aria-hidden="true" focusable="false"/> : null;
}

export function usePhoto(blob: Blob | null) {
  const [entry, set] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    set({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return entry?.blob === blob ? entry.url : undefined;
}
// Keep a single decoded preview URL while any visible surface displays this garment.
// A one-frame grace period preserves identity when moving it between two layouts.
interface PhotoEntry {
  refs: number;
  url?: string;
  ready: Promise<string | undefined>;
  cleanup?: number;
}
const photos = new Map<string, PhotoEntry>();
function acquirePhoto(id: string, kind: 'preview' | 'original', key:string) {
  let entry = photos.get(key);
  if (!entry) {
    const created: PhotoEntry = { refs: 0, ready: Promise.resolve(undefined) };
    created.ready = getImage(id, kind)
      .then((blob) => {
        if (!blob || photos.get(key) !== created) return undefined;
        created.url = URL.createObjectURL(blob);
        return created.url;
      })
      .catch(() => undefined);
    photos.set(key, created);
    entry = created;
  }
  clearTimeout(entry.cleanup);
  entry.refs++;
  return entry;
}
function releasePhoto(id: string, entry: PhotoEntry) {
  if (--entry.refs) return;
  entry.cleanup = window.setTimeout(() => {
    if (entry.refs || photos.get(id) !== entry) return;
    if (entry.url) URL.revokeObjectURL(entry.url);
    photos.delete(id);
  }, 40);
}
export function GarmentPhoto({
  item,
  shared = false,
  cutout = false,
}: {
  item: Garment & { image?: string };
  shared?: boolean;
  cutout?: boolean;
}) {
  if (item.image) {
    const image = item.image;
    const source = mediaUrl(image);
    const display = cutout ? mediaUrl(image.replace('/media/capsule/', '/media/stage/')) : source;
    return (
      <PhotoImage
        key={display}
        src={display}
        fallback={display !== source ? source : undefined}
        item={item}
        shared={shared}
      />
    );
  }
  if (item.photoUnavailable)
    return (
      <span className="photoFallback">
        <Icon name="closet" />
        사진 없음
      </span>
    );
  return <StoredPhoto item={item} shared={shared} />;
}

function PhotoImage({
  src,
  fallback,
  onDecodeError,
  item,
  shared,
}: {
  src: string;
  fallback?: string;
  onDecodeError?: () => void;
  item: Garment;
  shared: boolean;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = failed.includes(src) ? fallback : src;
  if (!source || failed.includes(source))
    return (
      <span
        className="photoFallback"
        role="img"
        aria-label={item.name + ' 사진 없음'}
      >
        <Icon name="closet" />
        {item.name}
      </span>
    );
  return (
    <img
      src={source}
      alt={item.name}
      decoding="async"
      data-shared-garment={shared?item.id:undefined}
      draggable={false}
      onError={() => {setFailed((previous) => [...previous, source]); onDecodeError?.();}}
      style={
        shared
          ? ({ viewTransitionName: 'garment-' + item.id } as CSSProperties)
          : undefined
      }
    />
  );
}

function StoredPhoto({
  item,
  shared = false,
}: {
  item: Garment;
  shared?: boolean;
}) {
  const [failedPreview, setFailedPreview] = useState<string>();
  const kind = failedPreview === item.id ? 'original' : 'preview';
  const key = [kind,item.id,item.updatedAt].join(':');
  const [record, set] = useState<{
    id: string;
    url: string | undefined;
  } | null>(null);
  useEffect(() => {
    let live = true;
    const entry = acquirePhoto(item.id, kind, key);
    entry.ready.then((url) => {
      if (live) set({ id: key, url });
    });
    return () => {
      live = false;
      releasePhoto(key, entry);
    };
  }, [item.id, kind, key]);
  const url =
    photos.get(key)?.url ??
    (record?.id === key ? record.url : undefined);
  return url ? (
    <PhotoImage key={url} src={url} item={item} shared={shared} onDecodeError={kind==='preview' ? ()=>setFailedPreview(item.id) : undefined} />
  ) : (
    <span className="photoFallback">
      {record?.id === key ? '사진을 불러올 수 없어요' : '사진 불러오는 중'}
    </span>
  );
}

export { BottomSheet as Sheet } from './ui/choices';

export function haptic(value: 'selection' | 'success') {
  const bridge = (
    window as Window & {
      webkit?: {
        messageHandlers?: {
          wardrobeHaptic?: { postMessage: (value: string) => void };
        };
      };
    }
  ).webkit;
  bridge?.messageHandlers?.wardrobeHaptic?.postMessage(value);
}
export function message(err: unknown) {
  return err instanceof Error
    ? err.message
    : '처리하지 못했어요. 다시 시도해 주세요.';
}
