import { createHash } from 'node:crypto';
import { writeProject } from '../../src/export/project';
import type { Locator } from '@playwright/test';
import { expect, test, type Page } from './fixtures';
import { blockExternals, built, light, loadSamples, open } from './helpers';

async function openPanel(page: Page) {
  await blockExternals(page);
  await page.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }));
  await open(page, light('/#s=panel'));
  await built(page);
}

// Read the originals and their placements in the same transaction, as restore does.
async function saved(page: Page) {
  return page.evaluate(() => new Promise<{
    photos: string[]; order: string[]; front?: string; zoom?: number; original?: number[];
  }>((resolve, reject) => {
    const request = indexedDB.open('lithobox');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['photos', 'kv']);
      const photos = tx.objectStore('photos').getAll();
      const pictures = tx.objectStore('kv').get('pictures');
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = async () => {
        const state = pictures.result;
        const front = state?.slots.front;
        const blob = photos.result[0]?.blob;
        resolve({
          photos: photos.result.map(p => p.id),
          order: state?.order,
          front: front?.photo,
          zoom: front?.edit.zoom,
          original: blob && [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))],
        });
      };
      db.close();
    };
  }));
}

// Projects can reuse both the ID and the name while embedding entirely different originals.
async function replaceProject(page: Page, color: string) {
  const png = await page.evaluate(color => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 2, 2);
    return canvas.toDataURL().split(',')[1];
  }, color);
  const bytes = Buffer.from(png, 'base64');
  const file = await writeProject({
    shape: 'panel', params: {},
    photos: [{ id: 'new', name: 'new.png', blob: new Blob([bytes], { type: 'image/png' }) }],
    slots: { front: { photo: 'new', edit: {} } },
  });
  await page.setInputFiles('#projectFile', {
    name: 'new.lithobox', mimeType: 'application/octet-stream', buffer: Buffer.from(await file.arrayBuffer()),
  });
  return [...createHash('sha256').update(bytes).digest()];
}

async function edit(page: Page) {
  await page.locator('.pic-actions').getByRole('button', { name: 'Edit' }).click();
  return page.locator('.pic-slider input').first();
}

/** Reload in the same turn as the slider input, before the debounced save can start. */
async function reloadWithZoom(page: Page, zoom: Locator, value: string) {
  await Promise.all([
    page.waitForEvent('load'),
    zoom.evaluate((input, value) => {
      (input as HTMLInputElement).value = value;
      input.dispatchEvent(new Event('input'));
      location.reload();
    }, value),
  ]);
  await built(page);
}

/** Lose the IndexedDB save started on page hide, as WebKit does. */
const dropHideSaves = (page: Page) => page.addInitScript(() => window.addEventListener('pagehide', () => {
  IDBTransaction.prototype.commit = function () { this.abort(); };
}));
const keptKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('pictures.leaving')));

test('a crop survives a reload in the same turn as the slider input', async ({ page }) => {
  await openPanel(page);
  await loadSamples(page);
  const zoom = await edit(page);
  await reloadWithZoom(page, zoom, '2');
  await page.locator('#tab-pictures').click();
  await expect(await edit(page)).toHaveValue('2');
});

test('a crop survives a reload that drops the IndexedDB save, as WebKit does', async ({ page }) => {
  await dropHideSaves(page);
  await openPanel(page);
  await loadSamples(page);
  const before = await saved(page);
  const zoom = await edit(page);
  await reloadWithZoom(page, zoom, '2');
  expect(await saved(page)).toEqual(before);
  await page.locator('#tab-pictures').click();
  await expect(await edit(page)).toHaveValue('2');

  // The next committed save is newer, so the kept crop must not come back after it.
  const [key, ...others] = await keptKeys(page);
  expect(others).toEqual([]);
  const old = await page.evaluate(key => localStorage.getItem(key)!, key);
  await zoom.fill('3');
  await expect.poll(() => saved(page)).toEqual({ ...before, zoom: 3 });
  await expect.poll(() => keptKeys(page)).toEqual([]);

  // Nor may it apply to another library.
  page.once('dialog', dialog => dialog.accept());
  const red = await replaceProject(page, 'red');
  await expect.poll(() => saved(page)).toMatchObject({ front: 'new', original: red });
  await page.evaluate(value => localStorage.setItem(value[0], value[1]), [key, old]);
  await page.reload();
  await built(page);
  await expect(page.locator('.pic-cell')).toHaveAttribute('title', 'new.png');
});

test('a tab on an older library cannot discard the crop kept for the current one', async ({ page, context }) => {
  await dropHideSaves(page);
  await openPanel(page);
  await loadSamples(page);
  await expect.poll(() => saved(page)).toMatchObject({ zoom: 1 });
  const older = await context.newPage();
  try {
    await dropHideSaves(older);
    await openPanel(older);
    await older.locator('#tab-pictures').click();
    const olderZoom = await edit(older);

    page.once('dialog', dialog => dialog.accept());
    const red = await replaceProject(page, 'red');
    await expect.poll(() => saved(page)).toMatchObject({ front: 'new', original: red });
    await page.locator('#tab-pictures').click();
    await reloadWithZoom(page, await edit(page), '2');
    await reloadWithZoom(older, olderZoom, '3');
    expect(await saved(page)).toMatchObject({ front: 'new', original: red, zoom: 1 });

    await page.reload();
    await built(page);
    await page.locator('#tab-pictures').click();
    const zoom = await edit(page);
    await expect(zoom).toHaveValue('2');

    // A completed save supersedes the entries of both libraries.
    expect(await keptKeys(page)).toHaveLength(2);
    await zoom.fill('4');
    await expect.poll(() => saved(page)).toMatchObject({ front: 'new', original: red, zoom: 4 });
    await expect.poll(() => keptKeys(page)).toEqual([]);
  } finally {
    await older.close();
  }
});

test('a quota error midway through project replacement rolls back and the next edit retries', async ({ page }) => {
  await openPanel(page);
  await loadSamples(page);
  const before = await saved(page);
  const alerts: string[] = [];
  page.on('dialog', async dialog => {
    if (dialog.type() === 'alert') alerts.push(dialog.message());
    await dialog.accept();
  });
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'kv' && args[1] === 'pictures') {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return put.apply(this, args);
    };
  });
  const original = await replaceProject(page, 'red');
  await expect.poll(() => alerts).toEqual([expect.stringContaining('could not save')]);
  expect(await saved(page)).toEqual(before);
  await expect(page.locator('.pic-cell')).toHaveAttribute('title', 'new.png');
  await page.locator('#tab-pictures').click();
  await (await edit(page)).fill('2');
  await expect.poll(() => saved(page)).toEqual({ photos: ['new'], order: ['new'], front: 'new', zoom: 2, original });
  expect(alerts).toHaveLength(1);
});

test('the last tab to save wins even when both projects use the same photo ID', async ({ page, context }) => {
  await openPanel(page);
  const red = await replaceProject(page, 'red');
  await expect.poll(() => saved(page)).toMatchObject({ front: 'new', original: red });
  await page.locator('#tab-pictures').click();
  const zoom = await edit(page);
  const other = await context.newPage();
  try {
    await openPanel(other);
    other.once('dialog', dialog => dialog.accept());
    const blue = await replaceProject(other, 'blue');
    await expect.poll(() => saved(page)).toMatchObject({ front: 'new', original: blue });
  } finally {
    await other.close();
  }
  await zoom.fill('2');
  await expect.poll(() => saved(page)).toMatchObject({ front: 'new', original: red, zoom: 2 });
});

test('a tab can still save its crop after a second tab removes the original', async ({ page, context }) => {
  await openPanel(page);
  await loadSamples(page);
  const before = await saved(page);
  const zoom = await edit(page);
  const other = await context.newPage();
  try {
    await openPanel(other);
    await other.locator('#tab-pictures').click();
    other.once('dialog', dialog => dialog.accept());
    await other.locator('.pic-clear-all').click();
    await expect.poll(() => saved(page)).toMatchObject({ photos: [], order: [] });
    await zoom.fill('2');
    await expect.poll(() => saved(other)).toEqual({ ...before, zoom: 2 });
  } finally {
    await other.close();
  }
});

test('a legacy writer clearing the library invalidates cached originals for the next save only', async ({ page }) => {
  await openPanel(page);
  await loadSamples(page);
  const before = await saved(page);
  const zoom = await edit(page);
  // An earlier version writes exactly these fields and knows nothing about generations.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('lithobox', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['photos', 'kv'], 'readwrite');
      tx.objectStore('photos').clear();
      tx.objectStore('kv').put({ order: [], slots: {}, parked: {} }, 'pictures');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  }));
  await zoom.fill('2');
  await expect.poll(() => saved(page)).toEqual({ ...before, zoom: 2 });

  // With the library back in sync, the next crop must only write metadata.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'photos') throw Error('Unexpected original rewrite');
      return put.apply(this, args);
    };
  });
  await zoom.fill('3');
  await expect.poll(() => saved(page)).toEqual({ ...before, zoom: 3 });
});
