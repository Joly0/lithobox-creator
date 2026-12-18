// "Try sample pictures" clicked before the first preview has finished: the click
// waits for the sides and then fills them, once, without a second click.
import { expect, test } from './fixtures';
import { blockExternals, built, open } from './helpers';

/** Hold every build request until the page fires `release`; `crash` makes them fail. */
async function holdBuilds(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    const held: [Worker, unknown[]][] = [];
    let open = false;
    let failing = false;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        if (open || !args[0]?.shape) return Reflect.apply(target, worker, args);
        if (failing) {
          queueMicrotask(() => worker.dispatchEvent(new ErrorEvent('error', { message: 'test crash' })));
          return;
        }
        held.push([worker, args]);
      },
    });
    window.addEventListener('release', () => {
      open = true;
      for (const [w, a] of held.splice(0)) Reflect.apply(post, w, a);
    });
    // the held builds crash, and so do the restarts until `heal`
    window.addEventListener('crash', () => {
      failing = true;
      for (const [w] of held.splice(0)) w.dispatchEvent(new ErrorEvent('error', { message: 'test crash' }));
    });
    window.addEventListener('heal', () => { failing = false; open = true; });
  });
}

/** Every side holds a picture, and each picture was added once. */
async function expectFilled(page: import('@playwright/test').Page) {
  const rows = page.locator('.pic-row');
  await expect(rows.first()).toBeVisible();
  await expect(page.locator('.pic-row.empty')).toHaveCount(0);
  await expect(page.locator('.pic-cell')).toHaveCount(await rows.count());
}

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

for (const via of ['photos step', 'empty preview'] as const) {
  test(`${via}: samples clicked before the first build appear once it finishes`, async ({ page }) => {
    await holdBuilds(page);
    // the empty preview only shows with 3D
    await open(page, via === 'photos step' ? '/?no3d#s=arc&p=e30%3D' : '/#s=arc&p=e30%3D');
    await page.locator('#tab-pictures').click();
    const click = () => (via === 'photos step' ? page.locator('.pic-demo') : page.locator('#emptySamples')).click();
    await click();
    await click(); // a double click must not add the pictures twice
    await page.evaluate(() => window.dispatchEvent(new Event('release')));
    await built(page);
    await expectFilled(page);
  });
}

test('switching shape while waiting: the samples go on the shape that is built', async ({ page }) => {
  await holdBuilds(page);
  await open(page, '/?no3d#s=arc&p=e30%3D');
  await page.locator('#tab-pictures').click();
  await page.locator('.pic-demo').click();
  await page.locator('#tab-design').click();
  await page.locator('#shapes [data-shape="panel"]').click();
  await expect(page).toHaveURL(/#s=panel/);
  await page.evaluate(() => window.dispatchEvent(new Event('release')));
  await built(page);
  await page.locator('#tab-pictures').click();
  await expectFilled(page);
});

test('a failed first build drops the waiting click instead of filling in later', async ({ page }) => {
  await holdBuilds(page);
  await open(page, '/?no3d#s=arc&p=e30%3D');
  await page.locator('#tab-pictures').click();
  await page.locator('.pic-demo').click();
  await page.evaluate(() => window.dispatchEvent(new Event('crash')));
  await expect(page.locator('#statusError')).not.toBeEmpty();
  await page.locator('.pic-demo').click(); // after the failure: nothing to wait for either
  await page.evaluate(() => window.dispatchEvent(new Event('heal')));
  // a later successful build must not bring the pictures in by itself
  await page.locator('#tab-design').click();
  await page.locator('#shapes [data-shape="panel"]').click();
  await built(page);
  await page.waitForTimeout(500);
  await page.locator('#tab-pictures').click();
  await expect(page.locator('.pic-cell')).toHaveCount(0);
});
