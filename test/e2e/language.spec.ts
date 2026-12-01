// Core feature: the language switch translates the app and moves it to its own page.
import { expect, test } from './fixtures';
import { blockExternals, built, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('changing the language switches the UI text, html lang and the URL', async ({ page }) => {
  await open(page, '/');
  await built(page);

  await page.locator('#langButton').click();
  await page.locator('#langMenu').getByRole('button', { name: 'Deutsch' }).click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#tab-design')).toContainText('Form');
  // the content section below the app follows the switch too
  await expect(page.locator('#learn h1')).toContainText('Lithophanie');
  await expect(page.locator('.learn-steps')).toContainText('Form und Größe wählen');
  await expect(page).toHaveURL((url) => url.pathname.endsWith('/de/'));
  const saved = await page.evaluate(() => localStorage.getItem('lang'));
  expect(saved).toBe('de');
});

test('the /de/ page loads in German', async ({ page }) => {
  await open(page, '/de/');
  await built(page);

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#tab-design')).toContainText('Form');
  await expect(page.locator('.learn-steps')).toContainText('Form und Größe wählen');
  await expect(page).toHaveTitle(/Lithophanie/);
});
