// Ornament: a small flat lithophane cut to an outline (circle, star, hexagon, heart, and for
// Christmas a tree, bell, snowflake or gingerbread man) with a loop on top to hang it by a ribbon.
// A gingerbread man can have the photo in its face only: the head is the lithophane, the body
// plain and full thickness round it, printed with it as one piece. It prints standing in a breakaway cradle (a colour picture lying flat), in one piece with its
// loop (the loop is a second volume of the lithophane's slicer object).
//
// Model space: millimetres, Z up, the ornament standing upright facing -Y, its bottom on z = 0.
import { bool, defaultValues, num, round, type ShapeDefinition, str } from '../../core/shape';
import type { BuildResult, Message, Outline, PanelSlot, ParamDef, ParamGroup, ParamValues, PartOutput } from '../../core/types';
import type { CrossSection, Kernel, Manifold } from '../../geometry/kernel';
import { toMeshData } from '../../geometry/kernel';
import { outlinePoints, type PanelSpec } from '../../litho/mesh';
import { supportFins } from '../../litho/supports';
import { boxGroups } from '../box/params';
import { roundSlotMatrix, SEAT_THROUGH } from '../common/base';
import { fromBox } from '../common/params';
import { ensureFont } from '../../geometry/text';
import { buildStand } from '../panel/stand';
import { footed, holderParams, lampKind, lightGroups, lightingOf, onHolder, standOf, teaLit } from './light';
import { buildSeatBase } from '../panel/seat';
import { GINGER_HEAD, hangingLoop, loopAnchor, loopHook, loopWidth, outlineFor, outlineSize, OUTLINES } from '../common/outlines';

const COLORS = { litho: '#f4ead7', panel: '#fff4dc' };
const faceOnly = (p: Record<string, unknown>) => p.outline === 'gingerbread' && p.ornamentPicture === 'face';
const shapedFoot = (p: Record<string, unknown>) => standOf(p) === 'shaped';
// on the universal foot it keeps its loop, so it can hang on the tree as well
const loop = (p: Record<string, unknown>) => p.loop === true && !shapedFoot(p);
const standing = (p: Record<string, unknown>) => standOf(p) !== 'none';
const litho = boxGroups.find((g) => g.id === 'litho')!;
/** Every ornament prints standing, in a breakaway cradle; a colour picture lies flat on its coloured back. */
const upright = (p: ParamValues) => !bool(p, 'lithoColour');
const printRot = (p: ParamValues): [number, number, number] => (upright(p) ? [90, 0, 0] : [0, 0, 0]);
const infoKey = (p: ParamValues) => (upright(p) ? 'info.ornament' : 'info.ornamentFlat');
const cradleSize = (p: ParamValues) => String(p.lithoSupportSize ?? 'normal');

export const ornamentGroups: ParamGroup[] = [
  {
    id: 'panels',
    params: [
      { key: 'outline', type: 'select', default: 'circle', options: OUTLINES },
      { key: 'ornamentPicture', type: 'select', default: 'full', options: ['full', 'face'], visibleIf: (p) => p.outline === 'gingerbread' },
      { key: 'ornamentSize', type: 'number', default: 80, min: 30, max: 300, step: 1, unit: 'mm' },
      { key: 'heartFlat', type: 'number', default: 0, min: 0, max: 80, step: 1, unit: 'mm', visibleIf: (p) => p.outline === 'heart' },
      fromBox('panelThickness', () => true, { default: 2.8 }),
      { key: 'gingerBody', type: 'select', default: 'iced', options: ['iced', 'plain'], visibleIf: faceOnly },
      // 'shaped' is the first foot, a groove in this ornament's own shape: kept for old projects
      { key: 'ornamentStand', type: 'select', default: 'universal', options: ['universal', 'stand', 'none', 'shaped'] },
      lampKind,
      { key: 'lampTilt', type: 'number', default: 30, min: 0, max: 45, step: 5, unit: 'deg', visibleIf: (p) => footed(p) && teaLit(p) },
      { key: 'lampDistance', type: 'number', default: 2.5, min: 1, max: 60, step: 0.5, unit: 'mm', visibleIf: footed },
      ...holderParams,
      { key: 'baseWidth', type: 'number', default: 0, min: 0, max: 250, step: 1, unit: 'mm', visibleIf: footed },
      { key: 'baseDepth', type: 'number', default: 0, min: 0, max: 250, step: 1, unit: 'mm', visibleIf: footed },
      // at least the grooves' 7 mm and 2 mm under them
      { key: 'baseHeight', type: 'number', default: 10, min: 9, max: 40, step: 0.5, unit: 'mm', visibleIf: standing },
      { key: 'loop', type: 'bool', default: true, visibleIf: (p) => !shapedFoot(p) },
      { key: 'loopHook', type: 'bool', default: false, visibleIf: (p) => !shapedFoot(p) && p.loop === true },
      { key: 'loopHole', type: 'number', default: 5, min: 2, max: 12, step: 0.5, unit: 'mm', visibleIf: loop },
    ],
  },
  // it prints standing in its own cradle, always: only the size of the cradle's fins to choose
  { ...litho, params: litho.params.filter((d) => d.key !== 'lithoSupports').map((d) => (d.key === 'lithoSupportSize' ? { ...d, visibleIf: (p: ParamValues) => !p.lithoColour } : d) as ParamDef) },
  ...lightGroups,
  boxGroups.find((g) => g.id === 'print')!,
];

export const ornamentShape: ShapeDefinition = {
  id: 'ornament',
  groups: ornamentGroups,
  presets: [
    { id: 'ball', values: { outline: 'circle', ornamentSize: 60 } },
    { id: 'star', values: { outline: 'star', ornamentSize: 80 } },
    { id: 'heart', values: { outline: 'heart', ornamentSize: 70 } },
    { id: 'tree', values: { outline: 'tree', ornamentSize: 90 } },
    { id: 'snowflake', values: { outline: 'snowflake', ornamentSize: 80 } },
    { id: 'snowflakeRound', values: { outline: 'snowflakeRound', ornamentSize: 80 } },
    { id: 'bell', values: { outline: 'bell', ornamentSize: 70 } },
    { id: 'gingerbread', values: { outline: 'gingerbread', ornamentSize: 90, ornamentPicture: 'full' } },
    { id: 'gingerbreadFace', values: { outline: 'gingerbread', ornamentSize: 90, ornamentPicture: 'face' } },
  ],
  validate: () => [],
  async prepare(p) {
    if (lightingOf(p) !== 'plain' && str(p, 'baseText').trim()) await ensureFont(str(p, 'textFont'));
  },
  build(k, p): BuildResult {
    const figure = outlineFor(str(p, 'outline'), num(p, 'ornamentSize'), p.outline === 'heart' ? num(p, 'heartFlat') : 0);
    const [w, h] = outlineSize(figure);
    const T = num(p, 'panelThickness');
    const parts: PartOutput[] = [];
    // the lithophane: the whole outline, or a gingerbread man's head (its panel space then
    // centred on the head, `dy` above the figure's middle)
    let o = figure, dy = 0;
    if (faceOnly(p)) {
      const s = h / (GINGER_HEAD.cy + GINGER_HEAD.r), r = GINGER_HEAD.r * s;
      dy = Math.max(...outlinePoints(figure).map((q) => q[1])) - r;
      o = { radius: r, cy: 0 };
    }
    const [pw, ph] = outlineSize(o);
    if (onHolder(p)) return inHolder(k, p, figure, o, dy, w, h, T);
    if (standOf(p) !== 'none') return onFoot(k, p, figure, o, dy, w, h, T);
    const matrix = roundSlotMatrix(h / 2 + dy);
    const slot: PanelSlot = { id: 'picture', width: pw, height: ph, thickness: T, matrix, outline: o, explode: [0, 0, 0], upright: upright(p) };
    const pts = outlinePoints(o);
    if (o !== figure) {
      // the body round the head: plain, full thickness, half a millimetre into the head's margin
      const body = gingerBody(k, p, new k.CrossSection([outlinePoints(figure)]), o.radius, dy, h, T).translate([0, -dy, 0]);
      parts.push({ id: 'body', object: 'litho-picture', mesh: toMeshData(body), matrix, color: COLORS.litho, explode: [0, 0, 0], printRotation: printRot(p) });
    }
    // the stand-in until a photo is placed: the outline, plain
    const stand = new k.CrossSection([pts]).extrude(T).translate([0, 0, -T / 2]);
    parts.push({ id: 'panel-picture', mesh: toMeshData(stand), matrix, color: COLORS.panel, explode: [0, 0, 0], printRotation: [0, 0, 0], preview: true, ghost: true });
    let top = h;
    let ringCs: CrossSection | null = null;
    if (bool(p, 'loop')) {
      // into the margin only, never over the picture
      const margin = typeof p.lithoMargin === 'number' ? p.lithoMargin : 2;
      const at = loopAnchor(o, pts, loopWidth(num(p, 'loopHole')));
      const ring = hangingLoop(k, at, T, num(p, 'loopHole'), margin, pts, bool(p, 'loopHook'));
      top = h / 2 + dy + ring.boundingBox().max[1];
      // printed with the picture, in its panel space, as one object
      parts.push({ id: 'loop', object: 'litho-picture', mesh: toMeshData(ring), matrix, color: COLORS.litho, explode: [0, 0, 0], printRotation: printRot(p) });
      if (bool(p, 'loopHook')) parts.push({ id: 'hook', mesh: toMeshData(loopHook(k, at, T, num(p, 'loopHole'))), matrix, color: COLORS.litho, explode: [0, 0, 15], printRotation: [0, 90, 0] });
      ringCs = ring.project().translate([0, dy]);
    }
    // the cradle is built round the whole figure, in its own frame
    if (upright(p)) parts.push({ id: 'cradle', object: 'litho-picture', mesh: toMeshData(cradle(k, outlinePoints(figure), ringCs, T, cradleSize(p)).translate([0, -dy, 0])), matrix, color: '#8fb7ff', explode: [0, 0, 0], printRotation: printRot(p), printOnly: true });
    const info: Message[] = [
      { key: 'info.outer', vars: { x: round(w), y: round(T), z: round(top) } },
      { key: infoKey(p), vars: { w: round(w), h: round(h), t: T } },
    ];
    return { parts, slots: [slot], warnings: [], info };
  },
};

/**
 * The cradle that holds a standing figure while it prints (mm): its gap round the figure, side
 * width, plate thickness, tab spacing along the edge; each tab tapers from `tab` wide at the plate
 * to `neck` at the figure, `tabThick` thick, and stops `touch` short of the figure's edge: like the
 * fins (supports.ts), the slicer then gives tab and figure their own walls that only touch, so
 * the tab comes off clean instead of leaving a nub.
 */
const CRADLE = { gap: 0.3, side: 4, thick: 1.2, every: 20, tab: 2, neck: 1, tabThick: 0.8, touch: 0.01 };

/**
 * A breakaway cradle so an outlined figure prints standing, like a rectangular picture: a thin
 * plate under every downward edge of the figure down to the bed, CRADLE.gap clear of it and its
 * loop, so no overhang prints onto air, and a rail each side up to the figure's widest point, on
 * which the usual fins stand. Above that the figure grows from its own body and needs nothing.
 * Tapered tabs every CRADLE.every mm of edge, where the plate is beside it, hold the figure.
 * Figure coordinates; the figure's lowest edge (its legs) stands on the bed beside it.
 */
function cradle(k: Kernel, outer: [number, number][], ring: CrossSection | null, T: number, size: string): Manifold {
  const c = CRADLE;
  const n = outer.length, next = (i: number) => outer[(i + 1) % n];
  const area = (q: [number, number][]) => q.reduce((a, [x, y], i) => a + x * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * y, 0);
  const ccw = (q: [number, number][]) => (area(q) > 0 ? q : [...q].reverse());
  const xs = outer.map((q) => q[0]), ys = outer.map((q) => q[1]);
  const xMin = Math.min(...xs), xMax = Math.max(...xs), y0 = Math.min(...ys);
  const x0 = xMin - c.side, x1 = xMax + c.side;
  // the rails reach the figure's widest point, the higher of its two sides
  const yTop = Math.max(outer[xs.indexOf(xMin)][1], outer[xs.indexOf(xMax)][1]);
  const fig = new k.CrossSection([outer]);
  // the loop prints with the figure: keep clear of it too, tabs included
  const clear = ring ? fig.add(ring) : fig;
  // everything under some edge of the figure, down to the bed; the figure itself is cut out below
  const under = outer.flatMap(([ax, ay], i) => {
    const [bx, by] = next(i);
    return ax === bx ? [] : [ccw([[ax, y0], [bx, y0], [bx, by], [ax, ay]])];
  });
  const rails = [ccw([[x0, y0], [xMin + 1, y0], [xMin + 1, yTop], [x0, yTop]]), ccw([[xMax - 1, y0], [x1, y0], [x1, yTop], [xMax - 1, yTop]])];
  const plate = k.CrossSection.union([...under, ...rails].map((q) => new k.CrossSection([q]))).subtract(clear.offset(c.gap, 'Round'));
  // outward normal of an edge (dx, dy): (dy, -dx) on a counter-clockwise outline
  const turn = area(outer) > 0 ? 1 : -1;
  const tabs: [number, number][][] = [];
  let run = c.every / 2;
  outer.forEach(([ax, ay], i) => {
    const [bx, by] = next(i);
    const len = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / len, uy = (by - ay) / len, nx = turn * uy, ny = -turn * ux;
    for (; run < len; run += c.every) {
      const x = ax + ux * run, y = ay + uy * run;
      // none on the bed, where the figure stands on its own
      if (y <= y0 + 2) continue;
      const d = c.gap + 0.8, w = c.tab / 2, h = c.neck / 2;
      const at = (o: number, a: number): [number, number] => [x + nx * o + ux * a, y + ny * o + uy * a];
      tabs.push(ccw([at(c.touch, -h), at(c.touch, h), at(d, w), at(d, -w)]));
    }
    run -= len;
  });
  // only tabs that land on the plate, and none at the loop
  let wedges = k.CrossSection.union(tabs.filter((q) => plate.intersect(new k.CrossSection([q])).area() > 0.5).map((q) => new k.CrossSection([q])));
  // (by an inner corner a tab's neck would reach over the next edge)
  wedges = wedges.subtract(fig.offset(c.touch, 'Round'));
  if (ring) wedges = wedges.subtract(ring.offset(c.gap + 1, 'Round'));
  const t = Math.min(c.thick, T);
  const fins = supportFins(k, { width: x1 - x0, height: yTop - y0, thickness: t, margin: c.side } as PanelSpec, size).translate([(x0 + x1) / 2, (y0 + yTop) / 2, 0]);
  return plate.extrude(t).translate([0, 0, -t / 2]).add(wedges.extrude(c.tabThick).translate([0, 0, -c.tabThick / 2])).add(fins);
}

/** The universal foot: three grooves, one in the middle and one each side, the same for every ornament (mm). */
const SPOTS = [-22, 0, 22], TAB_W = 12, GROOVE = 7, BAR = 40;
/** The legs' play front to back in their grooves: they print standing at their exact thickness (mm). */
const LEG_PLAY = 0.15;
/** How high a leg may reach up to the figure before that groove is left out (a gingerbread man's crotch). */
const LEG_MAX = 10;
/** Up to this size (mm, the largest preset) the universal foot is the same for every ornament; a bigger one spreads its grooves and the foot with it, so the legs still land under the figure. */
const SPREAD_FROM = 90;
/** The shaped foot's tab under the figure (mm). */
const SHAPED_TAB_W = 16;
/** How far a figure on its foot leans back towards the tea light, so the light reaches its top and it rests against its grooves instead of rocking (degrees). */
const LEAN = 4;
/** The legs grow this much thicker from their feet up to the foot's top, so they wedge in (mm). */
const LEG_SWELL = 0.15;
/** A ridge across each leg face clicks into a channel in its groove's wall: its height over the groove's floor, how far it stands out, its length (mm). */
const CLICK = { at: 2, out: 0.3, len: 6, half: 0.6 };
/** The channel round the ridge: deeper, taller and longer than it, so the ridge drops in (mm). */
const CLICK_ROOM = { out: 0.15, half: 0.25, len: 2 };

/** A ridge along x across both faces of a T thick panel at height y, its middle x, for `out` past the faces. */
function ridge(k: Kernel, x: number, y: number, T: number, out: number, half: number, len: number): Manifold {
  const h = T / 2;
  return new k.CrossSection([[[-h, y - half], [h, y - half], [h + out, y], [h, y + half], [-h, y + half], [-h - out, y]]])
    .extrude(len).rotate([0, 90, 0]).translate([x - len / 2, 0, 0]);
}

/**
 * How far the figure sinks into the grooves: until its legs are hidden, but never so far that a part
 * of it outside the grooves goes under the foot's top, nor that its legs keep less than 2 mm under it.
 */
function sinkDepth(k: Kernel, fig: [number, number][], legs: { x: number; top: number }[], low: number): number {
  const cols = k.CrossSection.union(legs.map((l) => k.CrossSection.square([TAB_W, 1000]).translate([l.x - TAB_W / 2, low - 500])));
  const rest = new k.CrossSection([fig]).subtract(cols);
  const free = rest.isEmpty() ? Infinity : rest.bounds().min[1] - low;
  return Math.max(0, Math.min(free, Math.max(...legs.map((l) => l.top - low)), GROOVE - 2));
}

/** The polygon's lowest point on the vertical line x, or null when the line misses it. */
function bottomAt(pts: [number, number][], x: number): number | null {
  let b = Infinity;
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    if ((x1 <= x && x <= x2) || (x2 <= x && x <= x1)) b = Math.min(b, x1 === x2 ? Math.min(y1, y2) : y1 + ((y2 - y1) * (x - x1)) / (x2 - x1));
  });
  return b === Infinity ? null : b;
}

/**
 * The legs that put a figure into the universal foot's grooves: each groove the figure's lower edge
 * comes within LEG_MAX of over the groove's width; if none does, the middle one, or the outer pair
 * when they reach lower. Each leg runs from the groove's floor up into the figure.
 */
export function footLegs(fig: [number, number][], spread = 1): { x: number; top: number }[] {
  const spots = SPOTS.map((x) => x * spread), legMax = LEG_MAX * spread;
  const low = Math.min(...fig.map((q) => q[1]));
  const reach = (c: number) => {
    // the leg must meet the figure above its middle; past the figure's side, or under another part
    // of it high above (an arm over a foot), it just stands free
    const mid = bottomAt(fig, c);
    if (mid === null) return Infinity;
    const hits = [c - TAB_W / 2, c + TAB_W / 2].map((x) => bottomAt(fig, x)).filter((b): b is number => b !== null && b - mid <= legMax);
    return Math.max(mid, ...hits) - low;
  };
  const r = spots.map(reach);
  let use = spots.map((x, i) => ({ x, top: low + r[i] })).filter((_, i) => r[i] <= legMax);
  if (!use.length) use = Math.max(r[0], r[2]) < r[1] ? [0, 2].map((i) => ({ x: spots[i], top: low + r[i] })) : [{ x: 0, top: low + r[1] }];
  return use;
}

/** A gingerbread man's body round its photo head: plain, or iced (lines and buttons thin, so they glow). */
function gingerBody(k: Kernel, p: ParamValues, fig: CrossSection, headR: number, dy: number, h: number, T: number): Manifold {
  // half a millimetre into the head's margin
  const body = fig.subtract(k.CrossSection.circle(headR - 0.5, 64).translate([0, dy])).extrude(T).translate([0, 0, -T / 2]);
  if (str(p, 'gingerBody') !== 'iced') return body;
  const s = h / (GINGER_HEAD.cy + GINGER_HEAD.r), at = (x: number, y: number): [number, number] => [x * s, y * s - h / 2];
  const w = 0.009 * s;
  const line = (pts: [number, number][]) =>
    k.CrossSection.union(pts.slice(1).map((q, i) => {
      const [a, b] = [pts[i], q], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / len) * w, ny = ((b[0] - a[0]) / len) * w;
      return new k.CrossSection([[[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]]]).add(k.CrossSection.circle(w, 12).translate(b));
    }));
  const zig = (x0: number, y0: number, x1: number, y1: number, n: number, amp: number) => {
    const dx = x1 - x0, dyy = y1 - y0, len = Math.hypot(dx, dyy), ux = -dyy / len, uy = dx / len;
    return line(Array.from({ length: n + 1 }, (_, i) => at(x0 + (dx * i) / n + (i % 2 ? amp * ux : -amp * ux), y0 + (dyy * i) / n + (i % 2 ? amp * uy : -amp * uy))));
  };
  const icing = k.CrossSection.union([
    // three buttons down the tummy
    ...[0.47, 0.37, 0.27].map((y) => k.CrossSection.circle(0.032 * s, 24).translate(at(0, y))),
    // icing zigzags round the wrists and the ankles, both sides
    ...[1, -1].flatMap((m) => [zig(m * 0.36, 0.415, m * 0.36, 0.515, 6, 0.012), zig(m * 0.14, 0.085, m * 0.3, 0.085, 6, 0.012)]),
  ]);
  // cut from the front down to the thinnest the picture gets
  const t0 = Math.min(0.8, T / 2);
  return body.subtract(icing.extrude(T).translate([0, 0, -T / 2 + t0]));
}

/**
 * The ornament standing in a foot with a tea light behind it, the heart's foot. The universal foot
 * has three grooves; the figure gets legs into those its lower edge reaches, so one foot holds any
 * ornament (of the same thickness) and they can be swapped. The shaped foot (the first design) has a
 * groove in the figure's own lower edge, the figure a tab under it. The foot's settings are the heart's
 * defaults (not shown for an ornament).
 */
/** On the stand the figure stands on at least this much of its lower edge, or half its width (mm). */
const STAND_FLAT = 20;

/** How far up from its lowest point a figure is cut flat to stand on STAND_FLAT of edge (0: it already does). */
export function flatCut(k: Kernel, pts: [number, number][], w: number, h: number): number {
  const fig = new k.CrossSection([pts]), low = Math.min(...pts.map((q) => q[1]));
  const want = Math.min(STAND_FLAT, w / 2), band = 0.5;
  for (let c = 0; c < h / 3; c += 0.25) {
    // how much edge a cut at this height leaves to stand on, the feet of a figure together
    const on = fig.intersect(k.CrossSection.square([w + 2, band]).translate([-w / 2 - 1, low + c])).area() / band;
    if (on >= want) return c;
  }
  return h / 3;
}

/** A slot matrix moved `d` up its picture's own up axis. */
function up(m: number[], d: number): number[] {
  const n = [...m];
  for (let a = 0; a < 3; a++) n[12 + a] += d * m[4 + a];
  return n;
}

/**
 * On the stand: the figure in a groove of its own shape, a puck (or tea light) upright in a holder
 * behind it, as the flat picture's stand. It prints standing in its cradle, with its loop.
 */
function inHolder(k: Kernel, p: ParamValues, figure: Outline, o: Outline, dy: number, w: number, h: number, T: number): BuildResult {
  // its groove is shallow: a point or a round bottom would only dip its tip in, so the figure is cut
  // flat until it stands on enough of its edge, and stays centred in its box
  const c = flatCut(k, outlinePoints(figure), w, h);
  if (c > 0) {
    const low = Math.min(...outlinePoints(figure).map((q) => q[1]));
    const cut = new k.CrossSection([outlinePoints(figure)]).intersect(k.CrossSection.square([w + 2, h]).translate([-w / 2 - 1, low + c])).translate([0, -c / 2]);
    const flat: Outline = { radius: figure.radius, cy: 0, points: cut.toPolygons().reduce((a, b) => (b.length > a.length ? b : a)).map(([x, y]) => [x, y] as [number, number]) };
    if (o === figure) o = flat;
    figure = flat;
    h -= c;
    dy -= c / 2;
  }
  const pts = outlinePoints(figure);
  const info: Message = { key: infoKey(p), vars: { w: round(w), h: round(h), t: T } };
  const r = buildStand(k, { ...defaultValues(ornamentShape), ...p, lighting: 'stand', panelWidth: w, panelHeight: h, panelThickness: T, lampDistance: num(p, 'standDistance'), loop: false }, info, pts);
  const slot = r.slots[0];
  const matrix = slot.matrix;
  // the stand-in: the figure, plain
  const ghost = new k.CrossSection([pts]).extrude(T).translate([0, 0, -T / 2]);
  const i = r.parts.findIndex((x) => x.id === 'panel-front');
  const ghostPart: PartOutput = { id: 'panel-front', mesh: toMeshData(ghost), matrix, color: COLORS.panel, explode: r.parts[i]?.explode ?? [0, 0, 0], printRotation: [0, 0, 0], preview: true, ghost: true };
  if (i >= 0) r.parts[i] = ghostPart;
  else r.parts.push(ghostPart);
  // the picture on the figure, or on a photo face's head (the body then round it, and the head's
  // frame `sy` above the figure's)
  const sy = o !== figure ? dy : 0;
  slot.upright = upright(p);
  if (o !== figure) {
    Object.assign(slot, { width: 2 * o.radius, height: 2 * o.radius, matrix: up(matrix, dy), outline: o });
    const body = gingerBody(k, p, new k.CrossSection([pts]), o.radius, dy, h, T).translate([0, -dy, 0]);
    r.parts.push({ id: 'body', object: 'litho-front', mesh: toMeshData(body), matrix: slot.matrix, color: COLORS.litho, explode: [0, 0, 0], printRotation: printRot(p) });
  } else slot.outline = figure;
  let ringCs: CrossSection | null = null;
  if (bool(p, 'loop')) {
    const opts = outlinePoints(o);
    const at = loopAnchor(o, opts, loopWidth(num(p, 'loopHole')));
    const ring = hangingLoop(k, at, T, num(p, 'loopHole'), typeof p.lithoMargin === 'number' ? p.lithoMargin : 2, opts, bool(p, 'loopHook'));
    // printed with the picture, as one object
    r.parts.push({ id: 'loop', object: 'litho-front', mesh: toMeshData(ring), matrix: slot.matrix, color: COLORS.litho, explode: [0, 0, 0], printRotation: printRot(p) });
    if (bool(p, 'loopHook')) r.parts.push({ id: 'hook', mesh: toMeshData(loopHook(k, at, T, num(p, 'loopHole'))), matrix: slot.matrix, color: COLORS.litho, explode: [0, 0, 15], printRotation: [0, 90, 0] });
    ringCs = ring.project().translate([0, sy]);
  }
  if (upright(p)) r.parts.push({ id: 'cradle', object: 'litho-front', mesh: toMeshData(cradle(k, pts, ringCs, T, cradleSize(p)).translate([0, -sy, 0])), matrix: slot.matrix, color: '#8fb7ff', explode: [0, 0, 0], printRotation: printRot(p), printOnly: true });
  return r;
}

function onFoot(k: Kernel, p: ParamValues, figure: Outline, o: Outline, dy: number, w: number, h: number, T: number): BuildResult {
  const fig = outlinePoints(figure);
  const low = Math.min(...fig.map((q) => q[1]));
  const shaped = shapedFoot(p);
  const spread = shaped ? 1 : Math.max(1, num(p, 'ornamentSize') / SPREAD_FROM), spots = SPOTS.map((x) => x * spread);
  const legs = shaped ? [{ x: 0, top: low + 0.5 }] : footLegs(fig, spread);
  const tabW = shaped ? SHAPED_TAB_W : TAB_W;
  // the grooves' floor: the figure stands sunk into them, so it looks to stand on the foot itself
  const floor = low + (shaped ? 0 : sinkDepth(k, fig, legs, low)) - GROOVE;
  // each leg ends half a millimetre inside the figure all along its edge, so it never covers the picture
  const inside = new k.CrossSection([fig]).offset(-0.5, 'Round');
  const legCs = legs.map((l) => k.CrossSection.square([tabW, l.top + 0.5 - floor]).translate([l.x - tabW / 2, floor]).subtract(inside));
  const merged = new k.CrossSection([fig]).add(k.CrossSection.union(legCs)).toPolygons();
  const outer = merged.reduce((a, b) => (b.length > a.length ? b : a)).map(([x, y]) => [x, y] as [number, number]);
  // centred in its W x H box, as a foot's slot holds it
  const ys = outer.map((q) => q[1]);
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const pts = outer.map(([x, y]) => [x, y - cy] as [number, number]);
  const H = Math.max(...ys) - Math.min(...ys);
  const base = { ...defaultValues(ornamentShape), ...p, lighting: 'base', ...(teaLit(p) ? { lampKind: 'tealight', lampSeatDepth: SEAT_THROUGH } : {}), seatTilt: num(p, 'lampTilt'), seatGap: num(p, 'lampDistance'), baseGroove: GROOVE, slotClearance: LEG_PLAY, panelThickness: T, loop: false };
  const info: Message = { key: infoKey(p), vars: { w: round(w), h: round(h), t: T } };
  let r: BuildResult, lift = 0;
  if (shaped) r = buildSeatBase(k, { ...base, panelWidth: w, panelHeight: H }, info, pts, LEAN);
  else {
    // the foot is built round a comb of the three grooves (its back bar is above the foot and cut
    // away), then the figure is put in the comb's place, its legs' feet where the comb's teeth were
    const combH = GROOVE + 3;
    const comb = k.CrossSection.union([
      ...spots.map((x) => k.CrossSection.square([TAB_W, GROOVE + 2]).translate([x - TAB_W / 2, -combH / 2])),
      k.CrossSection.square([2 * BAR * spread, 1]).translate([-BAR * spread, combH / 2 - 1]),
      k.CrossSection.square([2 * BAR * spread, 2]).translate([-BAR * spread, -combH / 2 + GROOVE + 1.5]),
    ]).toPolygons();
    const teeth = comb.reduce((a, b) => (b.length > a.length ? b : a)).map(([x, y]) => [x, y] as [number, number]);
    r = buildSeatBase(k, { ...base, panelWidth: 2 * BAR * spread, panelHeight: combH }, info, teeth, LEAN);
    lift = (H - combH) / 2;
    // each groove's channel for the legs' ridges, built in the comb's frame
    const foot = r.parts.find((x) => x.id === 'base')!;
    const room = k.Manifold.union(spots.map((x) => ridge(k, x, -combH / 2 + CLICK.at, T + LEG_PLAY, CLICK.out + CLICK_ROOM.out - LEG_PLAY / 2, CLICK.half + CLICK_ROOM.half, CLICK.len + CLICK_ROOM.len)));
    const solid = new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: foot.mesh.positions, triVerts: foot.mesh.indices }));
    foot.mesh = toMeshData(solid.subtract(room.transform(r.slots[0].matrix as Parameters<Manifold['transform']>[0])));
  }
  const slot = r.slots[0];
  const matrix = up(slot.matrix, lift);
  // the outer size: up to the figure's top, not the comb's
  for (const m of r.info) if (m.key === 'info.outer' && m.vars) Object.assign(m.vars, { x: round(Math.max(Number(m.vars.x), w)), z: round(Number(m.vars.z) + 2 * lift) });
  // the picture on the figure alone, as when it hangs (the legs are plain): the figure's box, or the
  // head's square for a photo face (the body then round it)
  const head = o !== figure;
  Object.assign(slot, head
    ? { width: 2 * o.radius, height: 2 * o.radius, matrix: up(matrix, dy - cy), outline: { radius: o.radius, cy: 0 } }
    : { width: w, height: h, matrix: up(matrix, -cy), outline: figure });
  const i = r.parts.findIndex((x) => x.id === 'panel-front');
  const ghost = new k.CrossSection([pts]).extrude(T).translate([0, 0, -T / 2]);
  const ghostPart: PartOutput = { id: 'panel-front', mesh: toMeshData(ghost), matrix, color: COLORS.panel, explode: r.parts[i]?.explode ?? [0, 0, 0], printRotation: [0, 0, 0], preview: true, ghost: true };
  if (i >= 0) r.parts[i] = ghostPart;
  else r.parts.push(ghostPart);
  const object = slot.id === 'front' ? 'litho-front' : `litho-${slot.id}`;
  // export takes each part's mesh as it is (not its matrix), so everything printed with the
  // picture is built in the picture's own frame: the figure's, or the head's for a photo face
  const sy = head ? dy : 0;
  const inSlot = { object, matrix: slot.matrix, color: COLORS.litho, explode: ghostPart.explode, printRotation: printRot(p) };
  slot.upright = upright(p);
  // the legs (or the shaped foot's tab): plain, full thickness, half a millimetre into the figure;
  // a leg swells towards the foot's top and has a ridge low down that clicks into its groove
  let legPart = k.CrossSection.union(legCs).extrude(T + LEG_SWELL).translate([0, 0, -(T + LEG_SWELL) / 2]);
  if (shaped) legPart = legPart.intersect(k.Manifold.cube([1000, 1000, T], true));
  else {
    const top = floor + GROOVE, s = LEG_SWELL / 2, h = T / 2;
    const swell = new k.CrossSection([[[-h, floor], [h, floor], [h + s, top], [h + s, top + 1000], [-h - s, top + 1000], [-h - s, top]]]).extrude(1000).rotate([0, 90, 0]).translate([-500, 0, 0]);
    legPart = legPart.intersect(swell).add(k.Manifold.union(legs.map((l) => ridge(k, l.x, floor + CLICK.at, T, CLICK.out, CLICK.half, CLICK.len))));
  }
  legPart = legPart.translate([0, -sy, 0]);
  r.parts.push({ ...inSlot, id: 'legs', mesh: toMeshData(legPart) });
  if (head) {
    const body = gingerBody(k, p, new k.CrossSection([outer]), o.radius, dy, h, T).translate([0, -sy, 0]);
    r.parts.push({ ...inSlot, id: 'body', mesh: toMeshData(body) });
  }
  let ringCs: CrossSection | null = null;
  if (loop(p)) {
    const at = loopAnchor(slot.outline!, outlinePoints(slot.outline!), loopWidth(num(p, 'loopHole')));
    const ring = hangingLoop(k, at, T, num(p, 'loopHole'), typeof p.lithoMargin === 'number' ? p.lithoMargin : 2, outlinePoints(slot.outline!), bool(p, 'loopHook'));
    r.parts.push({ ...inSlot, id: 'loop', mesh: toMeshData(ring) });
    // its own object, printed lying flat
    if (bool(p, 'loopHook')) r.parts.push({ id: 'hook', mesh: toMeshData(loopHook(k, at, T, num(p, 'loopHole'))), matrix: slot.matrix, color: COLORS.litho, explode: [0, 0, 15], printRotation: [0, 90, 0] });
    ringCs = ring.project().translate([0, sy]);
  }
  if (upright(p)) r.parts.push({ ...inSlot, id: 'cradle', mesh: toMeshData(cradle(k, outer, ringCs, T, cradleSize(p)).translate([0, -sy, 0])), color: '#8fb7ff', printOnly: true });
  return r;
}
