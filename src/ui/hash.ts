// The design in the address bar: a link that opens the same shape with the same settings.
import { defaultValues, type ShapeDefinition } from '../core/shape';
import type { ParamValues } from '../core/types';
import { resolveShapeId } from '../shapes';

/** The shape id and settings in a link's hash, if any. A broken link gives no settings. */
export function readHash(hash: string): { shape: string | null; params: Partial<ParamValues> } {
  const h = new URLSearchParams(hash.replace(/^#/, ''));
  let params: Partial<ParamValues> = {};
  try {
    const p = h.get('p');
    if (p) {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(p))));
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) params = parsed;
    }
  } catch {
    /* ignore a broken share link */
  }
  const shape = h.get('s');
  if (!shape) return { shape, params };
  const resolved = resolveShapeId(shape, params);
  return { shape: resolved.id, params: resolved.values };
}

/** The settings that differ from the shape's defaults, which is all a link needs. */
export function changedValues(shape: ShapeDefinition, values: ParamValues): ParamValues {
  const defs = defaultValues(shape);
  const changed: ParamValues = {};
  for (const [k, v] of Object.entries(values)) if (defs[k] !== v) changed[k] = v;
  return changed;
}

/**
 * The hash for a shape with these changed settings, without the leading '#'. `p` is written
 * even when nothing changed: it marks a link whose settings win over the recipient's saved
 * ones, while an address with only the shape opens with those.
 */
export function hashFor(shapeId: string, changed: ParamValues): string {
  const p = btoa(unescape(encodeURIComponent(JSON.stringify(changed))));
  return new URLSearchParams({ s: shapeId, p }).toString();
}
