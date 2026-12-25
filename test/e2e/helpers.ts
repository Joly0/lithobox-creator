// Shared helpers for the core-feature browser suite.
// The suite reads state the way the redesign is allowed to keep it stable: element ids
// (#lamp, #explode, #p-<param>), the status line, body classes and downloaded files.
// CSS classes of layout are only used where the app itself toggles them as state.
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readZipBytes, readZipText } from '../../src/export/unzip';
import { APP } from './fixtures';

/** Open the app. Relative paths work through the config's baseURL; CDP mode needs absolute. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(process.env.E2E_CDP_ENDPOINT ? `${APP}${path}` : path);
}

/**
 * The path for a test the 3D preview has no part in (undo, autosave): it opens without the
 * preview, except in the full run on a graphics card (npm run test:e2e:gpu).
 */
export function light(path: string): string {
  return process.env.E2E_GPU ? path : path.replace(/#|$/, '?no3d$&');
}

/** Wait until the status line says the current build finished. */
export async function built(page: Page, timeout = 120_000): Promise<void> {
  await expect
    .poll(
      async () => {
        // a failed build goes to the alert element, a finished one to the status line
        const failure = page.locator('#statusError');
        const failureText = (await failure.textContent()) ?? '';
        if (failureText.trim()) return 'build error';
        return (await page.locator('#status').textContent()) ?? '';
      },
      { timeout },
    )
    // "Updated in 123 ms" in English, "Aktualisiert in 123 ms" in German, "Mis à jour en 123 ms"
    // in French, "Actualizado en" in Spanish, "Aggiornato in" in Italian: the word before the
    // number is "in" or "en", never anything else
    .toMatch(/\b(in|en) \d+ ms/i);
}

/**
 * Clear the status line, so `built` waits for the next build instead of the last one.
 * With a control's id, clear it when that control changes, just before the app sees the event:
 * an older build can still finish until then, and the app ignores it from then on.
 */
export async function armBuild(page: Page, changeOf?: string): Promise<void> {
  await page.evaluate((id) => {
    const clear = () => {
      const s = document.getElementById('status');
      if (s) {
        s.textContent = '';
        s.className = 'status';
      }
      const e = document.getElementById('statusError');
      if (e) e.textContent = '';
    };
    if (id) document.getElementById(id)!.addEventListener('change', clear, { capture: true, once: true });
    else clear();
  }, changeOf);
}

/** Open the pictures step and load the built-in sample pictures. */
export async function loadSamples(page: Page): Promise<void> {
  await page.locator('#tab-pictures').click();
  await armBuild(page);
  await page.locator('.pic-demo').click();
  await built(page);
  // the build marked the parts that have lithophanes
  await expect(page.locator('body')).toHaveClass(/has-pictures/);
}

/** Click a download button and return the downloaded file's bytes. */
export async function download(
  page: Page,
  selector: string,
  name: string,
  keepRating = false,
): Promise<Buffer> {
  // after a download the phone slides the rating strip in over the bar: dismiss it,
  // unless the test wants to check it (the feedback spec does)
  if (!keepRating) {
    const rate = page.locator('#rate');
    if (((await rate.getAttribute('class')) ?? '').includes('open')) {
      await page.locator('#rateClose').click();
      await expect(rate).not.toHaveClass(/open/);
    }
  }
  // Plain 3MF and STL sit behind the split button's arrow
  if (selector === '#exportPlain' || selector === '#exportStl') {
    const menu = page.locator('#exportMenu');
    if (await menu.isHidden()) {
      await page.locator('#exportSplit').click();
      await expect(menu).toBeVisible();
    }
  }
  if (process.env.E2E_CDP_ENDPOINT) {
    // over CDP the file lands on the device the browser runs on, out of reach here.
    // Capture the blob the app hands to the browser and read its bytes instead:
    // the whole export pipeline is verified, minus the download shelf itself.
    await page.evaluate(() => {
      const w = window as unknown as { __e2eBlobs: Blob[] };
      w.__e2eBlobs = [];
      const patched = URL.createObjectURL as unknown as { __e2ePatched?: boolean };
      if (!patched.__e2ePatched) {
        patched.__e2ePatched = true;
        const orig = URL.createObjectURL;
        URL.createObjectURL = ((blob: Blob) => {
          w.__e2eBlobs.push(blob);
          return orig(blob);
        }) as typeof URL.createObjectURL;
      }
    });
    await page.locator(selector).click();
    await page.waitForFunction(
      () => {
        const w = window as unknown as { __e2eBlobs?: Blob[] };
        const blob = w.__e2eBlobs?.[w.__e2eBlobs.length - 1];
        return !!blob && blob.size > 0;
      },
      { timeout: 120_000 },
    );
    const b64 = await page.evaluate(async () => {
      const w = window as unknown as { __e2eBlobs: Blob[] };
      const bytes = new Uint8Array(await w.__e2eBlobs[w.__e2eBlobs.length - 1].arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    });
    return Buffer.from(b64, 'base64');
  }
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  expect(dl.suggestedFilename()).toBe(name);
  const path = await dl.path();
  expect(path).toBeTruthy();
  return readFileSync(path!);
}

/** Set a number setting and wait for the rebuild it triggers. */
export async function setNumber(page: Page, key: string, value: number): Promise<void> {
  const input = page.locator(`#p-${key}`);
  await armBuild(page, `p-${key}`);
  await input.fill(String(value));
  await input.press('Enter');
  await built(page);
}

/** A screenshot of the 3D preview's canvas, the composited page region. */
export async function canvasShot(page: Page): Promise<Buffer> {
  const canvas = page.locator('#viewport canvas');
  await canvas.waitFor({ state: 'visible' });
  return canvas.screenshot();
}

/** Decoded pixel statistics of a screenshot, computed in the page (no PNG decoder in Node). */
export async function shotStats(
  page: Page,
  png: Buffer,
): Promise<{ stdev: number; colors: number; nonModal: number }> {
  const b64 = png.toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const counts = new Map<number, number>();
    let lumSum = 0;
    let lumSq = 0;
    const n = px.length / 4;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += lum;
      lumSq += lum * lum;
      const bucket = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }
    const mean = lumSum / n;
    let modal = 0;
    for (const v of counts.values()) modal = Math.max(modal, v);
    return { stdev: Math.sqrt(lumSq / n - mean * mean), colors: counts.size, nonModal: 1 - modal / n };
  }, b64);
}

/** Mean per-pixel difference between two screenshots, as a fraction of pixels changed. */
export async function shotDiff(
  page: Page,
  a: Buffer,
  b: Buffer,
): Promise<{ mean: number; changed: number }> {
  const [x, y] = await Promise.all([a, b].map((p) => p.toString('base64')));
  return page.evaluate(async ([da, db]) => {
    const load = async (data: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d')!.drawImage(img, 0, 0);
      return c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    };
    const [pa, pb] = await Promise.all([load(da), load(db)]);
    let sum = 0;
    let changed = 0;
    const n = pa.length / 4;
    for (let i = 0; i < pa.length; i += 4) {
      const d =
        Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]);
      sum += d;
      if (d > 12) changed++;
    }
    return { mean: sum / (n * 3), changed: changed / n };
  }, [x, y]);
}

/** Keep the suite hermetic: no request leaves for the statistics or the feedback server. */
export async function blockExternals(page: Page): Promise<void> {
  await page.route(/api\.lithobox\.app/, (route) => route.abort());
  await page.route(/feedback\.lithobox\.app/, (route) => route.abort());
}

/** Names of the entries in a zip file (the exports and project files are zips). */
export function zipEntries(buf: Buffer): string[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('not a zip file');
  const count = dv.getUint16(eocd + 10, true);
  const size = dv.getUint32(eocd + 12, true);
  const offset = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const names: string[] = [];
  let p = offset;
  for (let i = 0; i < count && p + 46 <= offset + size; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const nameLen = dv.getUint16(p + 28, true);
    names.push(dec.decode(buf.subarray(p + 46, p + 46 + nameLen)));
    p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return names;
}

/** Largest horizontal extent (x or y, mm) of any one object in a 3MF model XML. */
export function modelExtent(xml: string): number {
  let best = 0;
  for (const obj of xml.split(/<\/object>/)) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const m of obj.matchAll(/<vertex x="(-?[\d.]+)" y="(-?[\d.]+)"/g)) {
      const x = parseFloat(m[1]);
      const y = parseFloat(m[2]);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    if (minX < maxX) best = Math.max(best, maxX - minX);
    if (minY < maxY) best = Math.max(best, maxY - minY);
  }
  return best;
}

/** Largest horizontal extent (mm) of any one binary STL in a zip of STLs. */
export async function stlExtent(buf: Buffer): Promise<number> {
  const file = new Blob([new Uint8Array(buf)]);
  let best = 0;
  let tris = 0;
  for (const name of zipEntries(buf)) {
    if (!name.endsWith('.stl')) continue;
    const data = await readZipBytes(file, name);
    if (!data) continue;
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    // binary STL: 80 bytes of header, then the triangle count
    const n = dv.getUint32(80, true);
    tris += n;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let t = 0; t < n; t++) {
      const o = 84 + t * 50 + 12;
      for (let v = 0; v < 3; v++) {
        const x = dv.getFloat32(o + v * 12, true);
        const y = dv.getFloat32(o + v * 12 + 4, true);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
    if (minX < maxX) best = Math.max(best, maxX - minX);
    if (minY < maxY) best = Math.max(best, maxY - minY);
  }
  return tris > 0 ? best : 0;
}

/** One zip entry as text, through the app's own zip reader (decompression included). */
export async function zipText(buf: Buffer, name: string): Promise<string | null> {
  return readZipText(new Blob([new Uint8Array(buf)]), name);
}
