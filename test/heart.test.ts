import { describe, expect, it } from 'vitest';
import { defaultValues, num, sanitize, type ShapeDefinition } from '../src/core/shape';
import type { ParamValues, PartOutput } from '../src/core/types';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { addLithophanes } from '../src/litho/build';
import { outlinePoints, type Luminance } from '../src/litho/mesh';
import { loopAnchor, loopWidth } from '../src/shapes/common/outlines';
import { ornamentShape } from '../src/shapes/ornament';
import { panelShape } from '../src/shapes/panel';

const grey: Luminance = { cols: 32, rows: 32, data: new Float32Array(32 * 32).fill(0.5) };
const heart = { outline: 'heart', ornamentSize: 120, heartFlat: 25, lampKind: 'puck' };

/** A part where the assembled view shows it (its matrix applied), as a solid. */
function placed(k: Kernel, part: PartOutput) {
  const pos = part.mesh.positions, m = part.matrix;
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3)
    for (let a = 0; a < 3; a++) out[i + a] = m ? m[a] * pos[i] + m[4 + a] * pos[i + 1] + m[8 + a] * pos[i + 2] + m[12 + a] : pos[i + a];
  return new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: out, triVerts: part.mesh.indices }));
}

async function build(values: ParamValues, shape: ShapeDefinition = ornamentShape) {
  const k = await loadKernel();
  const p = sanitize(shape, { ...defaultValues(shape), ...(shape === ornamentShape ? heart : {}), ...values });
  await shape.prepare?.(p);
  const r = withScope(() => shape.build(k, p));
  withScope(() => addLithophanes(k, r, p, { [r.slots[0].id]: grey }, 0.5));
  return { k, p, r, litho: r.parts.find((x) => x.id === `litho-${r.slots[0].id}`)! };
}

describe('heart outline ornament', () => {
  it('on the foot with a puck: its legs in the grooves, standing to print', async () => {
    const { k, r, litho } = await build({ ornamentStand: 'universal', lampKind: 'puck' });
    expect(r.warnings.map((w) => w.key)).toEqual([]);
    expect(litho.printRotation).toEqual([90, 0, 0]);
    withScope(() => {
      const legs = placed(k, r.parts.find((x) => x.id === 'legs')!);
      const foot = placed(k, r.parts.find((x) => x.id === 'base')!);
      expect(legs.intersect(foot).volume(), 'fits').toBeLessThan(1e-3);
      // held front and back: a leg moved half a millimetre runs into its groove's wall
      for (const dy of [-0.5, 0.5]) expect(legs.translate([0, dy, 0]).intersect(foot).volume(), `held at ${dy} mm`).toBeGreaterThan(0.1);
    });
  });
  it('on its own: a loop on top, joined, its hole open', async () => {
    const { k, p, r, litho } = await build({ ornamentStand: 'none', heartFlat: 0 });
    withScope(() => {
      const figure = placed(k, litho), loop = r.parts.find((x) => x.id === 'loop')!;
      expect(loop.object).toBe('litho-picture');
      const ring = placed(k, loop);
      expect(ring.intersect(figure).volume()).toBeGreaterThan(1);
      const o = r.slots[0].outline!, hole = num(p, 'loopHole');
      const at = loopAnchor(o, outlinePoints(o), loopWidth(hole));
      // the hole's axis runs front to back (the figure faces -Y), at the slot's height
      const m = r.slots[0].matrix;
      const pin = k.Manifold.cylinder(40, hole / 2 - 0.3, hole / 2 - 0.3, 32).rotate([90, 0, 0]).translate([0, 20, m[14] + at.high + 1 + hole / 2]);
      expect(pin.intersect(ring.add(figure)).volume()).toBeLessThan(1e-3);
    });
  });

  it('on the universal foot: stands in a groove with the puck lying behind it', async () => {
    const { k, r, litho } = await build({ ornamentStand: 'universal' });
    expect(r.warnings.map((w) => w.key)).toEqual([]);
    withScope(() => {
      const figure = placed(k, litho);
      const base = placed(k, r.parts.find((x) => x.id === 'base')!);
      expect(figure.translate([0, 0, -0.5]).intersect(base).volume(), 'rests in the groove').toBeGreaterThan(0.1);
      const lamp = r.parts.find((x) => x.id === 'lamp')!;
      expect(lamp).toBeDefined();
      // the figure faces -Y: the puck's centre lies behind its back
      const lampBox = placed(k, lamp).boundingBox();
      expect((lampBox.min[1] + lampBox.max[1]) / 2, 'puck behind the figure').toBeGreaterThan(figure.boundingBox().max[1]);
    });
  });
});

describe('flat picture on its own', () => {
  it('can hang: a loop on top, printed standing with the picture', async () => {
    const { k, r, litho } = await build({ lighting: 'plain', loop: true }, panelShape);
    withScope(() => {
      const loop = r.parts.find((x) => x.id === 'loop')!;
      expect(loop.object).toBe('litho-front');
      expect(loop.printRotation).toEqual(litho.printRotation);
      expect(placed(k, loop).intersect(placed(k, litho)).volume()).toBeGreaterThan(1);
    });
  });
});
