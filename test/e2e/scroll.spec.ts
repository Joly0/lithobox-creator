// The document can scroll below the stable-height app without changing the phone preview.
import { expect, test, type Page } from './fixtures';
import { blockExternals, built, loadSamples, open } from './helpers';

test.use({ viewport: { width: 443, height: 900 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

async function openSplitPreview(page: Page): Promise<void> {
  // Also pin the phone size when this suite drives an external Chrome over CDP.
  await page.setViewportSize({ width: 443, height: 900 });
  await open(page, '/');
  await built(page);
  await loadSamples(page);
  await expect(page.locator('#splitter')).toBeVisible();
}

async function previewHeight(page: Page): Promise<number> {
  return page.locator('#viewport').evaluate((el) => el.getBoundingClientRect().height);
}

/** On a phone "How it works" sits in the header menu (the strip under the download bar is gone). */
async function openLearnFromMenu(page: Page): Promise<void> {
  await page.locator('#menuToggle').click();
  await page.locator('.menu-learn').click();
  await expect(page.locator('#headerMenu')).toBeHidden();
}

test('a transient zero viewport-unit measurement does not collapse the phone app', async ({ page }) => {
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');
    if (!descriptor?.get) throw new Error('clientHeight getter unavailable');
    let firstProbe = true;
    Object.defineProperty(Element.prototype, 'clientHeight', {
      ...descriptor,
      get(this: Element) {
        if (firstProbe && this instanceof HTMLDivElement && this.style.visibility === 'hidden' && this.style.height === '100svh') {
          firstProbe = false;
          return 0;
        }
        return descriptor.get!.call(this);
      },
    });
    // A restored tab can also report a zero window height, so the startup fallback reads 0 too.
    const windowDescriptor =
      Object.getOwnPropertyDescriptor(window, 'innerHeight') ?? Object.getOwnPropertyDescriptor(Window.prototype, 'innerHeight');
    if (!windowDescriptor?.get) throw new Error('innerHeight getter unavailable');
    let zeroWindow = true;
    Object.defineProperty(window, 'innerHeight', {
      ...windowDescriptor,
      get(this: Window) {
        if (zeroWindow) return 0;
        return windowDescriptor.get!.call(this);
      },
    });
    (window as unknown as { __flipZeroWindow: () => void }).__flipZeroWindow = () => {
      zeroWindow = false;
    };
  });
  await open(page, '/');
  // Both startup readings were zero, so no pixel height was pinned. Flip the flag and let the
  // first real resize apply the measured height.
  await page.evaluate(() => (window as unknown as { __flipZeroWindow: () => void }).__flipZeroWindow());
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await expect.poll(() => page.locator('#app').evaluate((el) => el.clientHeight)).toBe(900);
  await expect(page.locator('#splitter')).toBeVisible();
});

test('scrolling to the content and back leaves the split phone preview height unchanged', async ({ page }) => {
  await openSplitPreview(page);

  // Use a non-default split so the test covers the restored pixel height, not only CSS.
  const before = await previewHeight(page);
  await page.locator('#splitter').focus();
  await page.locator('#splitter').press('ArrowDown');
  await expect.poll(() => previewHeight(page)).toBeGreaterThan(before);
  const splitHeight = await previewHeight(page);

  for (let pass = 0; pass < 3; pass++) {
    const hash = await page.evaluate(() => location.hash);
    expect(hash).toMatch(/^#s=/);
    await openLearnFromMenu(page);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.locator('#learn')).toBeInViewport();
    await expect(page.locator('#learn')).toBeFocused();
    expect(await page.evaluate(() => location.hash)).toBe(hash);
    expect(await previewHeight(page)).toBe(splitHeight);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(await previewHeight(page)).toBe(splitHeight);
  }
});

test('browser-height changes during a scroll leave the split phone preview unchanged', async ({ page }) => {
  await openSplitPreview(page);
  // Do not let the scheduled finer sample build conceal a resize by calling applyShare.
  await page.waitForTimeout(600);
  await expect(page.locator('body')).not.toHaveClass(/busy/);
  await page.locator('#splitter').focus();
  await page.locator('#splitter').press('ArrowDown');
  const splitHeight = await previewHeight(page);
  const stableAppHeight = await page.locator('#app').evaluate((el) => el.clientHeight);

  // Chrome Android can change the measured svh height while its toolbar hides or shows.
  // Exercise both directions with the app only partly visible, as during a touch scroll.
  await page.evaluate(() => window.scrollTo(0, 100));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(100);
  await page.evaluate(() => {
    const w = window as unknown as { toolbarResize: Promise<void> };
    w.toolbarResize = new Promise((resolve) => addEventListener('resize', () => resolve(), { once: true }));
  });
  await page.setViewportSize({ width: 443, height: 850 });
  await page.evaluate(() => (window as unknown as { toolbarResize: Promise<void> }).toolbarResize);
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(850);
  expect(await page.locator('#app').evaluate((el) => el.clientHeight)).toBe(stableAppHeight);
  expect(await previewHeight(page)).toBe(splitHeight);
  expect(await page.evaluate(() => window.scrollY)).toBe(100);
  await page.evaluate(() => {
    const w = window as unknown as { toolbarResize: Promise<void> };
    w.toolbarResize = new Promise((resolve) => addEventListener('resize', () => resolve(), { once: true }));
  });
  await page.setViewportSize({ width: 443, height: 900 });
  await page.evaluate(() => (window as unknown as { toolbarResize: Promise<void> }).toolbarResize);
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(900);
  expect(await page.locator('#app').evaluate((el) => el.clientHeight)).toBe(stableAppHeight);
  expect(await previewHeight(page)).toBe(splitHeight);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await previewHeight(page)).toBe(splitHeight);
});

test('a viewport resize while partly scrolled is applied at the top', async ({ page }) => {
  await openSplitPreview(page);
  await page.waitForTimeout(600);
  await expect(page.locator('body')).not.toHaveClass(/busy/);
  await page.locator('#splitter').focus();
  await page.locator('#splitter').press('ArrowDown');
  const splitHeight = await previewHeight(page);

  await page.evaluate(() => window.scrollTo(0, 100));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(100);
  await page.evaluate(() => {
    const w = window as unknown as { partialResize: Promise<void> };
    w.partialResize = new Promise((resolve) => addEventListener('resize', () => resolve(), { once: true }));
  });
  await page.setViewportSize({ width: 443, height: 700 });
  await page.evaluate(() => (window as unknown as { partialResize: Promise<void> }).partialResize);
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(700);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => page.locator('#app').evaluate((el) => el.clientHeight)).toBe(700);
  expect(await page.locator('.outbar').evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(700);
  expect(await previewHeight(page)).toBeLessThan(splitHeight);
});

test('an off-screen viewport resize is caught up when the app becomes visible', async ({ page }) => {
  await openSplitPreview(page);
  // The sample build schedules a finer build. Let it start, then finish, so its completion
  // cannot call applyShare and conceal a missed viewport resize.
  await page.waitForTimeout(600);
  await expect(page.locator('body')).not.toHaveClass(/busy/);
  await page.locator('#splitter').focus();
  for (let step = 0; step < 3; step++) await page.locator('#splitter').press('ArrowDown');
  const splitHeight = await previewHeight(page);

  await openLearnFromMenu(page);
  await expect(page.locator('#learn')).toBeInViewport();
  await expect.poll(() => page.locator('#app').evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
  await expect(page.locator('body')).not.toHaveClass(/busy/);

  // Really resize the viewport while the app is hidden. The split must catch up on return,
  // before any rebuild can hide the missing resize by calling applyShare itself.
  await page.evaluate(() => {
    const w = window as unknown as { offscreenResize: Promise<void> };
    w.offscreenResize = new Promise((resolve) => addEventListener('resize', () => resolve(), { once: true }));
  });
  await page.setViewportSize({ width: 443, height: 700 });
  await page.evaluate(() => (window as unknown as { offscreenResize: Promise<void> }).offscreenResize);
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(700);
  expect(await previewHeight(page)).toBe(splitHeight);

  // Return gradually, not straight to the top. The first partly visible scroll must catch up
  // the real resize instead of mistaking it for a browser-toolbar height change.
  await page.evaluate(() => window.scrollTo(0, Math.min(100, document.documentElement.scrollHeight - innerHeight)));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect.poll(() => page.locator('#app').evaluate((el) => el.getBoundingClientRect().bottom)).toBeGreaterThan(0);
  await expect.poll(() => previewHeight(page)).toBeLessThan(splitHeight);
  await expect.poll(() => page.locator('.side').evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(60);
  const caughtUpHeight = await previewHeight(page);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await previewHeight(page)).toBe(caughtUpHeight);
});

test('the phone splitter still resizes the preview in the scrolling page', async ({ page }) => {
  await openSplitPreview(page);
  const before = await previewHeight(page);

  await page.locator('#splitter').focus();
  await page.locator('#splitter').press('ArrowDown');

  await expect.poll(() => previewHeight(page)).toBeGreaterThan(before + 20);
  await expect(page.locator('.side')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/settings-closed/);
});
