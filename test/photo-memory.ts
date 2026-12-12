// npm run build && node test/photo-memory.ts
// Chromium only. Measure retained resources after GC, not process RSS or transient
// decoder/worker allocations. No WebGL, uploads, remote requests or fixture files.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';
import type { Luminance } from '../src/litho/mesh';

const host = '127.0.0.1', port = 4318;
const origin = `http://${host}:${port}`;
const server = await preview({ configFile: false, preview: { host, port, strictPort: true } });
try {
  const browser = await chromium.launch();
  try {
    await measure(await browser.newPage({ serviceWorkers: 'block' }));
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

async function measure(page: Page) {
  const failures: string[] = [];
  page.on('pageerror', e => failures.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(() => {
    // Record what actually goes to print detail. Let the real worker calculate slot
    // geometry but skip meshing the photos so large meshes don't dominate the run.
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        const job = args[0];
        if (job?.pictures) {
          const grids: Luminance[] = Object.values(job.pictures);
          if (job.resolution || !grids.length) {
            const hash = grids.map(g => {
              let h = 0;
              for (const array of [g.data, g.rgb]) {
                if (array) for (const n of new Uint32Array(array.buffer)) h = Math.imul(h ^ n, 16777619);
              }
              return h;
            }).join(',');
            if ('revision' in job) {
              document.body.dataset.sample = job.shape + '/' + grids.length;
              document.body.dataset.detail = hash;
              document.body.dataset.bytes = String(grids.reduce((sum, g) => sum + g.data.byteLength + (g.rgb?.byteLength ?? 0), 0));
            } else document.body.dataset.print = hash;
          }
          args[0] = { ...job, pictures: {} };
        }
        return Reflect.apply(target, worker, args);
      },
    });
  });
  const session = await page.context().newCDPSession(page);
  // Never keep handles to the objects under test between checkpoints.
  async function inspect<T, R>(type: string, count: (this: T[]) => R): Promise<R> {
    const objectGroup = 'photos';
    try {
      const proto = await session.send('Runtime.evaluate', { expression: type + '.prototype', objectGroup });
      const { objects } = await session.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId!, objectGroup });
      const response = await session.send('Runtime.callFunctionOn', {
        objectId: objects.objectId, functionDeclaration: count.toString(), returnByValue: true,
      });
      assert(!response.exceptionDetails);
      return response.result.value;
    } finally {
      await session.send('Runtime.releaseObjectGroup', { objectGroup });
    }
  }

  async function checkpoint(label: string, shape: string, placed: number, library: number) {
    await page.waitForFunction(expected => document.body.dataset.sample === expected &&
      !document.body.classList.contains('busy'), shape + '/' + placed);
    assert.equal(await page.locator('.pic-cell').count(), library);
    assert.equal(await page.locator('.pic-row:not(.empty)').count(), placed);
    await session.send('HeapProfiler.collectGarbage');
    const pixels = await inspect('ImageBitmap', function(this: ImageBitmap[]) {
      return this.reduce((sum, b) => sum + b.width * b.height, 0);
    });
    const grids = await inspect('Map', function(this: Map<string, {lum: Luminance}>[]) {
      const entries = this.flatMap(m => [...m].filter(([key, v]) =>
        typeof key === 'string' && key.includes('@') && v?.lum?.data instanceof Float32Array));
      return entries.map(([key, { lum }]) => ({ key, bytes: lum.data.byteLength + (lum.rgb?.byteLength ?? 0) }));
    });
    const bytes = grids.reduce((sum, g) => sum + g.bytes, 0);
    assert.deepEqual(failures, []);
    assert(pixels <= Math.min(24_000_000, placed * 12_000_000));
    assert(bytes <= 32 * 1024 * 1024);
    const working = Number(await page.locator('body').getAttribute('data-bytes'));
    console.log({ label, pixels, grids: grids.length, bytes, working });
    if (working <= 32 * 1024 * 1024) assert.equal(grids.length, placed * 2); // coarse and normal only
    assert.equal(await page.locator('#statusError').textContent(), '');
    return { pixels, bytes, working, detail: await page.locator('body').getAttribute('data-detail') };
  }
  const click = (selector: string) => page.evaluate(s => {
    delete document.body.dataset.sample;
    document.querySelector<HTMLElement>(s)!.click();
  }, selector);
  async function batch(start: number, end: number, width = 4000, height = 3000) {
    return page.evaluate(async ([start, end, width, height]) => {
      const c = new OffscreenCanvas(width, height);
      const ctx = c.getContext('2d')!;
      const dt = new DataTransfer();
      const originals: string[] = [];
      for (let i = start; i < end; i++) {
        ctx.fillStyle = 'hsl(' + i * 47 + ' 75% 50%)';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = 'white';
        ctx.fillRect(1000 + i * 17, 200, 80, 1200);
        const blob = await c.convertToBlob({ type: 'image/jpeg' });
        originals.push(btoa(Array.from(new Uint8Array(await blob.arrayBuffer()), b => String.fromCharCode(b)).join('')));
        dt.items.add(new File([blob], 'photo-' + i + '.jpg', { type: blob.type }));
      }
      delete document.body.dataset.sample;
      const input = document.querySelector<HTMLInputElement>('.pic-library input')!;
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
      return originals;
    }, [start, end, width, height]);
  }
  async function holdDecode() {
    await page.evaluate(() => {
      const decode = window.createImageBitmap;
      window.createImageBitmap = new Proxy(decode, {
        async apply(target, receiver, args) {
          window.createImageBitmap = decode;
          document.body.dataset.held = 'yes';
          await new Promise(resolve => window.addEventListener('release', resolve, { once: true }));
          const bitmap = await Reflect.apply(target, receiver, args);
          setTimeout(() => { document.body.dataset.heldWidth = String(bitmap.width); });
          return bitmap;
        },
      });
    });
  }
  const release = () => page.evaluate(() => {
    delete document.body.dataset.held;
    window.dispatchEvent(new Event('release'));
  });
  await page.goto(origin + '/?no3d#s=box');
  await checkpoint('empty', 'box', 0, 0);
  const files = await batch(0, 5);
  const first = await checkpoint('box', 'box', 5, 5);
  assert(first.bytes > 0);
  await batch(5, 8);
  await checkpoint('three extra', 'box', 5, 8);
  await click('.pic-actions button:nth-child(2)');
  for (let i = 0; i < 3; i++) {
    await click('.pic-tools button:first-child');
    const edit = await checkpoint('rotate', 'box', 5, 8);
    assert.equal(edit.bytes, first.bytes);
    assert.notEqual(edit.detail, first.detail);
  }
  // Hold a cold lamp decode, turn the lamp off, then queue a colour edit.
  // The cancelled decode must not put a fine lamp grid back in the cache.
  await holdDecode();
  await click('#lamp');
  await page.waitForFunction(() => document.body.dataset.held);
  await click('#lamp');
  await release();
  await page.waitForFunction(() => document.body.dataset.heldWidth !== undefined);
  assert.equal(await page.locator('body').getAttribute('data-held-width'), '0');

  // Hold sampling, then the actual post, to observe both sides of the handoff.
  await holdDecode();
  await click('#p-lithoColour');
  await page.waitForFunction(() => document.body.dataset.held);
  await page.waitForFunction(() => document.body.classList.contains('busy'));
  await page.evaluate(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        Worker.prototype.postMessage = post;
        document.body.dataset.posting = 'yes';
        window.addEventListener('post', () => Reflect.apply(target, worker, args), { once: true });
      },
    });
  });
  await release();
  await page.waitForFunction(() => document.body.dataset.posting);
  assert(await page.locator('body').evaluate(body => body.classList.contains('busy')));
  await page.evaluate(() => window.dispatchEvent(new Event('post')));
  const colour = await checkpoint('colour', 'box', 5, 8);
  assert.equal(colour.bytes, first.bytes * 4);
  // More than 32 MiB at print detail. An export must resample missing sides
  // from the originals and finish the old snapshot even during a new edit.
  const quality = (value: string) => page.evaluate(v => {
    delete document.body.dataset.sample;
    const select = document.querySelector<HTMLSelectElement>('#p-lithoQuality')!;
    select.value = v;
    select.dispatchEvent(new Event('change'));
  }, value);
  await quality('fine');
  const fine = await checkpoint('fine colour', 'box', 5, 8);
  assert(fine.working > 32 * 1024 * 1024);
  await holdDecode();
  const printed = page.waitForEvent('download');
  await click('#export3mf');
  await page.waitForFunction(() => document.body.dataset.held);
  await click('#p-lithoColour');
  await quality('normal');
  await release();
  await printed;
  assert.equal(await page.locator('body').getAttribute('data-print'), fine.detail);
  const edited = await checkpoint('greyscale', 'box', 5, 8);
  for (let i = 0; i < 2; i++) {
    await click('#shapes [data-shape=panel]');
    const panel = await checkpoint('panel', 'panel', 1, 8);
    assert(panel.bytes < first.bytes);
    if (!i) {
      await page.reload();
      await checkpoint('panel restored', 'panel', 1, 8);
    }
    await click('#shapes [data-shape=box]');
    const back = await checkpoint('back', 'box', 5, 8);
    assert.equal(back.detail, edited.detail);
  }
  await click('.pic-del');
  await checkpoint('removed', 'box', 4, 7);
  await click('.pic-toast button');
  const undo = await checkpoint('undo', 'box', 5, 8);
  assert.equal(undo.detail, edited.detail);
  const download = page.waitForEvent('download');
  await click('#saveProject');
  const saved = await readFile(await (await download).path());
  for (const original of files) assert(saved.includes(Buffer.from(original, 'base64')));
  await click('.pic-del');
  await page.locator('.pic-toast').waitFor({ state: 'detached' });
  await checkpoint('undo expired', 'box', 4, 7);
  await click('.pic-clear-all');
  await checkpoint('clear', 'box', 0, 0);

  // A single photo bigger than the cache must still be usable. Stop its
  // next decode during an edit, remove it and ensure no late result survives.
  await batch(8, 9, 6000, 4100);
  const large = await checkpoint('24.6 MP', 'box', 1, 1);
  assert.equal(large.pixels, 0);
  assert(large.detail);
  await holdDecode();
  await click('#p-lithoColour');
  await page.waitForFunction(() => document.body.dataset.held);
  await click('.pic-del');
  await release();
  await checkpoint('removed during decode', 'box', 0, 0);
}
