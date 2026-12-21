import { describe, expect, expectTypeOf, it } from 'vitest';
import { matchingPreset, sanitize } from '../src/core/shape';
import type { ParamValues } from '../src/core/types';
import { readProject, writeProject } from '../src/export/project';
import { getShape } from '../src/shapes';
import type { ArcValues } from '../src/shapes/arc/params';
import type { BoxValues } from '../src/shapes/box/params';
import type { CylinderValues } from '../src/shapes/cylinder/params';
import type { OrnamentValues } from '../src/shapes/ornament';
import type { PanelValues } from '../src/shapes/panel/params';
import type { ShadeValues } from '../src/shapes/shade/params';
import type { SphereValues } from '../src/shapes/sphere/params';
import type { Tree3DValues } from '../src/shapes/tree3d';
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

describe('box presets', () => {
  it('checks keys, dimensions and rectangular mode', () => {
    type Values = Partial<BoxValues>;
    expectTypeOf<'panelWidht'>().not.toExtend<keyof Values>();
    expectTypeOf<{ rectangular: 'false' }>().not.toExtend<Values>();
    expectTypeOf<{ lampDiameter: '40' }>().not.toExtend<Values>();
    expectTypeOf<BoxValues['rectangular']>().toEqualTypeOf<boolean>();
    expectTypeOf<BoxValues['panelWidth' | 'panelHeight' | 'panelThickness' | 'lampDiameter']>().toEqualTypeOf<number>();
  });

  checkRestoration(
    'box',
    'mini',
    { panelWidth: 999, panelHeight: '50', rectangular: 'true', lampDiameter: 40 },
    { panelWidth: 300, panelHeight: 156, rectangular: false, lampDiameter: 40 },
  );
});

describe('cylinder presets', () => {
  it('checks keys and dimensions', () => {
    type Values = Partial<CylinderValues>;
    expectTypeOf<'cylDiamter'>().not.toExtend<keyof Values>();
    expectTypeOf<{ cylDiameter: '100' }>().not.toExtend<Values>();
    expectTypeOf<CylinderValues['cylDiameter' | 'panelHeight']>().toEqualTypeOf<number>();
  });

  checkRestoration(
    'cylinder',
    'tall',
    { cylDiameter: '80', panelHeight: 999, topRing: false },
    { cylDiameter: 100, panelHeight: 300, topRing: false },
  );
});

describe('ornament presets', () => {
  it('checks keys, sizes and the outline and picture choices', () => {
    type Values = Partial<OrnamentValues>;
    expectTypeOf<'ornamentSzie'>().not.toExtend<keyof Values>();
    expectTypeOf<{ outline: 'square' }>().not.toExtend<Values>();
    expectTypeOf<{ ornamentPicture: 'head' }>().not.toExtend<Values>();
    expectTypeOf<{ ornamentSize: '90' }>().not.toExtend<Values>();
    expectTypeOf<OrnamentValues['ornamentPicture']>().toEqualTypeOf<'full' | 'face'>();
  });

  checkRestoration(
    'ornament',
    'gingerbreadFace',
    { outline: 'square', ornamentPicture: 'head', ornamentSize: 1, loop: false },
    { outline: 'circle', ornamentPicture: 'full', ornamentSize: 30, loop: false },
  );
});

describe('panel presets', () => {
  it('checks keys and dimensions', () => {
    type Values = Partial<PanelValues>;
    expectTypeOf<'panelHieght'>().not.toExtend<keyof Values>();
    expectTypeOf<{ panelWidth: '180' }>().not.toExtend<Values>();
    expectTypeOf<PanelValues['panelWidth' | 'panelHeight']>().toEqualTypeOf<number>();
  });

  checkRestoration(
    'panel',
    'landscape',
    { panelWidth: '180', panelHeight: 999, lighting: 'frame' },
    { panelWidth: 150, panelHeight: 300, lighting: 'frame' },
  );
});

describe('shade presets', () => {
  it('checks keys, dimensions, shade profiles and sockets', () => {
    type Values = Partial<ShadeValues>;
    expectTypeOf<'bottomDiamter'>().not.toExtend<keyof Values>();
    expectTypeOf<{ topDiameter: '90' }>().not.toExtend<Values>();
    expectTypeOf<{ shadeShape: 'sphere' }>().not.toExtend<Values>();
    expectTypeOf<{ socket: 'e12' }>().not.toExtend<Values>();
    expectTypeOf<ShadeValues['socket']>().toEqualTypeOf<'e14' | 'e27'>();
  });

  checkRestoration(
    'shade',
    'small',
    { shadeShape: 'sphere', topDiameter: '90', bottomDiameter: 999, panelHeight: 190, socket: 'e12' },
    { shadeShape: 'cone', topDiameter: 120, bottomDiameter: 300, panelHeight: 190, socket: 'e27' },
  );
});

describe('sphere presets', () => {
  it('checks keys, dimensions, mounts, projection and lamp settings', () => {
    type Values = Partial<SphereValues>;
    expectTypeOf<'sphereHieght'>().not.toExtend<keyof Values>();
    expectTypeOf<{ sphereDiameter: '60' }>().not.toExtend<Values>();
    expectTypeOf<{ mount: 'table' }>().not.toExtend<Values>();
    expectTypeOf<{ projection: 'wrap' }>().not.toExtend<Values>();
    expectTypeOf<{ socketInside: 1 }>().not.toExtend<Values>();
    expectTypeOf<{ tableLamp: 'led' }>().not.toExtend<Values>();
    expectTypeOf<SphereValues['mount']>().toEqualTypeOf<'standalone' | 'base' | 'fairy'>();
  });

  checkRestoration(
    'sphere',
    'bauble60',
    { sphereDiameter: '60', mount: 'table', projection: 'wrap', wrapWidth: 720, baseFeet: 'true', bandTop: 50 },
    { sphereDiameter: 200, mount: 'standalone', projection: 'front', wrapWidth: 360, baseFeet: false, bandTop: 50 },
  );
});

describe('3D tree presets', () => {
  it('checks keys and dimensions', () => {
    type Values = Partial<Tree3DValues>;
    expectTypeOf<'treeHieght'>().not.toExtend<keyof Values>();
    expectTypeOf<{ treeHeight: '150' }>().not.toExtend<Values>();
    expectTypeOf<Tree3DValues>().toEqualTypeOf<{ treeDiameter: number; treeHeight: number }>();
  });

  checkRestoration(
    'tree3d',
    'small',
    { treeDiameter: 999, treeHeight: '150', lampKind: 'puck' },
    { treeDiameter: 200, treeHeight: 180, lampKind: 'puck' },
  );
});
