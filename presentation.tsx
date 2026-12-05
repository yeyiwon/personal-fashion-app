import { mediaUrl } from './media';
import {
  useEffect,
  useState,
  type CSSProperties } from 'react';
import { getImage } from './storage';
import type { Garment } from './domain';

import { PiReceipt, PiArrowsClockwise, PiMicrophone, PiStop, PiArrowUp, PiCalendarDots, PiTrash, PiArrowRight, PiArrowUpRight, PiBookmarkSimple, PiBookmarkSimpleFill, PiCamera, PiCaretDown, PiCaretLeft, PiCaretRight, PiChatCircleDots, PiCheck, PiCloudSun, PiCoatHanger, PiDotsThree, PiHouse, PiImage, PiMagnifyingGlass, PiPalette, PiPencilSimple, PiPerson, PiPlus, PiPushPin, PiScan, PiShoppingBag, PiSlidersHorizontal, PiSquaresFour, PiStack, PiTShirt, PiUser, PiX } from 'react-icons/pi';
import type { IconType } from 'react-icons';
const glyphs: Record<string, IconType> = {
  'message': PiChatCircleDots,
  'shirt': PiTShirt,
  'saved-mark': PiBookmarkSimpleFill,
  'calendar': PiCalendarDots,
  'receipt': PiReceipt, 'ai': PiChatCircleDots, 'mic': PiMicrophone, 'send': PiArrowUp, 'stop': PiStop, 'delete': PiTrash,
  'weather': PiCloudSun,
  'shuffle': PiArrowsClockwise,
  'pin': PiPushPin,
  'home': PiHouse,
  'studio': PiStack,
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
export function Icon({name, size = 21}: {name: string; size?: number}) {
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
  const kind='preview';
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
    <PhotoImage key={url} src={url} item={item} shared={shared} />
  ) : (
    <span className="photoFallback">
      {record?.id === key ? '사진 분리 필요' : '사진 불러오는 중'}
    </span>
  );
}

export { BottomSheet as Sheet } from './ui/choices';

let switchTick: HTMLLabelElement | null = null;
/** Haptics: the native wrapper bridge first, then Android vibration, then the iOS 18+ switch-control tick (Safari has no vibrate). */
export function haptic(value: 'selection' | 'success' | 'lift' | 'snap') {
  const bridge = (
    window as Window & {
      webkit?: {
        messageHandlers?: {
          wardrobeHaptic?: { postMessage: (value: string) => void };
        };
      };
    }
  ).webkit?.messageHandlers?.wardrobeHaptic;
  if (bridge) { bridge.postMessage(value === 'lift' || value === 'snap' ? 'selection' : value); return; }
  if (typeof navigator.vibrate === 'function') { navigator.vibrate(value === 'success' ? [8, 40, 12] : value === 'lift' ? 10 : 6); return; }
  try {
    if (!switchTick) {
      switchTick = document.createElement('label');
      switchTick.setAttribute('aria-hidden', 'true');
      switchTick.style.display = 'none';
      const input = document.createElement('input');
      input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
      switchTick.append(input); document.body.append(switchTick);
    }
    switchTick.click();
  } catch { /* no haptics available */ }
}
export function message(err: unknown) {
  return err instanceof Error
    ? err.message
    : '처리하지 못했어요. 다시 시도해 주세요.';
}
