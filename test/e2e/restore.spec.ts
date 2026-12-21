// Core feature: settings come back, from a share link's hash and after a reload.
import { expect, freshPage, test, type Page } from './fixtures';
import { blockExternals, built, open, setNumber } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('a share link with #s and #p restores the shape and settings', async ({ page }) => {
  // the same encoding the app writes: base64 of the JSON of the changed values
  const p = Buffer.from(JSON.stringify({ panelWidth: 180 }), 'utf8').toString('base64');
  await open(page, `/#s=box&p=${encodeURIComponent(p)}`);
  await built(page);

  await expect(page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#p-panelWidth')).toHaveValue('180');
  // the app writes the hash back, so the link can be copied from the address bar
  await expect(page).toHaveURL(/s=box/);
});

test('settings come back after a reload without the link', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 200);

  // a fresh visit with a clean address: only the local storage can bring the size back
  await open(page, '/');
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue('200');
});

/** Stop this document's timers, so the page always goes away before a delayed save. */
async function stopTimers(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.setTimeout = (() => 0) as unknown as typeof window.setTimeout;
  });
}

test('a setting changed right before leaving the page is kept', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await stopTimers(page);
  const width = page.locator('#p-panelWidth');
  await width.fill('200');
  await width.press('Enter');

  await open(page, '/');
  await built(page);
  await expect(width).toHaveValue('200');
});

test('a text typed right before leaving the page is kept', async ({ page }) => {
  await open(page, '/');
  await built(page);
  const text = page.locator('#p-baseText');
  await text.evaluate((el) => { el.closest('details')!.open = true; });
  await stopTimers(page);
  await text.fill('Ada');

  await open(page, '/');
  await built(page);
  await expect(text).toHaveValue('Ada');
});

test('a default share link wins over the recipient\'s saved settings', async ({ page, browser, context }) => {
  // the sender never changes anything and copies the address the app wrote
  const sender = await freshPage(browser, context);
  await blockExternals(sender.page);
  await open(sender.page, '/');
  await built(sender.page);
  await expect(sender.page).toHaveURL(/#s=box/);
  const link = new URL(sender.page.url()).hash;
  const width = await sender.page.locator('#p-panelWidth').inputValue();
  await sender.close();
  expect(width).not.toBe('200');

  // the recipient has their own box saved in this browser
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 200);

  await page.goto('about:blank');
  await open(page, `/${link}`);
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue(width);

  // reloading keeps the shared design
  await page.reload();
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue(width);
});

test('a shape-only address and a reload keep the saved settings', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await setNumber(page, 'panelWidth', 200);

  await page.reload();
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue('200');

  await page.goto('about:blank');
  await open(page, '/#s=box');
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue('200');
});

test('going back does not move a setting\'s tick to the view\'s toggles', async ({ page }) => {
  await open(page, '/?no3d#s=panel');
  await built(page);
  await setNumber(page, 'panelWidth', 105);
  await page.locator('#advanced').check();

  await open(page, '/guides/');
  await page.goBack();
  // any finished build will do: the print view's own status has no build time for built()
  await expect(page.locator('#status')).toHaveText(/\d/);
  // WebKit used to give these the states of the panel's own boxes and sliders
  await expect(page.locator('#printView')).not.toBeChecked();
  await expect(page.locator('#ghosts')).toBeChecked();
  await expect(page.locator('#explode')).toHaveValue('0');
  // what was really ticked still comes back
  await expect(page.locator('#advanced')).toBeChecked();
});
