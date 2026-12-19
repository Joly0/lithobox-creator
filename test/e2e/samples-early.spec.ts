// "Try sample pictures" clicked before the first preview has finished: the click
// waits for the sides and then fills them, once, without a second click.
import { writeProject } from '../../src/export/project';
import type { BrowserContext } from '@playwright/test';
import { expect, test, type Page } from './fixtures';
import { blockExternals, built, open } from './helpers';

/** Hold every build request until the page fires `release`; `crash` makes them fail. */
async function holdBuilds(page: Page) {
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
    // later builds are held again, not failed
    window.addEventListener('hold', () => { failing = false; open = false; });
  });
}

/** Every side holds a picture, and each picture was added once. */
async function expectFilled(page: Page) {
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

/** The library as "name => side" (or UNUSED), the way the Photos step shows it. */
const cells = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.pic-cell')].map((c) => `${c.getAttribute('title')} => ${c.querySelector('.pic-used')?.textContent ?? 'UNUSED'}`),
  );

/** A small picture of the user's own, as a file input takes it. */
async function ownPhoto(page: Page) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#c33';
    ctx.fillRect(0, 0, 8, 8);
    return canvas.toDataURL().split(',')[1];
  });
  return { name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}

/** A returning visitor: a saved panel with their own photo on the front, stored in this context. */
async function saveVisit(context: BrowserContext) {
  const page = await context.newPage();
  await blockExternals(page);
  await open(page, '/#s=panel&p=e30%3D');
  await built(page);
  await page.locator('#tab-pictures').click();
  await page.setInputFiles('.pic-library input[type="file"]', await ownPhoto(page));
  await expect(page.locator('.pic-used')).toHaveCount(1);
  await built(page);
  await page.waitForTimeout(1500); // the autosave waits a moment before it writes
  await page.close();
}

/** Holds the first picture decode of a reload until `decode`, like big photos on a phone. */
async function slowDecode(page: Page) {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap as (...a: unknown[]) => Promise<ImageBitmap>;
    let first = !sessionStorage.getItem('nodelay');
    window.createImageBitmap = (async (...a: unknown[]) => {
      if (first) {
        first = false;
        await new Promise((r) => window.addEventListener('decode', r, { once: true }));
      }
      return decode(...a);
    }) as typeof window.createImageBitmap;
  });
}

const fire = (page: Page, name: string) => page.evaluate((n) => void window.dispatchEvent(new Event(n)), name);

test('saved photos restored before the first build stay on their side', async ({ page, context }) => {
  await saveVisit(context);
  await holdBuilds(page);
  await open(page, '/#s=panel&p=e30%3D');
  await page.locator('#tab-pictures').click();
  await expect(page.locator('.pic-used')).toHaveCount(1); // restored, the first build still held
  await page.locator('#emptySamples').click();
  await fire(page, 'release');
  await built(page);
  await page.waitForTimeout(1500);
  expect(await cells(page)).toEqual(['mine.png => Front']);
  await page.reload();
  await page.locator('#tab-pictures').click();
  await expect(page.locator('.pic-cell')).toHaveCount(1);
  expect(await cells(page)).toEqual(['mine.png => Front']);
});

test('saved photos restored after the first build stay on their side', async ({ page, context }) => {
  await saveVisit(context);
  await slowDecode(page);
  await open(page, '/#s=panel&p=e30%3D');
  await built(page);
  await page.locator('#tab-pictures').click();
  await page.locator('#emptySamples').click();
  await fire(page, 'decode');
  await expect(page.locator('.pic-used')).toHaveCount(1);
  await page.waitForTimeout(1500);
  expect(await cells(page)).toEqual(['mine.png => Front']);
  await page.evaluate(() => sessionStorage.setItem('nodelay', '1')); // the reload decodes at once
  await page.reload();
  await page.locator('#tab-pictures').click();
  await expect(page.locator('.pic-cell')).toHaveCount(1);
  expect(await cells(page)).toEqual(['mine.png => Front']);
});

/** A one-side panel project, with or without a picture on its front. */
async function panelProject(page: Page, withPhoto: boolean) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#36c';
    ctx.fillRect(0, 0, 8, 8);
    return canvas.toDataURL().split(',')[1];
  });
  const file = await writeProject({
    shape: 'panel', params: {},
    photos: withPhoto ? [{ id: 'p', name: 'project.png', blob: new Blob([Buffer.from(png, 'base64')], { type: 'image/png' }) }] : [],
    slots: withPhoto ? { front: { photo: 'p', edit: {} } } : {},
  });
  return { name: 'x.lithobox', mimeType: 'application/octet-stream', buffer: Buffer.from(await file.arrayBuffer()) };
}

for (const withPhoto of [true, false]) {
  test(`a project ${withPhoto ? 'with' : 'without'} photos opened while the click waits is not overwritten`, async ({ page }) => {
    page.on('dialog', (d) => void d.accept());
    await holdBuilds(page);
    await open(page, '/?no3d#s=arc&p=e30%3D');
    const file = await panelProject(page, withPhoto);
    await page.locator('#tab-pictures').click();
    await page.locator('.pic-demo').click();
    await page.setInputFiles('#projectFile', file);
    await expect(page).toHaveURL(/#s=panel/);
    await fire(page, 'release');
    await built(page);
    await page.waitForTimeout(1500);
    expect(await cells(page)).toEqual(withPhoto ? ['project.png => Front'] : []);
  });
}

test('an own photo added while the click waits is kept, and a new click then fills the free side', async ({ page }) => {
  await holdBuilds(page);
  await open(page, '/#s=panel&p=e30%3D');
  await page.locator('#tab-pictures').click();
  await page.locator('.pic-demo').click();
  await page.setInputFiles('.pic-library input[type="file"]', await ownPhoto(page));
  await expect(page.locator('.pic-cell')).toHaveCount(1);
  await fire(page, 'release');
  await built(page);
  await page.waitForTimeout(1500);
  const own = await cells(page);
  // the waiting click was dropped: nothing but the user's photo, which no sample replaced
  expect(own).toEqual(['mine.png => UNUSED']);
  // a library with only unused photos: the empty preview's link still fills the side
  await page.locator('#emptySamples').click();
  await expect(page.locator('.pic-row.empty')).toHaveCount(0);
  expect(await cells(page)).toContain('mine.png => UNUSED');
});

test('a click during the rebuild after a failed first build waits for it', async ({ page }) => {
  await holdBuilds(page);
  await open(page, '/?no3d#s=arc&p=e30%3D');
  await fire(page, 'crash');
  await expect(page.locator('#statusError')).not.toBeEmpty();
  await fire(page, 'hold');
  await page.locator('#shapes [data-shape="panel"]').click();
  await expect(page.locator('body')).toHaveClass(/busy/);
  await page.locator('#tab-pictures').click();
  await page.locator('.pic-demo').click();
  await fire(page, 'release');
  await built(page);
  await expectFilled(page);
});
