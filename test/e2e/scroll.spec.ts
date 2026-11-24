// The document can scroll below the stable-height app without changing the phone preview.
import { expect, test, type Page } from './fixtures';
import { blockExternals, built, loadSamples, open } from './helpers';

test.use({ viewport: { width: 443, height: 900 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

async function openSplitPreview(page: Page): Promise<void> {
  await open(page, '/');
  await built(page);
  await loadSamples(page);
  await expect(page.locator('#splitter')).toBeVisible();
}

async function previewHeight(page: Page): Promise<number> {
  return page.locator('#viewport').evaluate((el) => el.getBoundingClientRect().height);
}

test('scrolling to the content and back leaves the split phone preview height unchanged', async ({ page }) => {
  await openSplitPreview(page);

  // Use a non-default split so the test covers the restored pixel height, not only CSS.
  const before = await previewHeight(page);
  await page.locator('#splitter').focus();
  await page.locator('#splitter').press('ArrowDown');
  await expect.poll(() => previewHeight(page)).toBeGreaterThan(before);
  const splitHeight = await previewHeight(page);

  // A browser-chrome resize at the top must not rewrite the split either.
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  expect(await previewHeight(page)).toBe(splitHeight);

  for (let pass = 0; pass < 3; pass++) {
    await page.locator('.app-learn').click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.locator('#learn')).toBeInViewport();

    // A browser resize while the app is off-screen must not rewrite the split.
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    expect(await previewHeight(page)).toBe(splitHeight);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(await previewHeight(page)).toBe(splitHeight);
  }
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
