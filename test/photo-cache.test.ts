import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoBitmaps, SampleCache } from '../src/litho/photoCache';
import type { Placement } from '../src/litho/image';

afterEach(() => vi.unstubAllGlobals());

const bitmap = (width = 4) => ({ width, height: 3, close: vi.fn() });
const files = () => [new Blob(['a']), new Blob(['b']), new Blob(['c'])];

describe('decoded originals', () => {
  it('counts shared sides once, evicts the least recently drawn and closes parked photos', async () => {
    const cache = new PhotoBitmaps(24);
    const [a, b, c] = files();
    cache.retain([a, b, a, c]);
    const decode = vi.fn(async () => bitmap());
    vi.stubGlobal('createImageBitmap', decode);
    const get = (file: Blob) => cache.read(file, image => image.close);
    const first = await get(a), second = await get(b);
    expect(await get(a)).toBe(first);
    const third = await get(c);
    expect(decode).toHaveBeenCalledTimes(3);
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    cache.retain([a]);
    expect(third).toHaveBeenCalledOnce();
    cache.retain([]);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    expect(await get(a)).not.toBe(first);
    expect(decode).toHaveBeenLastCalledWith(a, { imageOrientation: 'from-image' });
  });

  it('draws over-budget sources at full size and closes them even on failure', async () => {
    const [a] = files();
    const cache = new PhotoBitmaps(12);
    cache.retain([a]);
    const first = bitmap(5), second = bitmap(5);
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second));
    await expect(cache.read(a, () => { throw Error('draw'); })).rejects.toThrow('draw');
    expect(first.close).toHaveBeenCalledOnce();
    expect(await cache.read(a, b => b.width)).toBe(5);
    expect(second.close).toHaveBeenCalledOnce();
  });

  it('serialises misses, cancels stale samples and recovers after a failed decode', async () => {
    const [a, b] = files();
    const cache = new PhotoBitmaps();
    cache.retain([a, b]);
    const stale = bitmap();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const decode = vi.fn().mockImplementationOnce(async () => { await gate; return stale; })
      .mockRejectedValueOnce(Error('decode')).mockResolvedValueOnce(bitmap());
    vi.stubGlobal('createImageBitmap', decode);
    const draw = vi.fn();
    let current = true;
    const old = cache.read(a, draw, () => current);
    const skipped = cache.read(a, draw, () => current);
    const error = cache.read(b, draw);
    await Promise.resolve();
    expect(decode).toHaveBeenCalledOnce();
    current = false;
    cache.retain([b]);
    release();
    await Promise.all([old, skipped]);
    await expect(error).rejects.toThrow('decode');
    expect(draw).not.toHaveBeenCalled();
    expect(stale.close).toHaveBeenCalledOnce();
    expect(await cache.read(b, image => image.width)).toBe(4);
    expect(decode).toHaveBeenCalledTimes(3);
  });
});

describe('retained sample grids', () => {
  const grey = { cols: 2, rows: 2, data: new Float32Array(4) };
  const colour = { ...grey, rgb: new Float32Array(12) };
  const placement = () => ({ version: 1 }) as Placement;

  it('counts RGB bytes, evicts by use and skips a grid larger than the budget', () => {
    const cache = new SampleCache(80);
    const p = placement();
    cache.put('a', p, 0.6, grey);
    cache.put('b', p, 0.6, grey);
    expect(cache.get('a', p, 0.6, 2, 2, false)).toBe(grey);
    cache.put('c', p, 0.6, colour);
    expect(cache.get('b', p, 0.6, 2, 2, false)).toBeUndefined();
    cache.put('d', p, 0.6, { cols: 5, rows: 5, data: new Float32Array(25) });
    expect(cache.get('d', p, 0.6, 5, 5, false)).toBeUndefined();
    expect(cache.get('a', p, 0.6, 2, 2, false)).toBe(grey);
    expect(cache.get('c', p, 0.6, 2, 2, true)).toBe(colour);
  });

  it('drops inactive slots and resolutions, and checks placement, edit, colour and size', () => {
    const cache = new SampleCache();
    const p = placement();
    const get = () => cache.get('a', p, 0.6, 2, 2, false);
    cache.put('a', p, 0.6, grey);
    cache.put('a', p, 0.2, grey);
    cache.put('b', p, 0.6, grey);
    cache.retain(new Map([['a', p]]), [0.6]);
    expect(cache.get('b', p, 0.6, 2, 2, false)).toBeUndefined();
    expect(cache.get('a', p, 0.2, 2, 2, false)).toBeUndefined();
    expect(get()).toBe(grey);
    p.version++;
    expect(get()).toBeUndefined();
    cache.put('a', placement(), 0.6, grey);
    p.version = 1;
    expect(get()).toBeUndefined();
    cache.put('a', p, 0.6, colour);
    expect(get()).toBeUndefined();
    cache.put('a', p, 0.6, grey);
    expect(cache.get('a', p, 0.6, 2, 3, false)).toBeUndefined();
  });
});
