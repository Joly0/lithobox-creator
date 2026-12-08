import { describe, expect, it } from 'vitest';
import { defaultValues, sanitize, type ShapeDefinition } from '../src/core/shape';
import { orientForPrint } from '../src/export/transform';
import { loadKernel, withScope } from '../src/geometry/kernel';
import { ornamentShape } from '../src/shapes/ornament';
import { panelShape } from '../src/shapes/panel';
import { sphereShape } from '../src/shapes/sphere/index';

const cases: [string, ShapeDefinition, Record<string, unknown>][] = [
  ['ornament on its foot', ornamentShape, { outline: 'star', loop: true }],
  ['hanging ornament', ornamentShape, { outline: 'heart', loop: true, ornamentStand: 'none' }],
  ['heart ornament on its stand', ornamentShape, { outline: 'heart', heartFlat: 25, ornamentStand: 'stand', lampKind: 'puck', loop: true }],
  ['flat picture', panelShape, { lighting: 'plain', loop: true }],
  ['bauble loop cap', sphereShape, { sphereDiameter: 60, mount: 'fairy', capStyle: 'loop' }],
];

describe('an S-hook for the loop', () => {
  for (const [name, shape, over] of cases)
    it(`${name}: a separate hook hangs through the loop and prints flat`, async () => {
      const k = await loadKernel();
      withScope(() => {
        const r = shape.build(k, sanitize(shape, { ...defaultValues(shape), ...over, loopHook: true }));
        const solid = (id: string) => {
          const x = r.parts.find((q) => q.id === id)!;
          return new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: x.mesh.positions, triVerts: x.mesh.indices }));
        };
        const part = r.parts.find((x) => x.id === 'hook')!;
        expect(part.object, 'its own object').toBeUndefined();
        const hook = solid('hook'), loop = solid(r.parts.some((x) => x.id === 'loop') ? 'loop' : 'cap');
        expect(hook.status()).toBe('NoError');
        // lying flat: as high as the wire is thick
        const flat = orientForPrint(part.mesh, part.printRotation);
        let top = 0;
        for (let i = 2; i < flat.length; i += 3) top = Math.max(top, flat[i]);
        expect(top).toBeCloseTo(3, 3);
        // clear of the loop, but through its hole
        expect(hook.intersect(loop).volume()).toBeLessThan(1e-3);
        expect(hook.intersect(loop.hull()).volume()).toBeGreaterThan(1);
        // the loop stays closed
        expect(r.parts.find((x) => x.id === (shape === sphereShape ? 'cap' : 'loop'))!.mesh.positions.length).toBe(
          shape.build(k, sanitize(shape, { ...defaultValues(shape), ...over, loopHook: false })).parts.find((x) => x.id === (shape === sphereShape ? 'cap' : 'loop'))!.mesh.positions.length,
        );
      });
    });
});
