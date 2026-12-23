import { describe, expect, it } from 'vitest';
import { DEFAULT_EDIT, type Photo } from '../src/litho/image';
import {
  addAndPlace, addPhotos, clearPhotos, clearSide, copyEdit, createPhotoState, designTargets, placePhoto,
  projectSnapshot, reconcileSlots, removePhoto, replacePhotos, restorePhotos, sidesUsing, swapSides, undoRemoval,
} from '../src/ui/photoState';

const photo = (id: string): Photo => ({
  id, name: id, width: 1, height: 1, thumbnail: {} as ImageData, blob: new Blob([id]),
});
const sides = (...ids: string[]) => ids.map(id => ({ id }));

describe('photo state', () => {
  it('fills only empty sides in order, leaving extras in the library', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b'), c = photo('c'), spare = photo('spare');
    addAndPlace(state, 'left', a);
    addPhotos(state, sides('front', 'left', 'back'), [b, c, spare]);
    expect(state.library).toEqual([a, b, c, spare]);
    expect(state.placements.get('front')!.photo).toBe(b);
    expect(state.placements.get('left')!.photo).toBe(a);
    expect(state.placements.get('back')!.photo).toBe(c);
    expect(sidesUsing(state, spare)).toEqual([]);
  });

  it('shares a design across empty matching sides and targets the first when full', () => {
    const state = createPhotoState();
    const design = photo('design');
    const fits = sides('front', 'back', 'left');
    addAndPlace(state, 'back', photo('b'));
    for (const { id } of designTargets(state, fits)) addAndPlace(state, id, design);
    expect(state.library).toHaveLength(2);
    expect(sidesUsing(state, design)).toEqual(['front', 'left']);
    expect(designTargets(state, fits)).toEqual(sides('front'));
    expect(designTargets(state, [])).toEqual([]);
  });

  it('clears just one side and restores its own crop and tone on undo', () => {
    const state = createPhotoState();
    const a = photo('a');
    addAndPlace(state, 'front', a);
    placePhoto(state, 'left', a);
    const edit = { ...DEFAULT_EDIT, offsetX: 0.4, contrast: 0.2 };
    Object.assign(state.placements.get('front')!.edit, edit);
    const left = state.placements.get('left');
    const removal = clearSide(state, 'front');
    expect(sidesUsing(state, a)).toEqual(['left']);
    expect(state.library).toEqual([a]);
    undoRemoval(state, removal);
    expect(state.placements.get('front')).toEqual({ photo: a, edit, version: 2 });
    expect(state.placements.get('left')).toBe(left);
    expect(state.library).toEqual([a]);
  });

  it('clears the library, active and parked sides together', () => {
    const state = createPhotoState();
    addPhotos(state, sides('front', 'back'), [photo('a'), photo('b'), photo('spare')]);
    reconcileSlots(state, sides('front'));
    clearPhotos(state);
    expect(reconcileSlots(state, sides('front', 'back'))).toBe(false);
    expect(state).toEqual(createPhotoState());
  });

  it('restores saved order, skips missing photos and gives active sides priority', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b');
    const edit = { ...DEFAULT_EDIT, zoom: 2 };
    restorePhotos(state, new Map([['a', a], ['b', b]]), {
      order: ['b', 'missing', 'a'],
      slots: { front: { photo: 'a', edit }, left: { photo: 'missing', edit } },
      parked: { front: { photo: 'b', edit }, back: { photo: 'b', edit } },
    });
    expect(state.library).toEqual([b, a]);
    expect([...state.placements]).toEqual([['front', { photo: a, edit, version: 1 }]]);
    expect([...state.parked]).toEqual([['back', { photo: b, edit, version: 1 }]]);
    expect(state.placements.get('front')!.edit).not.toBe(edit);
  });

  it('replaces active and parked photos and refreshes reused project sides', () => {
    const state = createPhotoState();
    addPhotos(state, sides('front', 'back'), [photo('old'), photo('parked')]);
    reconcileSlots(state, sides('front'));
    const a = photo('a');
    replacePhotos(state, new Map([['a', a]]), {
      front: { photo: 'a', edit: { zoom: 2, flipV: true } },
      left: { photo: 'a', edit: {} },
      right: { photo: 'missing', edit: {} },
    });
    expect(state.library).toEqual([a]);
    expect(state.parked.size).toBe(0);
    expect(state.placements.size).toBe(2);
    expect(state.placements.get('front')).toEqual({ photo: a, edit: { ...DEFAULT_EDIT, zoom: 2, flipV: true }, version: 2 });
    expect(state.placements.get('left')).toEqual({ photo: a, edit: DEFAULT_EDIT, version: 1 });
  });

  it('gives each side its own edit and resets it on replacement', () => {
    const state = createPhotoState();
    const a = photo('a');
    placePhoto(state, 'front', a);
    placePhoto(state, 'back', a);
    state.placements.get('front')!.edit.zoom = 2;
    expect(state.placements.get('back')!.edit.zoom).toBe(1);
    placePhoto(state, 'front', a);
    expect(state.placements.get('front')).toEqual({ photo: a, edit: DEFAULT_EDIT, version: 2 });
  });

  it('moves and swaps photos with their crop, tone and version', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b');
    placePhoto(state, 'front', a);
    const edit = { ...DEFAULT_EDIT, zoom: 2, exposure: 1 };
    Object.assign(state.placements.get('front')!.edit, edit);
    swapSides(state, 'front', 'left');
    expect(state.placements.has('front')).toBe(false);
    expect(state.placements.get('left')).toEqual({ photo: a, edit, version: 2 });
    placePhoto(state, 'front', b);
    swapSides(state, 'left', 'front');
    expect(state.placements.get('front')).toEqual({ photo: a, edit, version: 3 });
    expect(state.placements.get('left')).toEqual({ photo: b, edit: DEFAULT_EDIT, version: 2 });
  });

  it('reserves returning sides before filling new ones in parking order', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b'), c = photo('c');
    placePhoto(state, 'front', a);
    placePhoto(state, 'left', b);
    placePhoto(state, 'right', c);
    const front = state.placements.get('front');
    expect(reconcileSlots(state, sides('front'))).toBe(true);
    expect([...state.parked.keys()]).toEqual(['left', 'right']);
    expect(reconcileSlots(state, sides('front'))).toBe(false);
    expect(reconcileSlots(state, sides('new', 'left', 'other'))).toBe(true);
    expect(state.placements.get('new')).toMatchObject({ photo: c, version: 2 });
    expect(state.placements.get('left')).toMatchObject({ photo: b, version: 2 });
    expect(state.placements.get('other')).toEqual({ ...front, version: 2 });
    expect(state.parked.size).toBe(0);
  });

  it('undoes a library deletion across active and parked sides, preserving different edits', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b'), c = photo('c');
    state.library.push(a, b, c);
    placePhoto(state, 'front', b);
    placePhoto(state, 'left', b);
    placePhoto(state, 'back', b);
    placePhoto(state, 'right', a);
    state.placements.get('front')!.edit.zoom = 3;
    state.placements.get('back')!.edit.exposure = -1;
    reconcileSlots(state, sides('front', 'left', 'right'));
    const removed = removePhoto(state, b);
    expect(state.library).toEqual([a, c]);
    expect([...state.placements.keys()]).toEqual(['right']);
    expect(state.parked.size).toBe(0);

    undoRemoval(state, removed);
    expect(state.library).toEqual([a, b, c]);
    expect(state.placements.get('front')).toMatchObject({ photo: b, edit: { zoom: 3 }, version: 2 });
    expect(state.placements.get('left')).toMatchObject({ photo: b, edit: { zoom: 1 }, version: 2 });
    expect(state.parked.get('back')).toMatchObject({ photo: b, edit: { exposure: -1 }, version: 1 });
    reconcileSlots(state, sides('front', 'left', 'right', 'back'));
    expect(state.placements.get('back')).toMatchObject({ photo: b, edit: { exposure: -1 }, version: 2 });
  });

  it('copies tone to every side and framing only to the same photo, and undoes both after a swap', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b');
    placePhoto(state, 'front', a);
    placePhoto(state, 'left', a);
    placePhoto(state, 'right', b);
    const edit = { ...DEFAULT_EDIT, zoom: 2, offsetX: 0.4, flipH: true, exposure: 1, sharpness: 1.5 };
    Object.assign(state.placements.get('front')!.edit, edit);
    state.placements.get('right')!.edit.zoom = 3;

    const undo = copyEdit(state, 'front');
    expect(state.placements.get('front')).toEqual({ photo: a, edit, version: 1 });
    expect(state.placements.get('left')).toEqual({ photo: a, edit, version: 2 });
    expect(state.placements.get('left')!.edit).not.toBe(state.placements.get('front')!.edit);
    const tone = { ...DEFAULT_EDIT, zoom: 3, exposure: 1, sharpness: 1.5 };
    expect(state.placements.get('right')).toEqual({ photo: b, edit: tone, version: 2 });

    swapSides(state, 'left', 'right');
    undo();
    expect(state.placements.get('front')!.edit).toEqual(edit);
    expect(state.placements.get('left')).toMatchObject({ photo: b, edit: { ...DEFAULT_EDIT, zoom: 3 } });
    expect(state.placements.get('right')).toMatchObject({ photo: a, edit: DEFAULT_EDIT });
  });

  it('leaves a photo placed after the copy alone on undo', () => {
    const state = createPhotoState();
    placePhoto(state, 'front', photo('a'));
    placePhoto(state, 'left', photo('b'));
    const undo = copyEdit(state, 'front');
    const c = photo('c');
    placePhoto(state, 'left', c);
    const placed = state.placements.get('left');
    undo();
    expect(state.placements.get('left')).toBe(placed);
  });

  it('snapshots only active photos in library order and copies edits', () => {
    const state = createPhotoState();
    const a = photo('a'), b = photo('b'), c = photo('c');
    state.library.push(a, b, c, photo('spare'));
    placePhoto(state, 'front', b);
    placePhoto(state, 'back', c);
    placePhoto(state, 'left', a);
    placePhoto(state, 'right', a);
    const slots = sides('front', 'left', 'right');
    reconcileSlots(state, slots);
    const snapshot = projectSnapshot(state, slots);
    state.placements.get('front')!.edit.zoom = 2;
    expect(snapshot.photos).toEqual([a, b]);
    expect(snapshot.slots).toEqual({
      front: { photo: 'b', edit: DEFAULT_EDIT },
      left: { photo: 'a', edit: DEFAULT_EDIT },
      right: { photo: 'a', edit: DEFAULT_EDIT },
    });
  });
});
