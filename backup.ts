import {
  garmentFields,
  itemName,
  outfitMembers,
  type Garment,
  type Outfit,
} from './domain';
import { prepareImage, type PreparedImage, MAX_IMAGE_BYTES } from './images';
import { validatePersonal } from './personalBackup';
import { mergeBackup } from './storage';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
function invalid(): never {
  throw Error(
    '옷장 백업의 파일 형식이나 구성 항목이 손상됐어요. 원본 JSON을 확인해 주세요.',
  );
}
function id(input: unknown): string {
  return typeof input === 'string' && uuid.test(input) ? input : invalid();
}
function date(input: unknown): string {
  return typeof input === 'string' &&
    input.length <= 32 &&
    Number.isFinite(Date.parse(input))
    ? input
    : invalid();
}
function bytesFromUrl(url: unknown) {
  if (
    typeof url !== 'string' ||
    url.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64
  )
    invalid();
  const comma = url.indexOf(',');
  const mime = /^data:(image\/(?:jpeg|png|webp));base64$/.exec(
    url.slice(0, comma),
  )?.[1];
  if (!mime) invalid();
  const text = atob(url.slice(comma + 1)), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
const MARK = ',"images":[';
/**
 * Our own export is one metadata object followed by the photos. Reading the photos one at a time keeps
 * a large wardrobe restorable: parsed as a single string it would not fit in a phone's memory.
 */
async function openBackup(file: Blob) {
  for (let size = 1 << 20; ; size *= 8) {
    const head = new Uint8Array(await file.slice(0, size).arrayBuffer());
    const at = new TextDecoder('latin1').decode(head).indexOf(MARK); // one character per byte
    if (at >= 0) return { meta: new TextDecoder().decode(head.subarray(0, at)) + '}', from: at + MARK.length };
    if (size >= file.size || size > 64 << 20) return null;
  }
}
async function* imageRows(file: Blob, from: number) {
  const step = 4 << 20, QUOTE = 34, SLASH = 92, OPEN = 123, CLOSE = 125, END = 93;
  let depth = 0, inText = false, escaped = false, start = 0;
  for (let base = from; base < file.size; base += step) {
    const bytes = new Uint8Array(await file.slice(base, base + step).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) {
      if (inText && !escaped) { // jump over the photo data to the next quote or backslash
        const quote = bytes.indexOf(QUOTE, i), end = quote < 0 ? bytes.length : quote, slash = bytes.subarray(i, end).indexOf(SLASH);
        i = slash < 0 ? end : i + slash;
        if (i >= bytes.length) break;
      }
      const c = bytes[i];
      if (inText) {
        if (escaped) escaped = false;
        else if (c === SLASH) escaped = true;
        else if (c === QUOTE) inText = false;
      } else if (c === QUOTE) inText = true;
      else if (c === OPEN) { if (!depth++) start = base + i; }
      else if (c === CLOSE) { if (!--depth) yield await file.slice(start, base + i + 1).text().then(JSON.parse).catch(invalid); }
      else if (c === END && !depth) return;
    }
  }
  invalid(); // the list never closed: the file was cut off
}

export async function importWardrobe(file: File) {
  let json;
  try {
    const opened = await openBackup(file);
    if (opened) json = { ...JSON.parse(opened.meta), images: imageRows(file, opened.from) };
    else if (file.size > 192 * 1024 * 1024) invalid();
    else json = JSON.parse(await file.text());
  } catch {
    invalid();
  }
  if (
    !json ||
    json.schemaVersion !== 1 ||
    !Array.isArray(json.garments) ||
    !Array.isArray(json.outfits) ||
    !json.images?.[Array.isArray(json.images) ? Symbol.iterator : Symbol.asyncIterator]
  )
    invalid();
  if (json.garments.some((row: Garment) => !row)) invalid();
  const garments: Garment[] = json.garments.map((row: Garment) => ({
    id: id(row?.id),
    ...garmentFields(row, row.color),
    ...(row.photoUnavailable === true ? { photoUnavailable: true } : {}),
    createdAt: date(row.createdAt),
    updatedAt: date(row.updatedAt),
  }));
  const unique = new Set(garments.map((g) => g.id));
  if (unique.size !== garments.length) invalid();
  const outfits: Outfit[] = json.outfits.map((row: Outfit) => {
    const members = outfitMembers(row?.garmentIds);
    if (members.some((member) => !unique.has(member))) invalid();
    return {
      id: id(row.id),
      name: itemName(row.name),
      garmentIds: members,
      createdAt: date(row.createdAt),
      updatedAt: date(row.updatedAt),
    };
  });
  if (new Set(outfits.map((o) => o.id)).size !== outfits.length) invalid();
  const images = new Map<string, PreparedImage>();
  for await (const row of json.images) {
    const key = id(row?.garmentId);
    if (!unique.has(key) || images.has(key)) invalid();
    const prepared = await prepareImage(bytesFromUrl(row.original));
    if(row.capture)prepared.capture=(await prepareImage(bytesFromUrl(row.capture))).original;
    if (prepared.hash !== row.hash) invalid();
    if (typeof row.preview === 'string' && row.preview.startsWith('data:image/png;')) {
      const restored = await prepareImage(bytesFromUrl(row.preview));
      prepared.preview = restored.preview;
    }
    // Keep the colour read from the cut-out; the untouched photo would give the background's.
    if (/^#[\da-f]{6}$/i.test(row.color)) prepared.color = row.color;
    if(row.maskStatus==='pending')prepared.maskStatus='pending';
    // On import, verify any saved matte before it becomes a display image.
    images.set(key, prepared);
  }
  if (garments.some((g) => images.has(g.id) === (g.photoUnavailable === true)))
    invalid();
  const checked = validatePersonal(json.personal);
  const {mapped, addedGarments, addedOutfits} = await mergeBackup(garments, outfits, images);
  // Records follow a photo that already lives here under another id; ids of removed garments stay as history.
  const personal = checked && validatePersonal(JSON.parse(JSON.stringify(checked).replace(/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/gi, x => mapped.get(x) ?? x)));
  for (const row of personal?.['look.wear'] ?? []) row.garmentIds = [...new Set(row.garmentIds)];
  return { addedGarments, addedOutfits, personal };
}
