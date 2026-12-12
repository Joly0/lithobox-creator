import { expect, test } from './fixtures';
import { blockExternals, built, download, loadSamples, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('a crashed preview restarts with the latest shape', async ({ page }) => {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    let first: Worker | undefined;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        if (!args[0]?.shape) return Reflect.apply(target, worker, args);
        // Hold the first box until the user has switched shapes. This worker never replies.
        if (!first) {
          first = worker;
          window.addEventListener('crash', () => worker.dispatchEvent(new ErrorEvent('error', { message: 'test crash' })), { once: true });
        }
        if (worker === first) return;
        document.body.dataset.restartedShape = args[0].shape;
        return Reflect.apply(target, worker, args);
      },
    });
  });
  await open(page, '/');
  await expect(page).toHaveURL(/#s=box/);
  for (const shape of ['panel', 'shade']) {
    await page.locator(`#shapes [data-shape="${shape}"]`).click();
    await expect(page).toHaveURL(new RegExp('#s=' + shape));
  }
  await page.evaluate(() => window.dispatchEvent(new Event('crash')));
  await expect(page.locator('body')).toHaveAttribute('data-restarted-shape', 'shade');
  await built(page);
  await expect(page.locator('#statusError')).toBeEmpty();
});

test('a failed full-quality build releases the download button for a retry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await open(page, '/#s=panel');
  await built(page);
  await loadSamples(page);
  await page.evaluate(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args) {
        if (args[0]?.shape && !('revision' in args[0])) {
          Worker.prototype.postMessage = post;
          worker.dispatchEvent(new ErrorEvent('error', { message: 'test crash' }));
          return;
        }
        return Reflect.apply(target, worker, args);
      },
    });
    document.addEventListener('lithobox:downloaded', () => { document.body.dataset.saved = 'yes'; });
    document.getElementById('export3mf')!.click();
  });
  await expect(page.locator('#statusError')).not.toBeEmpty();
  await expect(page.locator('#export3mf')).toBeEnabled();
  expect(await page.locator('body').getAttribute('data-saved')).toBeNull();
  const file = await download(page, '#export3mf', 'lithobox-panel.3mf');
  expect(file.length).toBeGreaterThan(1000);
  await expect(page.locator('#statusError')).toBeEmpty();
  expect(errors).toEqual([]);
});

test('a synchronous post failure cancels refinement of a photo preview', async ({ page }) => {
  // The initial preview schedules a refinement too. Its timer must use the same
  // clock as the photo edit that cancels it.
  await page.clock.install();
  await open(page, '/?no3d#s=panel');
  await built(page);
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await page.evaluate(() => {
    let attempts = 0;
    Worker.prototype.postMessage = () => {
      document.body.dataset.attempts = String(++attempts);
      throw new Error('test post failure');
    };
    document.querySelector<HTMLButtonElement>('.pic-demo')!.click();
  });
  await expect(page.locator('.pic-cell')).toHaveCount(1);
  await page.clock.runFor(100);
  await expect(page.locator('#statusError')).not.toBeEmpty();
  await page.clock.runFor(1000);
  await expect(page.locator('body')).toHaveAttribute('data-attempts', '2');
  await expect(page.locator('body')).not.toHaveClass(/busy/);
});
