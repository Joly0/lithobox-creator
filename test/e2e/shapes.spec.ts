// Core feature: every shape builds and shows in the 3D preview with the sample pictures.
// Each shape gets its own named test, so a redesign that breaks one shape says which.
import { expect, test } from './fixtures';
import { armBuild, blockExternals, built, canvasShot, loadSamples, open, setNumber, shotStats } from './helpers';

// The registry in src/shapes/index.ts cannot be imported here (its modules load font
// files through Vite's `?url`), so the list is copied. The first test fails when the
// two drift apart, and says to add the new shape to this list.
const SHAPE_IDS = ['box', 'panel', 'cylinder', 'arc', 'polygon', 'shade', 'sphere', 'ornament'];
/** The shape card's stable selector: one card per id, in the radio group. */
const card = (id: string) => `#shapes .shape[data-shape="${id}"]`;

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('the shape picker offers every registered shape', async ({ page }) => {
  await open(page, '/');
  await built(page);
  const offered = await page.locator('#shapes .shape').evaluateAll((cards) => cards.map((c) => (c as HTMLElement).dataset.shape));
  expect(offered).toEqual(SHAPE_IDS);
});

test('picking a shape by card switches the model and the URL hash', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await armBuild(page);
  await page.locator(card('ornament')).click();
  await built(page);
  await expect(page.locator(card('ornament'))).toHaveAttribute('aria-checked', 'true');
  // the app writes the design into the address bar, as with the old dropdown
  await expect(page).toHaveURL(/#s=ornament/);

  // the cards are a radio group: the arrow keys move the selection and pick
  await page.locator(card('ornament')).focus();
  await armBuild(page);
  await page.keyboard.press('ArrowRight'); // the last card wraps around to the first
  await built(page);
  await expect(page.locator(card('box'))).toHaveAttribute('aria-checked', 'true');
  await expect(page).toHaveURL(/#s=box/);
});

test('an old heart share link opens a heart outline ornament on its stand', async ({ page }) => {
  await open(page, '/#s=heart');
  await built(page);
  await expect(page.locator(card('ornament'))).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#p-outline')).toHaveValue('heart');
  await expect(page.locator('#p-ornamentStand')).toHaveValue('universal');
});

for (const id of SHAPE_IDS) {
  test(`builds and shows the ${id} in the 3D preview with sample pictures`, async ({ page }) => {
    await open(page, '/');
    await built(page);
    // the checked card (box, on a fresh visit) is not a pick, so only an unchecked
    // card click starts the build this test waits for
    const pick = page.locator(card(id));
    if ((await pick.getAttribute('aria-checked')) !== 'true') {
      await armBuild(page);
      await pick.click();
      await built(page);
    }
    await loadSamples(page);

    // the canvas really drew the lithophanes: the region is neither blank nor a flat colour
    const stats = await shotStats(page, await canvasShot(page));
    expect(stats.stdev).toBeGreaterThan(2);
    expect(stats.colors).toBeGreaterThan(100);
    expect(stats.nonModal).toBeGreaterThan(0.005);
  });
}

test('the Custom chip shows up as soon as one setting differs, and a preset chip restores its size', async ({ page }) => {
  await open(page, '/');
  await built(page);

  // the box's defaults are the "large" preset, so that chip starts out checked
  await expect(page.locator('#presets .chip[data-preset="large"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#p-panelWidth')).toHaveValue('156');

  // one edit moves the selection to Custom
  await setNumber(page, 'panelWidth', 120);
  await expect(page.locator('#presets .chip[data-preset="custom"]')).toHaveAttribute('aria-checked', 'true');

  // picking the preset chip again applies its size and checks itself
  await armBuild(page);
  await page.locator('#presets .chip[data-preset="large"]').click();
  await built(page);
  await expect(page.locator('#p-panelWidth')).toHaveValue('156');
  await expect(page.locator('#presets .chip[data-preset="large"]')).toHaveAttribute('aria-checked', 'true');

  // and a further edit goes back to Custom
  await setNumber(page, 'panelWidth', 100);
  await expect(page.locator('#presets .chip[data-preset="custom"]')).toHaveAttribute('aria-checked', 'true');
});
