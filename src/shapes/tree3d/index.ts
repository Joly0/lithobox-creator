// A 3D Christmas tree over a tea light, printed in one piece: one lithophane that follows the
// tree's profile, drooping layers with a wavy hem, each layer's underside rising at 45° to the
// next hem so it prints without supports. A short straight foot stands in a groove in the base,
// which holds the light under the middle. The picture goes all the way round, measured along
// the profile from the foot to the tip.
import { defaultValues, num, round, type PresetValues, type ShapeDefinition, type ShapePreset } from '../../core/shape';
import type { BuildResult, Message, PanelSlot, ParamGroup, ParamValues, WrapProfile } from '../../core/types';
import { cylinder, toMeshData, type Kernel } from '../../geometry/kernel';
import { profileLength } from '../../litho/mesh';
import { lampCuts, puckLamp, roundSlotMatrix, SEAT_DEEPEST, seatDiameter, teaLight } from '../common/base';
import { always, clearanceGroup } from '../common/params';
import { shadeShape } from '../shade';
import { shadeGroups } from '../shade/params';

const COLORS = { base: '#c9ccd3', panel: '#fff4dc' };
/** Layers, each hem's radius as a part of the one below, a layer's top as a part of its hem, the tip's radius (mm). */
const LAYERS = { count: 6, hem: 0.82, top: 0.72, tip: 2.5 };
/** The steepest a layer leans in (run per rise): about 39°, under the 45° a wall can lean. */
const LEAN = 0.8;
/** The hems' waves: how many round, and how far in and out (a part of the radius). */
const WAVES = { count: 9, amp: 0.07 };
/** The foot: how far it stands up straight above the base's groove, the groove's depth, the base's rim (mm). */
const FOOT = { rise: 3, groove: 3, rim: 4 };
/** The play round the foot in its groove, both sides together (mm). */
const FIT = 0.3;
/** Where an LED tea light gives its light: this far over the base's top (mm). */
const GLOW = 15;

const fit = clearanceGroup({ slotClearance: always });
const groups = [
  {
    id: 'panels',
    params: [
      { key: 'treeDiameter', type: 'number', default: 120, min: 70, max: 200, step: 1, unit: 'mm' },
      { key: 'treeHeight', type: 'number', default: 180, min: 100, max: 300, step: 1, unit: 'mm' },
      ...shadeGroups[0].params.filter((d) => d.key === 'panelThickness'),
    ],
  },
  // the play round the tree's foot in the base's groove: a round foot needs less than a box's
  // panels to stand without wobbling
  { ...fit, params: fit.params.map((d) => ({ ...d, default: FIT }) as typeof d) },
  ...shadeGroups.filter((g) => g.id === 'litho'),
  // the light's seat in the base (an LED tea light by default)
  {
    id: 'base',
    params: shadeGroups
      .find((g) => g.id === 'base')!
      .params.filter((d) => d.key !== 'baseGroove' && d.key !== 'baseRim')
      // a tea light sits as low in the base as it goes, a floor left under it
      .map((d) => ({ ...d, visibleIf: d.key === 'lampSeatDepth' ? (p: ParamValues) => !teaLight(p) : d.visibleIf, ...(d.key === 'lampKind' ? { default: 'tealight' } : {}) }) as typeof d),
  },
  shadeGroups.find((g) => g.id === 'print')!,
] as const satisfies ParamGroup[];

export type Tree3DValues = PresetValues<typeof groups>;

/**
 * The back's profile from the foot to the tip, [radius, height, wave weight]: the foot straight
 * up from the groove's floor, then per layer its face up and in from the hem, and (but the last)
 * its underside up and out at 45° to the next hem's wave crests. The layers share the height left and lean
 * alike, at most LEAN (a tree too short for that comes out taller).
 */
export function treeProfile(R: number, height: number, floor: number): WrapProfile {
  const n = LAYERS.count, hems = Array.from({ length: n }, (_, k) => R * LAYERS.hem ** k);
  const tops = hems.map((h, k) => (k === n - 1 ? LAYERS.tip : h * LAYERS.top));
  // an underside rises as far as it goes out to the next hem's wave crests: 45° there too
  const under = hems.slice(1).map((h, k) => h * (1 + WAVES.amp) - tops[k]);
  const foot = FOOT.groove + FOOT.rise;
  const runs = hems.map((h, k) => h - tops[k]);
  const left = height - foot - under.reduce((a, b) => a + b, 0);
  const lean = Math.min(runs.reduce((a, b) => a + b, 0) / Math.max(left, 1), LEAN);
  // the bottom hem stays round: it stands on the base, and waves would lean out over the foot
  const pts: [number, number, number][] = [[R, floor, 0], [R, floor + foot, 0]];
  let z = floor + foot;
  hems.forEach((_, k) => {
    z += runs[k] / lean;
    pts.push([tops[k], z, 0]);
    if (k < n - 1) {
      z += under[k];
      pts.push([hems[k + 1], z, 1]);
    }
  });
  return { points: pts, waves: WAVES.count, amp: WAVES.amp };
}

export const tree3dShape: ShapeDefinition = {
  id: 'tree3d',
  groups,
  presets: [
    { id: 'small', values: { treeDiameter: 100, treeHeight: 150 } },
    { id: 'medium', values: { treeDiameter: 120, treeHeight: 180 } },
    { id: 'large', values: { treeDiameter: 150, treeHeight: 230 } },
  ] satisfies ShapePreset<Tree3DValues>[],
  build(k: Kernel, p: ParamValues): BuildResult {
    const v0 = { ...defaultValues(shadeShape), ...p };
    const v = teaLight(v0) ? { ...v0, lampSeatDepth: SEAT_DEEPEST } : v0;
    const T = num(v, 'panelThickness'), baseTop = num(v, 'baseHeight');
    const R = num(p, 'treeDiameter') / 2 - T, floor = baseTop - FOOT.groove;
    const prof = treeProfile(R, num(p, 'treeHeight'), floor);
    const zs = prof.points.map((q) => q[1]), zc = (Math.min(...zs) + Math.max(...zs)) / 2;
    // the picture evened for the light, which shines from just over the base
    const profile: WrapProfile = { ...prof, points: prof.points.map(([r, z, w]) => [r, z - zc, w]), light: baseTop + GLOW - zc };
    const warnings: Message[] = [];
    const slot: PanelSlot = {
      id: 'tree',
      width: 2 * Math.PI * (R + T / 2),
      height: profileLength(profile),
      thickness: T,
      matrix: roundSlotMatrix(zc),
      wrap: { radius: R, profile },
      kind: 'tier',
      explode: [0, 0, 60],
    };
    // the preview before a photo: the profile's shell, its outside the thickness out along the
    // normal (the hems' waves only come with the lithophane)
    const P = prof.points;
    const nrm = P.map((_, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz);
      return [dz / l, -dr / l];
    });
    const outline: [number, number][] = [...P.map((q): [number, number] => [q[0], q[1]]), ...P.map((q, i): [number, number] => [q[0] + T * nrm[i][0], q[1] + T * nrm[i][1]]).reverse()];
    const shell = new k.CrossSection([outline]).revolve(96);
    const gap = num(v, 'slotClearance') / 2, rOut = R + T + gap;
    const groove = cylinder(k, 0, 0, floor, FOOT.groove + 1, rOut).subtract(cylinder(k, 0, 0, floor - 1, FOOT.groove + 3, R - gap));
    const base = cylinder(k, 0, 0, 0, baseTop, rOut + FOOT.rim).subtract(groove).subtract(k.Manifold.union(lampCuts(k, v, 0, baseTop)));
    if (seatDiameter(v) / 2 > R - gap - 2) warnings.push({ key: 'warn.lampTooBig', vars: { max: round(2 * (R - gap - 2)) } });
    const across = round(2 * (rOut + FOOT.rim));
    return {
      parts: [
        { id: 'base', mesh: toMeshData(base), color: COLORS.base, explode: [0, 0, 0], printRotation: [0, 0, 0] },
        puckLamp(k, v, 0, baseTop),
        { id: 'panel-tree', mesh: toMeshData(shell), color: COLORS.panel, explode: [0, 0, 60], printRotation: [0, 0, 0], preview: true, ghost: true },
      ],
      slots: [slot],
      warnings,
      info: [{ key: 'info.outer', vars: { x: across, y: across, z: round(Math.max(...zs) + T) } }],
    };
  },
};
