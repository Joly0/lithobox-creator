import { describe, expect, it } from 'vitest';
import { defaultValues, sanitize } from '../src/core/shape';
import type { MeshData } from '../src/core/types';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { boxShape } from '../src/shapes/box';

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
      });
    });
});
