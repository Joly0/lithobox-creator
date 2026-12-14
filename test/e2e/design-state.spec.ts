import { slicerApplication, slicerProfile, slicerSettings } from './compatibility-fixtures';
import { expect, test } from './fixtures';
import { blockExternals, built, download, loadSamples, modelExtent, open, zipEntries, zipText } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

for (const first of ['geometry', 'photos']) {
  test(`a panel project only contains its front photo when ${first} loads first`, async ({ page }) => {
    await open(page, '/');
    await built(page);
    await loadSamples(page);
    const count = await page.locator('.pic-cell').count();
    expect(count).toBeGreaterThan(1);

    // Reopen the stored box on a one-sided shape. Hold back one startup task
    // until the other has visibly completed, independent of machine speed.
    await page.addInitScript((first) => {
      const gate = new Promise<void>((resolve) => window.addEventListener('release', () => resolve(), { once: true }));
      if (first === 'geometry') {
        const decode = window.createImageBitmap.bind(window);
        window.createImageBitmap = new Proxy(decode, {
          apply: async (target, receiver, args) => {
            await gate;
            return Reflect.apply(target, receiver, args);
          },
        });
      } else {
        const send = Worker.prototype.postMessage;
        Worker.prototype.postMessage = new Proxy(send, {
          apply: (target, receiver, args) => void gate.then(() => Reflect.apply(target, receiver, args)),
        });
      }
    }, first);
    await page.goto('about:blank');
    await open(page, '/#s=panel');
    if (first === 'geometry') await built(page);
    else await expect(page.locator('.pic-cell')).toHaveCount(count);
    // Click Save while either photo restoration or the first preview is still pending.
    await page.evaluate(() => {
      document.getElementById('saveProject')!.addEventListener('click', () => {
        setTimeout(() => window.dispatchEvent(new Event('release')), 0);
      }, { once: true });
    });
    const file = await download(page, '#saveProject', 'lithobox-panel.lithobox');
    await expect(page.locator('.pic-row:not(.empty)')).toHaveCount(1);
    const manifest = JSON.parse((await zipText(file, 'project.json'))!);
    expect(Object.keys(manifest.slots)).toEqual(['front']);
    expect(manifest.photos).toHaveLength(1);
    expect(zipEntries(file).filter((name) => name.startsWith('photos/'))).toHaveLength(1);

    await page.locator('#shapes [data-shape="box"]').click();
    await expect(page.locator('.pic-row:not(.empty)')).toHaveCount(count);
  });
}

test('a download during the debounce uses the new dimensions', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await page.evaluate(() => {
    document.getElementById('exportPlain')!.addEventListener('click', () => {
      const input = document.getElementById('p-panelWidth') as HTMLInputElement;
      input.value = '250';
      input.dispatchEvent(new Event('change'));
    }, { capture: true, once: true });
  });
  const file = await download(page, '#exportPlain', 'lithobox-box-plain.3mf');
  expect(modelExtent((await zipText(file, '3D/3dmodel.model'))!)).toBeGreaterThan(245);
});

test('a waiting download follows an edit made while the worker builds the first preview', async ({ page }) => {
  await open(page, '/?no3d');
  await built(page);
  await page.evaluate(() => {
    const input = document.getElementById('p-panelWidth') as HTMLInputElement;
    function resize(width: number) {
      input.value = String(width);
      input.dispatchEvent(new Event('change'));
    }
    document.getElementById('exportPlain')!.addEventListener('click', () => {
      resize(190);
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = new Proxy(post, {
        apply(target, worker, args) {
          const result = Reflect.apply(target, worker, args);
          if (args[0]?.params?.panelWidth === 190) {
            Worker.prototype.postMessage = post;
            // The first job is in flight. Its reply cannot run until after this edit.
            resize(250);
          }
          return result;
        },
      });
    }, { capture: true, once: true });
  });
  const file = await download(page, '#exportPlain', 'lithobox-box-plain.3mf');
  expect(modelExtent((await zipText(file, '3D/3dmodel.model'))!)).toBeGreaterThan(245);
});

test('a rectangular slicer profile survives reload and is preserved in export', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await page.setInputFiles('#profileFile', { name: 'fixture.3mf', mimeType: 'application/zip', buffer: await slicerProfile() });
  for (const id of ['factBed', 'printBed']) await expect(page.locator('#' + id)).toContainText('larger than your 220 × 100 mm');
  await expect(page.locator('#exportWarn')).not.toHaveAttribute('hidden');

  await page.reload();
  await built(page);
  for (const id of ['factBed', 'printBed']) await expect(page.locator('#' + id)).toContainText('larger than your 220 × 100 mm');
  for (const name of ['Fixture printer 0.4', '0.20 mm Standard', 'Fixture PLA White, Fixture PLA Black']) {
    await expect(page.locator('#profileInfo')).toContainText(name);
  }
  const exported = await download(page, '#export3mf', 'lithobox-box.3mf');
  expect(await zipText(exported, '3D/3dmodel.model')).toContain(`<metadata name="Application">${slicerApplication}</metadata>`);
  expect(await zipText(exported, 'Metadata/project_settings.config')).toBe(slicerSettings);

  await page.evaluate(() => document.getElementById('profileClear')!.click());
  for (const id of ['factBed', 'printBed']) await expect(page.locator('#' + id)).toHaveText('Fits a 256 mm bed');
  await expect(page.locator('#exportWarn')).toBeHidden();
});

test('a late transaction abort preserves both the library and its placements', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);
  const count = await page.locator('.pic-cell').count();
  const alerts: string[] = [];
  page.on('dialog', async (dialog) => {
    if (dialog.type() === 'alert') alerts.push(dialog.message());
    await dialog.accept();
  });
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args);
      if (this.name === 'kv' && args[1] === 'pictures') {
        req.addEventListener('success', () => this.transaction.abort());
      }
      return req;
    };
  });
  await page.locator('.pic-clear-all').click();
  await expect.poll(() => alerts[0]).toContain('could not save');
  await expect(page.locator('.pic-cell')).toHaveCount(0);
  await page.reload();
  await built(page);
  await expect(page.locator('.pic-cell')).toHaveCount(count);
  await expect(page.locator('.pic-row:not(.empty)')).toHaveCount(count);
});
