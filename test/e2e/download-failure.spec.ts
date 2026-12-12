// Downloads and project saves that fail while the file is packed or handed to the browser:
// the app says what to do, keeps the design and the buttons usable, never reports a
// download that did not happen, and the next try works.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { blockExternals, built, download, loadSamples, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

/** Make the next file packing (zip compression) or the next hand-over to the browser fail once. */
async function failOnce(page: Page, step: 'pack' | 'hand-over'): Promise<void> {
  await page.evaluate((step) => {
    if (step === 'pack') {
      const Original = CompressionStream;
      window.CompressionStream = function () {
        window.CompressionStream = Original;
        throw new RangeError('test pack failure');
      } as unknown as typeof CompressionStream;
    } else {
      const original = URL.createObjectURL;
      URL.createObjectURL = () => {
        URL.createObjectURL = original;
        throw new Error('test hand-over failure');
      };
    }
  }, step);
}

/** Count downloads the app reports, so a failure that still says "downloaded" is caught. */
async function watchDownloads(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.body.dataset.downloads = '0';
    document.addEventListener('lithobox:downloaded', () => {
      document.body.dataset.downloads = String(Number(document.body.dataset.downloads) + 1);
    });
  });
}

/**
 * Click Save project and return the alert it shows. The alert is accepted from the dialog
 * handler while the click is still in progress: awaiting the click first would wait on a
 * page that the open alert blocks.
 */
async function saveProjectAlert(page: Page): Promise<{ type: string; message: string }> {
  const shown = new Promise<{ type: string; message: string }>((resolve) => {
    page.once('dialog', async (dialog) => {
      const seen = { type: dialog.type(), message: dialog.message() };
      await dialog.accept();
      resolve(seen);
    });
  });
  await page.locator('#saveProject').click();
  return shown;
}

const DOWNLOAD_GUIDANCE = /could not be created.*design is unchanged.*try again/i;

for (const { label, selector, name } of [
  { label: 'slicer 3MF', selector: '#export3mf', name: 'lithobox-panel.3mf' },
  { label: 'plain 3MF', selector: '#exportPlain', name: 'lithobox-panel-plain.3mf' },
  { label: 'STL zip', selector: '#exportStl', name: 'lithobox-panel-stl.zip' },
]) {
  test(`a ${label} that cannot be packed says what to do, and the retry downloads`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await open(page, '/#s=panel');
    await built(page);
    await watchDownloads(page);
    const hash = await page.evaluate(() => location.hash);

    await failOnce(page, 'pack');
    if (selector !== '#export3mf') {
      await page.locator('#exportSplit').click();
      await expect(page.locator('#exportMenu')).toBeVisible();
    }
    await page.locator(selector).click();
    await expect(page.locator('#statusError')).toHaveText(DOWNLOAD_GUIDANCE);
    await expect(page.locator('#statusError')).toHaveAttribute('role', 'alert');
    for (const id of ['#export3mf', '#exportSplit', '#exportPlain', '#exportStl']) await expect(page.locator(id)).toBeEnabled();
    await expect(page.locator('#export3mf')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#downloadToast')).toBeHidden();
    await expect(page.locator('#downloadStatus')).toBeEmpty();
    expect(await page.evaluate(() => document.body.dataset.downloads)).toBe('0');
    // the design is still the same
    expect(await page.evaluate(() => location.hash)).toBe(hash);

    const file = await download(page, selector, name);
    expect(file.length).toBeGreaterThan(100);
    await expect(page.locator('#statusError')).toBeEmpty();
    expect(await page.evaluate(() => document.body.dataset.downloads)).toBe('1');
    expect(errors).toEqual([]);
  });
}

test('a failed download after a good one takes back the "downloaded" note and frees the file', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await open(page, '/#s=panel');
  await built(page);
  await download(page, '#export3mf', 'lithobox-panel.3mf');
  await expect(page.locator('#downloadToast')).toBeVisible();
  await expect(page.locator('#downloadStatus')).not.toBeEmpty();

  await page.locator('#exportSplit').click();
  await expect(page.locator('#exportMenu')).toBeVisible();
  await page.evaluate(() => {
    const w = window as unknown as { __created: string[]; __revoked: string[] };
    w.__created = [];
    w.__revoked = [];
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      const url = create(blob);
      w.__created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      w.__revoked.push(url);
      revoke(url);
    };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      HTMLAnchorElement.prototype.click = click;
      throw new Error('test click failure');
    };
    // a success whose spoken note is still pending when the next download fails
    document.dispatchEvent(new CustomEvent('lithobox:downloaded', { detail: { name: 'lithobox-panel.3mf' } }));
    document.getElementById('exportPlain')!.click();
  });
  await expect(page.locator('#statusError')).toHaveText(DOWNLOAD_GUIDANCE);
  await expect(page.locator('#downloadToast')).toBeHidden();
  // well past the delayed announcement
  await page.waitForTimeout(500);
  await expect(page.locator('#downloadStatus')).toBeEmpty();
  const urls = await page.evaluate(() => {
    const w = window as unknown as { __created: string[]; __revoked: string[] };
    return { created: w.__created, revoked: w.__revoked };
  });
  expect(urls.created).toHaveLength(1);
  expect(urls.revoked).toEqual(urls.created);
  await expect(page.locator('#exportPlain')).toBeEnabled();

  const file = await download(page, '#exportPlain', 'lithobox-panel-plain.3mf');
  expect(file.length).toBeGreaterThan(100);
  await expect(page.locator('#statusError')).toBeEmpty();
  expect(errors).toEqual([]);
});

test('a single part that cannot be handed to the browser says what to do, and the retry downloads', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await open(page, '/#s=panel');
  await built(page);
  await watchDownloads(page);
  await page.locator('#exportSplit').click();
  const part = page.locator('#parts .part').first();
  await expect(part).toBeVisible();

  await failOnce(page, 'hand-over');
  await part.click();
  await expect(page.locator('#statusError')).toHaveText(DOWNLOAD_GUIDANCE);
  await expect(page.locator('#export3mf')).toBeEnabled();
  await expect(page.locator('#downloadToast')).toBeHidden();
  expect(await page.evaluate(() => document.body.dataset.downloads)).toBe('0');

  const [dl] = await Promise.all([page.waitForEvent('download'), part.click()]);
  expect(dl.suggestedFilename()).toMatch(/^lithobox-panel-.+\.stl$/);
  await expect(page.locator('#statusError')).toBeEmpty();
  expect(await page.evaluate(() => document.body.dataset.downloads)).toBe('1');
  expect(errors).toEqual([]);
});

test('a part lost during a shape change can be replaced with a current STL', async ({ page }) => {
  await open(page, '/?no3d#s=box');
  await built(page);
  await watchDownloads(page);
  // Select the old body while the new panel is still waiting for its preview.
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('#shapes [data-shape=panel]')!.click();
    document.getElementById('exportSplit')!.click();
    document.querySelector<HTMLButtonElement>('#parts .part')!.click();
  });
  await expect(page.locator('#statusError')).toContainText('Choose a part from the updated list');
  await expect(page.locator('body')).toHaveAttribute('data-downloads', '0');
  await expect(page.locator('#exportSplit')).toBeEnabled();
  if (await page.locator('#exportMenu').isHidden()) await page.locator('#exportSplit').click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#parts .part').first().click()]);
  expect(file.suggestedFilename()).toMatch(/^lithobox-panel-.+\.stl$/);
  await expect(page.locator('#statusError')).toBeEmpty();
  await expect(page.locator('body')).toHaveAttribute('data-downloads', '1');
});

test('a picture joined to the hanging loop selects the combined STL', async ({ page }) => {
  const params = { outline: 'heart', loop: true, ornamentStand: 'none' };
  await open(page, '/?no3d#s=ornament&p=' + encodeURIComponent(btoa(JSON.stringify(params))));
  await built(page);
  await loadSamples(page);
  await page.locator('#exportSplit').click();
  await expect(page.locator('#parts .part')).toHaveCount(2);
  const file = await download(page, '#parts .part:last-child', 'lithobox-ornament-loop.stl');
  expect(file.length).toBeGreaterThan(1000);
  await expect(page.locator('#statusError')).toBeEmpty();
});

test('both ends of a broken compression stream are handled and a retry works', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await open(page, '/?no3d#s=panel');
  await built(page);
  await page.evaluate(() => {
    const original = window.CompressionStream;
    window.CompressionStream = function () {
      window.CompressionStream = original;
      return new TransformStream({ transform() { throw new Error('test stream failure'); } });
    } as unknown as typeof CompressionStream;
  });
  await page.locator('#export3mf').click();
  await expect(page.locator('#statusError')).toHaveText(DOWNLOAD_GUIDANCE);
  await download(page, '#export3mf', 'lithobox-panel.3mf');
  expect(errors).toEqual([]);
});

test('a late packing failure leaves a newer preview error intact', async ({ page }) => {
  await open(page, '/?no3d#s=panel');
  await built(page);
  await page.evaluate(() => {
    const original = window.CompressionStream;
    window.CompressionStream = function () {
      window.CompressionStream = original;
      return new TransformStream({ async transform() {
        document.body.dataset.packing = 'yes';
        await new Promise(resolve => window.addEventListener('finish-pack', resolve, { once: true }));
        throw new Error('old download');
      } });
    } as unknown as typeof CompressionStream;
  });
  await page.locator('#export3mf').click();
  await expect(page.locator('body')).toHaveAttribute('data-packing', 'yes');
  await page.evaluate(() => {
    Worker.prototype.postMessage = () => { throw new Error('new preview failure'); };
    document.querySelector<HTMLButtonElement>('#shapes [data-shape=box]')!.click();
  });
  const alert = page.locator('#statusError');
  await expect(alert).not.toBeEmpty();
  const previewError = await alert.textContent();
  await page.evaluate(() => window.dispatchEvent(new Event('finish-pack')));
  await expect(page.locator('#export3mf')).toBeEnabled();
  await expect(alert).toHaveText(previewError!);
});

test('print view reports its own failures and cannot clear a download error', async ({ page }) => {
  await open(page, '/#s=panel');
  await built(page);
  await loadSamples(page);
  const toggle = () => page.evaluate(() => document.getElementById('printView')!.click());
  await page.evaluate(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        if (args[0]?.shape && !('revision' in args[0])) {
          Worker.prototype.postMessage = post;
          throw new Error('test print failure');
        }
        return Reflect.apply(target, worker, args);
      },
    });
  });
  await toggle();
  const alert = page.locator('#statusError');
  await expect(alert).toContainText('Could not build the model');
  await toggle();
  await expect(alert).toBeEmpty();
  await failOnce(page, 'pack');
  await page.locator('#export3mf').click();
  await expect(alert).toHaveText(DOWNLOAD_GUIDANCE);
  await toggle();
  await expect(page.locator('#status')).toContainText('Print view');
  await expect(alert).toHaveText(DOWNLOAD_GUIDANCE);
});

test('a failed full-quality build says what to do, keeps the photos, and the retry downloads', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await open(page, '/#s=panel');
  await built(page);
  await loadSamples(page);
  await watchDownloads(page);
  await page.evaluate(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        if (args[0]?.shape && !('revision' in args[0])) {
          Worker.prototype.postMessage = post;
          worker.dispatchEvent(new ErrorEvent('error', { message: 'test crash' }));
          return;
        }
        return Reflect.apply(target, worker, args);
      },
    });
  });
  await page.locator('#export3mf').click();
  await expect(page.locator('#statusError')).toHaveText(/could not be prepared.*design is unchanged.*try again/i);
  await expect(page.locator('#export3mf')).toBeEnabled();
  await expect(page.locator('body')).toHaveClass(/has-pictures/);
  expect(await page.evaluate(() => document.body.dataset.downloads)).toBe('0');

  const file = await download(page, '#export3mf', 'lithobox-panel.3mf');
  expect(file.length).toBeGreaterThan(1000);
  await expect(page.locator('#statusError')).toBeEmpty();
  expect(errors).toEqual([]);
});

test('a project that cannot be written says what to do, and saving again works', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await open(page, '/#s=box');
  await built(page);
  await loadSamples(page);
  const hash = await page.evaluate(() => location.hash);
  const photos = await page.locator('.pic-cell').count();

  for (const step of ['pack', 'hand-over'] as const) {
    await failOnce(page, step);
    const shown = await saveProjectAlert(page);
    expect(shown.type).toBe('alert');
    expect(shown.message).toMatch(/project not saved.*design and photos are unchanged.*save again/i);
    await expect(page.locator('#saveProject')).toBeEnabled();
    expect(await page.evaluate(() => location.hash)).toBe(hash);
    await expect(page.locator('.pic-cell')).toHaveCount(photos);
  }

  const saved = await download(page, '#saveProject', 'lithobox-box.lithobox');
  expect(saved.length).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('saving a project takes back an earlier "downloaded" note, also when the save fails', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await open(page, '/#s=panel');
  await built(page);
  await download(page, '#export3mf', 'lithobox-panel.3mf');
  await expect(page.locator('#downloadToast')).toBeVisible();
  await expect(page.locator('#downloadStatus')).not.toBeEmpty();

  await failOnce(page, 'pack');
  // a success whose spoken note is still pending when the save starts
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('lithobox:downloaded', { detail: { name: 'lithobox-panel.3mf' } })));
  expect((await saveProjectAlert(page)).message).toMatch(/project not saved/i);
  await expect(page.locator('#downloadToast')).toBeHidden();
  // well past the delayed announcement
  await page.waitForTimeout(500);
  await expect(page.locator('#downloadStatus')).toBeEmpty();
  expect(errors).toEqual([]);
});

test('download and save failures explain themselves in the chosen language', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const expected: Record<string, { download: RegExp; project: RegExp }> = {
    de: { download: /nicht erstellt/i, project: /nicht gespeichert/i },
    fr: { download: /pas pu être créé/i, project: /non enregistré/i },
    es: { download: /no se ha podido crear/i, project: /no se ha guardado/i },
    it: { download: /non è stato possibile creare/i, project: /non salvato/i },
  };
  for (const [lang, text] of Object.entries(expected)) {
    await open(page, `/${lang}/#s=panel`);
    await built(page);
    await failOnce(page, 'pack');
    await page.locator('#export3mf').click();
    await expect(page.locator('#statusError')).toHaveText(text.download);
    await expect(page.locator('#export3mf')).toBeEnabled();

    await failOnce(page, 'pack');
    expect((await saveProjectAlert(page)).message).toMatch(text.project);
  }
  expect(errors).toEqual([]);
});
