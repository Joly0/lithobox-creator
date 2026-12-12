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

/** Keep the version 1 stores and the classic app's 'pictures' record compatible. */
export async function loadPictures(): Promise<{ photos: StoredPhoto[]; state?: PictureState } | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const tx = d.transaction([PHOTOS, KV], 'readonly');
      const photos = tx.objectStore(PHOTOS).getAll();
      const state = tx.objectStore(KV).get('pictures');
      tx.oncomplete = () => resolve({ photos: photos.result, state: state.result });
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** A quota error can abort even after every individual request succeeded. */
export async function savePictures(put: StoredPhoto[], remove: string[], state: PictureState): Promise<boolean> {
  const d = await db();
  if (!d) return false;
  return new Promise((resolve) => {
    let tx: IDBTransaction | undefined;
    try {
      tx = d.transaction([PHOTOS, KV], 'readwrite');
      tx.oncomplete = () => resolve(true);
      tx.onabort = () => resolve(false);
      const store = tx.objectStore(PHOTOS);
      for (const id of remove) store.delete(id);
      for (const photo of put) store.put(photo);
      tx.objectStore(KV).put(state, 'pictures');
    } catch {
      // A synchronous error while queuing a write must roll back earlier requests too.
      tx?.abort();
      resolve(false);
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
