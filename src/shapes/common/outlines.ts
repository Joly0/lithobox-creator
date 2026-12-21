// Outlines for pictures that are not rectangles (ornaments, a heart), and the hanging loop that
// goes on top of them. Outlines are in panel space (x right, y up), centred on the origin.
import type { Outline } from '../../core/types';
import { box, cylinder, type Kernel, type Manifold } from '../../geometry/kernel';
import { outlinePoints } from '../../litho/mesh';

export const OUTLINES = ['circle', 'star', 'hexagon', 'heart', 'tree', 'bell', 'snowflake', 'snowflakeBroad', 'snowflakeRound', 'gingerbread'] as const satisfies string[];

/** Area of a polygon: positive when its corners run anticlockwise. */
const area = (pts: [number, number][]) => pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0) / 2;

/** The same polygon, anticlockwise and centred on its bounding box. */
function tidy(pts: [number, number][]): [number, number][] {
  const p = area(pts) < 0 ? [...pts].reverse() : pts;
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return p.map(([x, y]) => [x - cx, y - cy]);
}

/** A five-pointed star with one point up, `size` across its points' circle. */
export function starPoints(size: number, points = 5, inner = 0.45): [number, number][] {
  const r = size / 2, out: [number, number][] = [];
  for (let i = 0; i < 2 * points; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points, rr = i % 2 ? r * inner : r;
    out.push([rr * Math.cos(a), rr * Math.sin(a)]);
  }
  return tidy(out);
}

/**
 * A heart `width` wide and `height` tall (the classic curve), its point cut flat to `flat` mm
 * wide so it can stand (0: pointed). About 60 corners.
 */
export function heartPoints(width: number, height: number, flat = 0): [number, number][] {
  const raw: [number, number][] = [];
  for (let i = 0; i < 60; i++) {
    const t = (i * 2 * Math.PI) / 60;
    raw.push([16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]);
  }
  let pts = raw;
  if (flat > 0) {
    // the height where the heart is `flat` wide (in the curve's own units), found from below
    const xs = raw.map((q) => q[0]), w0 = Math.max(...xs) - Math.min(...xs);
    const want = (flat / width) * w0;
    const widthAt = (y: number) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < raw.length; i++) {
        const [x0, y0] = raw[i], [x1, y1] = raw[(i + 1) % raw.length];
        if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) {
          const x = x0 + ((y - y0) * (x1 - x0)) / (y1 - y0);
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
      }
      return hi - lo;
    };
    let a = Math.min(...raw.map((q) => q[1])), b = 0;
    for (let i = 0; i < 50; i++) {
      const m = (a + b) / 2;
      if (widthAt(m) < want) a = m;
      else b = m;
    }
    pts = clipBelow(raw, (a + b) / 2);
  }
  // scale to the size asked for
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const sx = width / (Math.max(...xs) - Math.min(...xs)), sy = height / (Math.max(...ys) - Math.min(...ys));
  return tidy(pts.map(([x, y]) => [x * sx, y * sy]));
}

/** The part of a polygon above y = c (one cut, Sutherland-Hodgman). */
function clipBelow(pts: [number, number][], c: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const pIn = p[1] >= c, qIn = q[1] >= c;
    if (pIn) out.push(p);
    if (pIn !== qIn) out.push([p[0] + ((c - p[1]) * (q[0] - p[0])) / (q[1] - p[1]), c]);
  }
  return out;
}

/** A right half (x >= 0, top to bottom) mirrored into a closed outline, scaled to `height`. */
function mirrored(half: [number, number][], height: number): [number, number][] {
  const left = half.filter(([x]) => x > 0).reverse().map(([x, y]): [number, number] => [-x, y]);
  const ys = half.map((q) => q[1]), s = height / (Math.max(...ys) - Math.min(...ys));
  return tidy([...half, ...left].map(([x, y]) => [x * s, y * s]));
}

/** A Christmas tree, `height` tall: three tiers and a trunk (about 0.84 as wide as tall). */
export const treePoints = (height: number) =>
  mirrored([[0, 1], [0.2, 0.78], [0.1, 0.78], [0.32, 0.5], [0.18, 0.5], [0.42, 0.18], [0.09, 0.18], [0.09, 0], [0, 0]], height);

/** A bell, `height` tall, with the clapper below its rim. */
export const bellPoints = (height: number) =>
  mirrored([[0, 1], [0.1, 0.99], [0.18, 0.95], [0.23, 0.86], [0.26, 0.7], [0.29, 0.5], [0.35, 0.32], [0.44, 0.2], [0.5, 0.15], [0.5, 0.1], [0.1, 0.1], [0.09, 0.04], [0.05, 0.005], [0, 0]], height);

/** A gingerbread man, `height` tall: round head, arms out, legs apart. Its head: centre height and radius (of `height`). */
export const GINGER_HEAD = { cy: 0.79, r: 0.2 };
export function gingerbreadPoints(height: number): [number, number][] {
  const { cy, r } = GINGER_HEAD;
  // the head's right half, from the top round to the neck
  const head: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 - (i * Math.PI * 0.78) / 10;
    head.push([r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return mirrored([...head, [0.13, 0.56], [0.38, 0.53], [0.45, 0.49], [0.45, 0.43], [0.4, 0.4], [0.2, 0.38], [0.22, 0.22], [0.33, 0.06], [0.31, 0], [0.19, 0], [0.07, 0.16], [0, 0.17]], height);
}

/** A snowflake `size` across its arms' tips: a hexagonal core and six arms, each with a branch to either side (60 corners, within the lamp view's MASK_POINTS). */
export function snowflakePoints(size: number): [number, number][] {
  const R = size / 2, hw = R * 0.12, ri = hw / Math.tan(Math.PI / 6);
  // one arm along +u from the core, right side up to the tip, then the left side back (v mirrored)
  const right: [number, number][] = [[ri, -hw], [0.45 * R, -hw], [0.62 * R, -0.24 * R], [0.7 * R, -0.18 * R], [0.58 * R, -hw]];
  const arm: [number, number][] = [...right, [R, 0], ...right.slice(1).reverse().map(([u, v]): [number, number] => [u, -v])];
  const out: [number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
    // the core's corner between two arms is the first point of the next arm's right side
    for (const [u, v] of arm) out.push([u * c - v * s, u * s + v * c]);
  }
  return tidy(out);
}

/** Six copies of one arm (its points along +u), the first pointing up. */
function sixArms(arm: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
    for (const [u, v] of arm) out.push([u * c - v * s, u * s + v * c]);
  }
  return out;
}

/** The arm's right side, the tip, then the right side mirrored back (without its first point). */
const mirroredArm = (right: [number, number][], tip: number): [number, number][] => [...right, [tip, 0], ...right.slice(1).reverse().map(([u, v]): [number, number] => [u, -v])];

/** A snowflake with broad arms, more room in the middle for a photo (60 corners). */
export function snowflakeBroadPoints(size: number): [number, number][] {
  const R = size / 2, hw = R * 0.2, ri = hw / Math.tan(Math.PI / 6);
  return tidy(sixArms(mirroredArm([[ri, -hw], [0.55 * R, -hw], [0.7 * R, -0.3 * R], [0.8 * R, -0.22 * R], [0.7 * R, -0.12 * R]], R)));
}

/** A snowflake as a round medallion with six short crystal arms, the most room for a photo (60 corners). */
export function snowflakeRoundPoints(size: number): [number, number][] {
  const R = size / 2, r = 0.62 * R, hw = 0.11 * R, a0 = Math.asin(hw / r);
  // each arm (an arrowhead crystal), back onto the disc's rim, then three rim points to the next one
  const arm: [number, number][] = [...mirroredArm([[r * Math.cos(a0), -hw], [0.78 * R, -hw], [0.86 * R, -0.17 * R]], R), [r * Math.cos(a0), hw], ...[1, 2, 3].map((i): [number, number] => {
    const t = a0 + (i / 4) * (Math.PI / 3 - 2 * a0);
    return [r * Math.cos(t), r * Math.sin(t)];
  })];
  return tidy(sixArms(arm));
}

/** An outline `size` across for one of OUTLINES (a heart is as tall as wide, pointed; a tree, bell and gingerbread man are `size` tall). */
export function outlineFor(kind: string, size: number, flat = 0): Outline {
  return { ...outlineShape(kind, size, flat), kind };
}

function outlineShape(kind: string, size: number, flat: number): Outline {
  if (kind === 'star') return { radius: size / 2, cy: 0, points: starPoints(size) };
  if (kind === 'heart') return { radius: size / 2, cy: 0, points: heartPoints(size, size * 0.9, flat) };
  if (kind === 'tree') return { radius: size / 2, cy: 0, points: treePoints(size) };
  if (kind === 'bell') return { radius: size / 2, cy: 0, points: bellPoints(size) };
  if (kind === 'gingerbread') return { radius: size / 2, cy: 0, points: gingerbreadPoints(size) };
  if (kind === 'snowflake') return { radius: size / 2, cy: 0, points: snowflakePoints(size) };
  if (kind === 'snowflakeBroad') return { radius: size / 2, cy: 0, points: snowflakeBroadPoints(size) };
  if (kind === 'snowflakeRound') return { radius: size / 2, cy: 0, points: snowflakeRoundPoints(size) };
  // a hexagon with a flat top and bottom, `size` across its corners
  if (kind === 'hexagon') return { radius: (size / 2) * Math.cos(Math.PI / 6), sides: 6, cy: 0 };
  return { radius: size / 2, cy: 0 };
}

/** Width and height of an outline's bounding box (from its corners, as the relief is cut). */
export function outlineSize(o: Outline): [number, number] {
  const pts = outlinePoints(o);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

/** How high the outline reaches at x (its top edge there). */
function topAt(o: Outline, pts: [number, number][], x: number): number {
  let top = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    if ((x0 <= x && x1 >= x) || (x0 >= x && x1 <= x)) top = Math.max(top, x0 === x1 ? Math.max(y0, y1) : y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));
  }
  return Number.isFinite(top) ? top : o.cy + o.radius;
}

/** The top edge across a loop `width` wide: its highest and lowest point (beside and in a heart's dip). */
export function loopAnchor(o: Outline, pts: [number, number][], width: number): { high: number; low: number } {
  let high = -Infinity, low = Infinity;
  for (let i = 0; i <= 10; i++) {
    const t = topAt(o, pts, -width / 2 + (i * width) / 10);
    high = Math.max(high, t);
    low = Math.min(low, t);
  }
  return { high, low };
}

/** The loop's width for a hole (its ring's outside). */
export const loopWidth = (hole: number) => hole + 2 * Math.max(2.5, hole * 0.5);

/** The S-hook: its wire's width, how high it prints, the room for a string in its top bend, its stem (mm). */
const S_HOOK = { wire: 2.8, thick: 3, string: 4, stem: 6 };
/** The smallest hole an S-hook's wire goes through (mm). */
const HOOK_HOLE = 5;

/**
 * An S-hook, printed lying flat on its own so its layers run along the wire and it needs no
 * supports: its lower bend round a loop's bar (half sizes `bar` along x and y, its middle at the
 * origin), a stem up, and its upper bend over a string. It lies in x (along the loop's hole) and
 * y (up), S_HOOK.thick along z; both ends point inwards so neither slips off.
 */
export function sHook(k: Kernel, bar: [number, number]): Manifold {
  const { wire: W, thick, string, stem } = S_HOOK;
  const a = Math.hypot(...bar) + 0.4 + W / 2, b = string + W / 2;
  const at = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const bend = (cx: number, cy: number, r: number, from: number, to: number) => {
    const n = 24, deg = (i: number) => from + ((to - from) * i) / n;
    const outer = Array.from({ length: n + 1 }, (_, i) => at(cx, cy, r + W / 2, deg(i)));
    const inner = Array.from({ length: n + 1 }, (_, i) => at(cx, cy, r - W / 2, deg(n - i)));
    return new k.CrossSection([[...outer, ...inner]]);
  };
  const end = ([x, y]: [number, number]) => k.CrossSection.circle(W / 2, 24).translate([x, y]);
  return k.CrossSection.union([
    bend(0, 0, a, 180, 390),
    k.CrossSection.square([W, stem]).translate([-a - W / 2, 0]),
    bend(-a - b, stem, b, 0, 200),
    end(at(0, 0, a, 30)),
    end(at(-a - b, stem, b, 200)),
  ]).extrude(thick).translate([0, 0, -thick / 2]);
}

/** A loop's hole, made wide enough for an S-hook's wire when one goes in. */
const loopHole = (hole: number, hook: boolean) => (hook ? Math.max(hole, HOOK_HOLE) : hole);

/**
 * The S-hook in a hangingLoop's frame, hung on the loop's bar over the hole (the same `at`,
 * `thick`, `hole`). It stands across the loop; print it with `printRotation` [0, 90, 0], flat.
 */
export function loopHook(k: Kernel, at: { high: number }, thick: number, hole: number): Manifold {
  const h = loopHole(hole, true), r = loopWidth(h) / 2, bh = (r - h / 2) / 2;
  return sHook(k, [thick / 2, bh]).rotate([0, -90, 0]).translate([0, at.high + 1 + h + bh, 0]);
}

/**
 * A hanging loop in panel space, as thick as the picture: a tab from below the outline's top edge
 * (`at.low`, `overlap` into the picture's margin) up to a ring whose hole (`hole` mm) starts 1 mm
 * above the edge's highest point, so a ribbon always goes through, whatever the outline.
 * With the `outline` given, the loop keeps off the picture: it covers only the margin band
 * (`overlap` wide) inside the edge, also beside a dip such as a heart's, where the edge rises.
 * With `hook`, an S-hook goes in it (loopHook), so its hole is at least HOOK_HOLE.
 */
export function hangingLoop(k: Kernel, at: { high: number; low: number }, thick: number, hole0: number, overlap = 2, outline?: [number, number][], hook = false): Manifold {
  const hole = loopHole(hole0, hook);
  const r = loopWidth(hole) / 2;
  const cy = at.high + 1 + hole / 2;
  const tab = box(k, [-r, at.low - overlap, -thick / 2], [r, cy, thick / 2]);
  const loop = cylinder(k, 0, cy, -thick / 2, thick, r).add(tab).subtract(cylinder(k, 0, cy, -thick / 2 - 1, thick + 2, hole / 2));
  if (!outline) return loop;
  const picture = new k.CrossSection([outline]).offset(-overlap, 'Round').extrude(thick + 2).translate([0, 0, -thick / 2 - 1]);
  return loop.subtract(picture);
}
