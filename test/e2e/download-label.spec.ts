// The phone download button shows its whole label: a label too long for one line
// wraps onto a second line instead of being cut off with an ellipsis.
import { expect, test } from './fixtures';
import { blockExternals, built, open } from './helpers';

for (const width of [320, 360]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 800 }, hasTouch: true });

    for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
      test(`the ${lang} download label is not cut off`, async ({ page }) => {
        await blockExternals(page);
        await open(page, lang === 'en' ? '/' : `/${lang}/`);
        await built(page);
        const button = page.locator('#export3mf');
        const label = page.locator('#export3mf .short');
        await expect(label).toBeVisible();
        // the whole text is laid out: nothing hidden behind an ellipsis
        const fits = await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
        expect(fits).toBe(true);
        // the label stays inside the button, and the button inside the screen
        const b = (await button.boundingBox())!;
        const l = (await label.boundingBox())!;
        expect(l.y).toBeGreaterThanOrEqual(b.y);
        expect(l.y + l.height).toBeLessThanOrEqual(b.y + b.height + 1);
        expect(b.x + b.width).toBeLessThanOrEqual(width);
        // the arrow next to it keeps the same height as the button
        const a = (await page.locator('#exportSplit').boundingBox())!;
        expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1);
      });
    }
  });
}
