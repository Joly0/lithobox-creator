// Test entry for the core-feature suite.
//
// Normally each test gets its own browser that Playwright launches (CI, developer
// machines). Some containers cannot launch the bundled Chromium because system
// libraries are missing and cannot be installed; there the suite can instead
// verify against an external Chrome over the DevTools protocol. Set E2E_CDP_ENDPOINT
// (for example http://localhost:9222, an adb-forwarded emulator Chrome) and every
// test connects to that browser.
//
// That Chrome (a phone, say) has one shared profile, so the CDP mode clears the
// app's local storage and IndexedDB before each test, and the suite must run with
// a single worker (the storage is shared between parallel tests).
import { test as base, expect, chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';

const endpoint = process.env.E2E_CDP_ENDPOINT;
// The app under test. CDP mode can override it with E2E_CDP_APP, for example when the
// shared emulator's port forwards are owned by several worktrees at once and each
// serves the app on its own port.
export const APP = process.env.E2E_CDP_APP ?? 'http://localhost:4173';
export type { Page } from '@playwright/test';

/** Empty the app's storage in this profile, so tests stay independent. */
async function clearStorage(page: Page): Promise<void> {
  await page.goto(`${APP}/`);
  await page.evaluate(() => {
    try {
      localStorage.clear();
    } catch {
      /* private mode */
    }
    // wait for the deletion where possible: a database another tab still holds open
    // fires "blocked" instead, and the timeout makes sure the wait always ends
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };
      setTimeout(finish, 300);
      try {
        const req = indexedDB.deleteDatabase('lithobox');
        req.onsuccess = req.onerror = req.onblocked = finish;
      } catch {
        finish();
      }
    });
  });
  // leave the app page, so a test's first open() (even one that only adds a hash,
  // like a share link) is a full document load: the app reads the hash at startup,
  // a fragment-only navigation would not run that code again
  await page.goto('about:blank');
}

export const test = endpoint
  ? base.extend({
      browser: async ({}, use) => {
        const browser = await chromium.connectOverCDP(endpoint);
        await use(browser);
        // closing a connected browser only disconnects: the shared Chrome keeps running
        await browser.close();
      },
      // the external Chrome cannot create new browser contexts: use its default one
      context: async ({ browser }, use) => {
        await use(browser.contexts()[0]);
      },
      page: async ({ context }, use) => {
        const page = await context.newPage();
        // the shared Chrome speaks whatever its owner set: pin the locale, so the
        // suite's text assertions and the app's language detection see English
        const session = await context.newCDPSession(page);
        await session.send('Emulation.setLocaleOverride', { locale: 'en-US' });
        // the shared Chrome also keeps its own size (a phone emulator's, say): pin
        // the config's 1280x900 desktop viewport, so the layout matches CI and the
        // local check is not silently phone-only; emulatePhone() overrides it
        await session.send('Emulation.setDeviceMetricsOverride', {
          width: 1280,
          height: 900,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await clearStorage(page);
        await use(page);
        await page.close();
      },
    })
  : base;

export { expect };

/** A page with empty storage: an isolated context normally, a cleared tab in CDP mode. */
export async function freshPage(
  browser: Browser,
  context: BrowserContext,
): Promise<{ page: Page; close: () => Promise<void> }> {
  if (endpoint) {
    const page = await context.newPage();
    // the same pinned locale and desktop viewport as the page fixture above
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setLocaleOverride', { locale: 'en-US' });
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    // give a just-closed page's IndexedDB connection time to drop before clearing
    await page.waitForTimeout(300);
    await clearStorage(page);
    return { page, close: async () => void (await page.close()) };
  }
  const fresh = await browser.newContext();
  const page = await fresh.newPage();
  return { page, close: async () => void (await fresh.close()) };
}

/** Phone-sized viewport. Normally the test's context sets it; over CDP it needs emulation. */
export async function emulatePhone(page: Page): Promise<void> {
  if (!endpoint) return;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
}

/**
 * Tablet-or-desktop-sized viewport, for the UI the phone layout hides (the Rate tab).
 * Normally the config's 1280x900 viewport applies; over CDP it needs emulation.
 */
export async function emulateWide(page: Page): Promise<void> {
  if (!endpoint) return;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
}
