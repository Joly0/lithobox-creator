// Keeps the user's work in this browser between visits: settings in localStorage, photos
// (original files) and their placements in IndexedDB. Nothing leaves the computer. Every
// photo write reports whether its transaction committed, including in private windows.

import type { PictureEdit } from '../litho/image';
import { resolveShapeId } from '../shapes';
import { heartToOrnament } from '../shapes/ornament/legacy';
import type { ParamValues } from '../core/types';

const DB = 'lithobox';
const PHOTOS = 'photos';
const KV = 'kv';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(PHOTOS, { keyPath: 'id' });
        req.result.createObjectStore(KV);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export interface StoredPhoto {
  id: string;
  name: string;
  blob: Blob;
}

type SavedSlots = Record<string, { photo: string; edit: PictureEdit }>;
export interface PictureState {
  order: string[];
  slots: SavedSlots;
  parked?: SavedSlots;
}

// WebKit drops every IndexedDB write started while the page is going away, even a
// committed one. localStorage is synchronous, so the last placements also go there.
// One entry per library generation: a tab still on an older library must not replace
// the only copy of the current library's crops.
const LEAVING = 'pictures.leaving.';

function leavingEntries(): [key: string, value: string | null][] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(LEAVING))
      .map((key) => [key, localStorage.getItem(key)]);
  } catch {
    return [];
  }
}

/** Keep placements of the library committed as `generation` until the next save commits. */
export function keepPlacements(state: PictureState, generation: string): void {
  try {
    localStorage.setItem(LEAVING + generation, JSON.stringify(state));
  } catch {
    /* storage blocked */
  }
}

/** Placements kept on page hide, unless another library was saved since. */
function keptPlacements(generation: string): PictureState | undefined {
  try {
    return generation ? (JSON.parse(localStorage.getItem(LEAVING + generation) ?? 'null') ?? undefined) : undefined;
  } catch {
    return undefined;
  }
}

/** Keep the version 1 stores and the classic app's 'pictures' record compatible. */
export async function loadPictures(): Promise<{
  photos: StoredPhoto[];
  state?: PictureState;
  generation: string;
} | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const tx = d.transaction([PHOTOS, KV], 'readonly');
      const photos = tx.objectStore(PHOTOS).getAll();
      const state = tx.objectStore(KV).get('pictures');
      tx.oncomplete = () => {
        const generation = state.result?.generation ?? '';
        resolve({ photos: photos.result, state: keptPlacements(generation) ?? state.result, generation });
      };
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface PictureSnapshot {
  photos: StoredPhoto[];
  state: PictureState;
}

interface PhotoDelta {
  generation: string;
  put: StoredPhoto[];
  remove: string[];
}

/** Return the committed library generation, or null on failure, including a late quota abort. */
export async function savePictures({ photos, state }: PictureSnapshot, delta?: PhotoDelta): Promise<string | null> {
  const superseded = leavingEntries();
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const tx = d.transaction([PHOTOS, KV], 'readwrite');
      const store = tx.objectStore(PHOTOS);
      const kv = tx.objectStore(KV);
      let generation = delta?.generation ?? '';
      tx.oncomplete = () => {
        // This save is newer than the placements kept before it, but not than any
        // another tab has kept in the meantime.
        for (const [key, value] of superseded) if (localStorage.getItem(key) === value) localStorage.removeItem(key);
        resolve(generation);
      };
      tx.onabort = () => resolve(null);

      const write = (current?: string) => {
        try {
          // Another tab may even have replaced a photo under the same ID. Only
          // reuse originals checked in this transaction against our last commit.
          const replace = !delta || !current || current !== delta.generation;
          if (replace) store.clear();
          else for (const id of delta.remove) store.delete(id);
          for (const photo of replace ? photos : delta.put) store.put(photo);
          if (replace || delta.put.length || delta.remove.length) {
            generation = crypto.getRandomValues(new Uint32Array(4)).join('-');
          }
          // An older tab replaces this record without the optional generation.
          // The next save then writes its own originals with the matching crops.
          kv.put({ ...state, generation }, 'pictures');
          // On page hide we cannot wait for the generation read or auto-commit.
          if (!delta) tx.commit?.();
        } catch {
          // A synchronous error must roll back earlier requests too.
          tx.abort();
        }
      };
      if (delta) {
        const check = kv.get('pictures');
        check.onsuccess = () => write(check.result?.generation);
      } else write();
    } catch {
      resolve(null);
    }
  });
}

// ---------------------------------------------------------------- settings

// one entry per shape; the box keeps the key it had before there were other shapes
const settingsKey = (shape: string) => (shape === 'box' ? 'settings' : `settings.${shape}`);
const LAST_SHAPE = 'shape';

export function saveSettings(shape: string, changed: Record<string, unknown>): void {
  try {
    localStorage.setItem(settingsKey(shape), JSON.stringify(changed));
    localStorage.setItem(LAST_SHAPE, shape);
  } catch {
    /* storage blocked */
  }
}

export function loadSettings(shape: string): Record<string, unknown> | null {
  try {
    const s = localStorage.getItem(settingsKey(shape));
    if (s) return JSON.parse(s);
    // An old heart's settings become the ornament's only when it has none of its own.
    const old = shape === 'ornament' ? localStorage.getItem(settingsKey('heart')) : null;
    return old ? heartToOrnament(JSON.parse(old) as ParamValues) : null;
  } catch {
    return null;
  }
}

/** The shape used on the last visit, if any. */
export function loadLastShape(): string | null {
  try {
    const shape = localStorage.getItem(LAST_SHAPE);
    return shape ? resolveShapeId(shape).id : null;
  } catch {
    return null;
  }
}
