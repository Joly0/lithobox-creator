import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_EDIT, type Photo, type Placement } from '../src/litho/image';
import { PhotoAutosave } from '../src/ui/photoAutosave';
import { keepPlacements, savePictures } from '../src/ui/storage';

vi.mock('../src/ui/storage', () => ({ savePictures: vi.fn(), keepPlacements: vi.fn() }));
const save = vi.mocked(savePictures);
const keep = vi.mocked(keepPlacements);
const photo = (id: string, text = id) => ({ id, name: id, blob: new Blob([text]) } as Photo);
const place = (photo: Photo): Placement => ({ photo, edit: { ...DEFAULT_EDIT }, version: 1 });

function setup() {
  const a = photo('a'), b = photo('b');
  const front = place(a), back = place(b);
  const library = [a, b];
  const placements = new Map([['front', front]]);
  const parked = new Map([['back', back]]);
  const warn = vi.fn();
  const autosave = new PhotoAutosave({ library, placements, parked }, warn);
  autosave.restored(library, 'initial');
  return { autosave, library, front, back, placements, parked, warn };
}

beforeEach(() => {
  vi.useFakeTimers();
  save.mockReset().mockResolvedValue('saved');
  keep.mockReset();
});
afterEach(() => { vi.useRealTimers(); });

describe('photo autosave', () => {
  it('debounces from the last input for 400 ms and only updates metadata for restored photos', async () => {
    const { autosave, front } = setup();
    autosave.schedule(true);
    await vi.advanceTimersByTimeAsync(399);
    front.edit.zoom = 2;
    autosave.schedule(true);
    await vi.advanceTimersByTimeAsync(399);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledOnce();
    const [snapshot, delta] = save.mock.calls[0];
    expect(snapshot.state.slots.front.edit.zoom).toBe(2);
    expect(delta).toEqual({ put: [], remove: [], generation: 'initial' });
    autosave.flush();
    expect(save).toHaveBeenCalledOnce();
  });

  it('captures independent active and parked edits before waiting for a previous write', async () => {
    const { autosave, library, front, back, placements, parked } = setup();
    let finish!: (generation: string) => void;
    save.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    library.push(photo('c'));
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(0);
    front.edit.zoom = 2;
    back.edit.rotation = 90;
    autosave.schedule();
    front.edit.zoom = 4;
    back.edit.rotation = 180;
    library[0].name = 'renamed';
    library.length = 0;
    placements.clear();
    parked.clear();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledOnce();
    finish('first');
    await vi.advanceTimersByTimeAsync(0);
    const [snapshot, delta] = save.mock.calls[1];
    expect(snapshot.photos.map(p => p.name)).toEqual(['a', 'b', 'c']);
    expect(snapshot.state.order).toEqual(['a', 'b', 'c']);
    expect(snapshot.state.slots.front).toMatchObject({ photo: 'a', edit: { zoom: 2 } });
    expect(snapshot.state.parked?.back).toMatchObject({ photo: 'b', edit: { rotation: 90 } });
    expect(delta).toEqual({ generation: 'first', put: [], remove: [] });
  });

  it('retries failed additions and removals on edit and warns once until a successful commit', async () => {
    const { autosave, library, placements, parked, warn } = setup();
    const replacement = photo('a', 'new original');
    library.splice(0, 2, replacement);
    const front = place(replacement);
    placements.set('front', front);
    parked.clear();
    save.mockResolvedValueOnce(null).mockRejectedValueOnce(Error('interrupted'));
    autosave.schedule(true);
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    for (const zoom of [2, 3]) {
      front.edit.zoom = zoom;
      autosave.schedule(true);
      await vi.advanceTimersByTimeAsync(400);
    }
    expect(warn).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledTimes(3);
    for (const [, delta] of save.mock.calls) {
      expect(delta).toEqual({ generation: 'initial', put: [replacement], remove: ['b'] });
      expect(delta?.put[0].blob).toBe(replacement.blob);
    }
    expect(save.mock.calls[2][0].state.slots.front.edit.zoom).toBe(3);
    save.mockResolvedValueOnce(null);
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(0);
    expect(save.mock.calls[3][1]).toEqual({ generation: 'saved', put: [], remove: [] });
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('submits the latest edit once on hide and ignores superseded work after returning', async () => {
    const { autosave, front, warn } = setup();
    let abort!: () => void;
    save.mockReturnValueOnce(new Promise(resolve => { abort = () => resolve(null); }));
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(0);
    autosave.schedule();
    front.edit.zoom = 3;
    autosave.schedule(true);
    autosave.flush();
    autosave.flush();
    expect(save).toHaveBeenCalledTimes(2);
    const [snapshot, delta] = save.mock.calls[1];
    expect(snapshot.state.slots.front.edit.zoom).toBe(3);
    expect(delta).toBeUndefined();
    abort();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(0);
    expect(save.mock.calls[2][1]?.generation).toBe('saved');
  });

  it('keeps placements on hide, before the save, only for originals that are already saved', async () => {
    const { autosave, library, front } = setup();
    autosave.flush();
    expect(keep).not.toHaveBeenCalled();
    front.edit.zoom = 2;
    autosave.schedule(true);
    autosave.flush();
    expect(keep).toHaveBeenCalledOnce();
    expect(keep.mock.calls[0][0].slots.front.edit.zoom).toBe(2);
    expect(keep.mock.calls[0][1]).toBe('initial');
    expect(keep.mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
    await vi.advanceTimersByTimeAsync(0);

    for (const change of [() => library.push(photo('c')), () => library.splice(0, 2), () => library.push(photo('b', 'other'))]) {
      change();
      autosave.schedule(true);
      save.mockResolvedValueOnce(null);
      autosave.flush();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(keep).toHaveBeenCalledOnce();
  });
});
