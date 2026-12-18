// What the page sets up around the model at startup: the viewer and its fallback, the View
// menu, the header menus and the split between preview and settings, in every language.
import { emulatePhone, expect, test } from './fixtures';
import { blockExternals, built, loadSamples, open } from './helpers';

const LANGUAGES = ['en', 'de', 'fr', 'es', 'it'];

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('3D can be turned on after the fallback was shown', async ({ page }) => {
  // no WebGL until the test allows it, like a visitor who turns it on in the browser settings
  await page.addInitScript(() => {
    const w = window as unknown as { __webgl: boolean };
    w.__webgl = false;
    const original = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' && !w.__webgl ? null : original.call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  const viewerRequests: string[] = [];
  page.on('request', (r) => {
    if (/\/viewer-[^/]*\.js/.test(r.url())) viewerRequests.push(r.url());
  });
  await open(page, '/');
  await built(page);
  await expect(page.locator('.no-webgl')).toHaveCount(1);
  expect(viewerRequests, 'three.js is not loaded without WebGL').toHaveLength(0);

  // a language switch writes the explanation again instead of adding a second one
  await page.locator('#langButton').click();
  await page.locator('#langMenu [lang="de"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('.no-webgl')).toHaveCount(1);
  await expect(page.locator('.no-webgl strong')).not.toHaveText('No 3D preview in this browser');

  // still no WebGL: the explanation stays
  await page.locator('.no-webgl > button').click();
  await expect(page.locator('body')).toHaveClass(/no-3d/);

  await page.evaluate(() => { (window as unknown as { __webgl: boolean }).__webgl = true; });
  await page.locator('.no-webgl > button').click();
  await expect(page.locator('#viewport canvas')).toBeVisible();
  await expect(page.locator('.no-webgl')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/no-3d/);
  expect(viewerRequests).toHaveLength(1);
});

test('the view toggles come back on the next visit', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await page.locator('#viewToggle').click();
  await page.locator('#section').check();
  await page.locator('#edges').uncheck();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('viewToggles') ?? '{}') as unknown))
    .toEqual({ lamp: false, section: true, edges: false, showLamp: true, ghosts: true, printView: false });

  // a new page has no form state for the browser to restore, only what the app kept
  const next = await page.context().newPage();
  await blockExternals(next);
  await open(next, '/');
  await built(next);
  await next.locator('#viewToggle').click();
  await expect(next.locator('#section')).toBeChecked();
  await expect(next.locator('#edges')).not.toBeChecked();
  await expect(next.locator('#ghosts')).toBeChecked();
  await next.close();
});

test('the print view comes back on the next visit and leaves again', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await page.locator('#viewToggle').click();
  await page.locator('#printView').check();
  await expect(page.locator('#status')).not.toHaveText(/Updated|^$/);
  const printing = (await page.locator('#status').textContent())!;

  const next = await page.context().newPage();
  await blockExternals(next);
  await open(next, '/');
  await expect(next.locator('#status')).toHaveText(printing, { timeout: 60_000 });
  await next.locator('#viewToggle').click();
  await next.locator('#printView').uncheck();
  await expect(next.locator('#status')).toBeEmpty();
  await next.close();
});

test('the menus open and close from the keyboard, with focus back on their button', async ({ page }) => {
  await open(page, '/');
  await built(page);
  for (const [button, menu] of [['#langButton', '#langMenu'], ['#menuToggle', '#headerMenu']]) {
    await page.locator(button).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(menu)).toBeVisible();
    await expect(page.locator(button)).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate((m) => document.querySelector(m)!.contains(document.activeElement), menu)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator(menu)).toBeHidden();
    await expect(page.locator(button)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator(button)).toBeFocused();
  }

  // opening one closes the other, and a click elsewhere closes it
  await page.locator('#langButton').click();
  await page.locator('#menuToggle').click();
  await expect(page.locator('#langMenu')).toBeHidden();
  await expect(page.locator('#headerMenu')).toBeVisible();

  // Escape closes About first, then the menu around it
  await page.locator('#about summary').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#about')).not.toHaveAttribute('open', '');
  await expect(page.locator('#headerMenu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#headerMenu')).toBeHidden();
  await expect(page.locator('#menuToggle')).toBeFocused();

  await page.locator('#viewToggle').click();
  await expect(page.locator('#viewMenu')).toBeVisible();
  await page.locator('#status').click();
  await expect(page.locator('#viewMenu')).toBeHidden();
});

test('the View menu and the language button are named in every language', async ({ page }) => {
  await open(page, '/');
  await built(page);
  const seen = new Set<string>();
  for (const lang of [...LANGUAGES.slice(1), 'en']) {
    await page.locator('#langButton').click();
    await page.locator(`#langMenu [lang="${lang}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('#langMenu')).toBeHidden();
    await expect(page.locator('#langCode')).toHaveText(lang.toUpperCase());
    await expect(page.locator('#langMenu [aria-current="true"]')).toHaveAttribute('lang', lang);
    const name = await page.locator('#langMenu [aria-current="true"]').textContent();
    await expect(page.locator('#langButton')).toHaveAttribute('aria-label', new RegExp(`: ${name}$`));
    const texts = await page.evaluate(() => [
      document.getElementById('viewToggle')!.getAttribute('aria-label'),
      document.getElementById('splitter')!.getAttribute('aria-label'),
      document.getElementById('splitter')!.title,
      document.getElementById('previewFold')!.title,
      document.getElementById('foldPreview')!.title,
    ]);
    for (const text of texts) expect(text).toMatch(/^[^.]+$/); // a missing text shows its key, "ui.view"
    expect(texts[1]).toBe(texts[2]);
    expect(texts[3]).toBe(texts[4]);
    seen.add(texts[1]!);
  }
  expect(seen.size).toBe(LANGUAGES.length);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('explode sits in the View menu on a phone and in the toolbar on a wide preview', async ({ page }) => {
    await emulatePhone(page);
    await open(page, '/');
    await built(page);
    await loadSamples(page);
    await expect(page.locator('#viewMenu #explode')).toHaveCount(1);
    await page.locator('#viewToggle').tap();
    await expect(page.locator('#explode')).toBeVisible();
    const menu = (await page.locator('#viewMenu').boundingBox())!;
    const toggle = (await page.locator('#viewToggle').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.y + menu.height).toBeLessThanOrEqual(toggle.y);
    await page.locator('#explode').fill('0.5');

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator('.tools #explode')).toHaveCount(1);
    await expect(page.locator('#viewMenu')).toBeHidden();
    await expect(page.locator('#explode')).toHaveValue('0.5');
    // in front of the View button, as in the markup
    expect(await page.evaluate(() => document.getElementById('viewToggle')!.previousElementSibling!.classList.contains('tool-explode'))).toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#viewMenu > :first-child #explode')).toHaveCount(1);
  });

  test('dragging the splitter sets the preview height, and a reload keeps it', async ({ page }) => {
    await emulatePhone(page);
    await open(page, '/');
    await built(page);
    const height = async () => (await page.locator('#viewport').boundingBox())!.height;
    const drag = async (to: (y: number) => number) => {
      const box = (await page.locator('#splitter').boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, to(y), { steps: 4 });
      await page.mouse.up();
    };

    const before = await height();
    await drag((y) => y + 60);
    const dragged = await height();
    expect(dragged).toBeGreaterThan(before + 40);
    await page.reload();
    await built(page);
    expect(Math.abs((await height()) - dragged)).toBeLessThanOrEqual(2);

    // to the top: the preview folds, also after a reload, and its button names the way back
    await drag(() => 0);
    await expect(page.locator('body')).toHaveClass(/preview-folded/);
    const folded = await page.locator('#foldPreview').getAttribute('title');
    await page.reload();
    await built(page);
    await expect(page.locator('body')).toHaveClass(/preview-folded/);
    await expect(page.locator('#foldPreview')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#foldPreview')).toHaveAttribute('title', folded!);

    // dragging the handle down opens it again
    await drag((y) => y + 200);
    await expect(page.locator('body')).not.toHaveClass(/preview-folded/);
    await expect(page.locator('#foldPreview')).not.toHaveAttribute('title', folded!);
  });
});
