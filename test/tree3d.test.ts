import { describe, expect, it } from 'vitest';
import { defaultValues, sanitize } from '../src/core/shape';
import type { MeshData } from '../src/core/types';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { addLithophanes, evenLight } from '../src/litho/build';
import type { Luminance } from '../src/litho/mesh';
import { boxShape } from '../src/shapes/box';
import { tree3dShape, treeProfile } from '../src/shapes/tree3d';

const solid = (k: Kernel, m: MeshData) => new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices }));
const grey: Luminance = { cols: 32, rows: 32, data: new Float32Array(32 * 32).fill(0.5) };

describe('3D tree', () => {
  it('prints without supports: no part leans out more than 45 degrees, nor in more than its limit', () => {
    for (const [D, H] of [[100, 150], [120, 180], [150, 230], [70, 100], [200, 300]]) {
      const P = treeProfile(D / 2 - 2.8, H, 6).points;
      for (let i = 1; i < P.length; i++) {
        const dr = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1];
        expect(dz, `${D}/${H} segment ${i} goes up`).toBeGreaterThan(0);
        // out to a hem: its wave crests reach WAVES.amp further
        const crest = P[i][2] > 0 ? 0.07 * P[i][0] : 0;
        if (dr > 0) expect(dr + crest, `${D}/${H} segment ${i} out`).toBeLessThanOrEqual(dz + 1e-9);
        else expect(-dr / dz, `${D}/${H} segment ${i} in`).toBeLessThanOrEqual(0.8 + 1e-9);
      }
    }
  });

  for (const preset of tree3dShape.presets!)
    it(`${preset.id}: one closed lithophane standing in the base's groove`, async () => {
      const k = await loadKernel();
      withScope(() => {
        const p = sanitize(tree3dShape, { ...defaultValues(tree3dShape), ...preset.values });
        const r = tree3dShape.build(k, p);
        addLithophanes(k, r, p, { tree: grey }, 1);
        const part = r.parts.find((x) => x.id === 'litho-tree')!;
        const tree = solid(k, part.mesh);
        expect(tree.status()).toBe('NoError');
        expect(tree.volume()).toBeGreaterThan(1000);
        const placed = tree.transform(part.matrix as Parameters<typeof tree.transform>[0]);
        const base = solid(k, r.parts.find((x) => x.id === 'base')!.mesh);
        // the hems' waves are drawn as facets: a few hundredths of a cubic millimetre is that
        expect(placed.intersect(base).volume()).toBeLessThan(0.05);
        expect(placed.boundingBox().min[2]).toBeLessThan(base.boundingBox().max[2]);
      });
    });
  it('evens the picture for the light: brought up at the top, toned down near the tea light, other shapes untouched', async () => {
    const k = await loadKernel();
    withScope(() => {
      const p = sanitize(tree3dShape, defaultValues(tree3dShape));
      const slot = tree3dShape.build(k, p).slots[0];
      const out = evenLight(grey, slot, p);
      const row = (j: number) => out.data[j * grey.cols];
      // row 0 is the top of the picture, the tip; the last row the foot, by the light
      expect(row(0)).toBeGreaterThan(0.5);
      expect(row(grey.rows - 1)).toBeLessThan(0.5);
      expect(row(0)).toBeGreaterThan(row(Math.floor(grey.rows / 2)));
      const bp = sanitize(boxShape, defaultValues(boxShape));
      expect(evenLight(grey, boxShape.build(k, bp).slots[0], bp)).toBe(grey);
    });
  });
});
