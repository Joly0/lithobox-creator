// Convert a saved heart design to the ornament that replaced it.
import type { ParamValues } from '../../core/types';

const DROP = new Set(['panelWidth', 'panelHeight', 'lighting', 'lampDistance', 'picFormat']);

export function heartToOrnament(v: ParamValues): ParamValues {
  const ornamentStand = v.lighting === 'base' ? 'universal' : v.lighting === 'plain' ? 'none' : 'stand';
  const rest = Object.fromEntries(Object.entries(v).filter(([key]) => !DROP.has(key)));
  return {
    ...rest,
    outline: 'heart',
    ornamentSize: v.panelWidth ?? 120,
    heartFlat: v.heartFlat ?? 25,
    ornamentStand,
    lampKind: v.lampKind ?? 'puck',
    ...(ornamentStand === 'stand' ? { standDistance: v.lampDistance ?? 40 } : {}),
  };
}
