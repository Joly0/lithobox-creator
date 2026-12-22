import { describe, expect, expectTypeOf, it } from 'vitest';
import { defaultValues, matchingPreset, sanitize } from '../src/core/shape';
import type { MeshData } from '../src/core/types';
import { readProject, writeProject } from '../src/export/project';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { polygonLayout, polygonShape } from '../src/shapes/polygon';
import { polygonPanels, SIDES, type PolygonPanelValues } from '../src/shapes/polygon/params';
import { LID_JOINTS } from '../src/shapes/box/params';
import { hashFor, readHash } from '../src/ui/hash';

const solid = (k: Kernel, m: MeshData) => new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices }));

describe('polygon panel settings', () => {
  it('keeps the exact panel keys and side choices, with editable numeric dimensions', () => {
    const panels = polygonPanels({});
    expectTypeOf(panels).toEqualTypeOf<{ sides: '3' | '5' | '6' | '8'; panelWidth: number; panelHeight: number }>();
    expect(panels).toEqual({ sides: '6', panelWidth: 80, panelHeight: 100 });
  });

  it('rejects invalid polygon preset keys and values at compile time', () => {
    type Values = Partial<PolygonPanelValues>;
    expectTypeOf<'panelHieght'>().not.toExtend<keyof Values>();
    expectTypeOf<{ sides: 8 }>().not.toExtend<Values>();
    expectTypeOf<{ sides: '7' }>().not.toExtend<Values>();
    expectTypeOf<{ panelWidth: '70' }>().not.toExtend<Values>();
    expectTypeOf<{ panelHeight: boolean }>().not.toExtend<Values>();
  });

  it('keeps all preset values and restores the lantern with shared settings from links and projects', async () => {
    const lantern = { sides: '8', panelWidth: 70, panelHeight: 150 };
    expect(polygonShape.presets).toEqual([
      { id: 'small', values: { sides: '6', panelWidth: 60, panelHeight: 80 } },
      { id: 'medium', values: { sides: '6', panelWidth: 80, panelHeight: 100 } },
      { id: 'lantern', values: lantern },
    ]);
    const params = { ...lantern, panelThickness: 3.5, topPanel: true };
    const link = readHash('#' + hashFor('polygon', params));
    const { project } = await readProject(await writeProject({ shape: 'polygon', params, photos: [], slots: {} }));
    for (const input of [link.params, project.params]) {
      const p = sanitize(polygonShape, input);
      expect(p).toMatchObject(params);
      expect(matchingPreset(polygonShape, p)?.id).toBe('lantern');
      expect(polygonLayout(p)).toMatchObject({ n: 8, panelW: 70, panelH: 150, thick: 3.5 });
    }
  });

  it('preserves defaults and bounds for malformed settings in links and projects', async () => {
    const params = { sides: 8, panelWidth: 999, panelHeight: '150', obsolete: true };
    const link = readHash('#' + hashFor('polygon', params));
    const { project } = await readProject(await writeProject({ shape: 'polygon', params, photos: [], slots: {} }));
    for (const input of [link.params, project.params]) {
      const p = sanitize(polygonShape, input);
      expect(p).toMatchObject({ sides: '6', panelWidth: 250, panelHeight: 100 });
      expect(p).not.toHaveProperty('obsolete');
      expect(polygonLayout(p)).toMatchObject({ n: 6, panelW: 250, panelH: 100 });
    }
  });

  it('checks the panel fields even when layout is called directly', () => {
    const p = { ...defaultValues(polygonShape), sides: '7', panelWidth: 64.5, panelHeight: Infinity };
    expect(polygonLayout(p)).toMatchObject({ n: 6, panelW: 64.5, panelH: 100 });
  });
});

describe('polygon lamp', () => {
  it('closes the lid over the middle when there is no top picture', async () => {
    const k = await loadKernel();
    const p = sanitize(polygonShape, { ...defaultValues(polygonShape), sides: '5', topPanel: false });
    const L = polygonLayout(p);
    withScope(() => {
      const lid = solid(k, polygonShape.build(k, p).parts.find((x) => x.id === 'lid')!.mesh);
      const centre = k.Manifold.cube([10, 10, L.lidTop - L.lidBottom], true).translate([0, 0, (L.lidTop + L.lidBottom) / 2]);
      expect(lid.intersect(centre).volume()).toBeGreaterThan(100);
    });
  });
  for (const sides of SIDES)
    it(`${sides} sides: closed parts, one picture per side, nothing in the pictures' way`, async () => {
      const k = await loadKernel();
      const p = sanitize(polygonShape, { ...defaultValues(polygonShape), sides });
      const L = polygonLayout(p);
      // a triangle with 80 mm sides is too narrow for the 64 mm lamp seat, and its sharp
      // corners leave too little room for plug and magnet in 14 mm posts; both grow for them
      if (sides === '3') expect([p.panelWidth, p.postSize]).not.toEqual([80, 14]);
      expect(L.warnings).toEqual([]);
      expect(L.joint.magnetsFit).toBe(true);
      withScope(() => {
        const r = polygonShape.build(k, p);
        expect(r.slots.map((s) => s.id)).toEqual(Array.from({ length: Number(sides) }, (_, i) => `side${i + 1}`));
        const real = r.parts.filter((x) => !x.preview);
        expect(real.map((x) => x.id)).toEqual(['body', 'lid']);
        for (const part of real) {
          const m = solid(k, part.mesh);
          expect(m.status(), part.id).toBe('NoError');
          expect(m.volume(), part.id).toBeGreaterThan(1000);
        }
        const body = solid(k, real[0].mesh), lid = solid(k, real[1].mesh);
        const panels = r.parts.filter((x) => x.id.startsWith('panel-')).map((x) => solid(k, x.mesh));
        expect(panels).toHaveLength(Number(sides));
        panels.forEach((a, i) => {
          // pictures stand in their grooves, with the slot clearance all round
          expect(a.intersect(body).volume(), `side ${i + 1} in the body`).toBeLessThan(1e-3);
          expect(a.intersect(lid).volume(), `side ${i + 1} in the lid`).toBeLessThan(1e-3);
          const b = panels[(i + 1) % panels.length];
          expect(a.intersect(b).volume(), `sides ${i + 1} and ${i + 2}`).toBeLessThan(1e-3);
        });
        // the closure's plugs sit in their sockets: lid and body never share material
        expect(lid.intersect(body).volume(), 'lid and body').toBeLessThan(1e-3);
        // the posts hold the pictures: each side's ends reach into the body
        const g = L.gap;
        for (const s of r.slots) {
          const m = s.matrix;
          for (const e of [-1, 1]) {
            const x = (e * (s.width / 2 + g + 1)) as number;
            const at = [m[12] + m[0] * x, m[13] + m[1] * x, m[14]];
            // just past the picture's end, on its mid-plane: the post's material
            const probe = k.Manifold.cube([0.4, 0.4, 0.4], true).translate(at as [number, number, number]);
            expect(probe.intersect(body).volume(), `${s.id} end ${e} held by a post`).toBeGreaterThan(0.05);
          }
        }
      });
    });

  for (const lidJoint of LID_JOINTS)
    for (const sides of SIDES)
      it(`${sides} sides, ${lidJoint}: fits, closed, lid and body apart`, async () => {
        const k = await loadKernel();
        let p = sanitize(polygonShape, { ...defaultValues(polygonShape), sides, lidJoint, lampDiameter: 40 });
        // where a closure does not fit, the post size the warning names makes it fit
        const tight = polygonLayout(p).warnings.find((w) => w.key === 'warn.magnetNoFit');
        if (tight) p = sanitize(polygonShape, { ...p, postSize: Math.ceil(Number(tight.vars!.post) * 2) / 2 });
        expect(polygonLayout(p).warnings.map((w) => w.key)).toEqual([]);
        withScope(() => {
          const r = polygonShape.build(k, p);
          const [body, lid] = r.parts.filter((x) => !x.preview).map((x) => solid(k, x.mesh));
          for (const m of [body, lid]) expect(m.status()).toBe('NoError');
          expect(lid.intersect(body).volume()).toBeLessThan(1e-3);
          // the closure is really there: the lid reaches below its own underside, or has pockets
          const plain = sanitize(polygonShape, { ...p, lidJoint: 'magnet', magnetDiameter: 30 });
          const bare = solid(k, polygonShape.build(k, plain).parts[1].mesh);
          expect(Math.abs(lid.volume() - bare.volume()), 'the closure changes the lid').toBeGreaterThan(1);
        });
      });
});
