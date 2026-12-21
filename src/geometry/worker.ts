// Geometry runs here so the page stays responsive while solids are rebuilt.
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { sanitize } from '../core/shape';
import type { BuildResult, ParamValues } from '../core/types';
import { reliefView } from '../ui/reliefview';
import { addLithophanes, PREVIEW_RES } from '../litho/build';
import type { Luminance } from '../litho/mesh';
import { getShape } from '../shapes';
import { loadKernel, withScope } from './kernel';

export interface BuildRequest {
  id: number;
  shape: string;
  params: ParamValues;
  /** Grayscale pictures per panel slot id; turned into lithophanes. */
  pictures?: Record<string, Luminance>;
  /** Lithophane grid spacing; the preview uses a coarse one, export the chosen quality. */
  resolution?: number;
}

export type BuildResponse =
  | { id: number; ok: true; result: BuildResult; ms: number }
  | { id: number; ok: false; error: string; fatal?: boolean };

self.onmessage = async (ev: MessageEvent<BuildRequest>) => {
  const { id, shape, pictures, resolution } = ev.data;
  // loadKernel caches its promise. A failed initialization needs a new worker.
  let starting = true;
  try {
    const k = await loadKernel(() => wasmUrl);
    starting = false;
    const def = getShape(shape);
    // completed with this code's defaults: a page loaded before an update sends settings that
    // lack the newer ones, which would otherwise build as NaN (an empty part)
    const params = sanitize(def, ev.data.params);
    await def.prepare?.(params);
    const t0 = performance.now();
    const result = withScope(() => {
      const r = def.build(k, params);
      if (pictures && Object.keys(pictures).length) addLithophanes(k, r, params, pictures, resolution ?? PREVIEW_RES);
      return r;
    });
    // an LED tea light only, whatever the shape: a real candle's flame melts PLA
    const kind = def.groups.flatMap((g) => g.params).find((d) => d.key === 'lampKind');
    if (kind && (!kind.visibleIf || kind.visibleIf(params)) && params.lampKind === 'tealight') result.warnings.push({ key: 'warn.ledOnly' });
    // what the 3D view draws of each relief, worked out here so the page does not stall on it
    for (const p of result.parts) if (p.relief) p.view = reliefView(p);
    // (a relief small enough for one GPU buffer shares its mesh's buffers: each listed once)
    const transfer = [...new Set(result.parts.flatMap((p) => [p.mesh.positions, p.mesh.indices, ...(p.partMesh ? [p.partMesh.positions, p.partMesh.indices] : []), ...(p.mesh.local ? [p.mesh.local] : []), ...(p.view?.pieces.flatMap((c) => [c.indices, c.position, c.normal, c.plocal, c.thick]) ?? [])].map((a) => a.buffer)))];
    const msg: BuildResponse = { id, ok: true, result, ms: performance.now() - t0 };
    (self as unknown as Worker).postMessage(msg, transfer);
  } catch (e) {
    const fatal = starting || e instanceof WebAssembly.RuntimeError;
    const msg: BuildResponse = { id, ok: false, error: e instanceof Error ? e.message : String(e), fatal };
    (self as unknown as Worker).postMessage(msg);
  }
};
