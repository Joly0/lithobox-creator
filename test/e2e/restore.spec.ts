// Core feature: settings come back, from a share link's hash and after a reload.
import { expect, test } from './fixtures';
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
