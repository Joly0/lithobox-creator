// Seeded geometry invariants across every shape: the defaults, every preset and random
// settings, each built the way the geometry worker builds it (sanitize, prepare, build, then
// lithophanes from photos) and checked for what any download needs: finite coordinates, valid
// indices, something printable, closed solids, sizes that match the settings.
//
// The random settings come from a seed, so a failure can be replayed exactly. Every failure
// prints its seed, all its settings and a command that runs that one case again.
//
// Environment (all optional):
//   GEOMETRY_SEED    base seed for the random settings (default below); try others locally
//   GEOMETRY_CASES   random cases per shape (default 3)
//   GEOMETRY_RES     lithophane grid spacing in mm (default 1.5, coarser than the app's 0.6
//                    preview to keep CI fast; the meshing is the same at any spacing)
//   GEOMETRY_REPLAY  JSON from a failure report: runs only that case, with the grid spacing and
//                    outer size mode it was found with (both are part of the JSON)
//   GEOMETRY_REPORT  a file to write every failure, note and known finding to (JSON, with
//                    seed, settings, messages and replay command each)
//   GEOMETRY_OUTER   'strict': random settings also fail when the outer size shown in the
//                    app differs from the parts (otherwise only noted, see run())
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { groupPrintableParts } from '../src/core/printObjects';
import { allParams, defaultValues, num, sanitize, type ShapeDefinition } from '../src/core/shape';
import type { BuildResult, PanelSlot, ParamDef, ParamValues, PartOutput, Vec3 } from '../src/core/types';
import { bounds } from '../src/export/transform';
import { loadKernel, withScope, type Kernel } from '../src/geometry/kernel';
import { FONT_URLS, setFontLoader } from '../src/geometry/text';
import { addLithophanes, inColour, photoSlots, stitchRound } from '../src/litho/build';
import type { Luminance } from '../src/litho/mesh';
import { shapes } from '../src/shapes';
import { treeProfile } from '../src/shapes/tree3d';

// vite's ?url imports resolve to project paths like /src/assets/fonts/x.ttf
setFontLoader(async (id) => {
  const b = readFileSync('.' + FONT_URLS[id].split('?')[0]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
});

const BASE_SEED = Number(process.env.GEOMETRY_SEED ?? 20261213) >>> 0;
const RANDOM_CASES = Math.max(0, Math.floor(Number(process.env.GEOMETRY_CASES ?? 3)));
const RES = Number(process.env.GEOMETRY_RES ?? 1.5);
const STRICT_OUTER = process.env.GEOMETRY_OUTER === 'strict';

// ---------------------------------------------------------------- seeded randomness

/** mulberry32: small, fast and the same on every platform. Returns numbers in [0, 1). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a: one case's seed from the base seed, the shape and the case number. */
function caseSeed(base: number, shape: string, index: number): number {
  let h = 0x811c9dc5;
  for (const c of `${base}:${shape}:${index}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

const TEXTS = ['Lithobox', 'Familie Müller', 'ÄÖÜ äöü ß', 'A very long text that will never fit on a small lamp'];
const MULTILINE = ['Line one\nLine two', 'Weihnachten 2026', 'Für immer'];

/** One random value inside the setting's range, ends of number ranges more often than not. */
function randomValue(r: () => number, d: ParamDef): ParamValues[string] {
  switch (d.type) {
    case 'number': {
      const steps = Math.round((d.max - d.min) / d.step);
      const u = r();
      const i = u < 0.2 ? 0 : u < 0.4 ? steps : Math.floor(r() * (steps + 1));
      return +(d.min + i * d.step).toFixed(4);
    }
    case 'bool':
      return r() < 0.5;
    case 'select':
      return pick(r, d.options);
    case 'text':
      // mostly empty: text is one feature among many
      return r() < 0.7 ? '' : pick(r, d.multiline ? MULTILINE : TEXTS).slice(0, d.maxLength);
    case 'color':
      return '#' + Math.floor(r() * 0xffffff).toString(16).padStart(6, '0');
  }
}

/** Random settings: sometimes on top of a preset, each setting changed with a fair chance. */
function randomSettings(shape: ShapeDefinition, seed: number): Partial<ParamValues> {
  const r = rng(seed);
  const out: Partial<ParamValues> = r() < 0.4 && shape.presets?.length ? { ...pick(r, shape.presets).values } : {};
  for (const d of allParams(shape)) if (r() < 0.6) out[d.key] = randomValue(r, d);
  return out;
}

/**
 * A photo for every photo slot, as the app sends them: several photos round one wrap stitched
 * into one picture. Plain white and black photos test the thinnest and thickest relief.
 */
function photos(slots: PanelSlot[], p: ParamValues, seed: number): Record<string, Luminance> {
  const r = rng(seed ^ 0x5eed);
  const out: Record<string, Luminance> = {};
  const cols = 16, rows = 16;
  for (const s of photoSlots(slots, p)) {
    const kind = pick(r, ['noise', 'noise', 'gradient', 'white', 'black'] as const);
    const data = new Float32Array(cols * rows);
    for (let i = 0; i < data.length; i++)
      data[i] = kind === 'white' ? 1 : kind === 'black' ? 0 : kind === 'gradient' ? (i % cols) / (cols - 1) : r();
    const lum: Luminance = { cols, rows, data };
    if (inColour(s.slot, p)) lum.rgb = Float32Array.from({ length: cols * rows * 3 }, () => r());
    out[s.id] = lum;
  }
  for (const s of slots) {
    const ids = Array.from({ length: s.pictures ?? 0 }, (_, i) => `${s.id}${i + 1}`);
    if (ids.length < 2) continue;
    const strips = ids.map((id) => out[id]);
    for (const id of ids) delete out[id];
    const ball = s.wrap?.sphere;
    out[s.id] = stitchRound(strips, ball ? { blend: true, turn: (ball.around ?? 2 * Math.PI) > 2 * Math.PI - 1e-6 } : {});
  }
  return out;
}

// ---------------------------------------------------------------- cases

interface Case {
  shape: ShapeDefinition;
  name: string;
  /** Seeds the photos (and, for random cases, the settings). */
  seed: number;
  input: Partial<ParamValues>;
  random?: boolean;
  /** Lithophane grid spacing and outer size mode: part of the case, so a replay matches. */
  res: number;
  strictOuter: boolean;
}

function cases(): Case[] {
  const replay = process.env.GEOMETRY_REPLAY;
  if (replay) {
    const j = JSON.parse(replay) as { shape: string; seed: number; values: Partial<ParamValues>; random?: boolean; res?: number; strict?: boolean };
    const shape = shapes.find((s) => s.id === j.shape);
    if (!shape) throw new Error(`GEOMETRY_REPLAY: no shape ${j.shape}`);
    // (strict mode from either the payload or the environment)
    return [{ shape, name: `${shape.id} replay (seed ${j.seed})`, seed: j.seed, input: j.values, random: j.random, res: j.res ?? RES, strictOuter: !!j.strict || STRICT_OUTER }];
  }
  const opts = { res: RES, strictOuter: STRICT_OUTER };
  return shapes.flatMap((shape): Case[] => [
    { shape, name: `${shape.id} defaults`, seed: caseSeed(BASE_SEED, shape.id, -1), input: {}, ...opts },
    ...(shape.presets ?? []).map((pr, i) => ({ shape, name: `${shape.id} preset ${pr.id}`, seed: caseSeed(BASE_SEED, shape.id, -2 - i), input: { ...pr.values }, ...opts })),
    ...Array.from({ length: RANDOM_CASES }, (_, i) => {
      const seed = caseSeed(BASE_SEED, shape.id, i);
      return { shape, name: `${shape.id} random ${i + 1} (seed ${seed})`, seed, input: randomSettings(shape, seed), random: true, ...opts };
    }),
  ]);
}

// ---------------------------------------------------------------- checks

type Box = { min: Vec3; max: Vec3 };
const size = (b: Box): Vec3 => [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
const fmt = (v: number) => +v.toFixed(3);

/** Positions moved into the assembled lamp by the part's matrix (column-major), if it has one. */
function assembled(part: PartOutput): Float32Array {
  const m = part.matrix, pos = part.mesh.positions;
  if (!m) return pos;
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    for (let a = 0; a < 3; a++) out[i + a] = m[a] * x + m[4 + a] * y + m[8 + a] * z + m[12 + a];
  }
  return out;
}

function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  return {
    min: [0, 1, 2].map((a) => Math.min(...boxes.map((b) => b.min[a]))) as Vec3,
    max: [0, 1, 2].map((a) => Math.max(...boxes.map((b) => b.max[a]))) as Vec3,
  };
}

/** Finite numbers, whole triangles, indices inside the vertex list, no triangle on one vertex twice. */
function meshIntegrity(part: PartOutput, fail: (msg: string) => void): void {
  const { positions: pos, indices: idx, local } = part.mesh;
  if (pos.length % 3) fail(`${part.id}: ${pos.length} position values, not a multiple of 3`);
  if (idx.length % 3) fail(`${part.id}: ${idx.length} indices, not a multiple of 3`);
  const n = Math.floor(pos.length / 3);
  for (let i = 0; i < pos.length; i++)
    if (!Number.isFinite(pos[i])) return fail(`${part.id}: coordinate ${i} is ${pos[i]}`);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a >= n || b >= n || c >= n) return fail(`${part.id}: triangle ${t / 3} uses vertex ${Math.max(a, b, c)} of ${n}`);
    if (a === b || b === c || a === c) return fail(`${part.id}: triangle ${t / 3} uses a vertex twice (${a}, ${b}, ${c})`);
  }
  if (local && local.length !== pos.length) fail(`${part.id}: ${local.length} picture coordinates for ${pos.length} positions`);
  if (local && local.some((v) => !Number.isFinite(v))) fail(`${part.id}: a picture coordinate is not finite`);
  if (part.matrix && (part.matrix.length !== 16 || part.matrix.some((v) => !Number.isFinite(v)))) fail(`${part.id}: matrix ${JSON.stringify(part.matrix)}`);
  for (const [key, v] of [['explode', part.explode], ['printRotation', part.printRotation]] as const)
    if (v.length !== 3 || v.some((x) => !Number.isFinite(x))) fail(`${part.id}: ${key} ${JSON.stringify(v)}`);
}

/** Every printable part re-imports as a closed manifold with some volume. */
function topology(k: Kernel, parts: PartOutput[], fail: (msg: string) => void): void {
  for (const part of parts)
    withScope(() => {
      // Manifold refuses a mesh that is not closed outright (it throws "Not manifold")
      let m: InstanceType<Kernel['Manifold']>;
      try {
        m = new k.Manifold(new k.wasm.Mesh({ numProp: 3, vertProperties: part.mesh.positions, triVerts: part.mesh.indices }));
      } catch (e) {
        return fail(`${part.id}: not a closed manifold (${e instanceof Error ? e.message : String(e)}, ${part.mesh.indices.length / 3} triangles)`);
      }
      const status = m.status();
      if (status !== 'NoError') return fail(`${part.id}: not a closed manifold (${status}, ${part.mesh.indices.length / 3} triangles)`);
      const v = m.volume();
      if (!(v > 1e-3)) fail(`${part.id}: volume ${v}`);
    });
}

/** Only lithophanes print solid: a lamp's body, lid or base keeps the slicer's own infill. */
function solidOnlyLithophanes(groups: Map<string, PartOutput[]>, fail: (msg: string) => void): void {
  for (const [key, parts] of groups) {
    if (parts.some((x) => x.relief)) continue;
    const solid = parts.find((x) => x.slicer?.sparse_infill_density);
    if (solid) fail(`${key}: not a lithophane, but sets sparse_infill_density ${solid.slicer!.sparse_infill_density} (on ${solid.id})`);
  }
}

/**
 * Every slot with a picture of its own gets a printable lithophane with triangles: nothing in
 * the build may drop it or leave it empty (other parts would still make the lamp printable).
 * A slot whose picture goes into another slot's relief (`pictureOf`, a ball's back) has none.
 */
function lithosPresent(r: BuildResult, fail: (msg: string) => void): void {
  for (const slot of r.slots) {
    if (slot.pictureOf) continue;
    const part = r.parts.find((x) => x.id === `litho-${slot.id}`);
    if (!part) fail(`litho-${slot.id}: missing, the slot ${slot.id} has a photo`);
    else if (part.preview) fail(`litho-${slot.id}: marked preview only, so it would not be printed`);
    else if (!part.mesh.indices.length) fail(`litho-${slot.id}: no triangles`);
  }
}

/**
 * The parts each shape's builder makes in a mode, besides the photos' lithophanes: the lamp is
 * not complete without them. Text, support fins and colour layers are optional and not listed.
 * A power tray comes with every lamp that has a base for it, whatever its light.
 */
const STRUCTURE: Record<string, (p: ParamValues) => string[]> = {
  box: (p) => ['body', 'lid', ...(p.powerBase ? ['power'] : [])],
  polygon: (p) => ['body', 'lid', ...(p.powerBase ? ['power'] : [])],
  panel: (p) => {
    const tray = p.powerBase ? ['power'] : [];
    if (p.lighting === 'box') return ['base', 'hood', ...tray];
    if (p.lighting === 'stand') return ['base', 'holder', ...tray];
    if (p.lighting === 'frame') return ['frame', 'back', ...(p.frameFoot ? ['foot'] : [])];
    return p.loop ? ['loop', ...(p.loopHook ? ['hook'] : [])] : [];
  },
  cylinder: (p) => [...(p.lighting === 'base' ? ['base', ...(p.powerBase ? ['power'] : [])] : []), ...(p.topRing ? ['ring'] : [])],
  arc: (p) => (p.lighting === 'stand' ? ['base', 'holder'] : p.lighting === 'base' ? ['base', ...(p.powerBase ? ['power'] : [])] : ['feet']),
  shade: (p) => {
    if (p.mount === 'pendant') return p.spider === 'joined' ? ['spider'] : ['lip', 'spider'];
    if (p.mount === 'foot') return ['spider', ...(p.spiderEdge === 'top' ? ['lip'] : [])];
    return ['base', ...(p.powerBase && p.tableLamp === 'puck' ? ['power'] : [])];
  },
  sphere: (p) => {
    if (p.mount === 'fairy') return ['neck', 'cap', ...(p.capStyle === 'loop' && p.loopHook ? ['hook'] : [])];
    return p.mount === 'base' ? ['base', ...(p.powerBase && p.tableLamp === 'puck' ? ['power'] : [])] : [];
  },
  tree3d: () => ['base'],
  ornament: (p) => [
    ...(p.ornamentStand !== 'none' ? ['base', 'legs', ...(p.powerBase ? ['power'] : [])] : []),
    ...(p.loop ? ['loop', ...(p.loopHook ? ['hook'] : [])] : []),
    // a photo face: the gingerbread body round it; standing pictures print in their cradle
    ...(p.outline === 'gingerbread' && p.ornamentPicture === 'face' ? ['body'] : []),
    ...(!p.lithoColour ? ['cradle'] : []),
  ],
};

/**
 * Every part the shape needs in this mode is there, printed, with triangles. A pendant spider
 * that cannot fit is left out with a warning (warn.spiderNoFit), so it may be empty then.
 */
function structurePresent(shape: string, p: ParamValues, r: BuildResult, fail: (msg: string) => void): void {
  const noSpider = r.warnings.some((w) => w.key === 'warn.spiderNoFit');
  for (const id of STRUCTURE[shape]?.(p) ?? []) {
    const part = r.parts.find((x) => x.id === id);
    if (!part) fail(`${id}: missing, the ${shape} needs it with these settings`);
    else if (part.preview) fail(`${id}: marked preview only, so it would not be printed`);
    else if (!part.mesh.indices.length && !(id === 'spider' && noSpider)) fail(`${id}: no triangles`);
  }
}

/** The lithophane stays in its slot: the picture's size, the wall's thickness, round its axis or centre. */
function lithoInSlot(r: BuildResult, fail: (msg: string) => void): void {
  const E = 0.02;
  for (const slot of r.slots) {
    const part = r.parts.find((x) => x.id === `litho-${slot.id}`);
    if (!part || !part.mesh.indices.length) continue;
    const pos = part.mesh.positions, T = slot.thickness, W = slot.width, H = slot.height;
    const b = bounds(pos);
    const w = slot.wrap;
    if (!w) {
      // flat, in panel space: centred, the picture's size (an outline inside it), the wall's thickness
      const exact = !slot.outline;
      for (const [a, half, label] of [[0, W / 2, 'width'], [1, H / 2, 'height']] as const) {
        if (b.min[a] < -half - E || b.max[a] > half + E) fail(`litho-${slot.id}: ${label} ${fmt(b.min[a])}..${fmt(b.max[a])} outside ±${fmt(half)}`);
        else if (exact && (b.min[a] > -half + E || b.max[a] < half - E)) fail(`litho-${slot.id}: ${label} ${fmt(b.min[a])}..${fmt(b.max[a])} short of ±${fmt(half)}`);
      }
      if (b.min[2] < -T / 2 - E || b.max[2] > T / 2 + E) fail(`litho-${slot.id}: thickness ${fmt(b.min[2])}..${fmt(b.max[2])} outside ±${fmt(T / 2)}`);
      continue;
    }
    // round: the back on `radius`, the front at most the thickness further out. Cones and
    // profiles change their radius with the height (their sizes are checked per shape).
    if (w.slope || w.profile) continue;
    // a bauble stretched along its axis (mesh y) by f: measured with y shrunk back, its back
    // is on the radius again and the relief at most T (T / f when squashed) further out
    const f = w.sphere?.squash ?? 1, out = T * Math.max(1, 1 / f);
    let lo = Infinity, hi = 0;
    for (let i = 0; i < pos.length; i += 3) {
      const d = w.sphere ? Math.hypot(pos[i], pos[i + 1] / f, pos[i + 2]) : Math.hypot(pos[i], pos[i + 2]);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    if (lo < w.radius - E || hi > w.radius + out + E) fail(`litho-${slot.id}: wall ${fmt(lo)}..${fmt(hi)} from the ${w.sphere ? 'centre' : 'axis'}, not within ${fmt(w.radius)}..${fmt(w.radius + out)}`);
    if (!w.sphere && (b.min[1] < -H / 2 - E || b.max[1] > H / 2 + E)) fail(`litho-${slot.id}: height ${fmt(b.min[1])}..${fmt(b.max[1])} outside ±${fmt(H / 2)}`);
  }
}

/**
 * The outer size shown next to the model is what gets printed: nothing sticks out beyond it,
 * and the parts reach it except for a relief that is thinner than its wall where the photo is light.
 */
function outerSize(r: BuildResult, p: ParamValues, fail: (msg: string) => void): void {
  // (a plain picture without a lamp shows its picture's size instead)
  const outer = r.info.find((i) => i.key === 'info.outer')?.vars;
  if (!outer) return;
  // (a loop's hook is a loose piece, drawn next to the loop)
  const solid = r.parts.filter((x) => !x.preview && !x.printOnly && x.id !== 'hook' && x.mesh.indices.length);
  const b = union(solid.map((x) => bounds(assembled(x))));
  if (!b) return;
  const s = size(b), T = typeof p.panelThickness === 'number' ? p.panelThickness : 3.2;
  // the size is reported to 0.1 mm; raised letters stand out of a round base by their depth
  const raised = String(p.baseText ?? '').trim() && p.baseTextStyle === 'raised' ? Number(p.textDepth ?? 0) : 0;
  const cone = coneEdges(p, r.slots.find((x) => x.id === 'round'));
  ['x', 'y', 'z'].forEach((axis, a) => {
    const want = Number(outer[axis]);
    if (s[a] > want + 0.1 + raised + (a === 2 ? cone.rise : 0)) fail(`outer ${axis}: the parts reach ${fmt(s[a])} mm, the info says ${want}`);
    if (s[a] < want - 2 * T - 1 - (a < 2 ? cone.narrower : 0)) fail(`outer ${axis}: the parts reach only ${fmt(s[a])} mm, the info says ${want}`);
  });
}

/**
 * A lamp that stands on a table stands at z = 0: nothing printed reaches below it, but a power
 * tray (the lamp stands in it) and what is fixed to that tray. Lamps that hang (a pendant shade,
 * a bauble, an ornament without its stand) or sit on a lamp foot's socket have no table.
 */
function standsOnTable(r: BuildResult, p: ParamValues, fail: (msg: string) => void): void {
  if (['pendant', 'foot', 'fairy'].includes(String(p.mount)) || p.ornamentStand === 'none') return;
  for (const part of r.parts) {
    if (part.preview || part.printOnly || !part.mesh.indices.length) continue;
    if (part.id === 'power' || part.object === 'power') continue;
    const z = bounds(assembled(part)).min[2];
    if (z < -0.01) fail(`${part.id}: reaches ${fmt(-z)} mm below the table`);
  }
}

/** Within `tol` of the requested size. */
function near(fail: (msg: string) => void, label: string, actual: number | undefined, want: number, tol: number): void {
  if (actual === undefined || !(Math.abs(actual - want) <= tol)) fail(`${label}: ${actual === undefined ? 'missing' : fmt(actual)} mm, requested ${fmt(want)} ± ${tol}`);
}

/** The assembled size of the lithophane in the slot `id`. */
function lithoSize(r: BuildResult, id: string): Vec3 | undefined {
  const part = r.parts.find((x) => x.id === `litho-${id}`);
  return part?.mesh.indices.length ? size(bounds(assembled(part))) : undefined;
}

const slotOf = (r: BuildResult, id: string) => r.slots.find((s) => s.id === id);

/**
 * A cone shade's lithophane has its rims cut square to its leaning wall, not level (LITHO-14
 * finding): one rim stands T·sin(lean) above the requested height and the wide rim's outside
 * comes in by T·sin(lean)·tan(lean) all round. Nothing for a cylinder.
 */
function coneEdges(p: ParamValues, slot: PanelSlot | undefined): { rise: number; narrower: number } {
  if (p.shadeShape !== 'cone' || !slot) return { rise: 0, narrower: 0 };
  const lean = Math.atan(Math.abs(num(p, 'topDiameter') - num(p, 'bottomDiameter')) / 2 / num(p, 'panelHeight'));
  const T = slot.thickness;
  return { rise: T * Math.sin(lean), narrower: 2 * T * Math.sin(lean) * Math.tan(lean) };
}

/**
 * The sizes the settings ask for, per shape. Tolerances: slots are computed, so they match to
 * 0.01 mm; a round lithophane's mesh is a polygon round its circle (1 mm across), and a cone's or
 * a tree's wall leans, so its height grows by up to the wall's thickness.
 */
const REQUESTED: Record<string, (p: ParamValues, r: BuildResult, fail: (msg: string) => void) => void> = {
  box(p, r, fail) {
    const T = num(p, 'panelThickness'), H = num(p, 'panelHeight');
    const W = num(p, 'panelWidth'), D = p.rectangular ? num(p, 'sideWidth') : W;
    for (const [id, w] of [['front', W], ['back', W], ['left', D], ['right', D]] as const) {
      const s = slotOf(r, id);
      near(fail, `${id} panel width`, s?.width, w, 0.01);
      near(fail, `${id} panel height`, s?.height, H, 0.01);
      near(fail, `${id} panel thickness`, s?.thickness, T, 0.01);
    }
    // a top picture shrinks (with a note) only when the lid has no room for it
    const top = slotOf(r, 'top');
    if (top && (top.width > W + 0.01 || top.height > D + 0.01)) fail(`top panel ${fmt(top.width)} × ${fmt(top.height)} mm, larger than ${W} × ${D}`);
    // the posts hold each panel `slotEngage` deep
    const body = r.parts.find((x) => x.id === 'body');
    const bs = body && size(bounds(body.mesh.positions));
    const post = num(p, 'postSize') - num(p, 'slotEngage');
    near(fail, 'body width', bs?.[0], W + 2 * post, 0.01);
    // raised base text stands out of the front by its depth (on the power tray when there is one)
    const raised = String(p.baseText).trim() && p.baseTextStyle === 'raised' && !p.textSecondColor && !p.powerBase ? num(p, 'textDepth') : 0;
    near(fail, 'body depth', bs?.[1], D + 2 * post + raised, 0.01);
  },
  panel(p, r, fail) {
    const s = slotOf(r, 'front');
    near(fail, 'panel width', s?.width, num(p, 'panelWidth'), 0.01);
    near(fail, 'panel height', s?.height, num(p, 'panelHeight'), 0.01);
    near(fail, 'panel thickness', s?.thickness, num(p, 'panelThickness'), 0.01);
  },
  polygon(p, r, fail) {
    const sides = r.slots.filter((s) => /^side\d+$/.test(s.id));
    if (sides.length !== Number(p.sides)) fail(`${sides.length} side panels, requested ${p.sides}`);
    for (const s of sides) {
      near(fail, `${s.id} width`, s.width, num(p, 'panelWidth'), 0.01);
      near(fail, `${s.id} height`, s.height, num(p, 'panelHeight'), 0.01);
      near(fail, `${s.id} thickness`, s.thickness, num(p, 'panelThickness'), 0.01);
    }
  },
  cylinder(p, r, fail) {
    const s = slotOf(r, 'round'), D = num(p, 'cylDiameter'), H = num(p, 'panelHeight');
    near(fail, 'outer diameter of the wall', s?.wrap && 2 * (s.wrap.radius + s.thickness), D, 0.01);
    near(fail, 'picture height', s?.height, H, 0.01);
    const L = lithoSize(r, 'round');
    near(fail, 'lithophane width', L?.[0], D, 1);
    near(fail, 'lithophane depth', L?.[1], D, 1);
    near(fail, 'lithophane height', L?.[2], H, 0.01);
  },
  arc(p, r, fail) {
    const s = slotOf(r, 'arc');
    near(fail, 'arc width', s?.width, num(p, 'arcWidth'), 0.01);
    near(fail, 'arc height', s?.height, num(p, 'panelHeight'), 0.01);
    near(fail, 'arc radius', s?.wrap && s.wrap.radius + s.thickness, num(p, 'arcRadius'), 0.01);
    near(fail, 'lithophane height', lithoSize(r, 'arc')?.[2], num(p, 'panelHeight'), 0.01);
  },
  shade(p, r, fail) {
    const D = p.shadeShape === 'cylinder' ? num(p, 'topDiameter') : Math.max(num(p, 'topDiameter'), num(p, 'bottomDiameter'));
    const L = lithoSize(r, 'round'), H = num(p, 'panelHeight'), e = coneEdges(p, slotOf(r, 'round'));
    if (!L) return fail('no lithophane');
    for (const a of [0, 1])
      if (L[a] > D + 0.01 || L[a] < D - e.narrower - 1) fail(`lithophane ${'xy'[a]} ${fmt(L[a])} mm, requested ${D} (down to ${fmt(D - e.narrower)} for its square rims)`);
    if (L[2] < H - 0.01 || L[2] > H + e.rise + 0.01) fail(`lithophane height ${fmt(L[2])} mm, requested ${H} (up to ${fmt(H + e.rise)} for its square rims)`);
  },
  sphere(p, r, fail) {
    const s = slotOf(r, 'round'), D = num(p, 'sphereDiameter');
    near(fail, 'outer diameter of the wall', s?.wrap && 2 * (s.wrap.radius + s.thickness), D, 0.01);
    // the relief is only as thick as the photo is dark, so it may stay inside the outer diameter
    const L = lithoSize(r, 'round'), T = num(p, 'panelThickness');
    for (const a of [0, 1]) if (L && (L[a] > D + 0.01 || L[a] < D - 2 * T - 1)) fail(`lithophane ${'xy'[a]} ${fmt(L[a])} mm for a ${D} mm ball`);
    // (a height the ball cannot be cut to comes out taller, with a warning)
    const cut = r.warnings.some((w) => w.key === 'warn.sphereCut');
    if (p.mount !== 'fairy' && !cut && L && L[2] > num(p, 'sphereHeight') + 0.01) fail(`lithophane height ${fmt(L[2])} mm above the requested ${p.sphereHeight}`);
  },
  ornament(p, r, fail) {
    // the size is the outline's: its larger side, or a star's or snowflake's points on that circle
    const S = num(p, 'ornamentSize'), s = r.slots[0];
    if (!s) return fail('no picture slot');
    if (s.width > S + 0.01 || s.height > S + 0.01) fail(`picture ${fmt(s.width)} × ${fmt(s.height)} mm, larger than ${S}`);
    if (p.ornamentPicture !== 'face' && Math.max(s.width, s.height) < 0.85 * S) fail(`picture ${fmt(s.width)} × ${fmt(s.height)} mm, well under ${S}`);
  },
  tree3d(p, r, fail) {
    const L = lithoSize(r, 'tree'), D = num(p, 'treeDiameter'), T = num(p, 'panelThickness'), H = num(p, 'treeHeight');
    near(fail, 'lithophane width', L?.[0], D, 1);
    near(fail, 'lithophane depth', L?.[1], D, 1);
    // a tree too short for its layers' lean comes out taller (see treeProfile), never shorter;
    // the lithophane follows that profile, its tip up to the wall's thickness higher
    const zs = treeProfile(D / 2 - T, H, 0).points.map((q) => q[1]);
    const profile = Math.max(...zs) - Math.min(...zs);
    if (profile < H - 0.01) fail(`tree profile ${fmt(profile)} mm, shorter than the requested ${H}`);
    if (L && (L[2] < profile - 0.5 || L[2] > profile + T + 0.5)) fail(`lithophane height ${fmt(L[2])} mm, the profile is ${fmt(profile)}`);
  },
};

/** Snowflake ornament size (mm) and the margin (mm) from which its loop is empty on main. */
const SNOWFLAKE_LOOP_GONE: Record<number, number> = { 30: 4, 50: 6.5, 80: 10 };

/**
 * Differences on main at 0823c18, recorded on LITHO-14 and left for their own fix (this suite
 * only tests). Each is matched by shape, settings and message, so anything else still fails.
 * Remove an entry once it is fixed.
 */
const KNOWN: { finding: string; shape: string; when: (p: ParamValues) => boolean; message: RegExp }[] = [
  {
    finding: 'ornament on a stand: the outer height leaves out the loop on top',
    shape: 'ornament',
    when: (p) => p.ornamentStand !== 'none' && p.loop === true,
    message: /^outer z: the parts reach \d/,
  },
  {
    finding: 'light box: hood plugs deeper than the base is tall come out under it (no warning)',
    shape: 'panel',
    when: (p) => p.lighting === 'box' && ['plug', 'plugMagnet'].includes(String(p.lidJoint)) && num(p, 'plugDepth') > num(p, 'baseHeight'),
    message: /^(hood: reaches [\d.]+ mm below the table|outer z: the parts reach \d)/,
  },
  {
    finding: 'snowflake ornament: the hanging loop comes out empty when the margin is wide for its size (no warning)',
    shape: 'ornament',
    // only the sizes mapped on main (every margin step, any stand and loop hole): the loop is
    // empty from this margin up and present below it, so every other snowflake must keep its loop
    when: (p) => p.outline === 'snowflake' && p.loop === true && num(p, 'lithoMargin') >= (SNOWFLAKE_LOOP_GONE[num(p, 'ornamentSize')] ?? Infinity),
    message: /^loop: no triangles$/,
  },
];

/** One observed discrepancy, with what it takes to reproduce it (GEOMETRY_REPORT, and the summary). */
interface Observation {
  kind: 'failure' | 'note' | 'known';
  finding?: string;
  case: string;
  shape: string;
  baseSeed: number;
  seed: number;
  res: number;
  strict: boolean;
  messages: string[];
  values: ParamValues;
  replay: string;
}
const observations: Observation[] = [];

function observe(c: Case, kind: Observation['kind'], messages: string[], values: ParamValues, finding?: string): void {
  observations.push({ kind, finding, case: c.name, shape: c.shape.id, baseSeed: BASE_SEED, seed: c.seed, res: c.res, strict: c.strictOuter, messages, values, replay: replayCommand(c, values, kind === 'note') });
}

function withoutKnown(c: Case, values: ParamValues, failures: string[]): string[] {
  return failures.filter((f) => {
    const k = KNOWN.find((x) => x.shape.split('|').includes(c.shape.id) && x.message.test(f) && x.when(values));
    if (k) observe(c, 'known', [f], values, k.finding);
    return !k;
  });
}

/**
 * The command that runs this one case again, from any shell: settings, seed, grid spacing and
 * outer size mode in the JSON. `strict` makes a noted outer size fail, so the replay shows it.
 */
function replayCommand(c: Case, values: ParamValues, strict = false): string {
  const json = JSON.stringify({ shape: c.shape.id, seed: c.seed, random: c.random, res: c.res, strict: strict || c.strictOuter, values });
  return `GEOMETRY_REPLAY='${json.replace(/'/g, "'\\''")}' npx vitest run test/geometry-invariants.test.ts`;
}

// ---------------------------------------------------------------- the suite

async function run(c: Case): Promise<{ failures: string[]; notes: string[]; values: ParamValues }> {
  const failures: string[] = [], notes: string[] = [];
  const fail = (msg: string) => void failures.push(msg);
  const values = sanitize(c.shape, { ...defaultValues(c.shape), ...c.input });
  let r: BuildResult;
  const k = await loadKernel();
  try {
    await c.shape.prepare?.(values);
    r = withScope(() => {
      const res = c.shape.build(k, values);
      addLithophanes(k, res, values, photos(res.slots, values, c.seed), c.res);
      return res;
    });
  } catch (e) {
    fail(`build threw: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
    return { failures, notes, values };
  }
  // a check that throws is reported like any failure, with the case's seed and settings
  try {
    for (const part of r.parts) meshIntegrity(part, fail);
    if (failures.length) return { failures, notes, values };
    // before the empty parts are filtered out: the photos' lithophanes must be there
    lithosPresent(r, fail);
    structurePresent(c.shape.id, values, r, fail);
    const groups = groupPrintableParts(r.parts);
    if (!groups.size) fail(`nothing printable: parts ${r.parts.map((x) => `${x.id}${x.preview ? ' (preview)' : ''}: ${x.mesh.indices.length / 3} triangles`).join(', ')}`);
    topology(k, [...groups.values()].flat(), fail);
    solidOnlyLithophanes(groups, fail);
    lithoInSlot(r, fail);
    standsOnTable(r, values, fail);
    REQUESTED[c.shape.id]?.(values, r, fail);
    // the outer size differs from the parts in many random settings on main (LITHO-14): checked
    // for the defaults and presets, only noted for random settings unless GEOMETRY_OUTER=strict
    outerSize(r, values, c.random && !c.strictOuter ? (msg) => void notes.push(msg) : fail);
  } catch (e) {
    fail(`a check threw: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
  }
  return { failures: withoutKnown(c, values, failures), notes: withoutKnown(c, values, notes), values };
}

function report(c: Case, failures: string[], values: ParamValues): string {
  return [
    `geometry invariants failed: ${c.name}`,
    `  base seed ${BASE_SEED}, case seed ${c.seed}, lithophane grid ${c.res} mm, outer size ${c.strictOuter ? 'strict' : 'noted for random settings'}`,
    ...failures.map((f) => `  - ${f}`),
    `  settings: ${JSON.stringify(values)}`,
    `  replay: ${replayCommand(c, values)}`,
  ].join('\n');
}

describe(`geometry invariants (base seed ${BASE_SEED}, ${RANDOM_CASES} random cases per shape)`, () => {
  it('covers every shape and every preset', () => {
    if (process.env.GEOMETRY_REPLAY) return;
    const names = new Set(cases().map((c) => c.name));
    for (const s of shapes) {
      expect(REQUESTED[s.id], `size checks for ${s.id}`).toBeDefined();
      expect(STRUCTURE[s.id], `required parts for ${s.id}`).toBeDefined();
      expect(names.has(`${s.id} defaults`)).toBe(true);
      for (const pr of s.presets ?? []) expect(names.has(`${s.id} preset ${pr.id}`)).toBe(true);
    }
  });

  it('draws the same settings from the same seed', () => {
    for (const s of shapes) expect(randomSettings(s, caseSeed(BASE_SEED, s.id, 0))).toEqual(randomSettings(s, caseSeed(BASE_SEED, s.id, 0)));
  });

  for (const c of cases())
    it(c.name, async () => {
      const { failures, notes, values } = await run(c);
      if (notes.length) observe(c, 'note', notes, values);
      if (failures.length) {
        observe(c, 'failure', failures, values);
        const msg = report(c, failures, values);
        console.error(msg);
        expect.fail(msg);
      }
    });

  afterAll(() => {
    const notes = observations.filter((o) => o.kind === 'note');
    const known = observations.filter((o) => o.kind === 'known');
    const line = (o: Observation) => `  - ${o.case}: ${o.messages.join('; ')}\n    settings: ${JSON.stringify(o.values)}\n    replay: ${o.replay}`;
    if (notes.length) console.info(['outer size differs from the parts (noted, not counted; GEOMETRY_OUTER=strict to fail):', ...notes.map(line)].join('\n'));
    const findings = [...new Set(known.map((o) => o.finding))];
    if (findings.length)
      console.info(['known findings (LITHO-14), not counted as failures:', ...findings.flatMap((f) => [`  ${f}:`, ...known.filter((o) => o.finding === f).map(line)])].join('\n'));
    if (process.env.GEOMETRY_REPORT) writeFileSync(process.env.GEOMETRY_REPORT, JSON.stringify(observations, null, 1) + '\n');
  });
});
