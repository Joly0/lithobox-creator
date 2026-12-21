// Core feature: lettering loads its parser and selected font on demand.
import { expect, test } from './fixtures';
import { armBuild, blockExternals, built, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('the font parser and font files load only when text is used', async ({ page }) => {
  const assets: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/assets/')) assets.push(path);
  });
  const parserRequests = () => assets.filter((path) => path.includes('/opentype.module-'));
  const fontRequests = () => assets.filter((path) => path.endsWith('.ttf'));

  await open(page, '/?no3d#s=box');
  await built(page);
  expect(parserRequests()).toEqual([]);
  expect(fontRequests()).toEqual([]);

  const text = page.locator('#p-baseText');
  await text.evaluate((element) => {
    element.closest('details')!.open = true;
  });
  await armBuild(page, 'p-baseText');
  await text.fill('Ada');
  await text.press('Enter');
  await built(page);
  expect(parserRequests()).toHaveLength(1);
  expect(fontRequests()).toHaveLength(1);

  await armBuild(page, 'p-textFont');
  await page.locator('#p-textFont').selectOption('serif');
  await built(page);
  expect(parserRequests()).toHaveLength(1);
  expect(fontRequests()).toHaveLength(2);
});

test('a failed font load reports the build error and can be retried', async ({ page }) => {
  const params = Buffer.from(JSON.stringify({ baseText: 'Ada', textFont: 'sans' }), 'utf8').toString('base64');
  await page.route('**/*.ttf', (route) => route.abort('failed'));
  await open(page, `/?no3d#s=box&p=${encodeURIComponent(params)}`);
  await expect(page.locator('#statusError')).toContainText('Could not build the model: Failed to fetch');

  await page.unroute('**/*.ttf');
  const text = page.locator('#p-baseText');
  await text.evaluate((element) => {
    element.closest('details')!.open = true;
  });
  await armBuild(page, 'p-baseText');
  await text.fill('Retry');
  await text.press('Enter');
  await built(page);
  await expect(page.locator('#statusError')).toBeEmpty();
});
