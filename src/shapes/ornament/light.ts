// The ornament's lights, from the flat picture (src/shapes/panel): on its foot a tea light or a
// puck lies behind the figure; on the stand a puck stands upright in a holder behind it.
import type { ParamDef, ParamGroup } from '../../core/types';
import { panelGroups } from '../panel/params';

type P = Record<string, unknown>;
export const standOf = (p: P) => (p.ornamentStand as string) ?? 'universal';
/** The ornament's stand as the flat picture's lighting: its foot is the open foot. */
export const lightingOf = (p: P) => (standOf(p) === 'stand' ? 'stand' : standOf(p) === 'none' ? 'plain' : 'base');
export const footed = (p: P) => lightingOf(p) === 'base';
export const onHolder = (p: P) => lightingOf(p) === 'stand';
export const teaLit = (p: P) => p.lampKind !== 'puck';

// the open foot takes the light box's and the stand's settings in these groups and keys
const BASE_GROUPS = new Set(['base', 'cable', 'text', 'power', 'clearances']);
const BASE_KEYS = new Set(['cornerRadius', 'faceInset']);
// the stand's holder, the light box's hood and the frame's insert are not on the open foot
const NOT_ON_FOOT = new Set(['holderClearance', 'hoodClearance', 'frameClearance']);
// on the foot the legs set these
const FIXED_ON_FOOT = new Set(['slotClearance', 'slotWidthClearance', 'baseGroove']);
// the ornament has its own of these
const OWN = new Set(['baseHeight', 'lampKind']);

function asOrnament(d: ParamDef, group: string): ParamDef {
  const vis = d.visibleIf;
  return {
    ...d,
    visibleIf: (p) => {
      const lighting = lightingOf(p);
      if (lighting === 'plain' || (group === 'cable' && teaLit(p)) || (lighting === 'base' && FIXED_ON_FOOT.has(d.key))) return false;
      if (!vis) return true;
      const q = { ...p, lighting };
      if (vis(q)) return true;
      return lighting === 'base' && (BASE_GROUPS.has(group) || BASE_KEYS.has(d.key)) && !NOT_ON_FOOT.has(d.key) && (vis({ ...q, lighting: 'box' }) || vis({ ...q, lighting: 'stand' }));
    },
  } as ParamDef;
}

const panelParam = (group: string, key: string) => panelGroups.find((g) => g.id === group)!.params.find((d) => d.key === key)!;

/** The light, on the foot or the stand (a tea light unless a puck is chosen). */
export const lampKind = { ...panelParam('base', 'lampKind'), default: 'tealight', visibleIf: (p: P) => lightingOf(p) !== 'plain' } as ParamDef;

/** The stand's own settings: how far behind the figure its holder stands, its cup, its walls. */
export const holderParams: ParamDef[] = [
  { ...panelParam('light', 'lampDistance'), key: 'standDistance', visibleIf: onHolder },
  { ...panelParam('light', 'holderDepth'), visibleIf: onHolder },
  { ...panelParam('light', 'wallThickness'), visibleIf: onHolder },
] as ParamDef[];

/** The foot's and the stand's settings, as the flat picture has them. */
export const lightGroups: ParamGroup[] = panelGroups
  .filter((g) => ['clearances', 'frame', 'base', 'cable', 'lid', 'text', 'power'].includes(g.id))
  .map((g) => ({ ...g, params: g.params.filter((d) => !OWN.has(d.key)).map((d) => asOrnament(d, g.id)) }));
