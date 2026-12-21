import type { PresetValues } from '../../core/shape';
import type { ParamGroup, ParamValues } from '../../core/types';
import { boxGroups, COLOUR_KEYS } from '../box/params';
import { clearanceGroup, fromBox, keys, powerGroup } from '../common/params';

/** Standing on its own cut rim (over an existing lamp fitting), in a base with a lamp, or hanging on a fairy light string. */
export const MOUNTS = ['standalone', 'base', 'fairy'] as const satisfies string[];

export const standalone = (p: ParamValues) => p.mount === 'standalone';
/** A bauble: neck up, with a screw cap that either clamps one bulb of a light string or carries its own loop. */
export const fairy = (p: ParamValues) => p.mount === 'fairy';
/** The cap clamps one bulb (the ball hangs on the string), or hangs the ball on a loop with a light string inside. */
export const clampCap = (p: ParamValues) => fairy(p) && p.capStyle !== 'loop' && p.capStyle !== 'string';
export const loopCap = (p: ParamValues) => fairy(p) && p.capStyle === 'loop';
/** For a string with its LEDs moulded into the wire: a loop of the string goes in, the cap slides on from the side. */
export const stringCap = (p: ParamValues) => fairy(p) && p.capStyle === 'string';
export const onBase = (p: ParamValues) => p.mount === 'base';
export const basePuck = (p: ParamValues) => onBase(p) && p.tableLamp === 'puck';
export const baseSocket = (p: ParamValues) => onBase(p) && p.tableLamp === 'socket';
/** The socket standing on a low plate inside the ball (on an M10x1 threaded tube), or hanging under the plate in a drum. */
export const socketUp = (p: ParamValues) => baseSocket(p) && p.socketInside === true;
const socketDown = (p: ParamValues) => baseSocket(p) && p.socketInside !== true;
/** Small feet under the base: not with a battery tray, which sits there. */
export const feetOn = (p: ParamValues) => onBase(p) && p.baseFeet === true && !(basePuck(p) && p.powerBase === true);

const litho = boxGroups.find((g) => g.id === 'litho')!;

export const sphereGroups = [
  {
    id: 'panels',
    params: [
      { key: 'sphereDiameter', type: 'number', default: 200, min: 60, max: 300, step: 0.5, unit: 'mm' },
      { key: 'sphereHeight', type: 'number', default: 185, min: 40, max: 300, step: 0.5, unit: 'mm', visibleIf: (p) => !fairy(p) },
      fromBox('panelThickness', () => true),
      { key: 'bandBottom', type: 'number', default: -40, min: -80, max: 70, step: 1, unit: 'deg' },
      { key: 'bandTop', type: 'number', default: 55, min: -70, max: 85, step: 1, unit: 'deg' },
      // how the photo is laid on the ball (see sphereUV in src/litho/mesh.ts)
      { key: 'projection', type: 'select', default: 'front', options: ['front', 'band', 'conformal'] },
      { key: 'wrapWidth', type: 'number', default: 180, min: 60, max: 360, step: 5, unit: 'deg', visibleIf: (p) => p.projection !== 'front' },
      { key: 'frontWidth', type: 'number', default: 100, min: 30, max: 160, step: 1, unit: 'deg', visibleIf: (p) => p.projection === 'front' },
      { key: 'frontBlend', type: 'number', default: 50, min: 0, max: 100, step: 5, unit: '%', visibleIf: (p) => p.projection !== 'conformal' },
      // a second photo on the back half (seen from behind)
      { key: 'backPhoto', type: 'bool', default: false, visibleIf: (p) => p.projection === 'front' },
      // several photos side by side round the band, fading into each other
      { key: 'pictureCount', type: 'number', default: 1, min: 1, max: 4, step: 1, visibleIf: (p) => p.projection !== 'front' },
    ],
  },
  // a ball stands on its own while it prints: no support fins
  // play between the parts this shape has
  clearanceGroup({ slotClearance: onBase, magnetClearance: basePuck, bankClearance: basePuck, powerTrayClearance: basePuck, discClearance: basePuck }),
  { ...litho, params: litho.params.filter((d) => d.key !== 'lithoSupports' && d.key !== 'lithoSupportSize' && !COLOUR_KEYS.includes(d.key)) },
  {
    id: 'light',
    params: [
      { key: 'mount', type: 'select', default: 'standalone', options: MOUNTS },
      { key: 'cableHole', type: 'bool', default: true, visibleIf: standalone },
      { key: 'capStyle', type: 'select', default: 'clamp', options: ['clamp', 'string', 'loop'], visibleIf: fairy },
      // the clamping cap: the bulb it holds and the slit the wire slides in by; the loop cap: the neck's opening
      { key: 'bulbDiameter', type: 'number', default: 6, min: 2.5, max: 12, step: 0.5, unit: 'mm', visibleIf: clampCap },
      { key: 'wireSlot', type: 'number', default: 2.2, min: 1, max: 4, step: 0.1, unit: 'mm', advanced: true, visibleIf: clampCap },
      // the string cap: the string's wire, and the LED moulded into it (along the wire, and across)
      { key: 'stringWire', type: 'number', default: 4, min: 1.5, max: 6, step: 0.1, unit: 'mm', visibleIf: stringCap },
      { key: 'stringLedLength', type: 'number', default: 10, min: 3, max: 20, step: 0.5, unit: 'mm', visibleIf: stringCap },
      { key: 'stringLedWidth', type: 'number', default: 6, min: 1.5, max: 12, step: 0.5, unit: 'mm', visibleIf: stringCap },
      // an oval bauble: its height over its width, squashed below 100 %, stretched above
      { key: 'baubleHeight', type: 'number', default: 100, min: 70, max: 140, step: 5, unit: '%', visibleIf: fairy },
      { key: 'neckHole', type: 'number', default: 24, min: 12, max: 40, step: 0.5, unit: 'mm', visibleIf: loopCap },
      // a battery string's wire cannot be threaded through a hole (its battery box is on it): a
      // slit down to the cap's rim lets it slide in from the side
      { key: 'wireExit', type: 'select', default: 'slit', options: ['slit', 'hole'], visibleIf: loopCap },
      { key: 'loopHook', type: 'bool', default: false, visibleIf: loopCap },
      { key: 'threadClearance', type: 'number', default: 0.4, min: 0.1, max: 1, step: 0.05, unit: 'mm', advanced: true, visibleIf: fairy },
      { key: 'tableLamp', type: 'select', default: 'puck', options: ['puck', 'socket'], visibleIf: onBase },
      { key: 'socket', type: 'select', default: 'e27', options: ['e27', 'e14'], visibleIf: baseSocket },
      { key: 'socketInside', type: 'bool', default: false, visibleIf: baseSocket },
      { key: 'socketHoleE27', type: 'number', default: 41, min: 30, max: 50, step: 0.1, unit: 'mm', advanced: true, visibleIf: (p) => socketDown(p) && p.socket === 'e27' },
      { key: 'socketHoleE14', type: 'number', default: 29, min: 20, max: 40, step: 0.1, unit: 'mm', advanced: true, visibleIf: (p) => socketDown(p) && p.socket === 'e14' },
      { key: 'socketRoom', type: 'number', default: 45, min: 20, max: 100, step: 1, unit: 'mm', advanced: true, visibleIf: socketDown },
      { key: 'socketHeight', type: 'number', default: 50, min: 25, max: 100, step: 1, unit: 'mm', advanced: true, visibleIf: socketUp },
    ],
  },
  {
    id: 'base',
    params: [
      ...keys(basePuck, 'baseHeight', 'lampKind', 'lampDiameter', 'tealightDiameter', 'lampSeatDepth', 'steelDisc', 'discDiameter', 'discDepth', 'discKeepClear'),
      fromBox('baseGroove', onBase, { default: 4 }),
      { key: 'baseRim', type: 'number', default: 6, min: 2, max: 30, step: 0.5, unit: 'mm', advanced: true, visibleIf: onBase },
      { key: 'baseFeet', type: 'bool', default: false, visibleIf: (p) => onBase(p) && !(basePuck(p) && p.powerBase === true) },
      { key: 'footHeight', type: 'number', default: 6, min: 2, max: 30, step: 0.5, unit: 'mm', visibleIf: feetOn },
    ],
  },
  {
    id: 'cable',
    params: keys(basePuck, 'cableMode', 'cableHoleWidth', 'cableHoleLength', 'cableHoleOffset', 'cableChannel', 'cableChannelWidth', 'cableChannelDepth'),
  },
  {
    id: 'text',
    params: [...keys(onBase, 'baseText', 'baseTextStyle', 'baseTextSize', 'textFont', 'textDepth'), fromBox('textSecondColor', onBase)],
  },
  // battery tray under a base with a puck light
  powerGroup(basePuck),
  boxGroups.find((g) => g.id === 'print')!,
] as const satisfies ParamGroup[];

export type SphereValues = PresetValues<typeof sphereGroups>;
