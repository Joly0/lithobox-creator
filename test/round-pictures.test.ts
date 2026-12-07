// A wrap all the way round with several photos side by side: a slot per photo, one stitched picture.
import { describe, expect, it } from 'vitest';
import type { PanelSlot } from '../src/core/types';
import { photoSlots, stitchRound } from '../src/litho/build';
import type { Luminance } from '../src/litho/mesh';

const grid = (v: number): Luminance => ({ cols: 4, rows: 2, data: new Float32Array(8).fill(v) });
const slot = (pictures?: number): PanelSlot => ({ id: 'round', width: 300, height: 104, thickness: 3, matrix: [], wrap: { radius: 47 }, pictures });

describe('several pictures round a wrap', () => {
  it('gives each picture a strip of the circumference', () => {
    expect(photoSlots([slot()], { lithoMargin: 2 }).map((s) => [s.id, s.width, s.height])).toEqual([['round', 300, 100]]);
    expect(photoSlots([slot(3)], { lithoMargin: 2 }).map((s) => [s.id, s.width])).toEqual([['round1', 100], ['round2', 100], ['round3', 100]]);
  });

  it('centres the first on the front and fills a missing one with white', () => {
    const g = stitchRound([grid(0.1), undefined, grid(0.3)]);
    expect([g.cols, g.rows]).toEqual([12, 2]);
    // the middle column (u = 0.5) is picture 1, the one to its right after it picture 2 (white)
    const row = Array.from(g.data.slice(0, 12));
    expect(row).toEqual([0.3, 0.3, 0.3, 0.3, 0.1, 0.1, 0.1, 0.1, 1, 1, 1, 1].map(Math.fround));
  });

  it('wraps the strips past the seam for two pictures', () => {
    const row = Array.from(stitchRound([grid(0.1), grid(0.5)]).data.slice(0, 8));
    expect(row).toEqual([0.5, 0.5, 0.1, 0.1, 0.1, 0.1, 0.5, 0.5].map(Math.fround));
  });
});

describe('photos round a ball fade into each other', () => {
  const strip = (v: number) => ({ cols: 50, rows: 2, data: new Float32Array(100).fill(v) });
  it('blends across the seam without a step, and keeps the order on a part band', () => {
    const out = stitchRound([strip(0), strip(1)], { blend: true, turn: false });
    const row = Array.from({ length: 100 }, (_, x) => out.data[x]);
    // far from the seam each photo as it is, at the seam half way, no jump between columns
    expect(row[10]).toBe(0);
    expect(row[90]).toBe(1);
    expect(row[49]).toBeCloseTo(0.5, 5);
    expect(row[50]).toBeCloseTo(0.5, 5);
    for (let x = 1; x < 100; x++) expect(Math.abs(row[x] - row[x - 1])).toBeLessThan(0.2);
    // a part band is not turned: the outer edges are not a seam
    expect(row[0]).toBe(0);
    expect(row[99]).toBe(1);
  });

  it('keeps hard seams when not blending, as the lampshade and the cylinder have them', () => {
    const out = stitchRound([strip(0), strip(1)]);
    const vals = new Set(Array.from(out.data));
    expect([...vals].sort()).toEqual([0, 1]);
  });
});
