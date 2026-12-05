// Core feature: exports. Each format downloads a non-empty file, and a changed setting
// (the picture panel width) is measurable inside the downloaded geometry.
import { expect, test } from './fixtures';
import { blockExternals, built, download, loadSamples, modelExtent, open, setNumber, stlExtent, zipEntries, zipText } from './helpers';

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

test('a print that does not fit the bed warns instead of claiming it fits', async ({ page }) => {
  // a 300 x 300 flat picture in its frame is 316 mm wide, larger than the default 256 mm bed
  await open(page, '/#s=panel&p=eyJsaWdodGluZyI6ImZyYW1lIiwicGFuZWxXaWR0aCI6MzAwLCJwYW5lbEhlaWdodCI6MzAwfQ==');
  await built(page);

  await expect(page.locator('#factBed')).toContainText('larger than your 256 mm print bed');
  await expect(page.locator('#factBed')).not.toContainText('Fits');
  // the size is the assembled frame, so its height includes the 300 mm picture
  const size = (await page.locator('#factSize').textContent()) ?? '';
  expect(Number(/([\d.]+) mm$/.exec(size.trim())?.[1])).toBeGreaterThan(300);
  await expect(page.locator('#exportWarn')).toHaveText('1');
  await expect(page.locator('#exportSplit')).toHaveAccessibleName(/1 warning/);

  await page.locator('#tab-print').click();
  await expect(page.locator('#printBed')).toContainText('larger than your 256 mm print bed');
});

test('the default box still says it fits a 256 mm bed', async ({ page }) => {
  await open(page, '/');
  await built(page);

  await expect(page.locator('#factBed')).toHaveText('Fits a 256 mm bed');
  await expect(page.locator('#exportWarn')).toBeHidden();
});

test('support fins are a note in the formats menu, not a warning on the download button', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  await expect(page.locator('#exportWarn')).toBeHidden();
  await expect(page.locator('#info li', { hasText: 'Support fins' })).toHaveCount(1);
  await expect(page.locator('#info li.warn')).toHaveCount(0);
});
