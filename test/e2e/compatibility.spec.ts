import { existsSync } from 'node:fs';
import { readProject } from '../../src/export/project';
import { APP, expect, freshPage, test, type Page } from './fixtures';
import { armBuild, blockExternals, built, download, open, setNumber } from './helpers';
import {
  browserPhoto, browserPictures, browserState, classicHeartLink, gradientPng, photoName, savedEdit, versionOneProject,
} from './compatibility-fixtures';

test.beforeEach(async ({ page }) => {
  await blockExternals(page);
});

function acceptDialogs(page: Page): string[] {
  const alerts: string[] = [];
  page.on('dialog', async (dialog) => {
    if (dialog.type() === 'alert') alerts.push(dialog.message());
    await dialog.accept();
  });
  return alerts;
}

async function openProject(page: Page, buffer: Buffer): Promise<void> {
  await armBuild(page);
  await page.setInputFiles('#projectFile', { name: 'fixture.lithobox', mimeType: 'application/octet-stream', buffer });
  await built(page);
}

async function expectShape(page: Page, id: string): Promise<void> {
  await expect(page.locator(`#shapes .shape[data-shape="${id}"]`)).toHaveAttribute('aria-checked', 'true');
}

async function expectPhotos(page: Page, withPhoto: boolean): Promise<void> {
  await expect(page.locator('.pic-grid .pic-cell')).toHaveCount(withPhoto ? 1 : 0);
  const placed = page.locator('.pic-row:not(.empty)');
  await expect(placed).toHaveCount(withPhoto ? 1 : 0);
  if (withPhoto) await expect(placed).toContainText(photoName);
}

async function saveProject(page: Page, shape: string) {
  const file = await download(page, '#saveProject', `lithobox-${shape}.lithobox`);
  const { project, missing } = await readProject(new Blob([new Uint8Array(file)]));
  expect(missing).toBe(0);
  expect(project.shape).toBe(shape);
  const photos = await Promise.all(project.photos.map(async ({ id, name, blob }) => ({
    id, name, type: blob.type, bytes: Buffer.from(await blob.arrayBuffer()),
  })));
  return { file, params: project.params, photos, slots: project.slots };
}

function expectSavedPhoto(saved: Awaited<ReturnType<typeof saveProject>>, edit = savedEdit, slot = 'front'): void {
  expect(saved.photos).toEqual([{ id: expect.any(String), name: photoName, type: 'image/png', bytes: gradientPng }]);
  expect(saved.slots).toEqual({ [slot]: { photo: saved.photos[0].id, edit } });
}

for (const kind of ['no photos', 'one photo', 'missing photo'] as const) {
  const contents = kind === 'missing photo' ? 'a missing photo' : kind;
  test(`a version 1 project with ${contents} can be edited, saved and reopened`, async ({ page, browser, context }) => {
    const withPhoto = kind !== 'no photos';
    const shape = withPhoto ? 'box' : 'ornament';
    const width = withPhoto ? 'panelWidth' : 'ornamentSize';
    const unchanged = withPhoto ? { panelHeight: 115 } : { outline: 'heart', heartFlat: 12, ornamentStand: 'none' };

    const alerts = acceptDialogs(page);
    await open(page, '/?no3d');
    await built(page);
    await openProject(page, await versionOneProject(kind));
    await expectShape(page, shape);
    await expect(page.locator(`#p-${width}`)).toHaveValue('105');
    await expectPhotos(page, withPhoto);
    if (kind === 'missing photo') {
      await expect.poll(() => alerts).toEqual(['Photos that could not be read and were left out: 1']);
    } else {
      expect(alerts).toEqual([]);
    }

    await setNumber(page, width, 110);
    const edited = await saveProject(page, shape);
    expect(edited.params).toMatchObject({ [width]: 110, ...unchanged });
    if (withPhoto) {
      expectSavedPhoto(edited);
    } else {
      expect(edited.photos).toEqual([]);
      expect(edited.slots).toEqual({});
    }

    await page.close();
    const second = await freshPage(browser, context);
    try {
      await blockExternals(second.page);
      const reopenAlerts = acceptDialogs(second.page);
      await second.page.goto(`${APP}/?no3d`);
      await built(second.page);
      await expectPhotos(second.page, false);
      await openProject(second.page, edited.file);
      await expectShape(second.page, shape);
      await expect(second.page.locator(`#p-${width}`)).toHaveValue('110');
      await expectPhotos(second.page, withPhoto);
      const reopened = await saveProject(second.page, shape);
      expect(reopened.params).toEqual(edited.params);
      expect(reopened.slots).toEqual(edited.slots);
      expect(reopened.photos).toEqual(edited.photos);
      expect(reopenAlerts).toEqual([]);
    } finally {
      await second.close();
    }
  });
}

async function seedBrowserState(page: Page, settings: Record<string, string>): Promise<void> {
  // Seed the same origin before the app starts. This avoids writes from a running app racing the fixture.
  await page.route('**/__compatibility_fixture__', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await open(page, '/__compatibility_fixture__');
  await page.evaluate(async ({ settings, photo, pictures }) => {
    for (const [key, value] of Object.entries(settings)) localStorage.setItem(key, value);
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('lithobox', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('photos', { keyPath: 'id' });
        request.result.createObjectStore('kv');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['photos', 'kv'], 'readwrite');
        tx.objectStore('photos').put({
          id: photo.id, name: photo.name, blob: new Blob([new Uint8Array(photo.bytes)], { type: photo.type }),
        });
        tx.objectStore('kv').put(pictures, 'pictures');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }, { settings, photo: browserPhoto, pictures: browserPictures });
}

for (const source of ['classic', 'current'] as const) {
  test(`a returning visitor can edit version 1 browser state from the ${source} app`, async ({ page }) => {
    const settings = browserState[source];
    await seedBrowserState(page, settings);
    await open(page, '/?no3d');
    await built(page);
    await page.locator('#designIntroOk').click();
    await expectShape(page, settings.shape);
    await expect(page.locator('#p-panelWidth')).toHaveValue('105');
    await expectPhotos(page, true);

    await setNumber(page, 'panelWidth', 110);
    await open(page, '/?no3d');
    await built(page);
    await expect(page.locator('#p-panelWidth')).toHaveValue('110');
    await expectPhotos(page, true);
    const saved = await saveProject(page, settings.shape);
    expect(saved.params).toMatchObject(source === 'classic'
      ? { panelWidth: 110, panelHeight: 115 }
      : { panelWidth: 110, lighting: 'plain' });
    expectSavedPhoto(saved);
  });
}

test('a classic heart share link restores its settings and can be edited', async ({ page }) => {
  await open(page, classicHeartLink);
  await built(page);
  await expectShape(page, 'ornament');
  await expect(page.locator('#p-ornamentSize')).toHaveValue('105');
  await expect(page.locator('#p-heartFlat')).toHaveValue('12');
  await expect(page).toHaveURL(/#s=ornament&p=/);
  await setNumber(page, 'ornamentSize', 110);
  await page.reload();
  await built(page);
  await expect(page.locator('#p-ornamentSize')).toHaveValue('110');
  await expect(page.locator('#p-heartFlat')).toHaveValue('12');
});

test('the frozen classic app hands browser settings and photos to the current app', async ({ page }) => {
  test.skip(
    !process.env.GITHUB_ACTIONS && !process.env.E2E_CDP_ENDPOINT && !existsSync(new URL('../../dist/classic/index.html', import.meta.url)),
    'Build /classic/ with scripts/build-classic.sh to run the real handoff locally.',
  );
  await open(page, '/classic' + classicHeartLink);
  const classicStatus = page.locator('#status');
  await expect(classicStatus).toHaveText(/\bin \d+ ms/i);
  const width = page.locator('#p-panelWidth');
  await width.fill('108');
  await width.press('Enter');
  await page.locator('#tab-pictures').click();
  await page.setInputFiles('.pic-library input[type="file"]', { name: photoName, mimeType: 'image/png', buffer: gradientPng });
  await expectPhotos(page, true);

  // Classic writes the photo first and debounces the placement. Wait for the saved placement.
  await expect.poll(() => page.evaluate(() => new Promise<unknown>((resolve, reject) => {
    const request = indexedDB.open('lithobox', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const state = db.transaction('kv').objectStore('kv').get('pictures');
      state.onsuccess = () => { db.close(); resolve(state.result); };
      state.onerror = () => { db.close(); reject(state.error); };
    };
  }))).toMatchObject({
    order: [expect.any(String)],
    slots: { front: { photo: expect.any(String) } },
  });
  // The switch normally carries the share hash. Drop it to exercise localStorage restoration.
  await page.evaluate(() => history.replaceState(null, '', location.pathname));
  await page.locator('#classicSwitch').click();
  await expect(page).toHaveURL((url) => url.pathname === '/' && url.hash.startsWith('#s=ornament'));
  await built(page);
  if (await page.locator('#designIntro').isVisible()) await page.locator('#designIntroOk').click();
  await expectShape(page, 'ornament');
  await expect(page.locator('#p-ornamentSize')).toHaveValue('108');
  await expect(page.locator('#p-heartFlat')).toHaveValue('12');
  await expectPhotos(page, true);

  await setNumber(page, 'ornamentSize', 110);
  const saved = await saveProject(page, 'ornament');
  expect(saved.params).toMatchObject({ ornamentSize: 110, heartFlat: 12, outline: 'heart', ornamentStand: 'none' });
  expectSavedPhoto(saved, { ...savedEdit, zoom: 1, offsetX: 0, rotation: 0, exposure: 0 }, 'picture');
});
