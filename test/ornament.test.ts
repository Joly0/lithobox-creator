import { describe, expect, it } from 'vitest';
import { defaultValues, num, sanitize } from '../src/core/shape';
import type { MeshData } from '../src/core/types';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { addLithophanes } from '../src/litho/build';
import { insideOutline, outlinePoints, type Luminance } from '../src/litho/mesh';
import { OUTLINES, heartPoints, loopAnchor, loopWidth, outlineFor } from '../src/shapes/common/outlines';
import { footLegs, ornamentShape } from '../src/shapes/ornament';
import { MASK_POINTS } from '../src/ui/viewer';

const grey: Luminance = { cols: 32, rows: 32, data: new Float32Array(32 * 32).fill(0.5) };
const solid = (k: Kernel, m: MeshData) => new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices }));

describe('ornament', () => {
  for (const outline of OUTLINES)
    it(`${outline}: cut to its outline, standing in its cradle, loop joined and open`, async () => {
      const k = await loadKernel();
      const p = sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline, ornamentStand: 'none' });
      withScope(() => {
        const r = ornamentShape.build(k, p);
        const slot = r.slots[0];
        const o = slot.outline!;
        if (o.points) expect(o.points.length).toBeLessThanOrEqual(MASK_POINTS);
        addLithophanes(k, r, p, { picture: grey }, 0.5);
        const litho = r.parts.find((x) => x.id === 'litho-picture')!;
        expect(litho.printRotation).toEqual([90, 0, 0]);
        expect(r.parts.find((x) => x.id === 'cradle')!.printRotation).toEqual([90, 0, 0]);
        const s = solid(k, litho.mesh);
        expect(s.status()).toBe('NoError');
        const pos = litho.mesh.positions;
        // inside, or on the edge where it was cut (the inside test may count those either way)
        const edge = outlinePoints(o);
        const onEdge = (x: number, y: number) =>
          edge.some(([ax, ay], i) => {
            const [bx, by] = edge[(i + 1) % edge.length], dx = bx - ax, dy = by - ay;
            const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
            return Math.hypot(x - ax - t * dx, y - ay - t * dy) < 0.01;
          });
        for (let i = 0; i < pos.length; i += 3) expect(insideOutline(o, pos[i], pos[i + 1]) || onEdge(pos[i], pos[i + 1])).toBe(true);
        // the loop: one object with the picture, overlapping it, its hole open
        const loop = r.parts.find((x) => x.id === 'loop')!;
        expect(loop.object).toBe('litho-picture');
        expect(loop.printRotation).toEqual(litho.printRotation);
        const ring = solid(k, loop.mesh);
        expect(ring.status()).toBe('NoError');
        expect(ring.intersect(s).volume(), 'joined to the picture').toBeGreaterThan(1);
        const hole = num(p, 'loopHole'), at = loopAnchor(o, outlinePoints(o), loopWidth(hole));
        const pin = k.Manifold.cylinder(20, hole / 2 - 0.3, hole / 2 - 0.3, 32).translate([0, at.high + 1 + hole / 2, -10]);
        expect(pin.intersect(ring.add(s)).volume(), 'a ribbon goes through').toBeLessThan(1e-3);
      });
    });

  it('a heart can stand: cut flat at its point to the width asked for', () => {
    const pts = heartPoints(80, 72, 25);
    const ys = pts.map((q) => q[1]), low = Math.min(...ys);
    const bottom = pts.filter((q) => Math.abs(q[1] - low) < 1e-6).map((q) => q[0]);
    expect(Math.max(...bottom) - Math.min(...bottom)).toBeCloseTo(25, 0);
    const xs = pts.map((q) => q[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(80, 6);
    expect(Math.max(...ys) - low).toBeCloseTo(72, 6);
  });
});

describe('hanging loop', () => {
  // the relief lies inside the outline, a margin in from its edge: the loop may cover that margin, never the picture
  for (const outline of OUTLINES)
    it(`keeps off the picture of a ${outline}`, async () => {
      const k = await loadKernel();
      const p = sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline, loop: true, ornamentStand: 'none' });
      withScope(() => {
        const r = ornamentShape.build(k, p);
        const loop = solid(k, r.parts.find((x) => x.id === 'loop')!.mesh);
        const o = r.slots[0].outline!, T = r.slots[0].thickness;
        const margin = typeof p.lithoMargin === 'number' ? p.lithoMargin : 2;
        const shape = new k.CrossSection([outlinePoints(o)]);
        const prism = (c: InstanceType<Kernel['CrossSection']>) => c.extrude(T + 2).translate([0, 0, -T / 2 - 1]);
        expect(loop.intersect(prism(shape.offset(-margin - 0.01, 'Round'))).volume(), 'over the picture').toBeLessThan(1e-3);
        expect(loop.intersect(prism(shape)).volume(), 'joined to the margin').toBeGreaterThan(1);
      });
    });
});

describe('universal foot', () => {
  it('is the same foot under every ornament, and each stands in its grooves', async () => {
    const k = await loadKernel();
    const feet = new Set<number>();
    for (const outline of OUTLINES)
      withScope(() => {
        const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline, ornamentSize: 80 }));
        const base = r.parts.find((x) => x.id === 'base')!;
        feet.add(base.mesh.positions.length);
        const legs = footLegs(outlinePoints(outlineFor(outline, 80)));
        expect(legs.length, outline).toBeGreaterThan(0);
        // a pointed or round figure leans on its middle groove, a gingerbread man on his feet only
        if (outline === 'gingerbread') expect(legs.map((l) => l.x)).toEqual([-22, 22]);
      });
    expect(feet.size).toBe(1);
  });

  it('clicks its legs into the grooves without running into the foot, the star sunk so they hide', async () => {
    const k = await loadKernel();
    for (const outline of OUTLINES)
      withScope(() => {
        const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline, ornamentSize: 80 }));
        const at = (id: string) => {
          const part = r.parts.find((x) => x.id === id)!;
          const s = solid(k, part.mesh);
          return part.matrix ? s.transform(part.matrix as Parameters<typeof s.transform>[0]) : s;
        };
        const legs = at('legs'), base = at('base');
        // the ridges stand out past the grooves' walls, so no overlap means the channels are there
        expect(legs.intersect(base).volume(), outline).toBeLessThan(1e-4);
        // (leaning back, a leg's front edge rises by a hair)
        if (outline === 'star') expect(legs.boundingBox().max[2] - base.boundingBox().max[2]).toBeLessThanOrEqual(0.7);
      });
  });

  it('tilts the tea light towards the figure in a cup on the foot, or stands it upright in it', async () => {
    const k = await loadKernel();
    withScope(() => {
      const foot = (lampTilt: number) => {
        const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampTilt }));
        const lamp = solid(k, r.parts.find((x) => x.id === 'lamp')!.mesh).boundingBox();
        return { base: solid(k, r.parts.find((x) => x.id === 'base')!.mesh), lamp };
      };
      const tilted = foot(30), upright = foot(0);
      // the cup under and round the tilted light
      expect(tilted.base.volume() - upright.base.volume()).toBeGreaterThan(1000);
      expect(upright.lamp.min[2]).toBeCloseTo(1.5, 6);
      // blind seat and grooves, and no cable hole for a tea light
      for (const f of [tilted, upright]) expect(f.base.genus()).toBe(0);
      // leaning forwards (-Y): its top reaches further to the front than its foot
      expect(tilted.lamp.min[1]).toBeLessThan(upright.lamp.min[1]);
    });
  });

  it('spreads the foot for a big figure, and takes the foot size and light distance asked for', async () => {
    const k = await loadKernel();
    // 200 mm: the grooves move out under his feet, no leg reaching up into him
    const big = outlinePoints(outlineFor('gingerbread', 200));
    const low = Math.min(...big.map((q) => q[1]));
    const legs = footLegs(big, 200 / 90);
    expect(legs.map((l) => Math.round(l.x * 10) / 10)).toEqual([-48.9, 48.9]);
    for (const l of legs) expect(l.top - low).toBeLessThanOrEqual(10 * 200 / 90);
    withScope(() => {
      const build = (v: Record<string, unknown>) => {
        const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampTilt: 0, ...v }));
        return { base: solid(k, r.parts.find((x) => x.id === 'base')!.mesh).boundingBox(), lamp: solid(k, r.parts.find((x) => x.id === 'lamp')!.mesh).boundingBox() };
      };
      const plain = build({}), sized = build({ baseWidth: 150, baseDepth: 90, baseHeight: 14 }), far = build({ lampDistance: 20 });
      expect(sized.base.max[0] - sized.base.min[0]).toBeCloseTo(150, 3);
      expect(sized.base.max[1] - sized.base.min[1]).toBeCloseTo(90, 3);
      expect(sized.base.max[2]).toBeCloseTo(14, 3);
      // (the figure keeps its place at the foot's front)
      expect(far.lamp.min[1] - far.base.min[1] - (plain.lamp.min[1] - plain.base.min[1])).toBeCloseTo(17.5, 3);
    });
  });

  it('backs every groove with a solid wall in front, so a leg cannot push it over', async () => {
    const k = await loadKernel();
    for (const ornamentSize of [60, 90, 200])
      for (const outline of OUTLINES)
        withScope(() => {
          const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline, ornamentSize }));
          const at = (id: string) => {
            const part = r.parts.find((x) => x.id === id)!;
            const s = solid(k, part.mesh);
            return part.matrix ? s.transform(part.matrix as Parameters<typeof s.transform>[0]) : s;
          };
          // (the lean moves a groove's bottom half a millimetre forwards)
          expect(at('legs').boundingBox().min[1] - at('base').boundingBox().min[1], `${outline} ${ornamentSize}`).toBeGreaterThan(4);
        });
  });

  it('keeps a floor under the light, a tea light or a puck, never a hole through the foot', async () => {
    const k = await loadKernel();
    for (const [lampKind, lampTilt] of [['tealight', 0], ['tealight', 30], ['puck', 30]] as const)
      withScope(() => {
        const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampKind, lampTilt, lampSeatDepth: 1000 }));
        const lamp = solid(k, r.parts.find((x) => x.id === 'lamp')!.mesh).boundingBox();
        const cx = (lamp.min[0] + lamp.max[0]) / 2, cy = (lamp.min[1] + lamp.max[1]) / 2;
        const under = solid(k, r.parts.find((x) => x.id === 'base')!.mesh).slice(0.5).intersect(k.CrossSection.square([4, 4]).translate([cx - 2, cy - 2]));
        expect(under.area(), `${lampKind} ${lampTilt}`).toBeCloseTo(16, 1);
      });
  });

  it('tilts a puck in its cup like a tea light, its cable led up through the cup into the seat', async () => {
    const k = await loadKernel();
    for (const cableMode of ['bottom', 'none'])
      withScope(() => {
        const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampKind: 'puck', lampTilt: 30, cableMode }));
        const base = solid(k, r.parts.find((x) => x.id === 'base')!.mesh), lamp = solid(k, r.parts.find((x) => x.id === 'lamp')!.mesh);
        expect(lamp.intersect(base).volume(), cableMode).toBeLessThan(1e-3);
        // the cable's hole is the one way through the foot, from under it into the seat
        expect(base.genus(), cableMode).toBe(cableMode === 'none' ? 0 : 1);
      });
  });

  it('sits the light as deep in its cup as the seat depth says', async () => {
    const k = await loadKernel();
    for (const lampKind of ['tealight', 'puck'])
      withScope(() => {
        const top = (lampSeatDepth: number) =>
          solid(k, ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampKind, lampSeatDepth })).parts.find((x) => x.id === 'base')!.mesh).boundingBox().max[2];
        // at 30 degrees the rim rises by the depth's cosine
        expect(top(12) - top(6), lampKind).toBeCloseTo(6 * Math.cos(Math.PI / 6), 1);
        // a cup too shallow to hold a tilted light is not allowed
        expect(top(1), lampKind).toBeCloseTo(top(4), 3);
      });
  });

  it('sinks the light into the foot from its top, however tall the foot', async () => {
    const k = await loadKernel();
    for (const lampKind of ['tealight', 'puck'])
      withScope(() => {
        const low = (baseHeight: number) =>
          solid(k, ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampKind, baseHeight })).parts.find((x) => x.id === 'lamp')!.mesh).boundingBox().min[2];
        expect(low(40) - low(10), lampKind).toBeCloseTo(30, 3);
      });
  });

  it('fits the tea light its seat is set for', async () => {
    const k = await loadKernel();
    withScope(() => {
      const width = (tealightDiameter: number) =>
        solid(k, ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'star', lampKind: 'tealight', lampTilt: 0, tealightDiameter })).parts.find((x) => x.id === 'lamp')!.mesh).boundingBox();
      const w = (b: { min: number[]; max: number[] }) => b.max[0] - b.min[0];
      expect(w(width(44)) - w(width(38))).toBeCloseTo(6, 3);
    });
  });

  it('prints standing on every stand, and lying flat without a cradle only in colour', async () => {
    const k = await loadKernel();
    for (const ornamentStand of ['none', 'universal'])
      for (const lithoColour of [false, true])
        withScope(() => {
          const r = ornamentShape.build(k, sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline: 'heart', ornamentStand, lithoColour }));
          const label = `${ornamentStand} ${lithoColour ? 'colour' : 'plain'}`;
          expect(r.slots[0].upright, label).toBe(!lithoColour);
          expect(r.parts.some((x) => x.id === 'cradle'), label).toBe(!lithoColour);
          expect(r.parts.find((x) => x.id === 'loop')!.printRotation, label).toEqual(lithoColour ? [0, 0, 0] : [90, 0, 0]);
        });
  });

  it('prints standing in a cradle that only touches the figure at its tab tips', async () => {
    const k = await loadKernel();
    for (const outline of OUTLINES)
      withScope(() => {
        const p = sanitize(ornamentShape, { ...defaultValues(ornamentShape), outline, ornamentSize: 80 });
        const r = ornamentShape.build(k, p);
        addLithophanes(k, r, p, { front: grey }, 0.5);
        const of = (id: string) => solid(k, r.parts.find((x) => x.id === id)!.mesh);
        expect(r.parts.find((x) => x.id === 'litho-front')!.printRotation, outline).toEqual([90, 0, 0]);
        const cradle = of('cradle');
        // never into the loop or the figure: the tabs only touch its edge, as the fins touch a panel
        expect(cradle.intersect(of('loop')).volume(), outline).toBeLessThan(1e-6);
        expect(cradle.intersect(of('litho-front')).volume(), outline).toBeLessThan(1e-3);
        // but they do reach it: grown by a hair, the cradle meets the figure at every tab
        const near = cradle.intersect(of('litho-front').add(of('litho-front').translate([0.02, 0, 0])).add(of('litho-front').translate([-0.02, 0, 0])).add(of('litho-front').translate([0, 0.02, 0])).add(of('litho-front').translate([0, -0.02, 0])));
        expect(near.volume(), outline).toBeGreaterThan(0);
      });
  });
});

