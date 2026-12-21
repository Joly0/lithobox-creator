import { describe, expect, expectTypeOf, it } from 'vitest';
import { matchingPreset, sanitize } from '../src/core/shape';
import type { ParamValues } from '../src/core/types';
import { readProject, writeProject } from '../src/export/project';
import { getShape } from '../src/shapes';
import type { ArcValues } from '../src/shapes/arc/params';
import { hashFor, readHash } from '../src/ui/hash';

function checkRestoration(id: string, preset: string, malformed: ParamValues, expected: ParamValues) {
  const shape = getShape(id);

  async function restore(params: ParamValues) {
    const link = readHash('#' + hashFor(id, params));
    const { project } = await readProject(await writeProject({ shape: id, params, photos: [], slots: {} }));
    return [link, project].map((input) => {
      expect(input.shape).toBe(shape.id);
      return sanitize(shape, input.params);
    });
  }

  it('restores a preset from links and projects', async () => {
    const values = shape.presets?.find((p) => p.id === preset)?.values;
    expect(values).toBeDefined();
    for (const p of await restore({ ...values, bedSize: 220 })) {
      expect(p.bedSize).toBe(220);
      expect(matchingPreset(shape, p)?.id).toBe(preset);
    }
  });

  it('sanitizes malformed links and projects while keeping valid settings', async () => {
    for (const p of await restore({ ...malformed, obsolete: true })) {
      expect(p).toMatchObject(expected);
      expect(p).not.toHaveProperty('obsolete');
    }
  });
}

describe('arc presets', () => {
  it('checks keys and dimensions', () => {
    type Values = Partial<ArcValues>;
    expectTypeOf<'arcWidht'>().not.toExtend<keyof Values>();
    expectTypeOf<{ panelHeight: '75' }>().not.toExtend<Values>();
    expectTypeOf<ArcValues['arcWidth' | 'panelHeight' | 'arcRadius']>().toEqualTypeOf<number>();
  });

  checkRestoration(
    'arc',
    'small',
    { arcWidth: 999, panelHeight: '75', arcRadius: 220 },
    { arcWidth: 300, panelHeight: 100, arcRadius: 220 },
  );
});
