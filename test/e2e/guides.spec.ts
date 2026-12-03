// The guide pages: plain content pages with no app on them. They render their text
// and pictures, load no three.js, open the same Feedback dialog as the app, lead into
// the app with the right shape, and fit a phone and a desktop without a sideways scroll.
import { expect, test, type Page } from './fixtures';
import { blockExternals, built, open } from './helpers';

const GUIDE = '/guides/how-to-print-a-lithophane/';
const SITE = 'https://lithobox.app/';

/** A link on a built page is absolute on the live site; follow it on the test server instead. */
const local = (href: string) => {
  expect(href.startsWith(SITE), href).toBe(true);
  return `/${href.slice(SITE.length)}`;
};

/** Scroll every picture into view (they load lazily) and wait until each has decoded. */
async function allImagesLoaded(page: Page): Promise<void> {
  const imgs = page.locator('main img');
  const n = await imgs.count();
  for (let i = 0; i < n; i++) {
    await imgs.nth(i).scrollIntoViewIfNeeded();
    await expect.poll(() => imgs.nth(i).evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
}

/** Nothing on the page is wider than the window: no sideways scroll. */
async function expectNoSideScroll(page: Page): Promise<void> {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, `scrollWidth ${scroll} > clientWidth ${client}`).toBeLessThanOrEqual(client);
}

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('the guide renders its heading and pictures and loads no three.js', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.url());
  });
  await open(page, GUIDE);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('How to print a lithophane');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // six numbered steps, five with a picture
  await expect(page.locator('ol.guide-steps > li.guide-step')).toHaveCount(6);
  await expect(page.locator('main img')).toHaveCount(5);
  await allImagesLoaded(page);
  for (const img of await page.locator('main img').all()) {
    expect((await img.getAttribute('alt'))!.length).toBeGreaterThan(20);
    await expect(img).toHaveAttribute('loading', 'lazy');
  }
  await page.waitForLoadState('networkidle');
  // the guide's own entry and the shared translations chunk, and neither carries three.js
  expect(scripts.length).toBeGreaterThan(0);
  for (const url of scripts) {
    expect(url, 'no viewer or worker chunk').not.toMatch(/viewer|worker|main-/);
    const body = await page.evaluate(async (u) => (await fetch(u)).text(), url);
    expect(body.includes('WebGLRenderer'), `${url} carries three.js`).toBe(false);
  }
  // no 3D canvas and no wasm on the page either
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('the Feedback button on a guide opens the feedback dialog', async ({ page }) => {
  await open(page, GUIDE);
  await expect(page.locator('#feedbackOpen')).toHaveText('Feedback');
  await page.locator('#feedbackOpen').click();
  await expect(page.locator('#feedback')).toHaveAttribute('open', '');
  await expect(page.locator('#feedbackTitle')).not.toBeEmpty();
  await expect(page.locator('#feedbackMessage')).toBeVisible();
  await page.locator('#feedbackClose').click();
  await expect(page.locator('#feedback')).not.toHaveAttribute('open', '');
});

test('the breadcrumb leads to the guides index and into the app', async ({ page }) => {
  await open(page, GUIDE);
  const crumbs = page.locator('nav.breadcrumb a');
  await expect(crumbs).toHaveCount(2);
  await expect(page.locator('nav.breadcrumb [aria-current="page"]')).toHaveText('How to print a lithophane');

  // Guides: the index lists this guide
  await open(page, local((await crumbs.nth(1).getAttribute('href'))!));
  await expect(page.locator('h1')).toHaveText('Lithophane guides');
  const listed = page.locator('.guide-list a', { hasText: 'How to print a lithophane' });
  await expect(listed).toHaveCount(1);
  expect(local((await listed.getAttribute('href'))!)).toBe(GUIDE);

  // Home: the app itself
  await open(page, GUIDE);
  await open(page, local((await crumbs.nth(0).getAttribute('href'))!));
  await built(page);
  await expect(page.locator('#shapes')).toBeVisible();
});

test('the make-one link opens the app with the light box selected', async ({ page }) => {
  await open(page, GUIDE);
  const make = page.locator('a.guide-make');
  await expect(make).toHaveCount(1);
  const path = local((await make.getAttribute('href'))!);
  expect(path).toBe('/lithophane-box/');
  await open(page, path);
  await built(page);
  await expect(page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
});

for (const width of [375, 1280]) {
  test(`the guide and its index have no sideways scroll at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [GUIDE, '/guides/']) {
      await open(page, path);
      await allImagesLoaded(page);
      await expectNoSideScroll(page);
      // the language popover opens inside the window too
      await page.locator('#langSwitch summary').click();
      await expect(page.locator('#langSwitch .lang-pop')).toBeVisible();
      const box = (await page.locator('#langSwitch .lang-pop').boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await expectNoSideScroll(page);
    }
  });
}

// The look of the guide is the user's call, not a test result: these screenshots are
// taken for review, and only after the same layout assertions as above have passed.
test('screenshots of the guide on a phone and a desktop, after the layout checks', async ({ page }, testInfo) => {
  for (const [name, width, height] of [
    ['phone', 390, 844],
    ['desktop', 1280, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page, GUIDE);
    await expect(page.locator('h1')).toHaveText('How to print a lithophane');
    await allImagesLoaded(page);
    await expectNoSideScroll(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    const path = testInfo.outputPath(`guide-${name}-${width}x${height}.png`);
    await page.screenshot({ path, fullPage: true });
    await testInfo.attach(`guide-${name}`, { path, contentType: 'image/png' });
  }
});
