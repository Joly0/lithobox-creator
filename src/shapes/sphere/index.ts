// Ball lamp: one lithophane ball, cut flat at the bottom, the picture a band round its middle
// and plain thin caps above and below. It stands on its cut rim over an existing lamp fitting
// (like the glass ball it replaces, with a cable hole at the back), or sits in a round base with
// a puck light or a lamp socket (a globe on a base).
//
// Model space: millimetres, Z up, the ball's axis on x = y = 0, its cut on the floor or in the
// base, the picture's middle facing -Y.
import { bool, num, round, type ShapeDefinition, type ShapePreset, str } from '../../core/shape';
import { sHook } from '../common/outlines';
import type { BuildResult, Message, PanelSlot, ParamValues, PartOutput } from '../../core/types';
import { box, cylinder, toMeshData, type Kernel, type Manifold } from '../../geometry/kernel';
import { ensureFont } from '../../geometry/text';
import { applyFrontText, cableCuts, cableSlot, type CableSlot, curvedText, DRUM_WALL, bulbShape, lampCuts, PUCK_H, puckLamp, roundSlotMatrix, SOCKET_PLATE, socketDrumCuts, seatDiameter } from '../common/base';
import { spherePicture, type SphereProjection } from '../../litho/mesh';
import { PILLAR, powerFit, POWER_LEDGE, POWER_LIMITS, POWER_WARNS, POWER_WALL, powerLayout, type PowerLayout, powerTextZ, powerUnderside, pushPowerInfo, roundTray } from '../common/power';
import { basePuck, baseSocket, clampCap, fairy, stringCap, onBase, sphereGroups, type SphereValues, socketUp, standalone, feetOn } from './params';

const COLORS = { base: '#c9ccd3', power: '#9aa3b5', panel: '#fff4dc', lamp: '#8fb7ff', text: '#3b4150' };
/** Cable hole at the back of a ball standing on its own: radius and height of its middle above the cut. */
const HOLE_R = 7.5;
const HOLE_Z = 12;
/** Feet under a base (see feetOn): their radius. */
const FOOT_R = 5;
/**
 * Socket inside the ball (see socketUp): the hole for its M10x1 threaded tube, and a round
 * recess under the plate for the nut (and washer, up to 17 mm across flats), from which a
 * channel takes the cable out at the back.
 */
const NIPPLE_HOLE = 10.5;
const NUT_R = 11;
const NUT_DEPTH = 6;
const CHANNEL_W = 8;
/** Room the bulb keeps from the inside of the ball's top (heat, and fitting the ball over it). */
const BULB_CLEAR = 10;
/** Bulb for the preview lamp in a socket: an A60. */
const BULB = [60, 105] as const;
/**
 * A bauble with a screw cap: the neck's length and its thread, printed as a circle THREAD_E off
 * the axis, turned once round every THREAD_PITCH (a round, self-centring thread that prints
 * without supports), and the cap's plate.
 *
 * The clamping cap is slit from its edge to the middle, so the light string's wire slides in
 * from the side and its bulb goes up into the cap's tube. The neck's hole narrows by SQUEEZE
 * towards the ball: screwing the cap on presses the slit tube shut round the bulb (as a cable
 * gland grips a cable), and unscrewing it lets the bulb go again. The ball hangs on the string.
 * The string cap is for a string with its LEDs moulded into the wire: the string runs straight
 * through it, in at one side and out at the other, one LED over the neck's hole; screwing the
 * ball up into the cap clamps the string between the neck's rim and the plate.
 * The loop cap closes a wide neck with a ring on top to hang the ball by; a battery light string
 * goes inside, and a notch at the cap's rim lets a wire out.
 */
const NECK_FULL = 7;
// a string's LED sits on the neck's rim, so a short neck lets its light reach more of the ball
const NECK_SHORT = 4.5;
const THREAD_E = 0.6;
const THREAD_PITCH = 3;
const CAP_PLATE = 2;
const SQUEEZE = 0.35;
const LOOP_R = 5;
const LOOP_HOLE = 2.75;
const LOOP_T = 3;
/** The loop cap's crown: its flat roof inside, and its top outside where the loop stands (radii, mm). */
const CROWN = { roof: 5, top: 6 };
const STRING_PLATE = 3.5;
const STRING_GROOVE = 1;
const STRING_SQUEEZE = 0.4;
// the string cap's neck hole: wide, so the LED above it lights the ball from a wide opening
const STRING_HOLE = 10;

/** The string cap: the string's wire and LED, the gap between the neck's rim and the plate, and the LED's pocket depth. */
export function stringLayout(p: ParamValues) {
  const wire = num(p, 'stringWire'), ledL = num(p, 'stringLedLength'), ledW = Math.max(num(p, 'stringLedWidth'), wire);
  const gap = Math.max(0.5, wire - STRING_GROOVE - STRING_SQUEEZE);
  // the LED stands out of the wire on both sides, so its pocket goes deeper than the groove
  const pocket = STRING_GROOVE + (ledW - wire) / 2 + 0.3;
  return { wire, ledL, ledW, gap, pocket };
}

/** A bauble's neck and cap (radii in mm). */
export interface NeckLayout {
  clamp: boolean;
  bulb: number;
  /** The clamping cap's tube round the bulb, inside and outside, and its slit. */
  tubeIn: number;
  tubeOut: number;
  slit: number;
  /** The neck's hole at the cap's end (also the ball's opening), and where its thread ends (the grip, equal for the loop cap). */
  boreTop: number;
  hole: number;
  grip: number;
  /** The thread's middle radius, its play, and the cap's threaded ring outside. */
  thread: number;
  clear: number;
  ringOut: number;
}

export function neckLayout(p: ParamValues): NeckLayout {
  const clamp = clampCap(p);
  const bulb = num(p, 'bulbDiameter') / 2;
  const tubeIn = bulb + 0.15, tubeOut = tubeIn + 1.2;
  // the clamping cap's tube goes in with 0.3 mm to spare and is pressed SQUEEZE under its size
  // where the thread ends; beyond that the neck is as wide as at its end again
  const boreTop = clamp ? tubeOut + 0.3 : stringCap(p) ? Math.max(num(p, 'stringLedLength') / 2 + 1.5, STRING_HOLE) : num(p, 'neckHole') / 2;
  const hole = boreTop;
  const grip = clamp ? tubeOut - SQUEEZE : boreTop;
  // a 1.6 mm wall under the thread's lowest point
  const thread = boreTop + 1.6 + THREAD_E;
  const clear = num(p, 'threadClearance');
  return { clamp, bulb, tubeIn, tubeOut, slit: num(p, 'wireSlot'), boreTop, hole, grip, thread, clear, ringOut: thread + THREAD_E + clear + 1.6 };
}

/** The thread's solid along z from z0, radius r: one turn per pitch, the same phase for neck and cap. */
function threadSolid(k: Kernel, r: number, z0: number, h: number): Manifold {
  const turns = h / THREAD_PITCH;
  return k.CrossSection.circle(r, 48).translate([THREAD_E, 0]).extrude(h, Math.ceil(turns * 32), turns * 360).translate([0, 0, z0]);
}

export interface SphereLayout {
  /** Outside and back (inside) radius, and half way between. */
  rOut: number;
  rIn: number;
  rMid: number;
  thick: number;
  gap: number;
  /** Height of the ball's centre above its cut, and of the cut above the floor. */
  c: number;
  cutZ: number;
  /** Inside radius of the opening at the cut. */
  opening: number;
  /** Rows along the meridian: their middle (from the equator) and length; the cut's latitude. */
  sMid: number;
  length: number;
  edge: number;
  band: [number, number];
  /** How the photo is laid on the ball, half the width of a picture from the front (radians), the picture's size. */
  projection: SphereProjection;
  half: number;
  blend: number;
  around: number;
  picture: [number, number];
  /** A bauble on a fairy light string: its neck and cap. */
  neck: NeckLayout | null;
  /** Base (on a base only): top, outside radius, groove. */
  baseTop: number;
  /** Height of the feet under the base, 0 without them: the base starts there. */
  lift: number;
  rBase: number;
  groove: number;
  hole: number;
  cable: CableSlot | null;
  power: PowerLayout | null;
  warnings: Message[];
}

export function sphereLayout(p: ParamValues): SphereLayout {
  const warnings: Message[] = [];
  const rOut = num(p, 'sphereDiameter') / 2;
  const thick = num(p, 'panelThickness');
  const rIn = rOut - thick, rMid = rIn + thick / 2;
  const gap = num(p, 'slotClearance') / 2;
  // a bauble's cut is its neck's hole, just wide enough for the cap's tube round the bulb
  const neck = fairy(p) ? neckLayout(p) : null;
  // the cut must stay below the middle, or the ball would not hold the lamp's light in
  let c = neck ? Math.sqrt(rIn * rIn - neck.hole * neck.hole) : num(p, 'sphereHeight') - rOut;
  if (!neck && (c < 5 || c > rIn - 10)) {
    warnings.push({ key: 'warn.sphereCut', vars: { min: round(rOut + 5), max: round(rOut + rIn - 10) } });
    c = Math.min(Math.max(c, 5), rIn - 10);
  }
  const opening = Math.sqrt(rIn * rIn - c * c);
  // rows from just below the cut up to the pole, along the meridian through the wall's middle
  // rows start where the outside meets the cut (above it the whole wall is above the floor);
  // the mesh then puts the bottom row's points on the cut itself, so the ball stands flat
  const sBottom = -Math.asin(c / rOut) * rMid, sTop = (Math.PI / 2) * rMid;
  const sMid = (sBottom + sTop) / 2, length = sTop - sBottom;
  const edge = sBottom - sMid;
  const deg = (d: number) => ((d * Math.PI) / 180) * rMid - sMid;
  const m = num(p, 'lithoMargin');
  // a bauble is built neck down and hangs neck up: "from" and "up to" mean as it hangs
  const [lo, hi] = neck ? [-num(p, 'bandTop'), -num(p, 'bandBottom')] : [num(p, 'bandBottom'), num(p, 'bandTop')];
  // the band stays clear of the cut's margin and below the pole
  const b0 = Math.max(deg(lo), edge + m), b1 = Math.min(deg(hi), length / 2 - 2);
  if (b1 - b0 < 10) warnings.push({ key: 'warn.sphereBand' });
  // widening a narrow band must not push it past the pole, where the conformal map is NaN
  const top = Math.min(Math.max(b1, b0 + 10), length / 2 - 2);
  const band: [number, number] = [Math.min(b0, top - 10), top];
  const projection = str(p, 'projection') as SphereProjection;
  const half = ((num(p, 'frontWidth') / 2) * Math.PI) / 180;
  // the slider means the same for both: 0 % true from in front of the middle, 100 % natural from
  // every side; the band's own blend runs the other way (0 = the plain band, even all round)
  const slider = num(p, 'frontBlend') / 100;
  const blend = projection === 'band' ? 1 - slider : slider;
  const around = (num(p, 'wrapWidth') * Math.PI) / 180;
  const picture = spherePicture(projection, [(band[0] + sMid) / rMid, (band[1] + sMid) / rMid], half, rMid, blend, around);

  const groove = onBase(p) ? num(p, 'baseGroove') : 0;
  const lift = feetOn(p) ? num(p, 'footHeight') : 0;
  // a socket inside the ball needs only a plate: the groove, and the nut's recess under it
  const baseTop = !onBase(p) ? 0 : lift + (socketUp(p) ? groove + NUT_DEPTH + 2 : baseSocket(p) ? num(p, 'socketRoom') + SOCKET_PLATE : num(p, 'baseHeight'));
  const cutZ = onBase(p) ? baseTop - groove : 0;
  // the ball's widest point inside the groove: at the groove's top
  const zTopRel = baseTop - cutZ - c;
  const rBase = Math.sqrt(Math.max(0, rOut * rOut - zTopRel * zTopRel)) + gap + num(p, 'baseRim');
  const hole = str(p, 'socket') === 'e14' ? num(p, 'socketHoleE14') : num(p, 'socketHoleE27');

  let cable: CableSlot | null = null;
  let power: PowerLayout | null = null;
  if (basePuck(p)) {
    if (groove + num(p, 'lampSeatDepth') > baseTop - lift - 1) warnings.push({ key: 'warn.baseTooThin' });
    if (seatDiameter(p) > 2 * (opening - gap) - 2) warnings.push({ key: 'warn.lampTooBig', vars: { max: round(2 * (opening - gap) - 2) } });
    cable = cableSlot(p, opening - gap - 1.5, warnings);
    if (bool(p, 'powerBase')) {
      const h = PILLAR / 2, pr = rBase - 1 - h * Math.SQRT2, angles = [45, 135, 225, 315];
      const grow = 2 * (POWER_WALL + powerFit(p)), ri = rBase - POWER_LEDGE;
      power = powerLayout(p, {
        size: [2 * rBase + grow, 2 * rBase + grow],
        innerW: 2 * ri * 0.85,
        innerL: 2 * ri,
        pillars: angles.map((a) => [pr * Math.cos((a * Math.PI) / 180), pr * Math.sin((a * Math.PI) / 180)] as [number, number]),
        pillarRot: angles,
        post: 2 * num(p, 'baseRim'),
        baseTop,
      }, warnings);
    }
  }
  if (socketUp(p)) {
    const room = cutZ + c + rIn - (baseTop + num(p, 'socketHeight') + BULB[1]);
    if (room < BULB_CLEAR) warnings.push({ key: 'warn.bulbClose', vars: { gap: round(room) } });
  } else if (baseSocket(p) && hole / 2 + 4 > opening - gap - DRUM_WALL) warnings.push({ key: 'warn.lampTooBig', vars: { max: round(2 * (opening - gap - DRUM_WALL - 4)) } });
  const widest = 2 * Math.max(rOut, onBase(p) ? rBase : 0);
  if (widest > num(p, 'bedSize')) warnings.push({ key: 'warn.bed', vars: { size: round(widest), bed: num(p, 'bedSize') } });

  return { rOut, rIn, rMid, thick, gap, c, cutZ, opening, sMid, length, edge, band, projection, half, blend, around, picture, neck, baseTop, lift, rBase, groove, hole, cable, power, warnings };
}

/** The base: a disc with a lamp seat, or a hollow drum with the socket in its plate; the ball's rim in a groove. */
function buildBase(k: Kernel, p: ParamValues, L: SphereLayout): Manifold {
  // the ball's wall in the groove leans in towards the cut: inside at the cut, outside at the top
  const zRel = L.baseTop - L.cutZ - L.c;
  const outTop = Math.sqrt(L.rOut * L.rOut - zRel * zRel);
  const groove = cylinder(k, 0, 0, L.cutZ, L.groove + 1, outTop + L.gap).subtract(cylinder(k, 0, 0, L.cutZ - 1, L.groove + 3, L.opening - L.gap));
  let base = cylinder(k, 0, 0, L.lift, L.baseTop - L.lift, L.rBase);
  if (L.lift > 0) {
    // three small feet near the rim, printed with the base; the cable runs out at the back (+Y)
    // between the two back feet, so none stands in its notch or channel
    const r = FOOT_R, at = L.rBase - r - 1;
    const feet = [30, 150, 270].map((a) => cylinder(k, at * Math.cos((a * Math.PI) / 180), at * Math.sin((a * Math.PI) / 180), 0, L.lift + 0.01, r));
    base = base.add(k.Manifold.union(feet));
  }
  if (socketUp(p)) {
    const under = L.lift - 1, top = L.lift + NUT_DEPTH;
    return base.subtract(k.Manifold.union([
      groove,
      cylinder(k, 0, 0, under, L.baseTop - under + 1, NIPPLE_HOLE / 2),
      cylinder(k, 0, 0, under, top - under, NUT_R),
      box(k, [-CHANNEL_W / 2, 0, under], [CHANNEL_W / 2, L.rBase + 1, top - 1]),
    ]));
  }
  if (baseSocket(p)) {
    return base.subtract(k.Manifold.union([groove, ...socketDrumCuts(k, L.baseTop, L.opening - L.gap, L.hole, L.rBase, L.lift)]));
  }
  const cuts = [groove, ...lampCuts(k, p, 0, L.baseTop), ...cableCuts(k, p, L.cable!, 0, L.baseTop, L.rBase)];
  if (L.power) cuts.push(...powerUnderside(k, p, L.power));
  return base.subtract(k.Manifold.union(cuts));
}

/**
 * A bauble, shown as it hangs: the ball neck up, the cap on it. The ball (with its neck) and the
 * cap are built in the ball's panel space neck down; the slot's matrix turns them half over for
 * the preview, and the photo is laid on turned half round to match, so it reads upright as it
 * hangs. The ball prints standing on its neck; the clamping cap on its plate, the loop cap on
 * its ring with its crown and loop up.
 */
function buildBauble(k: Kernel, p: ParamValues, L: SphereLayout): BuildResult {
  const N = L.neck!;
  const NECK_H = stringCap(p) ? NECK_SHORT : NECK_FULL;
  // an oval bauble: the ball stretched along its axis, the cut (and the neck on it) with it
  const f = num(p, 'baubleHeight') / 100, fc = f * L.c;
  const centre = f * L.rOut;
  // panel space to the preview: panel y down, panel x mirrored (half a turn round y), the front unchanged
  const matrix = [-1, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, centre, 1];
  // built along z here, which the rotation at the end makes panel y: the cut at -c, the neck below it
  const toPanel = (m: Manifold) => m.rotate([-90, 0, 0]);
  // between the thread and the ball a 45° cone grows out to the ball's rim at the cut, so the
  // ball prints standing on its neck without a flat ledge over nothing
  let rim = Math.sqrt(L.rOut * L.rOut - L.c * L.c) - 0.2;
  if (f !== 1) {
    // the oval's outside at the cut: its wall stands out along the oval's normal (as in wrapMesh)
    const lat = Math.asin(Math.max(-1, -L.c / L.rIn)), cl = Math.cos(lat), nl = Math.hypot(cl, Math.sin(lat) / f);
    rim = L.rIn * cl + (L.thick * cl) / nl - 0.2;
  }
  const rThread = N.thread + THREAD_E;
  const coneH = Math.max(0, rim - rThread);
  const zNeck = -fc - coneH - NECK_H;
  const zCone = zNeck + NECK_H;
  // the hole narrows from the cap's end to the grip where the thread ends (straight for the loop
  // cap), then is as wide as at the end again through the cone; the cone reaches half a
  // millimetre into the ball's wall, so the two print as one
  const slope = (N.grip - N.boreTop) / NECK_H;
  const bore = k.Manifold.union([
    cylinder(k, 0, 0, zNeck - 1, NECK_H + 1, N.boreTop - slope, N.grip),
    cylinder(k, 0, 0, zCone - 0.01, coneH + 3, N.boreTop),
  ]);
  const neck = threadSolid(k, N.thread, zNeck, NECK_H + 0.01).add(cylinder(k, 0, 0, zCone, coneH + 0.5, rThread, rThread + coneH + 0.5)).subtract(bore);
  const plate = cylinder(k, 0, 0, zNeck - CAP_PLATE, CAP_PLATE, N.ringOut);
  // the ring with the neck's thread inside, a little short of the ball
  const ring = cylinder(k, 0, 0, zNeck, NECK_H - 0.6, N.ringOut).subtract(threadSolid(k, N.thread + N.clear, zNeck, NECK_H));
  let cap: Manifold;
  let hook: Manifold | null = null;
  let lampZ: number;
  if (N.clamp) {
    // the tube the bulb goes up into, open towards the ball; then the slit from the rim to the
    // middle through plate, ring and tube, and the hole in the plate the wire comes out of
    // the tube ends at the grip, where the neck presses it shut
    const tubeLen = NECK_H;
    const tube = cylinder(k, 0, 0, zNeck, tubeLen, N.tubeOut).subtract(cylinder(k, 0, 0, zNeck - 1, tubeLen + 2, N.tubeIn));
    const slit = box(k, [0, -N.slit / 2, zNeck - CAP_PLATE - 1], [N.ringOut + 1, N.slit / 2, zNeck + tubeLen + 1]);
    // a little wider than the slit so the wire can move, but well under the bulb so it cannot pass
    const wire = cylinder(k, 0, 0, zNeck - CAP_PLATE - 1, CAP_PLATE + 2, Math.min(N.slit / 2 + 0.8, N.bulb - 0.5));
    cap = k.Manifold.union([plate.subtract(wire), ring, tube]).subtract(slit);
    // the bulb against the plate, inside the tube
    lampZ = centre + fc + coneH + NECK_H - N.bulb;
  } else if (stringCap(p)) {
    // the string runs straight across under the plate, out through a slot on either side of the
    // ring, open to the ring's rim so the cap goes down over the string; its LED in a pocket in
    // the middle over the neck's hole. The cap is held still on the string and the ball screwed
    // up into it: the neck's rim presses both legs of the string into the plate's groove, STRING_SQUEEZE past their thickness, as a cable gland would.
    const S = stringLayout(p);
    const under = zNeck - S.gap;
    const plateS = cylinder(k, 0, 0, under - STRING_PLATE, STRING_PLATE, N.ringOut);
    // the thread runs on up to the plate, started a whole number of turns early so it keeps the neck's phase
    const turns = Math.ceil(S.gap / THREAD_PITCH) * THREAD_PITCH;
    const ringS = cylinder(k, 0, 0, under - 0.01, zNeck + NECK_H - 0.6 - under, N.ringOut).subtract(threadSolid(k, N.thread + N.clear, zNeck - turns, NECK_H + turns));
    const groove = box(k, [-N.ringOut - 1, -(S.wire + 0.4) / 2, under - STRING_GROOVE], [N.ringOut + 1, (S.wire + 0.4) / 2, zNeck + NECK_H + 1]);
    const pocket = box(k, [-(S.ledL + 1) / 2, -(S.ledW + 0.6) / 2, under - S.pocket], [(S.ledL + 1) / 2, (S.ledW + 0.6) / 2, under + 0.01]);
    cap = k.Manifold.union([plateS, ringS]).subtract(groove).subtract(pocket);
    // the LED on the string's axis, a little above the neck's rim
    lampZ = centre + fc + coneH + NECK_H + S.gap + STRING_GROOVE - S.wire / 2;
  } else {
    // a notch across the plate's underside and the ring lets a wire out past the neck's end; as a
    // slit it runs on to the ring's open rim, so a wire with its battery box on it slides in
    const notchTop = str(p, 'wireExit') === 'hole' ? zNeck + 2.5 : zNeck + NECK_H + 1;
    const notch = box(k, [0, -1.5, zNeck - 1], [N.ringOut + 1, 1.5, notchTop]);
    // the loop stands on the plate, across it, half a radius into it
    // as a hook its gap is on the plate's side of the middle: hanging, the plate is below
    const eye = cylinder(k, 0, 0, -LOOP_T / 2, LOOP_T, LOOP_R).subtract(cylinder(k, 0, 0, -LOOP_T / 2 - 1, LOOP_T + 2, LOOP_HOLE));
    // a crown instead of a flat plate: it prints upside down, and its inside rises at 45° from the
    // ring to a small flat roof, so nothing is printed over a wide gap
    const rIn = N.thread + N.clear + THREAD_E, hi = Math.max(0, rIn - CROWN.roof), ho = hi + CAP_PLATE;
    const crown = cylinder(k, 0, 0, zNeck - ho, ho, Math.max(CROWN.top, N.ringOut - ho), N.ringOut).subtract(cylinder(k, 0, 0, zNeck - hi, hi + 0.01, rIn - hi, rIn));
    const zEye = zNeck - ho - LOOP_R + 1.5;
    const loop = eye.rotate([90, 0, 0]).translate([0, 0, zEye]);
    cap = k.Manifold.union([crown, ring, loop]).subtract(notch);
    // the S-hook on the loop's bar, standing across it (up is -z here)
    if (bool(p, 'loopHook')) hook = sHook(k, [LOOP_T / 2, (LOOP_R - LOOP_HOLE) / 2]).rotate([0, 90, 0]).rotate([-90, 0, 0]).translate([0, 0, zEye - (LOOP_R + LOOP_HOLE) / 2]);
    // a light string inside lights the ball from its middle
    lampZ = centre;
  }
  const backPhoto = L.projection === 'front' && bool(p, 'backPhoto');
  const slot: PanelSlot = {
    id: 'round',
    width: 2 * Math.PI * L.rMid,
    height: L.length,
    thickness: L.thick,
    matrix,
    wrap: { radius: L.rIn, sphere: { sMid: L.sMid, band: L.band, edge: L.edge, cutY: -L.c, projection: L.projection, half: L.half, blend: L.blend, around: L.around, picture: L.picture, back: backPhoto, flip: true, caps: fairy(p) ? 0.5 : undefined, squash: f } },
    explode: [0, 0, 0],
    pictures: L.projection === 'front' ? 1 : num(p, 'pictureCount'),
  };
  // stand-in: the ball's shell, the neck's hole at the top
  const ghost = k.Manifold.sphere(L.rOut, 96).subtract(k.Manifold.sphere(L.rIn, 96)).scale([1, 1, f]).translate([0, 0, centre]).intersect(box(k, [-L.rOut - 1, -L.rOut - 1, -1], [L.rOut + 1, L.rOut + 1, centre + fc]));
  const parts: PartOutput[] = [
    { id: 'panel-round', mesh: toMeshData(ghost), color: COLORS.panel, explode: [0, 0, 0], printRotation: [0, 0, 0], preview: true, ghost: true },
    { id: 'neck', object: 'litho-round', mesh: toMeshData(toPanel(neck)), matrix, color: COLORS.panel, explode: [0, 0, 0], printRotation: [90, 0, 0] },
    // no slicer supports in the cap's thread
    { id: 'cap', mesh: toMeshData(toPanel(cap)), matrix, color: COLORS.base, explode: [0, 0, 40], printRotation: N.clamp || stringCap(p) ? [90, 0, 0] : [-90, 0, 0], slicer: { enable_support: '0' } },
    { id: 'lamp', mesh: toMeshData(k.Manifold.sphere(N.clamp ? N.bulb : stringCap(p) ? 3 : 4, 24).translate([0, 0, lampZ])), color: COLORS.lamp, explode: N.clamp || stringCap(p) ? [0, 0, 40] : [0, 0, 0], printRotation: [0, 0, 0], preview: true, ghost: true, light: [0, 0, lampZ] },
    // printed lying flat on its own
    ...(hook ? [{ id: 'hook', mesh: toMeshData(toPanel(hook)), matrix, color: COLORS.base, explode: [0, 0, 55], printRotation: [0, 90, 0] } satisfies PartOutput] : []),
  ];
  const top = f * (L.rOut + L.c) + coneH + NECK_H + (stringCap(p) ? stringLayout(p).gap + STRING_PLATE : CAP_PLATE + (N.clamp ? 0 : 2 * LOOP_R - 1.5));
  const info: Message[] = [
    { key: 'info.outer', vars: { x: round(2 * L.rOut), y: round(2 * L.rOut), z: round(top) } },
    N.clamp
      ? { key: 'info.sphereFairy', vars: { d: round(2 * L.rOut), w: round(L.picture[0]), b: num(p, 'bulbDiameter') } }
      : stringCap(p)
      ? { key: 'info.sphereString', vars: { d: round(2 * L.rOut), w: round(L.picture[0]), s: num(p, 'stringWire') } }
      : { key: 'info.sphereLoop', vars: { d: round(2 * L.rOut), w: round(L.picture[0]), o: round(2 * N.hole) } },
  ];
  return { parts, slots: backPhoto ? [slot, { ...slot, id: 'back', pictureOf: 'round' }] : [slot], warnings: [...L.warnings], info };
}

export const sphereShape: ShapeDefinition = {
  id: 'sphere',
  groups: sphereGroups,
  presets: [
    { id: 'replacement', values: { sphereDiameter: 200, sphereHeight: 185, mount: 'standalone' } },
    { id: 'globeSmall', values: { sphereDiameter: 160, sphereHeight: 146, mount: 'base', tableLamp: 'puck', baseFeet: false } },
    { id: 'globeLarge', values: { sphereDiameter: 250, sphereHeight: 236, mount: 'base', tableLamp: 'puck', baseFeet: false } },
    // a low plate on small feet, the E27 socket standing in the ball, the cable out underneath
    { id: 'globeLow', values: { sphereDiameter: 200, sphereHeight: 185, mount: 'base', tableLamp: 'socket', socket: 'e27', socketInside: true, baseFeet: true } },
    // Christmas baubles on a fairy light string, a panorama all the way round
    { id: 'bauble60', values: { sphereDiameter: 60, mount: 'fairy', projection: 'band', wrapWidth: 360, bandBottom: -50, bandTop: 50, frontBlend: 100 } },
    { id: 'bauble80', values: { sphereDiameter: 80, mount: 'fairy', projection: 'band', wrapWidth: 360, bandBottom: -50, bandTop: 50, frontBlend: 100 } },
  ] satisfies ShapePreset<SphereValues>[],
  validate: (p) => sphereLayout(p).warnings,
  limits: [
    ...POWER_LIMITS,
    { key: 'baseHeight', warns: ['warn.baseTooThin'] },
    { key: 'sphereDiameter', warns: ['warn.lampTooBig', ...POWER_WARNS] },
  ],
  async prepare(p) {
    if (onBase(p) && str(p, 'baseText').trim()) await ensureFont(str(p, 'textFont'));
  },
  build(k, p): BuildResult {
    const L = sphereLayout(p);
    if (L.neck) return buildBauble(k, p, L);
    const warnings = [...L.warnings];
    const parts: PartOutput[] = [];
    const centre = L.cutZ + L.c;

    if (onBase(p)) {
      let base = buildBase(k, p, L);
      const P = L.power;
      let tray = P ? roundTray(k, p, L.rBase, P) : null;
      const tr = P ? L.rBase + POWER_WALL + powerFit(p) : L.rBase;
      const arc = ((2 * Math.PI) / 3) * tr - 8;
      const t = P ? curvedText(k, p, 0, 0, tr, powerTextZ(P), arc, P.inner - 4) : curvedText(k, p, 0, 0, L.rBase, (L.lift + L.baseTop) / 2, arc, Math.min(L.baseTop - L.lift - 2, 20));
      if (tray) tray = applyFrontText(tray, t, warnings);
      else base = applyFrontText(base, t, warnings);
      parts.push({ id: 'base', mesh: toMeshData(base), color: COLORS.base, explode: [0, 0, 0], printRotation: [0, 0, 0] });
      if (tray) parts.push({ id: 'power', mesh: toMeshData(tray), color: COLORS.power, explode: [0, 0, -70], printRotation: [0, 0, 0] });
      if (t?.volume) parts.push({ id: 'text-base', object: tray ? 'power' : 'base', extruder: 2, mesh: toMeshData(t.volume), color: COLORS.text, explode: [0, 0, 0], printRotation: [0, 0, 0] });
    }

    // the cable hole at the back (the picture's seam), its middle HOLE_Z above the cut
    const sHole = Math.asin((HOLE_Z - L.c) / L.rMid) * L.rMid - L.sMid;
    const hole = standalone(p) && bool(p, 'cableHole') ? { x: Math.PI * L.rMid, y: sHole, r: HOLE_R } : undefined;
    // exploded: the ball lifts straight up until its bottom clears the lamp under it (the bulb on
    // its socket, or the puck light), which stays where it is
    const [, bulbLen] = BULB;
    const z0 = onBase(p) ? L.baseTop : 0;
    const zBulb = socketUp(p) ? z0 + num(p, 'socketHeight') : Math.max(z0 + 35, centre - bulbLen / 2);
    const lampTop = basePuck(p) ? L.baseTop + PUCK_H + 20 : zBulb + bulbLen;
    const lift: [number, number, number] = [0, 0, Math.max(80, lampTop + 20 - L.cutZ)];
    // a second photo on the back half: its own slot, made into the same relief
    const backPhoto = L.projection === 'front' && bool(p, 'backPhoto');
    const slot: PanelSlot = {
      id: 'round',
      width: 2 * Math.PI * L.rMid,
      height: L.length,
      thickness: L.thick,
      matrix: roundSlotMatrix(centre),
      wrap: { radius: L.rIn, sphere: { sMid: L.sMid, band: L.band, edge: L.edge, cutY: -L.c, hole, projection: L.projection, half: L.half, blend: L.blend, around: L.around, picture: L.picture, back: backPhoto } },
      explode: lift,
      pictures: L.projection === 'front' ? 1 : num(p, 'pictureCount'),
    };
    // stand-in: the ball's shell, cut flat
    const ball = k.Manifold.sphere(L.rOut, 96).subtract(k.Manifold.sphere(L.rIn, 96)).translate([0, 0, centre]).intersect(box(k, [-L.rOut - 1, -L.rOut - 1, L.cutZ], [L.rOut + 1, L.rOut + 1, centre + L.rOut + 1]));
    parts.push({ id: 'panel-round', mesh: toMeshData(ball), color: COLORS.panel, explode: slot.explode!, printRotation: [0, 0, 0], preview: true, ghost: true });

    // the preview lamp: a bulb in the middle of the ball on a socket from below, or a puck in its seat
    if (basePuck(p)) {
      parts.push(puckLamp(k, p, 0, L.baseTop));
    } else {
      const [bd, bl] = BULB;
      const lamp = cylinder(k, 0, 0, z0, zBulb - z0, 18).add(bulbShape(k, zBulb, BULB));
      parts.push({ id: 'lamp', mesh: toMeshData(lamp), color: COLORS.lamp, explode: [0, 0, 0], printRotation: [0, 0, 0], preview: true, ghost: true, light: [0, 0, Math.min(centre, zBulb + bl - bd / 2)] });
    }

    const P = L.power;
    const outer = 2 * Math.max(L.rOut, onBase(p) ? L.rBase : 0);
    const info: Message[] = [
      { key: 'info.outer', vars: { x: round(P?.outerX ?? outer), y: round(P?.outerY ?? outer), z: round(centre + L.rOut + (P ? P.height - P.seat : 0)) } },
      L.projection === 'front'
        ? { key: 'info.sphereFront', vars: { d: round(2 * L.rOut), h: round(L.c + L.rOut), o: round(2 * L.opening), w: round(L.picture[0]), ph: round(L.picture[1]) } }
        : { key: 'info.sphere', vars: { d: round(2 * L.rOut), h: round(L.c + L.rOut), o: round(2 * L.opening), w: round(L.picture[0]) } },
      { key: 'info.sphereDetail' },
    ];
    if (!basePuck(p)) info.push({ key: 'info.shadeHeat' });
    pushPowerInfo(info, P, p);
    return { parts, slots: backPhoto ? [slot, { ...slot, id: 'back', pictureOf: 'round' }] : [slot], warnings, info };
  },
};
