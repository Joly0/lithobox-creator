import { describe, expect, it } from 'vitest';
import { defaultValues, sanitize, type ShapeDefinition } from '../src/core/shape';
import { loadKernel, withScope } from '../src/geometry/kernel';
import { heartShape } from '../src/shapes/heart';
import { ornamentShape } from '../src/shapes/ornament';
import { panelShape } from '../src/shapes/panel';
import { sphereShape } from '../src/shapes/sphere/index';

const cases: [string, ShapeDefinition, Record<string, unknown>][] = [
  ['ornament on its foot', ornamentShape, { outline: 'star', loop: true }],
  ['hanging ornament', ornamentShape, { outline: 'heart', loop: true, ornamentStand: 'none' }],
  ['heart', heartShape, { lighting: 'plain', loop: true }],
  ['flat picture', panelShape, { lighting: 'plain', loop: true }],
  ['bauble loop cap', sphereShape, { sphereDiameter: 60, mount: 'fairy', capStyle: 'loop' }],
];

describe('a hook instead of a closed loop', () => {
  for (const [name, shape, over] of cases)
    it(`${name}: the hook opens the loop and every part stays solid`, async () => {
      const k = await loadKernel();
      withScope(() => {
        const printed = (hook: boolean) => {
          const r = shape.build(k, sanitize(shape, { ...defaultValues(shape), ...over, loopHook: hook }));
          return r.parts.filter((x) => !x.preview).map((x) => new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: x.mesh.positions, triVerts: x.mesh.indices })));
        };
        const volume = (ms: ReturnType<typeof printed>) => ms.reduce((a, m) => a + m.volume(), 0);
        const loop = printed(false), hook = printed(true);
        for (const m of hook) expect(m.status()).toBe('NoError');
        expect(volume(loop) - volume(hook)).toBeGreaterThan(0.5);
      });
    });
});
