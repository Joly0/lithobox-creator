// Core features of the 3D preview: the lamp light toggle, the explode slider, and the
// no-WebGL fallback. All three are read through their stable ids and the canvas pixels.
import { expect, test } from './fixtures';
import { blockExternals, built, canvasShot, loadSamples, open, shotDiff } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('the lamp light toggle changes the rendering between lit and unlit', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  const lamp = page.locator('#lamp');
  await expect(lamp).toBeVisible();
  const unlit = await canvasShot(page);
  await lamp.check();
  // the render loop draws the lit frame on its next tick
  await page.waitForTimeout(400);
  const lit = await canvasShot(page);

  const diff = await shotDiff(page, unlit, lit);
  expect(diff.changed).toBeGreaterThan(0.02);
  await expect(lamp).toBeChecked();
});

test('the explode slider moves the parts apart', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  const explode = page.locator('#explode');
  const together = await canvasShot(page);
  // same as dragging the slider to the end
  await explode.evaluate((el) => {
    const range = el as HTMLInputElement;
    range.value = range.max;
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(400);
  const apart = await canvasShot(page);

  const diff = await shotDiff(page, together, apart);
  expect(diff.changed).toBeGreaterThan(0.02);
  await expect(explode).toHaveValue('1');
});

test('the no-WebGL fallback still shows its message', async ({ page }) => {
  await open(page, '/?no3d');

  await expect(page.locator('.no-webgl strong')).toHaveText('No 3D preview in this browser');
  await expect(page.locator('.no-webgl p')).toContainText('WebGL');
  await expect(page.locator('body')).toHaveClass(/no-3d/);
  await expect(page.locator('#viewport canvas')).toHaveCount(0);
  // settings and downloads still work without 3D
  await expect(page.locator('#p-panelWidth')).toHaveValue('156');
  await expect(page.locator('#export3mf')).toBeVisible();
});
