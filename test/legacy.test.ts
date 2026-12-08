import { describe, expect, it } from 'vitest';
import { heartToOrnament } from '../src/shapes/ornament/legacy';
import { resolveShapeId } from '../src/shapes';

describe('heart to ornament migration', () => {
  it('uses the old heart defaults when values are missing', () => {
    expect(heartToOrnament({})).toEqual({ outline: 'heart', ornamentSize: 120, heartFlat: 25, ornamentStand: 'stand', lampKind: 'puck', standDistance: 40 });
  });

  it('maps each lighting and drops only the retired panel settings', () => {
    expect(heartToOrnament({ panelWidth: 140, panelHeight: 128, lighting: 'base', lampDistance: 55, picFormat: '4:3', heartFlat: 0, lampKind: 'tealight', lithoMargin: 3 })).toEqual({
      outline: 'heart', ornamentSize: 140, heartFlat: 0, ornamentStand: 'universal', lampKind: 'tealight', lithoMargin: 3,
    });
    expect(heartToOrnament({ lighting: 'plain' })).toEqual({ outline: 'heart', ornamentSize: 120, heartFlat: 25, ornamentStand: 'none', lampKind: 'puck' });
    for (const lighting of ['stand', 'future']) expect(heartToOrnament({ lighting, lampDistance: 55 }).ornamentStand).toBe('stand');
    expect(heartToOrnament({ lighting: 'stand', lampDistance: 55 }).standDistance).toBe(55);
  });
});

describe('shape aliases', () => {
  it('resolves a heart and converts its values', () => {
    expect(resolveShapeId('heart', { panelWidth: 90, lighting: 'plain' })).toEqual({
      id: 'ornament', values: { outline: 'heart', ornamentSize: 90, heartFlat: 25, ornamentStand: 'none', lampKind: 'puck' },
    });
  });

  it('leaves a registered id and its values alone', () => {
    const values = { panelWidth: 90 };
    const resolved = resolveShapeId('box', values);
    expect(resolved.id).toBe('box');
    expect(resolved.values).toBe(values);
  });
});
