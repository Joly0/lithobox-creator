// Functional smoke coverage for Firefox and WebKit. These checks deliberately avoid
// cross-engine screenshot comparisons: rendering pixels can differ without a feature
// being broken, while restored controls, photo edits and downloaded files must not.
import { firefox, webkit, type BrowserContext, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './fixtures';
import {
  armBuild,
  blockExternals,
  built,
  download,
  loadSamples,
  modelExtent,
  open,
  setNumber,
  zipEntries,
  zipText,
} from './helpers';

/** Read the photo originals and placements in one committed IndexedDB transaction. */
async function savedPhotos(page: Page): Promise<{ count: number; zooms: number[] }> {
  return page.evaluate(
    () =>
      new Promise<{ count: number; zooms: number[] }>((resolve, reject) => {
        const request = indexedDB.open('lithobox');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          try {
            const tx = db.transaction(['photos', 'kv'], 'readonly');
            const photos = tx.objectStore('photos').count();
            const pictures = tx.objectStore('kv').get('pictures');
            tx.onabort = () => {
              const error = tx.error;
              db.close();
              reject(error);
            };
            tx.oncomplete = () => {
              const state = pictures.result as { slots?: Record<string, { edit?: { zoom?: number } }> } | undefined;
              const result = {
                count: photos.result,
                zooms: Object.values(state?.slots ?? {})
                  .map((slot) => slot.edit?.zoom)
                  .filter((zoom): zoom is number => zoom !== undefined),
              };
              db.close();
              resolve(result);
            };
          } catch (error) {
            db.close();
            reject(error);
          }
        };
      }),
  );
}

test('settings come back from saved state at a clean address', async ({ page }) => {
  await blockExternals(page);
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 200);

  // Do not reload the edited address: its hash also carries the setting and would
  // make this check pass even when localStorage never saved it.
  await page.goto('about:blank');
  await open(page, '/');
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue('200');
});

test('a photo crop can be edited and reopened', async ({ page }) => {
  await blockExternals(page);
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  const row = page.locator('.pic-row').first();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const zoom = row.getByRole('slider', { name: /Zoom/ });
  await expect(zoom).toBeVisible();
  await armBuild(page);
  await zoom.fill('1.75');
  await built(page);
  await row.getByRole('button', { name: 'Done', exact: true }).click();

  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(zoom).toHaveValue('1.75');
});

test('photos and crops come back after a reload', async ({ browserName, baseURL, viewport, launchOptions }) => {
  // Playwright's temporary WebKit contexts cannot store photo Blobs in IndexedDB.
  // A fresh persistent profile exercises normal browser storage on both engines.
  const profile = await mkdtemp(join(tmpdir(), 'lithobox-smoke-'));
  let context: BrowserContext | undefined;
  try {
    const engine = browserName === 'firefox' ? firefox : webkit;
    context = await engine.launchPersistentContext(profile, { ...launchOptions, baseURL, viewport });
    const page = context.pages()[0] ?? (await context.newPage());
    await blockExternals(page);
    await open(page, '/');
    await built(page);
    await loadSamples(page);

    const row = page.locator('.pic-row').first();
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const zoom = row.getByRole('slider', { name: /Zoom/ });
    await armBuild(page);
    await zoom.fill('1.75');
    await built(page);

    // The crop autosave is debounced. Wait for the actual transaction, especially
    // on WebKit, instead of reloading after an arbitrary delay.
    await expect
      .poll(() => savedPhotos(page), { timeout: 30_000 })
      .toEqual({
        count: 5,
        zooms: expect.arrayContaining([1.75]),
      });

    await page.reload();
    await built(page);
    await page.locator('#tab-pictures').click();
    await expect(page.locator('.pic-cell')).toHaveCount(5);
    await expect(page.locator('.pic-row.empty')).toHaveCount(0);
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(zoom).toHaveValue('1.75');
  } finally {
    try {
      await context?.close();
    } finally {
      await rm(profile, { recursive: true });
    }
  }
});

test('the no-WebGL fallback keeps settings and downloads available', async ({ page }) => {
  await blockExternals(page);
  await open(page, '/?no3d');
  await built(page);

  await expect(page.locator('.no-webgl strong')).toHaveText('No 3D preview in this browser');
  await expect(page.locator('.no-webgl p')).toContainText('WebGL');
  await expect(page.locator('body')).toHaveClass(/no-3d/);
  await expect(page.locator('#viewport canvas')).toHaveCount(0);
  await expect(page.locator('#p-panelWidth')).toHaveValue('156');
  await expect(page.locator('#export3mf')).toBeVisible();

  await setNumber(page, 'panelWidth', 200);
  await expect(page.locator('#p-panelWidth')).toHaveValue('200');
  await expect(page.locator('#export3mf')).toBeEnabled();
});

test('a 3MF download contains the built model', async ({ page }) => {
  await blockExternals(page);
  await open(page, '/?no3d#s=box');
  await built(page);

  const file = await download(page, '#export3mf', 'lithobox-box.3mf');
  expect(file.length).toBeGreaterThan(1_000);
  const names = zipEntries(file);
  expect(names).toContain('3D/3dmodel.model');
  expect(names).toContain('Metadata/model_settings.config');

  // Triangulation varies between Manifold versions. Measure the body and lid in mm.
  const heights: number[] = [];
  for (const name of names.filter((entry) => entry.endsWith('.model'))) {
    const model = await zipText(file, name);
    if (!model) throw new Error(`Cannot read ${name}`);
    for (const [mesh] of model.matchAll(/<mesh>.*?<\/mesh>/gs)) {
      expect(mesh).toContain('<triangle ');
      expect(modelExtent(mesh)).toBeCloseTo(177, 2);
      const z = Array.from(mesh.matchAll(/<vertex [^>]*z="([^"]+)"/g), (m) => Number(m[1]));
      heights.push(Math.max(...z) - Math.min(...z));
    }
  }
  expect(heights.sort((a, b) => a - b)).toEqual([10, 160.5]);
});
