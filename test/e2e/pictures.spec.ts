// The photo step's touch-critical paths must also work with plain clicks:
// removing a photo or clearing a side is undoable, and a placed photo moves
// to another side without drag and drop.
import { expect, test, type Page } from './fixtures';
import { armBuild, blockExternals, built, light, loadSamples, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('deleting a photo shows an undo toast that restores the photo and its placements', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  const cells = page.locator('.pic-cell');
  const before = await cells.count();
  expect(before).toBeGreaterThan(1);

  await armBuild(page);
  // on a hover-capable device the delete button appears on the cell's hover state
  await cells.first().hover();
  await cells.first().locator('.pic-del').click();

  // the library lost the photo and the side it was on lost its picture
  await expect(cells).toHaveCount(before - 1);
  await expect(page.locator('.pic-row.empty')).toHaveCount(1);

  // the toast names what went and offers Undo; it lives a few seconds, so act on it now
  const toast = page.locator('.pic-toast');
  await expect(toast).toContainText(/Photo removed from the \S+ side\./);
  await armBuild(page);
  await toast.getByRole('button', { name: 'Undo' }).click();
  await built(page);

  await expect(cells).toHaveCount(before);
  await expect(page.locator('.pic-row.empty')).toHaveCount(0);
  await expect(page.locator('.pic-toast')).toHaveCount(0);
  // the photo is back in the browser's storage too, not only on the screen. The
  // autosave debounces, so first let the undo's own write fire, then confirm it
  // really landed in IndexedDB: a reload before that restores the pre-undo state
  await page.waitForTimeout(700);
  await page.waitForFunction(
    async (n) => {
      // one connection for every poll: opening IndexedDB hundreds of times throttles the browser
      const w = window as unknown as { __e2eDb?: Promise<IDBDatabase | null> };
      w.__e2eDb ??= new Promise((res) => {
        const r = indexedDB.open('lithobox');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      });
      const db = await w.__e2eDb;
      if (!db) return false;
      const read = (store: string, fn: (s: IDBObjectStore) => IDBRequest) =>
        new Promise<unknown>((res) => {
          const req = fn(db.transaction(store, 'readonly').objectStore(store));
          req.onsuccess = () => res(req.result);
          req.onerror = () => res(null);
        });
      const photos = (await read('photos', (s) => s.count())) as number | null;
      const state = (await read('kv', (s) => s.get('pictures'))) as { order?: string[] } | null;
      return !!photos && photos >= n && !!state && !!state.order && state.order.length >= n;
    },
    before,
    // the fine-detail refine that follows the undo can block the page for many
    // seconds on a loaded machine, so the poll needs a generous budget
    { timeout: 60_000 },
  );
  await page.reload();
  await built(page);
  await page.locator('#tab-pictures').click();
  await expect(cells).toHaveCount(before);
});

test('clearing a side shows an undo toast that restores its photo', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  await page.locator('.pic-actions button[title="Clear this side"]').first().click();
  await expect(page.locator('.pic-row.empty')).toHaveCount(1);
  const toast = page.locator('.pic-toast');
  await expect(toast).toContainText(/Photo removed from the \S+ side\./);

  await armBuild(page);
  await toast.getByRole('button', { name: 'Undo' }).click();
  await built(page);

  await expect(page.locator('.pic-row.empty')).toHaveCount(0);
});

test('one side\'s adjustments go to all sides, and one Undo takes them back', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  const rows = page.locator('.pic-row');
  const exposure = page.getByLabel('Exposure');
  const edit = (row: number) => rows.nth(row).getByRole('button', { name: 'Edit', exact: true }).click();
  await edit(0);
  await armBuild(page);
  await exposure.fill('1');
  await built(page);
  await armBuild(page);
  await page.getByRole('button', { name: 'Use on all sides' }).click();
  await built(page);
  await edit(1);
  await expect(exposure).toHaveValue('1');

  await armBuild(page);
  await page.locator('.pic-toast').getByRole('button', { name: 'Undo' }).click();
  await built(page);
  await expect(exposure).toHaveValue('0');
  await edit(0);
  await expect(exposure).toHaveValue('1');
});

test('a placed photo moves to another side through Move to...', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  // each side's text says which photo sits on it: the sample photos carry the side's name
  const rows = page.locator('.pic-row');
  const photo = (i: number) => rows.nth(i).locator('.pic-text span').textContent();
  const first = await photo(0);
  const second = await photo(1);
  expect(first).toBeTruthy();
  expect(second).toBeTruthy();
  expect(first!).not.toBe(second!);

  // the non-drag swap: Move to... lists the other sides
  await rows.nth(0).getByRole('button', { name: 'Move to...' }).click();
  const menu = rows.nth(0).locator('.pic-move');
  await expect(menu).toBeVisible();
  const target = await rows.nth(1).locator('.pic-text strong').textContent();
  await armBuild(page);
  await menu.getByRole('button', { name: target!, exact: true }).click();
  await built(page);

  await expect(menu).toHaveCount(0);
  // the two sides swapped their photos, crops included
  expect(await photo(0)).toBe(second);
  expect(await photo(1)).toBe(first);
});

test('moving to a cleared side by keyboard leaves the source empty', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  const rows = page.locator('.pic-row');
  const source = rows.nth(0);
  const target = rows.nth(1);
  const name = await source.locator('.pic-text span').innerText();
  const side = await target.locator('.pic-text strong').innerText();
  const count = await page.locator('.pic-cell').count();
  await target.locator('button[title="Clear this side"]').press('Enter');
  await expect(target).toHaveClass(/empty/);
  await source.getByRole('button', { name: 'Move to...' }).press('Enter');
  await armBuild(page);
  await source.locator('.pic-move').getByRole('button', { name: side, exact: true }).press('Enter');
  await built(page);
  await expect(source).toHaveClass(/empty/);
  await expect(target.locator('.pic-text span')).toHaveText(name);
  await expect(page.locator('.pic-cell')).toHaveCount(count);
});

test('undoing deletion of a parked photo restores its side and crop when the box returns', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);
  const names = page.locator('.pic-row .pic-text span');
  const original = await names.allTextContents();
  expect(original.length).toBeGreaterThan(1);
  const second = page.locator('.pic-row').nth(1);
  const zoom = second.getByRole('slider', { name: /Zoom/ });
  await second.getByRole('button', { name: 'Edit', exact: true }).click();
  await zoom.fill('1.75');
  await second.getByRole('button', { name: 'Done', exact: true }).click();

  const switchShape = async (shape: string) => {
    await page.locator('#tab-design').click();
    await armBuild(page);
    await page.locator(`#shapes [data-shape="${shape}"]`).click();
    await built(page);
    await page.locator('#tab-pictures').click();
  };
  await switchShape('panel');
  await expect(names).toHaveCount(1);
  const front = await names.first().textContent();
  const cells = page.locator('.pic-cell');
  await expect(cells).toHaveCount(original.length);
  const parked = cells.nth(1);
  await expect(parked).toHaveAttribute('title', original[1]);
  await expect(parked.locator('.pic-used')).toHaveCount(0);
  await parked.hover();
  await parked.locator('.pic-del').click();
  await expect(cells).toHaveCount(original.length - 1);
  await armBuild(page);
  await page.locator('.pic-toast button').click();
  await built(page);
  await expect(cells).toHaveCount(original.length);
  await expect(names).toHaveText([front!]);

  await switchShape('box');
  await expect(names).toHaveText(original);
  await second.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(zoom).toHaveValue('1.75');
});

test('Remove all drops the pending undo toast', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  // a pending Undo must not outlive the wipe it would corrupt
  await page.locator('.pic-actions button[title="Clear this side"]').first().click();
  await expect(page.locator('.pic-toast')).toBeVisible();
  await page.locator('.pic-clear-all').click();
  await expect(page.locator('.pic-toast')).toHaveCount(0);
  // and the wipe really happened
  await expect(page.locator('.pic-cell')).toHaveCount(0);
  await expect(page.locator('.pic-empty')).toBeVisible();
});

// An Undo puts placements back under the sides they had, so it must not survive a change of
// sides. The toast lives about six idle seconds, so a short wait tells "dropped" from "expired".
// Each step waits for the sides it expects: a build still finishing can fill the status line
// early, so a finished build alone does not prove the new shape is on screen.
test.describe('a change of sides drops the pending undo toast', () => {
  const BOX = ['Front', 'Right', 'Back', 'Left', 'Top'];
  const sides = (page: Page) => page.locator('.pic-row .pic-text strong');
  const used = (page: Page, name: string) => page.locator(`.pic-cell[title="${name}"] .pic-used`);
  const switchShape = async (page: Page, shape: string, expected: string[]) => {
    await page.locator('#tab-design').click();
    await armBuild(page);
    await page.locator(`#shapes [data-shape="${shape}"]`).click();
    await built(page);
    await page.locator('#tab-pictures').click();
    await expect(sides(page)).toHaveText(expected);
  };

  test('after deleting a photo parked on a side that another parked photo then fills', async ({ page }) => {
    await open(page, light('/'));
    await built(page);
    await loadSamples(page);
    await expect(sides(page)).toHaveText(BOX);
    // without the top picture, the Top photo waits parked for the next free side
    await page.locator('#tab-design').click();
    await armBuild(page);
    await page.locator('#p-topPanel').uncheck();
    await built(page);
    await page.locator('#tab-pictures').click();
    await expect(sides(page)).toHaveText(BOX.slice(0, 4));
    await switchShape(page, 'panel', ['Front']);
    await expect(used(page, 'Back')).toHaveCount(0);
    const back = page.locator('.pic-cell[title="Back"]');
    await back.hover();
    await back.locator('.pic-del').click();
    await expect(back).toHaveCount(0);
    const toast = page.locator('.pic-toast');
    await expect(toast).toBeVisible();

    // back on the box, the parked Top photo takes the free Back side
    await switchShape(page, 'box', BOX.slice(0, 4));
    await expect(page.locator('.pic-row .pic-text span')).toHaveText(['Front', 'Right', 'Top', 'Left']);
    await expect(toast).toHaveCount(0, { timeout: 1000 });
    await expect(used(page, 'Top')).toHaveText('Back');
    await expect(back).toHaveCount(0);
  });

  test('after clearing a side the new shape does not have', async ({ page }) => {
    await open(page, light('/'));
    await built(page);
    await loadSamples(page);
    await expect(sides(page)).toHaveText(BOX);
    const backRow = page.locator('.pic-row').nth(2);
    await backRow.locator('button[title="Clear this side"]').click();
    await expect(backRow).toHaveClass(/empty/);
    await expect(used(page, 'Back')).toHaveCount(0);
    const toast = page.locator('.pic-toast');
    await expect(toast).toBeVisible();

    await switchShape(page, 'panel', ['Front']);
    await expect(toast).toHaveCount(0, { timeout: 1000 });
    await expect(used(page, 'Back')).toHaveCount(0);
    // the cleared side stays cleared when the box returns
    await switchShape(page, 'box', BOX);
    await expect(backRow).toHaveClass(/empty/);
    await expect(used(page, 'Back')).toHaveCount(0);
  });
});

test('the Move to... menu closes when its side is emptied', async ({ page }) => {
  await open(page, light('/'));
  await built(page);
  await loadSamples(page);

  const rows = page.locator('.pic-row');
  await rows.nth(0).getByRole('button', { name: 'Move to...' }).click();
  await expect(rows.nth(0).locator('.pic-move')).toBeVisible();
  await rows.nth(0).locator('button[title="Clear this side"]').click();
  await expect(rows.nth(0)).toHaveClass(/empty/);
  await expect(rows.nth(0).locator('.pic-move')).toHaveCount(0);
});
