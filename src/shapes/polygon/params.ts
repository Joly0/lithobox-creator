import { formatParam } from '../../core/format';
import type { NumberParam, ParamGroup, SelectParam } from '../../core/types';
import { boxGroups } from '../box/params';
import { always, clearanceGroup, fromBox } from '../common/params';

// Keep the local keys and options literal before the shared groups widen them to ParamDef.
const sideCount = { key: 'sides', type: 'select', default: '6', options: ['3', '5', '6', '8'] } as const satisfies SelectParam;
const width = { key: 'panelWidth', type: 'number', default: 80, min: 30, max: 250, step: 0.5, unit: 'mm' } as const satisfies NumberParam;
const height = { key: 'panelHeight', type: 'number', default: 100, min: 30, max: 300, step: 0.5, unit: 'mm' } as const satisfies NumberParam;
export const SIDES = sideCount.options;

type PanelParam = typeof sideCount | typeof width | typeof height;
export type PolygonPanelValues = {
  [D in PanelParam as D['key']]: D extends SelectParam ? D['options'][number] : number;
};

/** Layout also runs while sanitize is settling limits, so read just these fields without restarting it. */
export function polygonPanels(p: Record<string, unknown>): PolygonPanelValues {
  const dimension = (def: NumberParam) => {
    const v = p[def.key];
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(def.max, Math.max(def.min, v)) : def.default;
  };
  return {
    [sideCount.key]: SIDES.find((s) => s === p[sideCount.key]) ?? sideCount.default,
    [width.key]: dimension(width),
    [height.key]: dimension(height),
  };
}

const group = (id: string) => boxGroups.find((g) => g.id === id)!;
const box = (...keys: string[]) => keys.map((k) => fromBox(k, always));

export const polygonGroups: ParamGroup[] = [
  {
    id: 'panels',
    params: [
      sideCount,
      formatParam,
      width,
      height,
      ...box('panelThickness', 'slotEngage'),
    ],
  },
  // play between the parts this shape has
  clearanceGroup({ slotClearance: always, slotWidthClearance: always, plugClearance: always, magnetClearance: always, bankClearance: always, powerTrayClearance: always, discClearance: always }),
  group('litho'),
  // the polygon's plugs hold the magnets with 14 mm posts
  { ...group('frame'), params: group('frame').params.map((d) => (d.key === 'postSize' ? fromBox('postSize', always, { default: 14 }) : d)) },
  group('base'),
  group('cable'),
  // the box's lid and closures
  // the box's lid and closures, and like the box a picture on top (cut to the polygon; off at first)
  { ...group('lid'), params: [fromBox('topPanel', always, { default: false }), ...group('lid').params] },
  group('text'),
  group('power'),
  group('print'),
];
