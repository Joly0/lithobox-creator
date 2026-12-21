// The .lithobox project file: one zip with all settings, the photos placed on a side (the
// original files, unchanged) and each side's crop and tone. Nothing is uploaded: the browser
// saves and opens the file, and it travels however the person sends it.
//
// Layout: `project.json` (the manifest below) plus `photos/1.jpg`, `photos/2.png`, ...
import type { ParamValues } from '../core/types';
import type { PictureEdit } from '../litho/image';
import { openZip, ZipLimitError, type ZipEntryInfo, type ZipReader } from './unzip';
import { zip, type ZipEntry } from './zip';

/** Raise when the manifest changes, and add a step to `migrate` that lifts older files. */
export const PROJECT_VERSION = 1;
export const PROJECT_EXT = '.lithobox';
const MANIFEST = 'project.json';

export interface ProjectPhoto {
  id: string;
  name: string;
  blob: Blob;
}

export interface ProjectSlot {
  photo: string;
  edit: Partial<PictureEdit>;
}

export interface Project {
  shape: string;
  params: Partial<ParamValues>;
  photos: ProjectPhoto[];
  /** Slot id to the photo placed there, with that side's crop and tone. */
  slots: Record<string, ProjectSlot>;
}

interface Manifest {
  format: 'lithobox';
  version: number;
  created: string;
  shape: string;
  params: Partial<ParamValues>;
  photos: { id: string; name: string; type: string; file: string }[];
  slots: Record<string, ProjectSlot>;
}

/** Why a file could not be opened; the message is an i18n key. */
export class ProjectError extends Error {}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/bmp': 'bmp',
};
// compressing these again only costs time
const PACKED = /^image\/(jpeg|png|webp|gif|avif|heic|heif)$/;

export async function writeProject(p: Project): Promise<Blob> {
  const photos = p.photos.map((ph, i) => ({
    id: ph.id,
    name: ph.name,
    type: ph.blob.type,
    file: `photos/${i + 1}.${EXT[ph.blob.type] ?? 'bin'}`,
  }));
  const manifest: Manifest = {
    format: 'lithobox',
    version: PROJECT_VERSION,
    created: new Date().toISOString(),
    shape: p.shape,
    params: p.params,
    photos,
    slots: p.slots,
  };
  const entries: ZipEntry[] = [{ name: MANIFEST, data: new TextEncoder().encode(JSON.stringify(manifest, null, 1)) }];
  for (const [i, ph] of p.photos.entries())
    entries.push({
      name: photos[i].file,
      data: new Uint8Array(await ph.blob.arrayBuffer()),
      store: PACKED.test(ph.blob.type),
    });
  // A zip inside, but labelled generic: some browsers append ".zip" to a name whose type is application/zip.
  return new Blob([await zip(entries)], { type: 'application/octet-stream' });
}

/** Lift an older manifest to the current layout, one version at a time. */
function migrate(m: Record<string, unknown>): Manifest {
  const v = m.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new ProjectError('project.errInvalid');
  if (v > PROJECT_VERSION) throw new ProjectError('project.errNewer');
  // e.g. for version 2: if (m.version === 1) { ...rename or convert fields...; m.version = 2; }
  return m as unknown as Manifest;
}

/**
 * What a project file may hold, checked before any photo is decoded. A current design places at
 * most 9 photos (a polygon's 8 sides and its top). Files saved by older versions can carry a few
 * more: a placement left over from another shape could slip in, and all shapes together have
 * 17 sides. 64 photos leaves room for those. The total fits 9 photos at the largest size allowed
 * for one, or 17 averaging 30 MiB. A file past any limit is refused as a whole and the current
 * design stays.
 */
export interface ProjectLimits {
  /** Largest zip directory; the app writes about 70 bytes per photo. */
  directoryBytes: number;
  /** Largest project.json, decompressed. */
  manifestBytes: number;
  /** Most photos the manifest may list. */
  photos: number;
  /** Largest single photo, decompressed. */
  photoBytes: number;
  /** Most bytes all photos together may decompress to. */
  totalBytes: number;
}

export const PROJECT_LIMITS: Readonly<ProjectLimits> = {
  directoryBytes: 1 << 20,
  manifestBytes: 1 << 20,
  photos: 64,
  photoBytes: 50 << 20,
  totalBytes: 512 << 20,
};

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown, fallback = '') => (typeof x === 'string' ? x : fallback);
const tooLarge = () => new ProjectError('project.errTooLarge');

/** The one entry with this name; two with the same name make the file ambiguous, so it is refused. */
function single(zip: ZipReader, name: string): ZipEntryInfo | undefined {
  const found = zip.all(name);
  if (found.length > 1) throw new ProjectError('project.errInvalid');
  return found[0];
}

/**
 * Read a project file. `missing` counts photos listed in it that are not there or cannot be
 * read. Throws a ProjectError, before reading any photo where the directory already shows it,
 * when the file is damaged, lists a photo id twice, or holds more photos or bytes than `limits`
 * allow; the caller then keeps the current design.
 */
export async function readProject(
  file: Blob,
  limits: Readonly<ProjectLimits> = PROJECT_LIMITS,
): Promise<{ project: Project; missing: number }> {
  let zip: ZipReader;
  let raw: unknown;
  try {
    zip = await openZip(file, { strict: true, maxDirectoryBytes: limits.directoryBytes });
  } catch (e) {
    throw e instanceof ZipLimitError ? tooLarge() : new ProjectError('project.errInvalid');
  }
  const manifest = single(zip, MANIFEST);
  if (manifest && manifest.size > limits.manifestBytes) throw tooLarge();
  let text: Uint8Array | null;
  try {
    text = manifest ? await zip.read(manifest, limits.manifestBytes, 'null') : null;
  } catch {
    throw new ProjectError('project.errInvalid');
  }
  // null from a read means more than the limit; a missing manifest fails to parse below
  if (manifest && !text) throw tooLarge();
  try {
    raw = JSON.parse(text ? new TextDecoder().decode(text) : '');
  } catch {
    throw new ProjectError('project.errInvalid');
  }
  if (!isObject(raw) || raw.format !== 'lithobox') throw new ProjectError('project.errInvalid');
  const m = migrate(raw);

  // Check the whole list against the directory first: nothing is read for a file that is refused.
  const listed: unknown[] = Array.isArray(m.photos) ? m.photos : [];
  if (listed.length > limits.photos) throw tooLarge();
  const ids = new Set<string>();
  const wanted: ({ id: string; name: string; type: string; entry: ZipEntryInfo } | null)[] = [];
  let declared = 0;
  for (const ph of listed) {
    const id = isObject(ph) ? ph.id : undefined;
    if (typeof id === 'string') {
      if (ids.has(id)) throw new ProjectError('project.errInvalid');
      ids.add(id);
    }
    const entry =
      isObject(ph) && typeof id === 'string' && typeof ph.file === 'string' ? single(zip, ph.file) : undefined;
    if (!entry) {
      wanted.push(null); // not in the file: opens without it, with a warning
      continue;
    }
    if (entry.size > limits.photoBytes) throw tooLarge();
    declared += entry.size;
    wanted.push({
      id: id as string,
      name: str((ph as Record<string, unknown>).name, 'photo'),
      type: str((ph as Record<string, unknown>).type),
      entry,
    });
  }
  if (declared > limits.totalBytes) throw tooLarge();

  const photos: ProjectPhoto[] = [];
  let missing = 0;
  let total = 0;
  for (const w of wanted) {
    if (!w) {
      missing++;
      continue;
    }
    // the declared sizes can be wrong, so reading also stops at the limits
    let bytes: Uint8Array | null;
    try {
      bytes = await zip.read(w.entry, Math.min(limits.photoBytes, limits.totalBytes - total), 'null');
    } catch {
      missing++; // damaged or unsupported data: left out like a missing photo
      continue;
    }
    if (!bytes) throw tooLarge();
    total += bytes.length;
    photos.push({ id: w.id, name: w.name, blob: new Blob([bytes as BlobPart], { type: w.type }) });
  }
  const placed = new Set(photos.map((p) => p.id));
  const slots: Record<string, ProjectSlot> = {};
  for (const [id, s] of Object.entries(isObject(m.slots) ? m.slots : {}))
    if (isObject(s) && placed.has(s.photo as string))
      slots[id] = { photo: s.photo as string, edit: isObject(s.edit) ? s.edit : {} };

  return { project: { shape: str(m.shape), params: isObject(m.params) ? m.params : {}, photos, slots }, missing };
}
