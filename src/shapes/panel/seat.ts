// Flat picture on an open foot: the picture stands in a groove of its shape and a puck light
// lies flat in a seat behind it, shining up the picture's back.
import { bool, num, round } from '../../core/shape';
import type { BuildResult, Message, PanelSlot, ParamValues, PartOutput } from '../../core/types';
import { box, prism, roundedRect, toMeshData, type Kernel, type Manifold } from '../../geometry/kernel';
import { applyFrontText, cableCuts, frontText, lampCuts, lampHolder, puckLamp, slotMatrix } from '../common/base';
import { PILLAR, powerFit, POWER_LEDGE, POWER_WALL, powerLayout, type PowerLayout, powerTextZ, powerUnderside, pushPowerInfo, rectTray } from '../common/power';
import { COLORS, type SeatLayout, seatLayout } from './layout';
import { standGroove } from './stand';

/**
 * `outline`: a shaped picture's outline (panel space), for a groove of its shape. `lean`: degrees
 * the picture leans back towards the light, its groove tilted with it about the groove's line on
 * the foot's top.
 */
export function buildSeatBase(k: Kernel, p: ParamValues, panelInfo: Message, outline?: [number, number][], lean = 0): BuildResult {
  const S: SeatLayout = seatLayout(p);
  const tilt = (m: Manifold) => (lean ? m.translate([0, -S.planeY, -S.baseTop]).rotate([-lean, 0, 0]).translate([0, S.planeY, S.baseTop]) : m);
  const warnings = [...S.warnings];
  const W = S.panelW, H = S.panelH, T = S.thick;
  const outline0 = roundedRect(k, S.outerX, S.outerY, num(p, 'cornerRadius'));
  let foot = prism(outline0, 0, S.baseTop);
  // a tilted tea light's cup, cut off at the foot's outline
  const holder = lampHolder(k, p, S.lampY, S.baseTop);
  if (holder) foot = foot.add(holder.intersect(prism(outline0, 0, 200)));
  foot = foot.subtract(
    k.Manifold.union([
      tilt(standGroove(k, S, outline)),
      ...lampCuts(k, p, S.lampY, S.baseTop),
      ...cableCuts(k, p, S.cable, S.lampY, S.baseTop, S.outerY / 2),
    ]),
  );
  // a battery tray under the foot, as under the light box; the base text then goes on its front
  let P: PowerLayout | null = null;
  if (bool(p, 'powerBase')) {
    const grow = 2 * (POWER_WALL + powerFit(p));
    const corner = (sx: number, sy: number): [number, number] => [sx * (S.outerX / 2 - PILLAR / 2 - 1), sy * (S.outerY / 2 - PILLAR / 2 - 1)];
    P = powerLayout(p, {
      size: [S.outerX + grow, S.outerY + grow],
      innerW: S.outerX - 2 * POWER_LEDGE,
      innerL: S.outerY - 2 * POWER_LEDGE,
      pillars: [corner(1, 1), corner(-1, 1), corner(-1, -1), corner(1, -1)],
      post: PILLAR,
      baseTop: S.baseTop,
    }, warnings);
    foot = foot.subtract(k.Manifold.union(powerUnderside(k, p, P)));
  }
  const r = num(p, 'cornerRadius');
  let tray = P ? rectTray(k, p, S.outerX, S.outerY, P) : null;
  const text = P
    ? frontText(k, p, -P.outerY / 2, powerTextZ(P), P.outerX - 2 * (r + POWER_WALL + powerFit(p)) - 8, P.inner - 4)
    : frontText(k, p, -S.outerY / 2, S.baseTop / 2, S.outerX - 2 * r - 8, S.baseTop - 2);
  if (tray) tray = applyFrontText(tray, text, warnings);
  else foot = applyFrontText(foot, text, warnings);

  const parts: PartOutput[] = [
    { id: 'base', mesh: toMeshData(foot), color: COLORS.base, explode: [0, 0, 0], printRotation: [0, 0, 0] },
  ];
  if (tray) parts.push({ id: 'power', mesh: toMeshData(tray), color: COLORS.power, explode: [0, 0, -70], printRotation: [0, 0, 0] });
  if (text?.volume) parts.push({ id: 'text-base', object: tray ? 'power' : 'base', extruder: 2, mesh: toMeshData(text.volume), color: COLORS.text, explode: [0, 0, 0], printRotation: [0, 0, 0] });

  const zc = (S.panelBottom + S.panelTop) / 2;
  const a = (lean * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const centre: [number, number, number] = [0, S.planeY + (zc - S.baseTop) * s, S.baseTop + (zc - S.baseTop) * c];
  const slot: PanelSlot = { id: 'front', width: W, height: H, thickness: T, matrix: slotMatrix(centre, [1, 0, 0], [0, s, c], [0, -c, s]) };
  const stand = tilt(box(k, [-W / 2, S.planeY - T / 2, S.panelBottom], [W / 2, S.planeY + T / 2, S.panelTop]));
  parts.push({ id: 'panel-front', mesh: toMeshData(stand), color: COLORS.panel, explode: [0, -70, 0], printRotation: [0, 0, 0], preview: true, ghost: true });
  // the puck lies flat in its seat, behind the picture, shining up its back
  parts.push(puckLamp(k, p, S.lampY, S.baseTop));

  const info: Message[] = [
    { key: 'info.outer', vars: { x: round(P?.outerX ?? S.outerX), y: round(P?.outerY ?? S.outerY), z: round(S.totalHeight + (P ? P.height - P.seat : 0)) } },
    panelInfo,
  ];
  pushPowerInfo(info, P, p);
  return { parts, slots: [slot], warnings, info };
}
