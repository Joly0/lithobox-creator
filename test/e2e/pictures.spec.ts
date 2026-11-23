// The photo step's touch-critical paths must also work with plain clicks:
// removing a photo or clearing a side is undoable, and a placed photo moves
// to another side without drag and drop.
import { expect, test } from './fixtures';
import { armBuild, blockExternals, built, loadSamples, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('deleting a photo shows an undo toast that restores the photo and its placements', async ({ page }) => {
  await open(page, '/');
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
  await open(page, '/');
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

test('a placed photo moves to another side through Move to...', async ({ page }) => {
  await open(page, '/');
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

test('Remove all drops the pending undo toast', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await open(page, '/');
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

test('the Move to... menu closes when its side is emptied', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  const rows = page.locator('.pic-row');
  await rows.nth(0).getByRole('button', { name: 'Move to...' }).click();
  await expect(rows.nth(0).locator('.pic-move')).toBeVisible();
  await rows.nth(0).locator('button[title="Clear this side"]').click();
  await expect(rows.nth(0)).toHaveClass(/empty/);
  await expect(rows.nth(0).locator('.pic-move')).toHaveCount(0);
});
