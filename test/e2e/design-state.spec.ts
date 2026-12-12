import { zip } from '../../src/export/zip';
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
    await page.evaluate(() => window.dispatchEvent(new Event('release')));
    await expect(page.locator('.pic-row:not(.empty)')).toHaveCount(1);

    const file = await download(page, '#saveProject', 'lithobox-panel.lithobox');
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

test('loading and clearing a rectangular profile immediately updates both bed checks', async ({ page }) => {
  await open(page, '/');
  await built(page);
  const enc = new TextEncoder();
  const file = await zip([
    { name: '3D/3dmodel.model', data: enc.encode('<model><metadata name="Application">OrcaSlicer-2.4.2</metadata></model>') },
    { name: 'Metadata/project_settings.config', data: enc.encode(JSON.stringify({ printable_area: ['0x0', '220x0', '220x100', '0x100'] })) },
  ]);
  await page.setInputFiles('#profileFile', { name: 'small.3mf', mimeType: 'application/zip', buffer: Buffer.from(await file.arrayBuffer()) });
  for (const id of ['factBed', 'printBed']) await expect(page.locator('#' + id)).toContainText('larger than your 220 × 100 mm');
  await expect(page.locator('#exportWarn')).not.toHaveAttribute('hidden');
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
