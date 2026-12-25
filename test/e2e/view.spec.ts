// Core features of the 3D preview: the lamp light toggle, the explode slider, and the
// no-WebGL fallback, plus the View menu, the empty state and the controls a shape can not use.
// The core three are read through their stable ids and the canvas pixels.
import { expect, test } from './fixtures';
import { armBuild, blockExternals, built, canvasShot, loadSamples, open, shotDiff } from './helpers';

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

test('the View menu holds the view toggles and closes on Escape', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  const view = page.locator('#viewToggle');
  await expect(view).toBeVisible();
  await expect(view).toHaveAttribute('aria-expanded', 'false');
  await view.click();
  await expect(view).toHaveAttribute('aria-expanded', 'true');
  for (const id of ['#section', '#edges', '#showLamp', '#ghosts', '#printView'])
    await expect(page.locator(id)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(view).toHaveAttribute('aria-expanded', 'false');
  await expect(view).toBeFocused();
});

test('the empty preview offers sample pictures, then gives way to the model', async ({ page }) => {
  await open(page, '/');
  await built(page);

  const empty = page.locator('#previewEmpty');
  await expect(empty).toBeVisible();
  await expect(empty).toContainText('Add photos to see them glow');
  // Glow and the separator that follows it wait for a photo
  await expect(page.locator('#lamp')).toBeHidden();
  await expect(page.locator('.sep-glow')).toBeHidden();

  // "Add photos" leads to the step where photos are added
  await page.locator('#emptyAddPhotos').click();
  await expect(page.locator('#tab-pictures')).toHaveAttribute('aria-selected', 'true');

  await armBuild(page);
  await page.locator('#emptySamples').click();
  await built(page);
  await expect(page.locator('body')).toHaveClass(/has-pictures/);
  await expect(empty).toBeHidden();
  await expect(page.locator('#lamp')).toBeVisible();
  await expect(page.locator('.sep-glow')).toBeVisible();
});

test('a single-part shape hides the controls that would do nothing', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await armBuild(page);
  await page.locator('#shapes .shape[data-shape="panel"]').click();
  await built(page);
  await armBuild(page);
  await page.locator('#p-lighting').selectOption('plain');
  await built(page);

  await expect(page.locator('#explode')).toBeHidden();
  await page.locator('#viewToggle').click();
  await expect(page.locator('#ghosts')).toBeHidden();
  await expect(page.locator('#showLamp')).toBeHidden();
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

test('the browser draws the way this run expects', async ({ page }) => {
  test.skip(!!process.env.E2E_CDP_ENDPOINT, 'an external Chrome has its own settings');
  const { renderer, samples } = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')!;
    const info = gl.getExtension('WEBGL_debug_renderer_info')!;
    return { renderer: String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)), samples: Number(gl.getParameter(gl.SAMPLES)) };
  });
  // the browser falls back to drawing in software, or ignores a dropped flag, without an error
  if (process.env.E2E_GPU) expect(renderer).not.toMatch(/SwiftShader|llvmpipe/i);
  else expect(samples, 'edge smoothing is off: in software it makes the suite slow and flaky').toBe(0);
});
