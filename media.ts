export function mediaUrl(path: string) {
  if (!path.startsWith('/media/')) return path;
  const offline = (
    window as Window & { belloReviewPhotos?: Record<string, string> }
  ).belloReviewPhotos;
  const asset=path.replace(/^\/media\/stage\/(bag|slingbag)\.webp$/, '/media/stage/$1.png');
  // STEP 09: the bag cutouts are served as WebP encoded from those PNGs (same alpha, colour Δ≈1.5/255),
  // 236KB → 52KB on the first screen. The PNG paths stay valid for offline review photo maps.
  const served=asset.replace(/^\/media\/stage\/(bag|slingbag)\.png$/, '/media/stage/$1-cut.webp');
  return offline?.[asset] ?? offline?.[path] ?? import.meta.env.BASE_URL + served.slice(1);
}
