// The JOL-146 accessibility fixes: file pickers reachable from the keyboard, names that
// survive the phone layout, live regions under the model, and Escape on About. Kept as a
// real test so later header and toolbar steps cannot silently undo them.
import { emulatePhone, expect, test, type Page } from './fixtures';
import { blockExternals, built, open } from './helpers';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

/** Focus a file button and press Enter, counting the calls it makes on its input's click. */
async function enterOpensInput(page: Page, button: string, input: string): Promise<number> {
  await page.evaluate((input) => {
    const el = document.querySelector<HTMLInputElement>(input)!;
    const w = window as unknown as { __fileClicks?: number; __restoreClick?: () => void };
    w.__fileClicks = 0;
    const original = el.click.bind(el);
    w.__restoreClick = () => {
      el.click = original;
    };
    el.click = () => {
      w.__fileClicks = (w.__fileClicks ?? 0) + 1;
    };
  }, input);
  await page.locator(button).focus();
  await page.keyboard.press('Enter');
  return page.evaluate(() => {
    const w = window as unknown as { __fileClicks?: number; __restoreClick?: () => void };
    const n = w.__fileClicks ?? 0;
    w.__restoreClick?.();
    return n;
  });
}

test('the file pickers are keyboard buttons over labelled hidden inputs', async ({ page }) => {
  await open(page, '/');
  await built(page);

  const pairs = [
    ['#projectOpen', '#projectFile'],
    ['#profileLoad', '#profileFile'],
    ['#feedbackShotAdd', '#feedbackShotFile'],
  ] as const;
  for (const [button, input] of pairs) {
    expect(await page.locator(button).evaluate((el) => el.tagName)).toBe('BUTTON');
    await expect(page.locator(input)).toHaveAttribute('aria-labelledby', button.slice(1));
    // the button is the only tab stop; the input is reached from script
    await expect(page.locator(input)).toHaveAttribute('tabindex', '-1');
  }

  expect(await enterOpensInput(page, '#projectOpen', '#projectFile')).toBe(1);

  // the slicer profile sits with the printer settings in step 3
  await page.locator('#tab-print').click();
  await page.locator('#profileBox summary').click();
  expect(await enterOpensInput(page, '#profileLoad', '#profileFile')).toBe(1);

  await page.locator('#feedbackOpen').click();
  await expect(page.locator('#feedback')).toHaveAttribute('open', '');
  expect(await enterOpensInput(page, '#feedbackShotAdd', '#feedbackShotFile')).toBe(1);
});

test('progress and failures are live regions, and About closes with Escape', async ({ page }) => {
  await open(page, '/');
  await built(page);

  await expect(page.locator('#status')).toHaveAttribute('role', 'status');
  await expect(page.locator('#statusError')).toHaveAttribute('role', 'alert');

  // the progress row keeps its one-line height when the text empties, so the canvas never jumps
  const before = await page.locator('#viewport').boundingBox();
  await page.evaluate(() => {
    document.getElementById('status')!.textContent = '';
  });
  const after = await page.locator('#viewport').boundingBox();
  expect(after).not.toBeNull();
  expect(before).not.toBeNull();
  expect(after!.height).toBe(before!.height);

  // while a build runs, the dot is a sized inline box before the text
  await page.evaluate(() => document.body.classList.add('busy'));
  const dot = await page.evaluate(() => {
    const s = getComputedStyle(document.getElementById('status')!, '::before');
    return [s.display, s.width, s.height];
  });
  expect(dot).toEqual(['inline-block', '8px', '8px']);
  await page.evaluate(() => document.body.classList.remove('busy'));

  await page.locator('#menuToggle').click();
  await page.locator('#about summary').click();
  await expect(page.locator('#about')).toHaveAttribute('open', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('#about')).not.toHaveAttribute('open', '');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('SUMMARY');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('names stay on phones and the status stays visible at full preview height', async ({ page }) => {
    await emulatePhone(page);
    await open(page, '/');
    await built(page);

    // the phone layout hides .btn-text, so the names have to come from aria-label
    await expect(page.locator('#feedbackOpen')).toHaveAttribute('aria-label', /Feedback/);
    await expect(page.locator('#about summary')).toHaveAttribute('aria-label', /About/);

    // the progress row keeps its one-line height on a phone too
    const withText = await page.locator('#status').boundingBox();
    await page.evaluate(() => {
      document.getElementById('status')!.textContent = '';
    });
    const withoutText = await page.locator('#status').boundingBox();
    expect(withoutText).not.toBeNull();
    expect(withText).not.toBeNull();
    expect(withoutText!.height).toBe(withText!.height);

    // drag the splitter down to full preview height by keyboard: the settings close
    await page.locator('#splitter').focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
    await expect(page.locator('body')).toHaveClass(/settings-closed/);

    const status = await page.locator('#status').boundingBox();
    const viewport = await page.locator('#viewport').boundingBox();
    const stage = await page.locator('.stage').boundingBox();
    expect(status).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(stage).not.toBeNull();
    // the status is inside the stage, below the preview, and nothing is clipped
    expect(status!.y + status!.height).toBeLessThanOrEqual(stage!.y + stage!.height + 1);
    expect(viewport!.y + viewport!.height).toBeLessThanOrEqual(status!.y + 1);
  });
});

test('the step tabs follow ARIA and the header and split buttons are named', async ({ page }) => {
  await open(page, '/');
  await built(page);

  const pairs = [
    ['#tab-design', '#step-design'],
    ['#tab-pictures', '#step-pictures'],
    ['#tab-print', '#step-print'],
  ] as const;
  for (const [tab, panel] of pairs) {
    await expect(page.locator(tab)).toHaveAttribute('aria-controls', panel.slice(1));
    await expect(page.locator(panel)).toHaveAttribute('role', 'tabpanel');
    await expect(page.locator(panel)).toHaveAttribute('aria-labelledby', tab.slice(1));
  }

  await expect(page.locator('#menuToggle')).toHaveAccessibleName('Menu');
  await expect(page.locator('#langButton')).toHaveAccessibleName(/Language/);
  await expect(page.locator('#exportSplit')).toHaveAccessibleName(/Other formats/);

  const selected = async (id: string) => {
    await expect(page.locator(id)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(id)).toBeFocused();
    for (const [tab] of pairs) {
      await expect(page.locator(tab)).toHaveAttribute('tabindex', tab === id ? '0' : '-1');
    }
  };

  await page.locator('#tab-design').focus();
  await page.keyboard.press('ArrowRight');
  await selected('#tab-pictures');
  await page.keyboard.press('ArrowLeft');
  await selected('#tab-design');
  await page.keyboard.press('ArrowLeft');
  await selected('#tab-print');
  await page.keyboard.press('Home');
  await selected('#tab-design');
  await page.keyboard.press('End');
  await selected('#tab-print');
});
