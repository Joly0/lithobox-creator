// Core feature: a saved project file round-trips the settings and the placed pictures.
import { expect, test, freshPage, APP } from './fixtures';
import { readFileSync } from 'node:fs';
import { readZipBytes } from '../../src/export/unzip';
import { zip, type ZipEntry } from '../../src/export/zip';
import { blockExternals, built, download, light, loadSamples, open, setNumber, zipText } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('a saved project reopens with its settings and pictures', async ({ page, browser, context }) => {
  page.on('dialog', (d) => void d.accept());
  await open(page, '/');
  await built(page);
  await loadSamples(page);
  // loadSamples leaves the pictures tab open: back to the design tab for its inputs
  await page.locator('#tab-design').click();
  await setNumber(page, 'panelWidth', 123.5);

  const file = await download(page, '#saveProject', 'lithobox-box.lithobox');
  // the photos travel inside the file, so it cannot be tiny
  expect(file.length).toBeGreaterThan(10_000);
  await page.close();

  // open it in a browser with empty storage, like the person the file was sent to
  const second = await freshPage(browser, context);
  await blockExternals(second.page);
  second.page.on('dialog', (d) => void d.accept());
  await second.page.goto(`${APP}/`);
  await built(second.page);
  await second.page.setInputFiles('#projectFile', {
    name: 'lithobox-box.lithobox',
    mimeType: 'application/octet-stream',
    buffer: file,
  });
  await built(second.page);

  await expect(second.page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(second.page.locator('#p-panelWidth')).toHaveValue('123.5');
  await expect(second.page.locator('body')).toHaveClass(/has-pictures/);
  // the photos came back into the library and onto the sides
  await expect(second.page.locator('.pic-grid .pic-cell')).not.toHaveCount(0);
  const placed = await second.page.locator('.pic-row:not(.empty)').count();
  expect(placed).toBeGreaterThan(0);
  await second.close();
});

// Build a panel project with a controlled photo list for replacement and validation checks.
const en = JSON.parse(readFileSync(new URL('../../src/i18n/locales/en.json', import.meta.url), 'utf8')) as Record<string, string>;
const handMade = async (photos: unknown[], files: { name: string; data: Uint8Array }[]) =>
  Buffer.from(await (await zip([
    { name: 'project.json', data: new TextEncoder().encode(JSON.stringify({ format: 'lithobox', version: 1, shape: 'panel', params: {}, photos, slots: {} })) },
    ...files,
  ])).arrayBuffer());

test('cancelling replacement keeps edited settings and allows opening the same file again', async ({ page }) => {
  await open(page, '/?no3d');
  await built(page);
  await setNumber(page, 'panelWidth', 123.5);
  const file = { name: 'panel.lithobox', mimeType: 'application/octet-stream', buffer: await handMade([], []) };
  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    if (dialogs.length === 1) await dialog.dismiss();
    else await dialog.accept();
  });

  await page.setInputFiles('#projectFile', file);
  await expect.poll(() => dialogs).toEqual([en['project.replaceConfirm']]);
  await expect(page.locator('#projectFile')).toHaveValue('');
  await expect(page.locator('#shapes [data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#p-panelWidth')).toHaveValue('123.5');

  await page.setInputFiles('#projectFile', file);
  await expect(page.locator('#shapes [data-shape="panel"]')).toHaveAttribute('aria-checked', 'true');
  expect(dialogs).toEqual([en['project.replaceConfirm'], en['project.replaceConfirm']]);
});

test('a refused project leaves the current design and photos as they were', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', async (d) => {
    dialogs.push(d.message());
    await d.accept();
  });
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);
  await page.locator('#tab-design').click();
  await setNumber(page, 'panelWidth', 123.5);
  await built(page);
  const photos = await page.locator('.pic-grid .pic-cell').count();
  expect(photos).toBeGreaterThan(0);

  const tiny = [{ name: 'photos/1.jpg', data: new Uint8Array(10) }];
  const tooMany = Array.from({ length: 65 }, (_, i) => ({ id: `p${i}`, name: 'x.jpg', type: 'image/jpeg', file: 'photos/1.jpg' }));
  const twice = [{ id: 'a', name: 'x.jpg', type: 'image/jpeg', file: 'photos/1.jpg' }, { id: 'a', name: 'y.jpg' }];
  for (const [file, key] of [[await handMade(tooMany, tiny), 'project.errTooLarge'], [await handMade(twice, tiny), 'project.errInvalid']] as const) {
    dialogs.length = 0;
    await page.setInputFiles('#projectFile', { name: 'bad.lithobox', mimeType: 'application/octet-stream', buffer: file });
    await expect.poll(() => dialogs).toEqual([en[key]]);
  }
  // no replace question was asked, and nothing changed
  await expect(page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#p-panelWidth')).toHaveValue('123.5');
  await expect(page.locator('.pic-grid .pic-cell')).toHaveCount(photos);
});

test('a project with a missing photo still opens, with a warning', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', async (d) => {
    dialogs.push(d.message());
    await d.accept();
  });
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);
  const saved = await download(page, '#saveProject', 'lithobox-box.lithobox');
  // list one more photo whose file is not in the archive
  const blob = new Blob([new Uint8Array(saved)]);
  const m = JSON.parse((await zipText(saved, 'project.json'))!);
  m.photos.push({ id: 'gone', name: 'gone.jpg', type: 'image/jpeg', file: 'photos/99.jpg' });
  const entries: ZipEntry[] = [{ name: 'project.json', data: new TextEncoder().encode(JSON.stringify(m)) }];
  for (const p of m.photos.slice(0, -1) as { file: string }[])
    entries.push({ name: p.file, data: (await readZipBytes(blob, p.file))! });
  const file = Buffer.from(await (await zip(entries)).arrayBuffer());

  dialogs.length = 0;
  await page.setInputFiles('#projectFile', { name: 'missing.lithobox', mimeType: 'application/octet-stream', buffer: file });
  await expect.poll(() => dialogs).toEqual([en['project.replaceConfirm'], en['project.photosMissing'].replace('{n}', '1')]);
  await built(page);
  await expect(page.locator('.pic-grid .pic-cell')).toHaveCount(m.photos.length - 1);
});

test('saving identifies a photo too large to reopen without losing the design', async ({ page }) => {
  const alerts: string[] = [];
  page.on('dialog', async d => { alerts.push(d.message()); await d.accept(); });
  const downloads: string[] = [];
  page.on('download', d => downloads.push(d.suggestedFilename()));
  await open(page, light('/#s=panel'));
  await built(page);
  await page.locator('#tab-pictures').click();
  await page.evaluate(async () => {
    // Exercise the file-size check without allocating a 50 MiB fixture.
    const canvas = document.createElement('canvas');
    const image = await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!)));
    const files = new DataTransfer();
    const photo = new File([image], 'large.png', { type: image.type });
    Object.defineProperty(photo, 'size', { value: (50 << 20) + 1 });
    files.items.add(photo);
    const input = document.querySelector<HTMLInputElement>('.pic-library input')!;
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
  });
  await expect(page.locator('body')).toHaveClass(/has-pictures/);
  await page.locator('#saveProject').click();
  await expect.poll(() => alerts).toEqual([en['project.errSavePhoto'].replace('{name}', 'large.png').replace('{max}', '50')]);
  expect(downloads).toEqual([]);
  await expect(page.locator('.pic-row:not(.empty)')).toHaveCount(1);
  await expect(page.locator('#shapes [data-shape="panel"]')).toHaveAttribute('aria-checked', 'true');
});
