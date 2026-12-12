// Core feature: the language switch translates the app and moves it to its own page.
import { expect, test } from './fixtures';
import { blockExternals, built, loadSamples, open } from './helpers';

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

test('switching languages updates the tooltip on an existing photo', async ({ page }) => {
  await open(page, '/?no3d#s=panel');
  await built(page);
  await loadSamples(page);
  const thumb = page.locator('.pic-row .pic-thumb').first();
  await expect(thumb).toHaveAttribute('title', 'Drag onto another side to swap');
  await page.locator('#langButton').click();
  await page.locator('#langMenu').getByRole('button', { name: 'Deutsch' }).click();
  await expect(thumb).toHaveAttribute('title', 'Zieh es auf eine andere Seite, um zu tauschen');
});

test('the /de/ page loads in German', async ({ page }) => {
  await open(page, '/de/');
  await built(page);

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#tab-design')).toContainText('Form');
  await expect(page.locator('.learn-steps')).toContainText('Form und Größe wählen');
  await expect(page).toHaveTitle(/Lithophanie/);
});

test('the /de/lithophanie-box/ page loads the box in German', async ({ page }) => {
  await open(page, '/de/lithophanie-box/');
  await built(page);

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#tab-design')).toContainText('Form');
  await expect(page.locator('#learn h1')).toContainText('Lithophanie-Leuchtbox');
  await expect(page).toHaveTitle(/Lithophanie-Leuchtbox/);
});

test('switching the language on a shape page keeps the shape and moves to its page', async ({ page }) => {
  await open(page, '/de/lithophanie-box/');
  await built(page);

  await page.locator('#langButton').click();
  await page.locator('#langMenu').getByRole('button', { name: 'Français' }).click();

  // the box page in French, with the box still picked and the UI in French
  await expect(page).toHaveURL((url) => url.pathname.endsWith('/fr/lithophanie-boite/'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#tab-design')).toContainText('Forme');
  await built(page);
  await expect(page).toHaveTitle(/boîte lumineuse à lithophanie/i);
});

test('switching the language on an English shape page moves to the localized page', async ({ page }) => {
  await open(page, '/lithophane-lamp/');
  await built(page);

  await page.locator('#langButton').click();
  await page.locator('#langMenu').getByRole('button', { name: 'Deutsch' }).click();

  await expect(page).toHaveURL((url) => url.pathname.endsWith('/de/lithophanie-zylinderlampe/'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('#shapes .shape[data-shape="cylinder"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#tab-design')).toContainText('Form');
});
