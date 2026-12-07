import { describe, expect, it } from 'vitest';
import { defaultValues, sanitize } from '../src/core/shape';
import { loadKernel, withScope } from '../src/geometry/kernel';
import { addLithophanes } from '../src/litho/build';
import { neckLayout, sphereShape } from '../src/shapes/sphere/index';

const bauble = (over: Record<string, unknown>) => sanitize(sphereShape, { ...defaultValues(sphereShape), sphereDiameter: 60, mount: 'fairy', ...over });

describe('bauble cap', () => {
  it('the clamping cap\'s tube goes into the neck freely and is squeezed at the ball', () => {
    const N = neckLayout(bauble({ capStyle: 'clamp', bulbDiameter: 5 }));
    expect(N.boreTop).toBeGreaterThan(N.tubeOut);
    expect(N.grip).toBeLessThan(N.tubeOut);
    expect(N.hole).toBeGreaterThan(N.tubeOut);
    // the squeeze can close the slit, not more: the tube's circumference shrinks less than the slit is wide
    expect(2 * Math.PI * (N.tubeOut - N.grip)).toBeLessThan(N.slit + 1);
    expect(N.tubeIn).toBeGreaterThan(N.slit / 2);
  });
  it('builds both caps as solid parts', async () => {
    const k = await loadKernel();
    for (const capStyle of ['clamp', 'string', 'loop']) {
      withScope(() => {
        const r = sphereShape.build(k, bauble({ capStyle }));
        for (const id of ['neck', 'cap']) {
          const part = r.parts.find((x) => x.id === id)!;
          expect(part.mesh.indices.length, `${capStyle} ${id}`).toBeGreaterThan(0);
        }
        const info = { clamp: 'info.sphereFairy', string: 'info.sphereString', loop: 'info.sphereLoop' }[capStyle];
        expect(r.info.some((m) => m.key === info)).toBe(true);
      });
    }
  });
  it("opens the loop cap's wire exit into a slit to the rim, so a battery string's wire slides in", async () => {
    const k = await loadKernel();
    withScope(() => {
      const cap = (wireExit: string) => {
        const m = sphereShape.build(k, bauble({ capStyle: 'loop', wireExit })).parts.find((x) => x.id === 'cap')!.mesh;
        return new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices }));
      };
      const slit = cap('slit'), hole = cap('hole');
      expect(slit.status()).toBe('NoError');
      expect(hole.status()).toBe('NoError');
      // the slit takes the ring's wall away from the hole to the rim
      expect(hole.volume() - slit.volume()).toBeGreaterThan(5);
    });
  });
  it('makes an oval bauble: squashed or stretched, the neck still joins the ball and the ball is solid', async () => {
    const k = await loadKernel();
    for (const baubleHeight of [75, 100, 130])
      withScope(() => {
        const p = bauble({ baubleHeight, projection: 'band', wrapWidth: 360 });
        const r = sphereShape.build(k, p);
        const grey = { cols: 32, rows: 32, data: new Float32Array(32 * 32).fill(0.5) };
        addLithophanes(k, r, p, { round: grey }, 1);
        const solid = (id: string) => {
          const m = r.parts.find((x) => x.id === id)!.mesh;
          return new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices }));
        };
        const ball = solid('litho-round'), neck = solid('neck');
        expect(ball.status(), `${baubleHeight}`).toBe('NoError');
        // the cone reaches into the wall, so neck and ball print as one
        expect(ball.intersect(neck).volume(), `${baubleHeight}`).toBeGreaterThan(1);
        // the ball's height over its width follows the setting
        const b = ball.boundingBox(), w = b.max[0] - b.min[0], h = b.max[1] - b.min[1];
        expect(h / w, `${baubleHeight}`).toBeGreaterThan((baubleHeight / 100) * 0.85);
        expect(h / w, `${baubleHeight}`).toBeLessThan((baubleHeight / 100) * 1.05);
      });
  });
});
