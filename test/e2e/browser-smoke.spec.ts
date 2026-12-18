// Functional smoke coverage for Firefox and WebKit. These checks deliberately avoid
// cross-engine screenshot comparisons: rendering pixels can differ without a feature
// being broken, while restored controls, photo edits and downloaded files must not.
import { expect, test } from './fixtures';
import { armBuild, blockExternals, built, download, loadSamples, open, setNumber, zipEntries } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('settings come back after a reload', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 200);

  await page.reload();
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue('200');
});

test('a photo crop can be edited and reopened', async ({ page }) => {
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

test('the no-WebGL fallback keeps settings and downloads available', async ({ page }) => {
  await open(page, '/?no3d');
  await built(page);

  await expect(page.locator('.no-webgl strong')).toHaveText('No 3D preview in this browser');
  await expect(page.locator('.no-webgl p')).toContainText('WebGL');
  await expect(page.locator('body')).toHaveClass(/no-3d/);
  await expect(page.locator('#viewport canvas')).toHaveCount(0);
  await expect(page.locator('#p-panelWidth')).toHaveValue('156');
  await expect(page.locator('#export3mf')).toBeVisible();
});

test('a 3MF download contains the built model', async ({ page }) => {
  await open(page, '/?no3d#s=box');
  await built(page);

  const file = await download(page, '#export3mf', 'lithobox-box.3mf');
  expect(file.length).toBeGreaterThan(1_000);
  const names = zipEntries(file);
  expect(names).toContain('3D/3dmodel.model');
  expect(names).toContain('Metadata/model_settings.config');
});
