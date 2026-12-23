// The editor updates placements in place. Keep the collections stable for the panel
// and preview, and give moved or restored placements a new version for cached samples.
import { DEFAULT_EDIT, type Photo, type PictureEdit, type Placement } from '../litho/image';
import type { PictureState } from './storage';

type Placements = Map<string, Placement>;
type Side = { id: string };
export type ProjectSlots = Record<string, { photo: string; edit: Partial<PictureEdit> }>;

export interface PhotoState {
  library: Photo[];
  placements: Placements;
  /** Missing sides keep their placements here in the order they disappeared. */
  parked: Placements;
}

export function createPhotoState(): PhotoState {
  return { library: [], placements: new Map(), parked: new Map() };
}

export function clearPhotos(state: PhotoState): void {
  state.library.length = 0;
  state.placements.clear();
  state.parked.clear();
}

export function placePhoto({ placements }: PhotoState, id: string, photo: Photo): void {
  const version = (placements.get(id)?.version ?? 0) + 1;
  placements.set(id, { photo, edit: { ...DEFAULT_EDIT }, version });
}

/** Fill empty sides in order. Any remaining photos stay in the library. */
export function addPhotos(state: PhotoState, slots: readonly Side[], added: readonly Photo[]): void {
  state.library.push(...added);
  let next = 0;
  for (const { id } of slots) {
    if (next === added.length) break;
    if (!state.placements.has(id)) placePhoto(state, id, added[next++]);
  }
}

/** A single generated design can be shared by several sides. */
export function addAndPlace(state: PhotoState, id: string, photo: Photo): void {
  if (!state.library.includes(photo)) state.library.push(photo);
  placePhoto(state, id, photo);
}

export function designTargets<T extends Side>({ placements }: PhotoState, fits: readonly T[]): T[] {
  const empty = fits.filter(s => !placements.has(s.id));
  return empty.length ? empty : fits.slice(0, 1);
}

function moved(p: Placement): Placement {
  return { ...p, version: p.version + 1 };
}

/** Swap two photos with their edits, or move one to an empty side. */
export function swapSides({ placements }: PhotoState, a: string, b: string): void {
  const pa = placements.get(a), pb = placements.get(b);
  if (pa) placements.set(b, moved(pa));
  else placements.delete(b);
  if (pb) placements.set(a, moved(pb));
  else placements.delete(a);
}

/** Return whether a shape change or a restored library moved any placements. */
export function reconcileSlots({ placements, parked }: PhotoState, slots: readonly Side[]): boolean {
  const active = new Set(slots.map(s => s.id));
  let changed = false;
  for (const [id, p] of placements) {
    if (active.has(id)) continue;
    parked.delete(id);
    parked.set(id, p);
    placements.delete(id);
    changed = true;
  }
  // Reserve each returning side's own photo, even if a new side comes first.
  for (const { id } of slots) {
    if (placements.has(id)) continue;
    const from = parked.has(id) ? id : [...parked.keys()].find(key => !active.has(key));
    if (from === undefined) continue;
    placements.set(id, moved(parked.get(from)!));
    parked.delete(from);
    changed = true;
  }
  return changed;
}

const TONE = ['exposure', 'contrast', 'highlights', 'shadows', 'sharpness'] as const;

/**
 * Copy one side's edit to every other side with a picture: the tone always, the framing only
 * where the same photo is used, since a crop rarely suits another photo. Returns the undo.
 */
export function copyEdit({ placements }: PhotoState, from: string): () => void {
  const source = placements.get(from);
  // Keyed by the new edit, which moves along when sides are swapped: undo then never touches
  // a photo that was placed on the side in the meantime.
  const before = new Map<PictureEdit, PictureEdit>();
  for (const [id, p] of placements) {
    if (!source || id === from) continue;
    const edit = p.photo === source.photo ? { ...source.edit } : { ...p.edit };
    for (const k of TONE) edit[k] = source.edit[k];
    before.set(edit, p.edit);
    placements.set(id, moved({ ...p, edit }));
  }
  return () => {
    for (const [id, p] of placements) {
      const edit = before.get(p.edit);
      if (edit) placements.set(id, moved({ ...p, edit }));
    }
  };
}

export interface Removal {
  removed?: { index: number; photo: Photo };
  placements: [string, Placement][];
  parked: [string, Placement][];
}

export function clearSide({ placements }: PhotoState, id: string): Removal {
  const placement = placements.get(id);
  placements.delete(id);
  return { placements: placement ? [[id, placement]] : [], parked: [] };
}

function usesOf(placements: Placements, photo: Photo): [string, Placement][] {
  return [...placements].filter(([, p]) => p.photo === photo);
}

export function sidesUsing({ placements }: PhotoState, photo: Photo): string[] {
  return usesOf(placements, photo).map(([id]) => id);
}

export function removePhoto(state: PhotoState, photo: Photo): Removal {
  const index = state.library.indexOf(photo);
  const placements = usesOf(state.placements, photo);
  const parked = usesOf(state.parked, photo);
  if (index >= 0) state.library.splice(index, 1);
  for (const [id] of placements) state.placements.delete(id);
  for (const [id] of parked) state.parked.delete(id);
  return { removed: index < 0 ? undefined : { index, photo }, placements, parked };
}

export function undoRemoval(state: PhotoState, { removed, placements, parked }: Removal): void {
  if (removed) state.library.splice(removed.index, 0, removed.photo);
  for (const [id, p] of placements) state.placements.set(id, moved(p));
  for (const [id, p] of parked) state.parked.set(id, p);
}

/** Restore decoded browser photos in saved order, skipping missing images. */
export function restorePhotos(state: PhotoState, photos: ReadonlyMap<string, Photo>, saved?: PictureState): void {
  for (const id of saved?.order ?? photos.keys()) {
    const photo = photos.get(id);
    if (photo) state.library.push(photo);
  }
  for (const [id, s] of Object.entries(saved?.slots ?? {})) {
    const photo = photos.get(s.photo);
    if (photo) state.placements.set(id, { photo, edit: { ...DEFAULT_EDIT, ...s.edit }, version: 1 });
  }
  for (const [id, s] of Object.entries(saved?.parked ?? {})) {
    const photo = photos.get(s.photo);
    if (photo && !state.placements.has(id)) state.parked.set(id, { photo, edit: { ...DEFAULT_EDIT, ...s.edit }, version: 1 });
  }
}

/** A stored crop and tone, with anything missing or of the wrong type back at its default. */
function cleanEdit(e: Partial<PictureEdit>): PictureEdit {
  const out: PictureEdit = { ...DEFAULT_EDIT };
  for (const k of Object.keys(out) as (keyof PictureEdit)[]) if (typeof e[k] === typeof out[k]) (out as unknown as Record<string, unknown>)[k] = e[k];
  return out;
}

/** Replace all photos, invalidating cached samples even for sides with the same id. */
export function replacePhotos(state: PhotoState, photos: ReadonlyMap<string, Photo>, slots: ProjectSlots): void {
  const versions = new Map([...state.placements].map(([id, p]) => [id, p.version]));
  clearPhotos(state);
  state.library.push(...photos.values());
  for (const [id, s] of Object.entries(slots)) {
    const photo = photos.get(s.photo);
    if (photo) state.placements.set(id, { photo, edit: cleanEdit(s.edit), version: (versions.get(id) ?? 0) + 1 });
  }
}

/** Project files include only active sides and their photos, in library order. */
export function projectSnapshot({ library, placements }: PhotoState, sides: readonly Side[]) {
  const slots: PictureState['slots'] = {};
  const used = new Set<Photo>();
  for (const { id } of sides) {
    const p = placements.get(id);
    if (!p) continue;
    slots[id] = { photo: p.photo.id, edit: { ...p.edit } };
    used.add(p.photo);
  }
  return { photos: library.filter(p => used.has(p)), slots };
}
