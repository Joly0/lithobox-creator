// Registry of available shapes. Add new shapes here.
import type { ShapeDefinition } from '../core/shape';
import type { ParamValues } from '../core/types';
import { boxShape } from './box';
import { panelShape } from './panel';
import { cylinderShape } from './cylinder';
import { arcShape } from './arc';
import { polygonShape } from './polygon';
import { shadeShape } from './shade';
import { sphereShape } from './sphere';
import { ornamentShape } from './ornament';
import { heartToOrnament } from './ornament/legacy';
import { tree3dShape } from './tree3d';

export const shapes: ShapeDefinition[] = [boxShape, panelShape, cylinderShape, arcShape, polygonShape, shadeShape, sphereShape, ornamentShape, tree3dShape];

const SHAPE_ALIASES: Record<string, { to: string; values: (v: ParamValues) => ParamValues }> = { heart: { to: 'ornament', values: heartToOrnament } };

/** Resolve a retired shape id and convert its saved settings at the input boundary. */
export function resolveShapeId(id: string, values: Partial<ParamValues> = {}): { id: string; values: Partial<ParamValues> } {
  const alias = SHAPE_ALIASES[id];
  return alias ? { id: alias.to, values: alias.values(values as ParamValues) } : { id, values };
}

export function getShape(id: string): ShapeDefinition {
  return shapes.find((s) => s.id === id) ?? shapes[0];
}
