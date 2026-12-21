// Turning a build result into files to download: slicer objects, plain 3MF, STL.
import { groupPrintableParts, isPrintablePart } from '../core/printObjects';
import type { BuildResult } from '../core/types';
import { toBambu3mf, type PrintObject } from '../export/bambu3mf';
import type { StoredProfile } from '../export/profile';
import { toStl } from '../export/stl';
import { to3mf } from '../export/threemf';
import { orientGroup } from '../export/transform';
import { zip } from '../export/zip';
import { offerRating } from './rating';

export type PartName = (id: string) => string;

/** Printable parts grouped into slicer objects (volumes of one object stay together). */
export function printObjects(
  r: BuildResult,
  partName: PartName,
  separate = false,
): (PrintObject & { ids: string[] })[] {
  return [...groupPrintableParts(r.parts)].map(([key, parts]) => {
    const meshes = parts.map((p) => (separate && p.partMesh) || p.mesh);
    const pos = orientGroup(meshes, parts[0].printRotation);
    return {
      name: partName(key),
      ids: parts.map((p) => p.id),
      settings: Object.assign({}, ...parts.map((p) => p.slicer ?? {})),
      volumes: parts.map((p, i) => ({
        name: partName(p.id),
        positions: pos[i],
        indices: meshes[i].indices,
        extruder: p.extruder,
      })),
    };
  });
}

/**
 * Files for formats without parts (STL, plain 3MF): the volumes of one object on its first
 * filament become one mesh, so a lithophane's support fins stay on it; volumes meant for
 * another filament (second-colour text, colour layers) stay files of their own, to be added
 * as parts in the slicer. Named by the object, or by the volume for the separate ones.
 */
export function printFiles(r: BuildResult, partName: PartName) {
  return printObjects(r, partName).flatMap((o, i) => {
    const main = o.volumes.map((v, j) => ({ v, j })).filter(({ v }) => (v.extruder ?? 1) === 1);
    const rest = o.volumes.map((v, j) => ({ v, j })).filter(({ v }) => (v.extruder ?? 1) !== 1);
    const files = rest.map(({ v, j }) => ({
      id: o.ids[j],
      partIds: [o.ids[j]],
      name: v.name,
      positions: v.positions,
      indices: v.indices,
      key: `${i}-${j}`,
    }));
    if (main.length) {
      const count = main.reduce((n, { v }) => n + v.positions.length, 0);
      const positions = new Float32Array(count);
      const indices = new Uint32Array(main.reduce((n, { v }) => n + v.indices.length, 0));
      let pOff = 0,
        iOff = 0;
      for (const { v } of main) {
        positions.set(v.positions, pOff);
        for (let k = 0; k < v.indices.length; k++) indices[iOff + k] = v.indices[k] + pOff / 3;
        pOff += v.positions.length;
        iOff += v.indices.length;
      }
      // Keep the first volume's filename. Every joined part selects that same STL.
      const partIds = main.map(({ j }) => o.ids[j]);
      files.unshift({ id: partIds[0], partIds, name: o.name, positions, indices, key: `${i}` });
    }
    return files;
  });
}

/** Slicer objects for a profile: parts meant for a filament it doesn't have go to filament 1. */
export function fitFilaments(objects: PrintObject[], profile: StoredProfile): void {
  const count = Math.max(1, profile.filaments.length);
  for (const o of objects) for (const v of o.volumes) if ((v.extruder ?? 1) > count) v.extruder = 1;
}

/** Hand a file to the browser's download. Pass notify=false for a project file. */
export function save(blob: Blob, name: string, notify = true): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  try {
    a.click();
  } catch (err) {
    // nothing was handed over: free the file now, and report nothing as downloaded
    URL.revokeObjectURL(url);
    throw err;
  }
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  if (notify) document.dispatchEvent(new CustomEvent('lithobox:downloaded', { detail: { name } }));
  offerRating();
}

/** A part can disappear while a new preview replaces the list of STL files. */
export class MissingPartError extends Error {}

/** The build completed but has no geometry to download. */
export class NoPrintablePartsError extends Error {}

export interface ExportContext {
  isCurrent: () => boolean;
  result: Promise<BuildResult | null>;
  partName: PartName;
  baseName: string;
  title: string;
  bed: [number, number];
  profile: StoredProfile | null;
}

/** How a download attempt ended, for the page's alert. A failed build reports itself before this. */
export interface ExportOutcome {
  /** The file was handed to the browser. */
  done(): void;
  /** Packing the file or handing it over failed after the model was built. */
  failed(err: unknown): void;
}

/** Wire the three export buttons; returns the download for one part's STL (the info list's links). */
export function wireExports(
  snapshot: () => Promise<ExportContext | null>,
  buttons: { bambu: HTMLElement; plain: HTMLElement; stl: HTMLElement },
  outcome: ExportOutcome,
): (partId: string) => Promise<void> {
  const all = [buttons.bambu, buttons.plain, buttons.stl] as HTMLButtonElement[];
  const split = document.getElementById('exportSplit') as HTMLButtonElement | null;
  let busy = false;

  /** One export at a time: the full-quality build can take a while, so the button shows it. */
  async function run(task: (ctx: ExportContext, r: BuildResult) => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    for (const b of all) b.disabled = true;
    if (split) split.disabled = true;
    buttons.bambu.classList.add('busy');
    buttons.bambu.setAttribute('aria-busy', 'true');
    let ctx: ExportContext | null = null;
    try {
      ctx = await snapshot();
      if (!ctx) return;
      const result = await ctx.result;
      if (!result) return;
      if (!result.parts.some(isPrintablePart)) throw new NoPrintablePartsError();
      await task(ctx, result);
      if (ctx.isCurrent()) outcome.done();
    } catch (err) {
      if (!ctx || ctx.isCurrent()) outcome.failed(err);
    } finally {
      busy = false;
      for (const b of all) b.disabled = false;
      if (split) split.disabled = false;
      buttons.bambu.classList.remove('busy');
      buttons.bambu.removeAttribute('aria-busy');
    }
  }

  buttons.bambu.addEventListener('click', () =>
    run(async (ctx, r) => {
      const objects = printObjects(r, ctx.partName, true);
      const profile = ctx.profile;
      if (profile) fitFilaments(objects, profile);
      save(
        await toBambu3mf(objects, { title: ctx.title, bed: profile?.bed ?? ctx.bed, profile: profile ?? undefined }),
        `${ctx.baseName}.3mf`,
      );
    }),
  );
  buttons.plain.addEventListener('click', () =>
    run(async (ctx, r) => {
      save(await to3mf(printFiles(r, ctx.partName), ctx.title), `${ctx.baseName}-plain.3mf`);
    }),
  );
  buttons.stl.addEventListener('click', () =>
    run(async (ctx, r) => {
      const files = printFiles(r, ctx.partName).map((p) => ({
        name: `${ctx.baseName}-${p.id}.stl`,
        data: toStl(p.positions, p.indices),
      }));
      save(await zip(files), `${ctx.baseName}-stl.zip`);
    }),
  );
  return (partId) =>
    run(async (ctx, r) => {
      const p = printFiles(r, ctx.partName).find((x) => x.partIds.includes(partId));
      if (!p) throw new MissingPartError();
      save(new Blob([toStl(p.positions, p.indices) as BlobPart]), `${ctx.baseName}-${p.id}.stl`);
    });
}
