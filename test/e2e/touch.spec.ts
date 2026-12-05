// The touch layer (Chromium matches (any-pointer: coarse) and (hover: none) with
// hasTouch) must not move the controls it makes visible or resize.
import { expect, test } from './fixtures';
import { blockExternals, built, loadSamples, open } from './helpers';

test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

test('on touch the picture delete button sits on its thumbnail and header controls clear 44 px', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  // the delete button is hover-only in the stylesheet, so on touch it is always
  // visible: it must stay on the thumbnail's top right corner
  const cell = page.locator('.pic-cell').first();
  const canvas = cell.locator('canvas');
  const del = cell.locator('.pic-del');
  await expect(del).toBeVisible();
  const delBox = await del.boundingBox();
  const canvasBox = await canvas.boundingBox();
  expect(delBox).toBeTruthy();
  expect(canvasBox).toBeTruthy();
  expect(delBox!.y).toBeGreaterThanOrEqual(canvasBox!.y);
  expect(delBox!.y).toBeLessThanOrEqual(canvasBox!.y + canvasBox!.height);
  expect(delBox!.x).toBeGreaterThanOrEqual(canvasBox!.x);
  expect(delBox!.x + delBox!.width).toBeLessThanOrEqual(canvasBox!.x + canvasBox!.width + 1);

  // on a phone "What's new" sits in the header menu: the menu button and the entry are 44 px on touch
  await expect(page.locator('#version')).toBeHidden();
  const toggle = await page.locator('#menuToggle').boundingBox();
  expect(toggle!.width).toBeGreaterThanOrEqual(44);
  expect(toggle!.height).toBeGreaterThanOrEqual(44);
  await page.locator('#menuToggle').click();
  const entry = await page.locator('.menu-changes').boundingBox();
  expect(entry).toBeTruthy();
  expect(entry!.height).toBeGreaterThanOrEqual(44);
});

test('on touch the empty library says Choose photos and the photo step reaches its touch sizes', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await page.locator('#tab-pictures').click();

  // the empty state leads with the action the device has, and says how sides fill
  await expect(page.locator('.pic-empty')).toHaveText('Choose photos');
  await expect(page.locator('.pic-fills')).toBeVisible();

  await loadSamples(page);
  // library cells grow from 56 to 72+ px
  const cell = await page.locator('.pic-cell canvas').first().boundingBox();
  expect(cell).toBeTruthy();
  expect(cell!.width).toBeGreaterThanOrEqual(71);

  // the chooser is a scrollable sheet of 64 px items that says which photos are used
  await page.locator('.pic-actions').first().getByRole('button', { name: 'Change' }).click();
  const choice = page.locator('.pic-choice').first();
  const box = await choice.locator('canvas').boundingBox();
  expect(box).toBeTruthy();
  expect(box!.width).toBeGreaterThanOrEqual(63);
  await expect(choice.locator('.pic-used')).toBeVisible();
});

test('the undo toast sits above the download bar and covers no button of it', async ({ page }) => {
  await open(page, '/');
  await built(page);
  await loadSamples(page);

  // clearing a side opens the undo toast
  await page.locator('.pic-actions button[title="Clear this side"]').first().click();
  const toast = page.locator('.pic-toast');
  await expect(toast).toBeVisible();
  const toastBox = await toast.boundingBox();
  const barBox = await page.locator('.outbar').boundingBox();
  expect(toastBox).toBeTruthy();
  expect(barBox).toBeTruthy();
  expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(barBox!.y + 1);

  // a tap where the Download button sits reaches the button, not the toast
  const dl = await page.locator('#export3mf').boundingBox();
  expect(dl).toBeTruthy();
  const hit = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return el?.closest('button')?.id ?? '';
  }, [dl!.x + dl!.width / 2, dl!.y + dl!.height / 2]);
  expect(hit).toBe('export3mf');

  // the split arrow opens the other formats; the toast still follows the bar
  await page.locator('#exportSplit').click();
  await expect(page.locator('#exportMenu')).toBeVisible();
  await page.waitForTimeout(700);
  const toast2 = await toast.boundingBox();
  const bar2 = await page.locator('.outbar').boundingBox();
  expect(toast2).toBeTruthy();
  expect(bar2).toBeTruthy();
  expect(toast2!.y + toast2!.height).toBeLessThanOrEqual(bar2!.y + 1);
  for (const id of ['exportPlain', 'exportStl']) {
    const b = await page.locator(`#${id}`).boundingBox();
    expect(b).toBeTruthy();
    const reached = await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null;
      return el?.closest('button')?.id ?? '';
    }, [b!.x + b!.width / 2, b!.y + b!.height / 2]);
    expect(reached).toBe(id);
  }
});

// The open phone preview has its own visible fold button: a tap folds it, and the
// strip it leaves in its place opens it again.
test.describe('phone preview fold', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the open preview folds with its button and the strip opens it again', async ({ page }) => {
    await open(page, '/');
    await built(page);

    const fold = page.locator('#previewFold');
    await expect(fold).toBeVisible();
    const box = await fold.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await fold.click();
    await expect(page.locator('body')).toHaveClass(/preview-folded/);
    await expect(fold).toBeHidden();
    await expect(page.locator('#viewport')).toHaveCSS('display', 'none');
    // focus moves to the strip that opens it again, so keyboard users stay in place
    await expect(page.locator('#foldPreview')).toBeFocused();

    await page.locator('#foldPreview').click();
    await expect(page.locator('body')).not.toHaveClass(/preview-folded/);
    await expect(fold).toBeVisible();
  });
});
