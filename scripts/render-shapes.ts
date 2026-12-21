// Renders the checked-in shape images (public/img/): the real built app, the real
// browser, the real lamp glow. Run by hand after a build: npm run render:shapes
// (see scripts/RENDER.md). Reuses the core-feature suite's browser stack: the same
// Playwright Chromium with the same SwiftShader WebGL flags as test/e2e, so it
// renders on machines without a GPU, and the same vite preview server as the suite.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type ElementHandle, type Page } from '@playwright/test';
import type { ParamValues } from '../src/core/types';

type Handle = ElementHandle<Node>;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/img');
const port = Number(process.env.RENDER_PORT ?? 4187);
// 127.0.0.1, not localhost: Node's fetch tries ::1 first, the preview binds IPv4
const appUrl = `http://127.0.0.1:${port}/`;

// One row per shape: the file-name slug, and the camera angle in radians: az orbits
// around the lamp from the default view, el raises the camera above it. Tune these
// per shape; the object stays framed, so small angles keep their margin.
interface ShapeShot {
  id: string;
  /** The card and settings to open when this shot keeps a retired shape's name. */
  shape?: string;
  values?: ParamValues;
  slug: string;
  az: number;
  el: number;
  zoom: number;
  /** Per-shape floor for the bright-pixel share, when a shape glows softer than the rest. */
  minGlow?: number;
  /** The print view shot (every part on its plate in print position, unlit), with its own camera angle. */
  print?: { az: number; el: number; zoom: number };
  /** The shape-picker card's own camera, where the gallery angle hides what tells this shape apart at 52 px (seen higher, the box's square and the polygon's hexagon differ). */
  card?: { az: number; el: number; zoom: number };
  /** The app's own steps as UI screenshots (guides): Shape, Photos, the relief settings (Detail and thickness), and Print with the download button. */
  ui?: boolean;
}

const SHAPES: ShapeShot[] = [
  { id: 'box', slug: 'lithophane-box', az: 0.35, el: 0.12, zoom: 0, card: { az: 0.6, el: -0.35, zoom: -1 }, print: { az: 0.4, el: 0.95, zoom: -2 }, ui: true },
  { id: 'panel', slug: 'lithophane-frame', az: 0.18, el: 0.1, zoom: 0, card: { az: 0.55, el: 0.12, zoom: -1 } },
  { id: 'cylinder', slug: 'lithophane-cylinder-lamp', az: 3.0, el: 0.16, zoom: 1, card: { az: 3.0, el: -0.5, zoom: 0 } },
  { id: 'arc', slug: 'lithophane-arc', az: 0.4, el: 0.22, zoom: 0, card: { az: 0.5, el: -0.45, zoom: -1 } },
  { id: 'polygon', slug: 'lithophane-polygon-lamp', az: 0.5, el: 0.18, zoom: 0, card: { az: 0.3, el: -0.5, zoom: -1 } },
  { id: 'shade', slug: 'lithophane-lampshade', az: 3.0, el: 0.02, zoom: 1, minGlow: 0.0002 },
  { id: 'sphere', slug: 'lithophane-ball-lamp', az: 0.55, el: 0.2, zoom: 1, card: { az: 0.55, el: -0.3, zoom: 0 } },
  { id: 'ornament', slug: 'lithophane-ornament', az: 0.5, el: 0.25, zoom: 0, card: { az: -0.55, el: -0.15, zoom: -1 } },
  { id: 'heart', shape: 'ornament', values: { outline: 'heart', ornamentSize: 120, heartFlat: 25, ornamentStand: 'stand', lampKind: 'puck' }, slug: 'lithophane-heart', az: 0.3, el: 0.14, zoom: 0 },
];

// The images every shape needs. The share image must stay under about 300 KB.
const SHOTS = [
  { kind: 'share', w: 1200, h: 630, maxBytes: 295_000 },
  { kind: 'gallery', w: 1600, h: 1200, maxBytes: 0 },
  // the gallery's phone and card-sized copy: the home page shows the gallery about 300 px wide,
  // so most visitors load this one (srcset) instead of the 1600 px original
  { kind: 'gallery-small', w: 800, h: 600, maxBytes: 0 },
  { kind: 'card', w: 320, h: 320, maxBytes: 0 },
] as const;

// The lamp-on view has the app's own neutral background (viewer.ts sets the scene
// background dark when the lamp is on), and that is what the images keep: the glow
// of the lit lithophanes against a plain, unobtrusive dark grey. The canvas is
// opaque there, so nothing needs to be painted behind it.
const BACKGROUND = [18, 20, 24];

// The print view keeps the canvas transparent over the app's light stage grey
// (--stage in src/styles/base/tokens.css), and that is what its shot keeps: the
// plain parts on their plates. The pinned preview gets that grey painted behind
// the canvas, so nothing else on the page shows through.
const STAGE_BACKGROUND = [233, 232, 228];

// RENDER_KINDS=print (or share,gallery,...) renders only those kinds, so one new
// view does not re-render, and churn, the checked-in images of the others.
const KINDS = process.env.RENDER_KINDS ? new Set(process.env.RENDER_KINDS.split(',')) : null;
const kindWanted = (kind: string) => !KINDS || KINDS.has(kind);

// The smaller copies, scaled down from the checked-in full-size image (no new 3D render, so the
// picture is the same one at a lower resolution). Each has a width (the height follows the
// original's aspect ratio) and goes into srcset or the picker card's srcset next to its original:
// - gallery 240w and 360w: the About gallery shows its pictures at 96 to 112 px, so phones and
//   1x screens load 240w, and 2x and 3x screens 360w (the 800w -small image stays for larger ones)
// - card 168w: the picker card shows at 84 px (desktop), 72 px (tablet) and 52 px (phone), so 168
//   is the 2x size of the largest; the 320 px card stays for the guides' list and 3x screens
const SCALED = [
  { from: '-gallery.jpg', to: '-gallery-240.jpg', w: 240 },
  { from: '-gallery.jpg', to: '-gallery-360.jpg', w: 360 },
  { from: '-card.jpg', to: '-card-168.jpg', w: 168 },
] as const;

/** The rendered image's pixel statistics, computed in the page (no JPEG decoder in Node).
 * Guards against the classic render mistakes: a blank or flat shot, an unlit grey
 * mesh, a clipped object, and a background that is not the neutral one. */
interface ShotCheck {
  coverage: number;
  glow: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  borderHits: number;
}

async function checkShot(page: Page, jpg: Buffer, w: number, h: number, bg: number[] = BACKGROUND): Promise<ShotCheck> {
  const b64 = jpg.toString('base64');
  return page.evaluate(
    async ({ data, w, h, bg }) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      let covered = 0;
      let glow = 0;
      let x0 = w;
      let x1 = 0;
      let y0 = h;
      let y1 = 0;
      let borderHits = 0;
      // on the dark lamp-view background the object is what glows; on the light
      // print-view grey it is whatever differs from that grey
      const lightBg = bg[0] + bg[1] + bg[2] > 3 * 128;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const off =
            Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]);
          const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          if (lum > 200) glow++;
          if (off > 45) covered++;
          // the frame check looks at the bright pixels of the object only: the app's
          // floor grid runs out to the horizon and may touch the frame by design.
          // A few stray pixels are JPEG noise; a real cut shows a whole run of them.
          if (lightBg ? off > 45 : lum > 150) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
            if (x === 0 || x === w - 1 || y === 0 || y === h - 1) borderHits++;
          }
        }
      }
      const n = w * h;
      return {
        coverage: covered / n,
        glow: glow / n,
        bbox: { x0: x0 / w, y0: y0 / h, x1: x1 / w, y1: y1 / h },
        borderHits,
      };
    },
    { data: b64, w, h, bg },
  );
}

/** Clear the status line, so the next wait really waits for the next build. */
async function armBuild(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = document.getElementById('status');
    if (s) {
      s.textContent = '';
      s.className = 'status';
    }
    const e = document.getElementById('statusError');
    if (e) e.textContent = '';
  });
}

/** Wait until the status line reports a finished build; throw on a build error. */
async function built(page: Page, timeout = 180_000): Promise<void> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const state = await page.evaluate(() => {
      const err = document.getElementById('statusError')?.textContent ?? '';
      return { err: err.trim(), text: (document.getElementById('status')?.textContent ?? '').trim() };
    });
    if (state.err) throw new Error(`build failed: ${state.err}`);
    if (/in \d+ ms/i.test(state.text)) return;
    if (Date.now() > deadline) throw new Error(`timed out waiting for a build (last status: "${state.text}")`);
    await page.waitForTimeout(250);
  }
}

/** Wait for the fine rebuild that follows the quick sketch about 500 ms later. */
async function builtFine(page: Page, timeout = 180_000): Promise<void> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const state = await page.evaluate(() => {
      const err = document.getElementById('statusError')?.textContent ?? '';
      return { err: err.trim(), text: (document.getElementById('status')?.textContent ?? '').trim() };
    });
    if (state.err) throw new Error(`build failed: ${state.err}`);
    if (/Detail .* in \d+ ms/i.test(state.text)) return;
    if (Date.now() > deadline) throw new Error(`timed out waiting for the fine build (last status: "${state.text}")`);
    await page.waitForTimeout(250);
  }
}

/**
 * Pin the preview to exactly the shot's size: the screenshot of the canvas then
 * has exactly the pixel size the site needs. The UI around it keeps working (the
 * frame button is still clickable); hideUi() removes it right before the shot.
 */
async function stageShot(page: Page, w: number, h: number): Promise<void> {
  await page.setViewportSize({ width: w, height: h });
  await page.addStyleTag({
    content: `
      #viewport {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: auto !important;
        bottom: auto !important;
        width: ${w}px !important;
        height: ${h}px !important;
        min-height: 0 !important;
        margin: 0 !important;
        z-index: 2147483647 !important;
      }
    `,
  });
  // the renderer resizes the canvas with the host
  await page.waitForFunction(
    ([w, h]) => {
      const c = document.querySelector('#viewport canvas');
      return !!c && c.clientWidth === w && c.clientHeight === h;
    },
    [w, h],
    { timeout: 10_000 },
  );
}

/** Hide everything except the pinned preview, so the shot shows only the lit object. */
async function hideUi(page: Page): Promise<Handle> {
  // the pinned #viewport covers the whole window and sits above the rest, but the
  // bar around it is still in the paint tree: hide it for a clean shot. (.stage
  // must stay: the canvas lives inside it.)
  const tag = await page.addStyleTag({
    content: `
      .side, .top, .outbar, .tools, .view-menu, .preview-empty, #rate, #splitter, #foldPreview, #previewFold { display: none !important; }
    `,
  });
  await page.waitForTimeout(150);
  return tag;
}

/** Orbit and tilt the camera from the framed default, then back off a little. */
async function aimCamera(page: Page, angle: { az: number; el: number; zoom: number }, w: number, h: number): Promise<void> {
  // re-centre first: the frame was made for the previous aspect. A DOM click, not a
  // Playwright one: the pinned preview covers the button, so a real pointer cannot
  // reach it (the app's own handler still runs).
  await page.evaluate(() => document.getElementById('frame')!.click());
  await page.waitForTimeout(150);
  // OrbitControls turns a drag of one canvas height into a full turn
  const dx = (angle.az * h) / (2 * Math.PI);
  const dy = (-angle.el * h) / (2 * Math.PI);
  const cx = w / 2;
  const cy = h / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(cx + (dx * i) / 4, cy + (dy * i) / 4);
  await page.mouse.up();
  // each wheel notch of 120 px backs the camera off about five percent (a negative
  // zoom moves it in by the same steps)
  for (let i = 0; i < Math.abs(angle.zoom); i++) {
    await page.mouse.wheel(0, Math.sign(angle.zoom) * 120);
    await page.waitForTimeout(60);
  }
  // let the render loop draw the new view
  await page.waitForTimeout(500);
}

/** Wait until the status line reports the finished print view; throw on a build error. */
async function printBuilt(page: Page, timeout = 180_000): Promise<void> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const state = await page.evaluate(() => {
      const err = document.getElementById('statusError')?.textContent ?? '';
      return { err: err.trim(), text: (document.getElementById('status')?.textContent ?? '').trim() };
    });
    if (state.err) throw new Error(`print view failed: ${state.err}`);
    if (/Print view: .*triangles/i.test(state.text)) return;
    if (Date.now() > deadline) throw new Error(`timed out waiting for the print view (last status: "${state.text}")`);
    await page.waitForTimeout(250);
  }
}

/**
 * Capture the pinned canvas as a JPEG within the size budget, check the shot and
 * write it. Rejects a bad shot rather than checking in a blank, cut or unlit one;
 * RENDER_DEBUG=1 keeps a suspect shot on disk instead of failing the run.
 */
async function capture(
  page: Page,
  context: BrowserContext,
  shot: { w: number; h: number; maxBytes: number },
  name: string,
  opts: { bg: number[]; glowFloor: number },
): Promise<void> {
  const cdp = await context.newCDPSession(page);
  // the share image has a size budget: drop the JPEG quality until it fits
  for (let quality = 88; ; quality -= 8) {
    const q = Math.max(quality, 56);
    const shotBytes = await cdp
      .send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: q,
        clip: { x: 0, y: 0, width: shot.w, height: shot.h, scale: 1 },
      })
      .then((r: { data: string }) => Buffer.from(r.data, 'base64'));
    if (!shot.maxBytes || shotBytes.byteLength <= shot.maxBytes) {
      // reject a bad shot rather than checking in a blank or unlit image
      const check = await checkShot(page, shotBytes, shot.w, shot.h, opts.bg);
      const bad =
        check.coverage < 0.02 ||
        check.coverage > 0.95 ||
        check.borderHits >= 16 ||
        // guards against an unlit grey mesh; the shade glows soft and wide
        // rather than in bright points, so it carries its own floor
        check.glow < opts.glowFloor;
      if (bad) {
        const why =
          `${name} looks wrong: coverage ${(check.coverage * 100).toFixed(1)}%, ` +
          `glow ${(check.glow * 100).toFixed(1)}%, bbox ` +
          `[${check.bbox.x0.toFixed(2)},${check.bbox.y0.toFixed(2)}..${check.bbox.x1.toFixed(2)},${check.bbox.y1.toFixed(2)}], ` +
          `borderHits ${check.borderHits}`;
        if (process.env.RENDER_DEBUG) {
          writeFileSync(resolve(outDir, name), shotBytes);
          process.stdout.write(`${name} ${shotBytes.byteLength} B SUSPECT (${why})  `);
          break;
        }
        throw new Error(why);
      }
      writeFileSync(resolve(outDir, name), shotBytes);
      process.stdout.write(
        `${name} ${shotBytes.byteLength} B (glow ${(check.glow * 100).toFixed(1)}%, obj ` +
          `[${check.bbox.x0.toFixed(2)},${check.bbox.y0.toFixed(2)}..${check.bbox.x1.toFixed(2)},${check.bbox.y1.toFixed(2)}])  `,
      );
      break;
    }
  }
  await cdp.detach();
}

/** Turn off the sample pictures' slot labels: the images show no text (see main). */
async function noSampleLabels(page: Page): Promise<void> {
  await page.evaluate(() => {
    CanvasRenderingContext2D.prototype.fillText = () => {};
    OffscreenCanvasRenderingContext2D.prototype.fillText = () => {};
  });
}

/**
 * Hide the 3D canvas: the UI shots crop it out anyway, and SwiftShader drawing it slows
 * the page down enough to stall clicks. Builds still run.
 */
async function hideCanvas(page: Page): Promise<void> {
  await page.addStyleTag({ content: '#viewport canvas { display: none !important; }' });
}

/**
 * One UI screenshot, cut to a CSS-pixel box, as a JPEG. SwiftShader leaves each capture
 * path stalled in one case: Playwright's own screenshot on the desktop page (it waits
 * for a stable frame), DevTools' capture on the phone page.
 */
async function uiShot(page: Page, name: string, clip: { x: number; y: number; width: number; height: number }, via: 'cdp' | 'playwright'): Promise<void> {
  let shot: Buffer;
  if (via === 'cdp') {
    const cdp = await page.context().newCDPSession(page);
    const { data } = (await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { ...clip, scale: 1 } })) as { data: string };
    await cdp.detach();
    shot = Buffer.from(data, 'base64');
  } else {
    shot = await page.screenshot({ type: 'jpeg', quality: 90, clip, timeout: 60_000 });
  }
  writeFileSync(resolve(outDir, name), shot);
  process.stdout.write(`${name} ${shot.byteLength} B  `);
}

/**
 * The app's three steps as the guides show them, real screenshots of the real UI. Shape
 * and Photos are the desktop sidebar (the shape cards, then the sample pictures loaded);
 * the download is the phone's Print step, where the facts and the download button sit
 * together.
 */
async function uiShots(shape: ShapeShot): Promise<void> {
  // a fresh browser for each: after a page with the photos loaded, SwiftShader leaves
  // the next capture in the same browser stalled
  const open = async (options: Parameters<Browser['newContext']>[0]) => {
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const context = await browser.newContext(options);
    await context.route(/api\.lithobox\.app/, (route) => route.abort());
    await context.route(/feedback\.lithobox\.app/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(`${appUrl}${shape.slug}/`);
    await built(page);
    await noSampleLabels(page);
    return { browser, page };
  };
  const samples = async (page: Page) => {
    await page.locator('#tab-pictures').click();
    await armBuild(page);
    await page.locator('.pic-demo').click();
    await built(page);
  };

  const desktop = await open({ viewport: { width: 1280, height: 800 } });
  try {
    const page = desktop.page;
    await hideCanvas(page);
    const side = (await page.locator('.side').boundingBox())!;
    // two rows of shape cards; then the photo library down to its last thumbnail
    await uiShot(page, `${shape.slug}-ui-shape.jpg`, { x: side.x, y: side.y, width: side.width, height: 460 }, 'cdp');
    await samples(page);
    await builtFine(page);
    await uiShot(page, `${shape.slug}-ui-photos.jpg`, { x: side.x, y: side.y, width: side.width, height: 444 }, 'cdp');
    // the "Lithophane relief" group with the advanced settings on: Detail, Thinnest point, Brightness curve
    await page.evaluate(() => {
      const adv = document.getElementById('advanced') as HTMLInputElement;
      adv.checked = true;
      adv.dispatchEvent(new Event('change', { bubbles: true }));
      (document.querySelector('details.group[data-group="litho"]') as HTMLDetailsElement).open = true;
    });
    await page.waitForTimeout(500);
    const group = page.locator('details.group[data-group="litho"]');
    await group.scrollIntoViewIfNeeded();
    const box = (await group.boundingBox())!;
    await uiShot(page, `${shape.slug}-ui-detail.jpg`, { x: box.x, y: box.y, width: box.width, height: Math.min(box.height, 300) }, 'cdp');
  } finally {
    await desktop.browser.close();
  }

  const phone = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = phone.page;
    await samples(page);
    await page.locator('#tab-print').click();
    await page.waitForTimeout(500);
    // from the step tabs down to the bottom of the download bar
    const tabs = (await page.locator('#tab-design').boundingBox())!;
    const bar = (await page.locator('.outbar').boundingBox())!;
    const top = Math.max(0, tabs.y - 12);
    await uiShot(page, `${shape.slug}-ui-download.jpg`, { x: 0, y: top, width: 390, height: bar.y + bar.height - top }, 'playwright');
  } finally {
    await phone.browser.close();
  }
}

/** The Christmas row's cards (src/ui/christmas.ts), each seen from the angle of the shape it is. */
const CHRISTMAS_CARDS: { id: string; angle: { az: number; el: number; zoom: number }; design: boolean }[] = [
  { id: 'bauble', angle: { az: 0.55, el: 0.1, zoom: 0 }, design: true },
  ...['star', 'tree', 'bell', 'snowflake'].map((id) => ({ id, angle: { az: 0.3, el: 0.14, zoom: 0 }, design: true })),
  { id: 'gingerbread', angle: { az: 0.3, el: 0.14, zoom: 0 }, design: false },
  { id: 'tree3d', angle: { az: 0.55, el: 0.2, zoom: 0 }, design: true },
  { id: 'house', angle: { az: 0.6, el: 0.25, zoom: 0 }, design: true },
];

/**
 * One Christmas card, picked from the row in December (the row shows only then): its shape, size
 * and our design come with the pick; a card without a design (a photo face) gets the sample
 * pictures. Lit, then shot like the shape cards.
 */
async function christmasCard(browser: Browser, card: (typeof CHRISTMAS_CARDS)[number]): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(new Date('2026-12-10T12:00:00'));
    await page.route(/api\.lithobox\.app/, (route) => route.abort());
    await page.route(/feedback\.lithobox\.app/, (route) => route.abort());
    await page.goto(appUrl);
    await built(page);
    await page.locator(`#christmas [data-christmas="${card.id}"]`).click();
    if (card.design) {
      // the design goes on after the new shape is built, then the fine build with it
      await page.waitForFunction(() => document.querySelectorAll('#pictures .pic-cell').length > 0, null, { timeout: 60_000 });
      await builtFine(page);
    } else {
      await built(page);
      await noSampleLabels(page);
      await page.locator('#tab-pictures').click();
      await armBuild(page);
      await page.locator('.pic-demo').click();
      await built(page);
      await builtFine(page);
    }
    await page.locator('#lamp').check();
    await page.locator('#viewToggle').click();
    if (await page.locator('#showLamp').isVisible()) await page.locator('#showLamp').uncheck();
    await page.locator('#viewToggle').click();
    await page.waitForTimeout(800);
    await stageShot(page, 320, 320);
    await aimCamera(page, card.angle, 320, 320);
    await hideUi(page);
    await capture(page, context, { w: 320, h: 320, maxBytes: 0 }, `christmas-${card.id}-card.jpg`, { bg: BACKGROUND, glowFloor: 0.0008 });
    process.stdout.write('\n');
  } finally {
    await page.close();
    await context.close();
  }
}

/** The file name prefixes the scaled copies of the named shapes (or `christmas`) start with; none named means all. */
function scaledPrefixes(wanted: string[]): string[] {
  return wanted.map((name) => (name === 'christmas' ? 'christmas-' : `${SHAPES.find((x) => x.id === name)!.slug}-`));
}

/**
 * Write the SCALED copies of every checked-in original (of the shapes asked for, or all), by
 * drawing it smaller on a canvas with the browser's high quality filter: no JPEG decoder in Node.
 */
async function scaledCopies(browser: Browser, only: string[]): Promise<void> {
  const page = await browser.newPage();
  try {
    for (const file of readdirSync(outDir).sort()) {
      for (const rule of SCALED) {
        if (!file.endsWith(rule.from)) continue;
        if (only.length && !only.some((prefix) => file.startsWith(prefix))) continue;
        const source = readFileSync(resolve(outDir, file)).toString('base64');
        const data = await page.evaluate(
          async ({ source, w }) => {
            const img = new Image();
            img.src = `data:image/jpeg;base64,${source}`;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = Math.round((img.naturalHeight * w) / img.naturalWidth);
            const ctx = canvas.getContext('2d')!;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
          },
          { source, w: rule.w },
        );
        const name = file.slice(0, -rule.from.length) + rule.to;
        writeFileSync(resolve(outDir, name), Buffer.from(data, 'base64'));
        process.stdout.write(`${name} ${Buffer.from(data, 'base64').byteLength} B\n`);
      }
    }
  } finally {
    await page.close();
  }
}

async function main(): Promise<void> {
  if (!existsSync(resolve(root, 'dist/index.html')))
    throw new Error('no build found in dist/: run npm run build first');
  const wanted = process.argv.slice(2);
  // unknown names fail before anything is written
  const unknown = wanted.filter((name) => name !== 'christmas' && !SHAPES.some((x) => x.id === name));
  if (unknown.length) throw new Error(`no shape matches ${unknown.join(', ')}`);
  // RENDER_KINDS=scaled only rewrites the smaller copies: no 3D page is opened for them
  const renders = ['share', 'gallery', 'gallery-small', 'card', 'print', 'ui'].some(kindWanted);
  const shapes = !renders ? [] : wanted.length ? SHAPES.filter((s) => wanted.includes(s.id)) : SHAPES;
  // `christmas` renders the Christmas row's cards
  const christmas = (!wanted.length || wanted.includes('christmas')) && kindWanted('card');
  if (!shapes.length && !christmas && renders) throw new Error(`no shape matches ${wanted.join(', ')}`);

  mkdirSync(outDir, { recursive: true });

  // the same preview server the suite config starts: the built app, as deployed.
  // Spawn vite itself, not `npm run preview`: a killed npm leaves vite running.
  const server = spawn(
    resolve(root, 'node_modules/.bin/vite'),
    ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: root, stdio: 'ignore' },
  );
  try {
    const up = Date.now() + 30_000;
    for (;;) {
      try {
        const r = await fetch(appUrl);
        if (r.ok) break;
      } catch {
        /* not up yet */
      }
      if (Date.now() > up) throw new Error('vite preview did not come up on port ' + port);
      await new Promise((r) => setTimeout(r, 250));
    }

    // the same launch flags as test/e2e/playwright.config.ts: WebGL through SwiftShader
    const browser = await chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
      for (const shape of shapes) {
        // a fresh context per shape: the sample pictures are saved into the context's
        // storage, and a stored library hides the sample button (.pic-demo only
        // exists while the library is empty), so every shape starts clean
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const page = await context.newPage();
        // the built page asks for the statistics and the feedback server: stay hermetic
        await page.route(/api\.lithobox\.app/, (route) => route.abort());
        await page.route(/feedback\.lithobox\.app/, (route) => route.abort());
        try {
          const shapeId = shape.shape ?? shape.id;
          const hash = shape.values ? `#${new URLSearchParams({ s: shapeId, p: Buffer.from(JSON.stringify(shape.values)).toString('base64') })}` : '';
          process.stdout.write(`- ${shape.id}: `);
          await page.goto(appUrl + hash);
          await built(page);
          // the shape cards replaced the dropdown: pick the shape's card, unless it
          // is checked already (the first shape, box, is), because a pick of the
          // checked card builds nothing
          const pick = page.locator(`#shapes .shape[data-shape="${shapeId}"]`);
          if ((await pick.getAttribute('aria-checked')) !== 'true') {
            await armBuild(page);
            await pick.click();
            await built(page);
          }
          // load the sample pictures, wait for the fine build they trigger. The sample
          // art carries the slot's name as a label by design (image.ts samplePhoto),
          // but the images must show no text: drop just the fillText calls, and the
          // same sky, sun and hills load without the word. Nothing else is affected,
          // and every shape gets a fresh context.
          await noSampleLabels(page);
          await page.locator('#tab-pictures').click();
          await armBuild(page);
          await page.locator('.pic-demo').click();
          await built(page);
          await builtFine(page);
          // the lamp light on: the glow is the point of every image. The lamp socket
          // preview stays off: the images show the finished lit object, not the blue
          // build helper around it.
          await page.locator('#lamp').check();
          // the lamp socket toggle lives in the View menu: open it, untick, close it
          await page.locator('#viewToggle').click();
          // a single-part hanging ornament hides the toggle: there is no socket to show
          if (await page.locator('#showLamp').isVisible()) await page.locator('#showLamp').uncheck();
          await page.locator('#viewToggle').click();
          await page.waitForTimeout(800);

          for (const shot of SHOTS.filter((s) => kindWanted(s.kind))) {
            await stageShot(page, shot.w, shot.h);
            await aimCamera(page, shot.kind === 'card' ? (shape.card ?? shape) : shape, shot.w, shot.h);
            const hidden = await hideUi(page);
            // the pinned canvas fills exactly (0, 0, w, h) and covers everything else,
            // so a clipped capture is the shot of the canvas, taken over CDP
            // (Page.captureScreenshot): the app renders continuously, and Playwright's
            // own screenshot waits for a stable frame that SwiftShader is too slow to
            // present at this size within the timeout.
            await capture(page, context, shot, `${shape.slug}-${shot.kind}.jpg`, {
              bg: BACKGROUND,
              glowFloor: shape.minGlow ?? 0.0008,
            });
            // the frame button and the drag surface come back for the next shot
            await hidden.evaluate((el) => (el as HTMLElement).remove());
          }

          // the print view shot (guides): every part on its own plate in the position
          // it prints in, as the 3MF places it, lamp off, against the app's light stage
          // grey. The preview is pinned at the shot's size first, so the print view
          // builds and frames for it; the toggles are set through DOM events (like the
          // frame click: the pinned preview covers the real controls).
          if (shape.print && kindWanted('print')) {
            const shot = { w: 1600, h: 1200, maxBytes: 0 };
            await stageShot(page, shot.w, shot.h);
            await page.addStyleTag({ content: `#viewport { background: rgb(${STAGE_BACKGROUND.join(' ')}) !important; }` });
            await armBuild(page);
            await page.evaluate(() => {
              for (const id of ['lamp', 'printView']) {
                const box = document.getElementById(id) as HTMLInputElement;
                box.checked = id !== 'lamp';
                box.dispatchEvent(new Event('change', { bubbles: true }));
              }
            });
            await printBuilt(page);
            await aimCamera(page, shape.print, shot.w, shot.h);
            const hidden = await hideUi(page);
            await capture(page, context, shot, `${shape.slug}-print.jpg`, { bg: STAGE_BACKGROUND, glowFloor: 0 });
            await hidden.evaluate((el) => (el as HTMLElement).remove());
          }
        } finally {
          await page.close();
          await context.close();
        }
        // after the lamp page is closed: its continuously drawn canvas slows a second page down
        if (shape.ui && kindWanted('ui')) await uiShots(shape);
        process.stdout.write('\n');
      }
      if (christmas) for (const card of CHRISTMAS_CARDS) await christmasCard(browser, card);
      // after the originals: the smaller copies come from what is on disk now
      if (kindWanted('scaled')) await scaledCopies(browser, scaledPrefixes(wanted));
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
