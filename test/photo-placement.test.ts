import { describe, expect, it } from 'vitest';
import { DEFAULT_EDIT, overflow, type Placement } from '../src/litho/image';

// a wide photo in a tall area: at full size it fills the height, so it only moves sideways
const place = (zoom: number) => ({ photo: { bitmap: { width: 300, height: 200 } }, edit: { ...DEFAULT_EDIT, zoom } }) as unknown as Placement;

describe('photo placement', () => {
  it('moves a photo zoomed out below its area up and down as well', () => {
    expect(overflow(place(1), 100, 200).maxY).toBe(0);
    const small = overflow(place(0.5), 100, 200);
    // half the height: 50 px of white above and below to move it in
    expect(small.maxY).toBeCloseTo(50, 6);
    expect(small.maxX).toBeGreaterThan(0);
  });
});
