export function mediaUrl(path: string) {
  if (!path.startsWith('/media/')) return path;
  const offline = (
    window as Window & { belloReviewPhotos?: Record<string, string> }
  ).belloReviewPhotos;
  const asset=path.replace(/^\/media\/stage\/(bag|slingbag)\.webp$/, '/media/stage/$1.png');
  return offline?.[asset] ?? offline?.[path] ?? import.meta.env.BASE_URL + asset.slice(1);
}
