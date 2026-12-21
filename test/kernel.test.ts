import { describe, expect, it } from 'vitest';
import { loadKernel, withScope } from '../src/geometry/kernel';

it('keeps print detail on curves and respects explicit segment counts', async () => {
  const { Manifold, CrossSection } = await loadKernel();
  withScope(() => {
    // At 10 mm radius the angle limits detail, at 4 mm the edge length does.
    expect(Manifold.cylinder(5, 10).numVert()).toBe(2 * 120);
    expect(CrossSection.circle(4).numVert()).toBe(52);
    expect(CrossSection.square(20).offset(4, 'Round').numVert()).toBe(4 + 52);
    expect(CrossSection.circle(10, 24).numVert()).toBe(24);
  });
});

describe('withScope', () => {
  it('frees results of instance methods, not only static constructors', async () => {
    const { Manifold, CrossSection } = await loadKernel();
    const solid = withScope(() => Manifold.cube([1, 1, 1]).translate([1, 0, 0]).add(Manifold.cube([1, 1, 1])));
    expect(() => solid.volume()).toThrow();
    const shape = withScope(() => new CrossSection([[[0, 0], [1, 0], [0, 1]]]).translate([1, 1]));
    expect(() => shape.area()).toThrow();
    const extruded = withScope(() => CrossSection.square(1).extrude(1));
    expect(() => extruded.volume()).toThrow();
  });

  it('an inner scope frees only what it created', async () => {
    const { Manifold } = await loadKernel();
    withScope(() => {
      const inner = withScope(() => Manifold.cube([1, 1, 1]).translate([0, 0, 1]));
      expect(() => inner.volume()).toThrow();
      const kept = Manifold.cube([2, 2, 2]).translate([0, 0, 1]);
      withScope(() => kept.add(Manifold.cube([1, 1, 1])));
      expect(kept.volume()).toBeCloseTo(8);
    });
  });
});
