/** Long side of a crop kept in browser storage: enough to read callouts beside the 3D view. */
const STORED_MAX = 1200;

/**
 * A crop as a small JPEG data URL, so it can be saved in browser storage and survive a reload
 * (an object URL dies with the page). Browser only.
 */
export async function storedImage(url: string): Promise<string> {
  if (url.startsWith('data:image/')) return url;
  const bmp = await createImageBitmap(await (await fetch(url)).blob());
  const k = Math.min(1, STORED_MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
