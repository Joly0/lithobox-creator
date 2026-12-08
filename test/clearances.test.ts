import { describe, expect, it } from 'vitest';
import { allParams, defaultValues, sanitize, type ShapeDefinition } from '../src/core/shape';
import type { ParamValues } from '../src/core/types';
import { boxLayout } from '../src/shapes/box/layout';
import { shapes } from '../src/shapes';


/** Every clearance and its default: 0.05 mm per side looser than the exact fits used before. */
const DEFAULTS: Record<string, number> = {
  slotClearance: 0.7,
  slotWidthClearance: 0.7,
  plugClearance: 0.2,
  magnetClearance: 0.2,
  bankClearance: 1.1,
  powerTrayClearance: 0.35,
  discClearance: 0.25,
  holderClearance: 0.2,
  hoodClearance: 0.35,
  frameClearance: 0.25,
  spiderClearance: 0.35,
};
/** A shape's own defaults: the 3D tree's round foot wobbles with a box panel's play. */
const OWN: Record<string, Record<string, number>> = { tree3d: { slotClearance: 0.3 } };

describe('clearances', () => {
  for (const s of shapes as ShapeDefinition[])
    it(`${s.id}: one clearances category, not advanced, with the shared defaults`, () => {
      const groups = s.groups.filter((g) => g.id === 'clearances');
      expect(groups.length).toBe(1);
      for (const d of groups[0].params) {
        expect(d.advanced, d.key).toBeFalsy();
        expect(d.default, d.key).toBe(OWN[s.id]?.[d.key] ?? DEFAULTS[d.key]);
      }
      // a clearance lives only in this category
      const elsewhere = s.groups.filter((g) => g.id !== 'clearances').flatMap((g) => g.params).filter((d) => d.key in DEFAULTS);
      expect(elsewhere.map((d) => d.key)).toEqual([]);
      expect(allParams(s).filter((d) => d.key === 'slotClearance').length).toBeLessThanOrEqual(1);
    });

  it('shows the settings the old layout hid: frame lighting, magnets under the stand', () => {
    const panel = shapes.find((s) => s.id === 'panel')!;
    const shown = (v: ParamValues) => {
      const p = sanitize(panel, { ...defaultValues(panel), ...v });
      return allParams(panel).filter((d) => !d.visibleIf || d.visibleIf(p)).map((d) => d.key);
    };
    expect(shown({ lighting: 'frame' })).toEqual(expect.arrayContaining(['slotClearance', 'slotWidthClearance', 'frameClearance']));
    expect(shown({ lighting: 'stand', powerBase: true, powerJoint: 'magnets' })).toEqual(expect.arrayContaining(['magnetDiameter', 'magnetHeight', 'magnetClearance', 'holderClearance']));
    expect(shown({ lighting: 'stand' })).not.toContain('hoodClearance');
  });

  it('the box: the width play is its own setting, the thickness play stays', () => {
    const p = (v: ParamValues) => sanitize(shapes[0], { ...defaultValues(shapes[0]), ...v });
    const a = boxLayout(p({})), b = boxLayout(p({ slotWidthClearance: 1.5 }));
    expect(a.wgap).toBeCloseTo(0.35, 6);
    expect(b.wgap).toBeCloseTo(0.75, 6);
    expect(b.gap).toBeCloseTo(a.gap, 6);
  });

});
