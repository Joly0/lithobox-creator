// Core feature: every shape builds and shows in the 3D preview with the sample pictures.
// Each shape gets its own named test, so a redesign that breaks one shape says which.
import { expect, test } from './fixtures';
import { armBuild, blockExternals, built, canvasShot, loadSamples, open, shotStats } from './helpers';

// The registry in src/shapes/index.ts cannot be imported here (its modules load font
// files through Vite's `?url`), so the list is copied. The first test fails when the
// two drift apart, and says to add the new shape to this list.
const SHAPE_IDS = ['box', 'panel', 'cylinder', 'arc', 'polygon', 'shade', 'sphere', 'ornament', 'heart'];

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('the shape picker offers every registered shape', async ({ page }) => {
  await open(page, '/');
  await built(page);
  const offered = await page.locator('#shape option').evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
  expect(offered).toEqual(SHAPE_IDS);
});

for (const id of SHAPE_IDS) {
  test(`builds and shows the ${id} in the 3D preview with sample pictures`, async ({ page }) => {
    await open(page, '/');
    await built(page);
    await armBuild(page);
    await page.locator('#shape').selectOption(id);
    await built(page);
    await loadSamples(page);

    // the canvas really drew the lithophanes: the region is neither blank nor a flat colour
    const stats = await shotStats(page, await canvasShot(page));
    expect(stats.stdev).toBeGreaterThan(2);
    expect(stats.colors).toBeGreaterThan(100);
    expect(stats.nonModal).toBeGreaterThan(0.005);
  });
}
