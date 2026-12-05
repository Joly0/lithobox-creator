// Core feature: a saved project file round-trips the settings and the placed pictures.
import { expect, test, freshPage, APP } from './fixtures';
import { blockExternals, built, download, loadSamples, open, setNumber } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('a saved project reopens with its settings and pictures', async ({ page, browser, context }) => {
  page.on('dialog', (d) => void d.accept());
  await open(page, '/');
  await built(page);
  await loadSamples(page);
  // loadSamples leaves the pictures tab open: back to the design tab for its inputs
  await page.locator('#tab-design').click();
  await setNumber(page, 'panelWidth', 123.5);

  const file = await download(page, '#saveProject', 'lithobox-box.lithobox');
  // the photos travel inside the file, so it cannot be tiny
  expect(file.length).toBeGreaterThan(10_000);
  await page.close();

  // open it in a browser with empty storage, like the person the file was sent to
  const second = await freshPage(browser, context);
  await blockExternals(second.page);
  second.page.on('dialog', (d) => void d.accept());
  await second.page.goto(`${APP}/`);
  await built(second.page);
  await second.page.setInputFiles('#projectFile', {
    name: 'lithobox-box.lithobox',
    mimeType: 'application/octet-stream',
    buffer: file,
  });
  await built(second.page);

  await expect(second.page.locator('#shapes .shape[data-shape="box"]')).toHaveAttribute('aria-checked', 'true');
  await expect(second.page.locator('#p-panelWidth')).toHaveValue('123.5');
  await expect(second.page.locator('body')).toHaveClass(/has-pictures/);
  // the photos came back into the library and onto the sides
  await expect(second.page.locator('.pic-grid .pic-cell')).not.toHaveCount(0);
  const placed = await second.page.locator('.pic-row:not(.empty)').count();
  expect(placed).toBeGreaterThan(0);
  await second.close();
});
