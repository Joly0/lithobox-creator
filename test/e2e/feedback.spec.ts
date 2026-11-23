// Core feature: feedback. The header button, the form with message, screenshots and an
// optional email, the desktop Rate tab, and the phone's rating strip after a download.
// The network call is always mocked: nothing is ever posted to the real feedback server.
import { emulatePhone, emulateWide, expect, test, type Page } from './fixtures';
import { blockExternals, built, download, open } from './helpers';

const FEEDBACK = /feedback\.lithobox\.app/;

/** What the app posts to the feedback server (src/ui/feedback.ts). */
interface FeedbackPost {
  message?: string;
  email?: string;
  kind?: string;
  shape?: string;
  language?: string;
  stars?: number;
  screenshots?: { type: string; data: string }[];
}

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

/** Mock the feedback server and capture what the app posts. */
async function mockFeedback(page: Page): Promise<() => FeedbackPost | null> {
  let posted: FeedbackPost | null = null;
  await page.route(FEEDBACK, async (route) => {
    posted = route.request().postDataJSON() as FeedbackPost;
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return () => posted;
}

test('the Feedback button opens the dialog and the form sends message, screenshots and email', async ({ page }) => {
  // a dialog-sized form: the wide viewport keeps the shots preview clear of the Send button
  await emulateWide(page);
  await open(page, '/');
  await built(page);
  const posted = await mockFeedback(page);

  await page.locator('#feedbackOpen').click();
  await expect(page.locator('#feedback')).toHaveAttribute('open', '');

  await page.locator('#feedbackMessage').fill('The e2e suite sends this message.');
  // a screenshot picked in the file picker; base64 because over CDP an ArrayBuffer
  // does not survive the protocol serialization
  const png = Buffer.from(
    await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const c = document.createElement('canvas');
          c.width = 64;
          c.height = 64;
          const x = c.getContext('2d')!;
          x.fillStyle = '#d98a1c';
          x.fillRect(0, 0, 64, 64);
          x.fillStyle = '#222';
          x.fillRect(8, 8, 48, 48);
          c.toBlob((b) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(',')[1]);
            r.readAsDataURL(b!);
          }, 'image/png');
        }),
    ),
    'base64',
  );
  await page.setInputFiles('#feedbackShotFile', { name: 'shot.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('#feedbackShots img')).toHaveCount(1);

  // the optional email
  await page.locator('#feedbackForm input[name="email"]').fill('e2e@example.com');
  await page.locator('#feedbackSend').click();

  await expect(page.locator('#feedbackThanks')).toBeVisible();
  await expect(page.locator('#feedbackForm')).toBeHidden();

  await expect.poll(() => posted()).toBeTruthy();
  const body = posted()!;
  expect(body.message).toBe('The e2e suite sends this message.');
  expect(body.email).toBe('e2e@example.com');
  expect(body.kind).toBe('bug');
  expect(body.shape).toBe('box');
  expect(body.language).toBe('en');
  expect(body.screenshots?.length).toBe(1);
  expect(body.screenshots![0].data.length).toBeGreaterThan(100);
});

test('the Rate tab on the preview edge opens the rating panel, stars and message work', async ({ page }) => {
  // the tab lives on the preview's right edge at tablet and desktop widths
  await emulateWide(page);
  await open(page, '/');
  await built(page);
  const posted = await mockFeedback(page);

  const tab = page.locator('#rateTab');
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page.locator('#rate')).toHaveClass(/open/);
  await expect(tab).toHaveAttribute('aria-expanded', 'true');

  // four stars
  await page.locator('#rateStars .star').nth(3).click();
  await expect(page.locator('#rateForm')).toBeVisible();
  await page.locator('#rateMessage').fill('The suite checks the rating panel.');
  await page.locator('#rateSend').click();

  await expect(page.locator('#rateThanks')).toBeVisible();
  await expect.poll(() => posted()).toBeTruthy();
  const body = posted()!;
  expect(body.kind).toBe('rating');
  expect(body.stars).toBe(4);
  expect(body.message).toBe('The suite checks the rating panel.');
});

// The phone size lives inside this describe: a file-level test.use would shrink
// the dialog and Rate tab tests too, and at 390 px the Rate tab is hidden.
test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('on a phone the rating appears as a strip above the download bar after a download', async ({ page }) => {
    await emulatePhone(page);
    await open(page, '/');
    await built(page);

    // before any download there is no tab and no strip on a phone
    await expect(page.locator('#rateTab')).toBeHidden();
    await expect(page.locator('#rateBody')).toBeHidden();

    const file = await download(page, '#export3mf', 'lithobox-box.3mf', true);
    expect(file.length).toBeGreaterThan(1_000);

    // the app waits out the browser's own download prompt, then slides the strip in
    await expect(page.locator('#rate')).toHaveClass(/open/, { timeout: 10_000 });
    await expect(page.locator('#rateBody')).toBeVisible();

    // the strip sits above the download bar, covering nothing
    const rate = await page.locator('#rate').boundingBox();
    const bar = await page.locator('.outbar').boundingBox();
    expect(rate).toBeTruthy();
    expect(bar).toBeTruthy();
    expect(rate!.y + rate!.height).toBeLessThanOrEqual(bar!.y + 2);

    // stars work on the phone too, and the preview still draws behind everything
    await page.locator('#rateStars .star').nth(4).click();
    await expect(page.locator('#rateForm')).toBeVisible();
    await expect(page.locator('#viewport canvas')).toBeVisible();
  });
});

// The stacked tablet keeps the Rate tab on the preview's right edge like the
// desktop: fully visible, inside the window, and never over the preview toolbar
// or the download bar. Touch emulation is on (Chromium then matches the coarse
// pointer and hover:none layers), so the touch sizing applies too.
for (const size of [[820, 1180], [1024, 1366]] as const) {
  test.describe(`stacked tablet ${size[0]}x${size[1]}`, () => {
    test.use({ viewport: { width: size[0], height: size[1] }, hasTouch: true });
    test('the Rate tab is fully visible and clear of the toolbar and the download bar', async ({ page }) => {
      await open(page, '/');
      await built(page);
      await expect(page.locator('#rateTab')).toBeVisible();

      const tab = await page.locator('#rateTab').boundingBox();
      const tools = await page.locator('.tools').boundingBox();
      const bar = await page.locator('.outbar').boundingBox();
      expect(tab).toBeTruthy();
      expect(tools).toBeTruthy();
      expect(bar).toBeTruthy();
      const width = page.viewportSize()!.width;
      // fully visible, on the preview's right edge, inside the window
      expect(tab!.y).toBeGreaterThanOrEqual(0);
      expect(tab!.x + tab!.width).toBeLessThanOrEqual(width);
      expect(tab!.x).toBeGreaterThanOrEqual(width - 60);
      // tappable: 44 px on touch (min-width in the coarse layer)
      expect(tab!.width).toBeGreaterThanOrEqual(44);
      // the preview toolbar now sits at the bottom: neither rectangle may reach into the other
      const apartX = tab!.x + tab!.width <= tools!.x || tab!.x >= tools!.x + tools!.width;
      const apartY = tab!.y + tab!.height <= tools!.y || tab!.y >= tools!.y + tools!.height;
      expect(apartX || apartY).toBe(true);
      // not overlapping the download bar below the preview
      expect(tab!.y + tab!.height).toBeLessThanOrEqual(bar!.y + 1);

      // the empty card and the View menu keep clear of the tab as well
      const clear = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
        a.x + a.width <= b.x || a.x >= b.x + b.width || a.y + a.height <= b.y || a.y >= b.y + b.height;
      const empty = await page.locator('#previewEmpty').boundingBox();
      expect(empty).toBeTruthy();
      expect(clear(empty!, tab!)).toBe(true);
      await page.locator('#viewToggle').click();
      const menu = await page.locator('#viewMenu').boundingBox();
      expect(menu).toBeTruthy();
      expect(clear(menu!, tab!)).toBe(true);
      // the open preview's fold button sits at the top right, clear of the tab
      const fold = await page.locator('#previewFold').boundingBox();
      expect(fold).toBeTruthy();
      expect(fold!.width).toBeGreaterThanOrEqual(44);
      expect(clear(fold!, tab!)).toBe(true);
    });
  });
}
