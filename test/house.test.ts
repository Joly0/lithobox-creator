import { describe, expect, it } from 'vitest';
import { defaultValues, sanitize } from '../src/core/shape';
import type { MeshData } from '../src/core/types';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { boxShape } from '../src/shapes/box';
import { boxLayout } from '../src/shapes/box/layout';

const solid = (k: Kernel, m: MeshData) => new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices }));

describe('little house', () => {
  for (const size of [60, 100])
    it(`${size} mm: a roof in place of the lid, on the walls, the walls taking the house design`, async () => {
      const k = await loadKernel();
      withScope(() => {
        const r = boxShape.build(k, sanitize(boxShape, { ...defaultValues(boxShape), roof: true, lampKind: 'tealight', panelWidth: size, panelHeight: size }));
        expect(r.slots.map((s) => s.id)).toEqual(['front', 'right', 'back', 'left']);
        expect(r.slots.every((s) => s.kind === 'wall')).toBe(true);
        const lid = r.parts.find((x) => x.id === 'lid')!;
        // printed the right way up: its flat plate on the bed, the ridge on top
        expect(lid.printRotation).toEqual([0, 0, 0]);
        const roof = solid(k, lid.mesh);
        expect(roof.status()).toBe('NoError');
        for (const id of ['front', 'right', 'back', 'left']) {
          const part = r.parts.find((x) => x.id === `panel-${id}`)!;
          const s = solid(k, part.mesh);
          const wall = part.matrix ? s.transform(part.matrix as Parameters<typeof s.transform>[0]) : s;
          expect(roof.intersect(wall).volume(), id).toBeLessThan(1e-3);
          // the walls reach up into the roof's grooves
          expect(wall.boundingBox().max[2]).toBeGreaterThan(roof.boundingBox().min[2]);
        }
        // the plug joint's plugs are on four separate pins: in the body's sockets below, in the roof above
        const pins = solid(k, r.parts.find((x) => x.id === 'pins')!.mesh);
        expect(pins.status()).toBe('NoError');
        const each = pins.decompose();
        expect(each.length).toBe(4);
        const L = boxLayout(sanitize(boxShape, { ...defaultValues(boxShape), roof: true, topPanel: false, lampKind: 'tealight', panelWidth: size, panelHeight: size }));
        for (const pin of each) {
          const b = pin.boundingBox();
          expect(Math.abs((b.min[0] + b.max[0]) / 2)).toBeCloseTo(L.socketCx, 1);
          expect(Math.abs((b.min[1] + b.max[1]) / 2)).toBeCloseTo(L.socketCy, 1);
          expect(b.min[2]).toBeLessThan(L.lidBottom);
          expect(b.max[2]).toBeGreaterThan(L.lidBottom);
        }
        const body = solid(k, r.parts.find((x) => x.id === 'body')!.mesh);
        expect(pins.intersect(body).volume()).toBeLessThan(1e-3);
        // only the crush ribs press into the roof (0.15 mm into the socket wall, 5 ribs per pin)
        const press = pins.intersect(roof).volume();
        expect(press).toBeGreaterThan(4 * 5 * 0.2);
        expect(press).toBeLessThan(4 * 5 * 1);
      });
    });

  it('a roof on a magnet-only joint gets the magnet pockets and no pins', async () => {
    const k = await loadKernel();
    withScope(() => {
      const r = boxShape.build(k, sanitize(boxShape, { ...defaultValues(boxShape), roof: true, lidJoint: 'magnet', lampKind: 'tealight', panelWidth: 60, panelHeight: 60 }));
      expect(r.parts.some((x) => x.id === 'pins')).toBe(false);
      const plain = boxShape.build(k, sanitize(boxShape, { ...defaultValues(boxShape), roof: true, lidJoint: 'latch', lampKind: 'tealight', panelWidth: 60, panelHeight: 60 }));
      const vol = (x: typeof r) => solid(k, x.parts.find((q) => q.id === 'lid')!.mesh).volume();
      expect(vol(r)).toBeLessThan(vol(plain) - 50);
    });
  });
});
