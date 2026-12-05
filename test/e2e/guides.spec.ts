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
    for (const path of [...GUIDES.map((g) => g.path), '/guides/']) {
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

/** The four English guides: address, heading, number of steps and pictures, and the app shape the make-one link opens. */
const GUIDES = [
  { path: GUIDE, h1: 'How to print a lithophane', steps: 6, imgs: 5, make: '/lithophane-box/', shape: 'box' },
  { path: '/guides/best-filament-for-lithophanes/', h1: 'Best filament for lithophanes', steps: 4, imgs: 2, make: '/lithophane-box/', shape: 'box' },
  { path: '/guides/lithophane-blurry/', h1: 'Why is my lithophane blurry or flat?', steps: 4, imgs: 3, make: '/lithophane-box/', shape: 'box' },
  { path: '/guides/lithophane-light/', h1: 'Which light for a lithophane?', steps: 5, imgs: 3, make: '/lithophane-lampshade/', shape: 'shade' },
] as const;

test('the guides index lists all four guides', async ({ page }) => {
  await open(page, '/guides/');
  await expect(page.locator('.guide-list li')).toHaveCount(GUIDES.length);
  for (const g of GUIDES) {
    const link = page.locator('.guide-list a', { hasText: g.h1 });
    await expect(link).toHaveCount(1);
    expect(local((await link.getAttribute('href'))!)).toBe(g.path);
  }
});

for (const g of GUIDES) {
  test(`${g.path}: heading, steps, pictures and the make-one link`, async ({ page }) => {
    await open(page, g.path);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(g.h1);
    await expect(page.locator('ol.guide-steps > li.guide-step')).toHaveCount(g.steps);
    await expect(page.locator('main img')).toHaveCount(g.imgs);
    await allImagesLoaded(page);
    for (const img of await page.locator('main img').all()) {
      expect((await img.getAttribute('alt'))!.length).toBeGreaterThan(20);
      await expect(img).toHaveAttribute('loading', 'lazy');
    }
    await expect(page.locator('canvas')).toHaveCount(0);
    const make = page.locator('a.guide-make');
    await expect(make).toHaveCount(1);
    expect(local((await make.getAttribute('href'))!)).toBe(g.make);
    await open(page, g.make);
    await built(page);
    await expect(page.locator(`#shapes .shape[data-shape="${g.shape}"]`)).toHaveAttribute('aria-checked', 'true');
  });
}

// The look of the guide is the user's call, not a test result: these screenshots are
// taken for review, and only after the same layout assertions as above have passed.
// The full-page height at 390 x 844 is logged and attached, to keep every guide at or
// under guide 1's.
for (const g of GUIDES) {
  test(`screenshots of ${g.path} on a phone and a desktop, after the layout checks`, async ({ page }, testInfo) => {
    for (const [name, width, height] of [
      ['phone', 390, 844],
      ['desktop', 1280, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await open(page, g.path);
      await expect(page.locator('h1')).toHaveText(g.h1);
      await allImagesLoaded(page);
      await expectNoSideScroll(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      const slug = g.path.split('/').filter(Boolean).pop();
      const file = testInfo.outputPath(`${slug}-${name}-${width}x${height}.png`);
      await page.screenshot({ path: file, fullPage: true });
      await testInfo.attach(`${slug}-${name}-${pageHeight}px`, { path: file, contentType: 'image/png' });
      console.log(`HEIGHT ${slug} ${width}x${height}: ${pageHeight} px`);
    }
  });
}

test('Read the guide under the filament question on /de/ opens the German filament guide', async ({ page }) => {
  await open(page, '/de/');
  // the built links are absolute on the live site: serve that origin from the test server, so the click is a real click
  const origin = new URL(page.url()).origin;
  await page.route(/^https:\/\/lithobox\.app\//, async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(SITE, `${origin}/`) }) }));
  const link = page.locator('.learn-faq a[data-guide="best-filament-for-lithophanes"]');
  try {
    await link.scrollIntoViewIfNeeded();
    await expect(link).toHaveText('Zur Anleitung');
    await link.click();
    await expect(page).toHaveURL(/\/de\/guides\/bestes-filament-fuer-lithophanien\/$/);
    await expect(page.locator('h1')).toHaveText(/Filament/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  } finally {
    // the route handler fetches from the test server: stop it before the test ends, so a late image request cannot throw outside the test
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
