// Core feature: exports. Each format downloads a non-empty file, and a changed setting
// (the picture panel width) is measurable inside the downloaded geometry.
import { expect, test } from './fixtures';
import { blockExternals, built, download, modelExtent, open, setNumber, stlExtent, zipEntries, zipText } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('the Bambu 3MF button downloads a non-empty slicer file', async ({ page }) => {
  await open(page, '/');
  await built(page);

  const file = await download(page, '#export3mf', 'lithobox-box.3mf');
  expect(file.length).toBeGreaterThan(1_000);

  const names = zipEntries(file);
  expect(names).toContain('3D/3dmodel.model');
  expect(names).toContain('Metadata/model_settings.config');
  const meshName = names.find((n) => /^3D\/Objects\/object_\d+\.model$/.test(n));
  expect(meshName).toBeTruthy();
  const mesh = await zipText(file, meshName!);
  expect(mesh).toContain('<vertex');
});

test('the plain 3MF button downloads a file that reflects the size setting', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 100);

  await page.locator('#exportSplit').click();
  const small = await download(page, '#exportPlain', 'lithobox-box-plain.3mf');
  expect(small.length).toBeGreaterThan(1_000);
  const smallXml = await zipText(small, '3D/3dmodel.model');
  expect(smallXml).toBeTruthy();
  expect(smallXml).toContain('<vertex');
  const smallExtent = modelExtent(smallXml!);

  await setNumber(page, 'panelWidth', 200);
  await page.locator('#exportSplit').click();
  const big = await download(page, '#exportPlain', 'lithobox-box-plain.3mf');
  const bigExtent = modelExtent((await zipText(big, '3D/3dmodel.model'))!);

  // 100 mm more picture width has to show up as about 100 mm more part width
  expect(smallExtent).toBeGreaterThan(40);
  expect(bigExtent - smallExtent).toBeGreaterThan(60);
});

test('the STL button downloads a zip of non-empty STLs that reflect the size setting', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 100);

  await page.locator('#exportSplit').click();
  const small = await download(page, '#exportStl', 'lithobox-box-stl.zip');
  expect(small.length).toBeGreaterThan(1_000);
  expect(zipEntries(small).filter((n) => n.endsWith('.stl')).length).toBeGreaterThan(0);
  const smallExtent = await stlExtent(small);

  await setNumber(page, 'panelWidth', 200);
  await page.locator('#exportSplit').click();
  const big = await download(page, '#exportStl', 'lithobox-box-stl.zip');
  const bigExtent = await stlExtent(big);

  expect(smallExtent).toBeGreaterThan(40);
  expect(bigExtent - smallExtent).toBeGreaterThan(60);
});

test('the split download is busy once, then names the file in a toast', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await expect(page.locator('#downloadStatus')).toHaveAttribute('role', 'status');

  // click in the page and read the state in the same task: the handler disables all
  // four buttons before its first await, which is too short for a polling assertion
  const busy = await page.evaluate(() => {
    const ids = ['export3mf', 'exportSplit', 'exportPlain', 'exportStl'];
    document.getElementById('export3mf')!.click();
    return ids.map((id) => (document.getElementById(id) as HTMLButtonElement).disabled);
  });
  expect(busy).toEqual([true, true, true, true]);

  await expect(page.locator('#downloadToast')).toBeVisible();
  await expect(page.locator('#downloadToast')).toContainText('lithobox-box.3mf');
  await expect(page.locator('#downloadStatus')).toContainText('lithobox-box.3mf');
});
