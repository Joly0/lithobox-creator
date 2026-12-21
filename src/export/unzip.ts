// Minimal ZIP reader for picking single files out of a 3MF or a project file in the browser.
// Reads only the central directory and the requested entries, so a 250 MB
// lithophane project costs a few kilobytes of work.

/** One file in a zip, as its central directory describes it. */
export interface ZipEntryInfo {
  name: string;
  method: number;
  compSize: number;
  /** Decompressed size the archive declares; reading still stops at the caller's limit. */
  size: number;
  localOffset: number;
}

/** An archive whose directory has been read and checked once; entries are read from it on demand. */
export interface ZipReader {
  readonly entries: readonly ZipEntryInfo[];
  /** Every entry with this name, compared case-insensitively. More than one means the archive is ambiguous. */
  all(name: string): ZipEntryInfo[];
  /** The first entry with this name, compared case-insensitively. */
  find(name: string): ZipEntryInfo | undefined;
  /** Read one entry; `maxBytes` and `overflow` as for `readZipBytes`. Throws when the entry's data is damaged. */
  read(entry: ZipEntryInfo, maxBytes?: number, overflow?: 'cut' | 'null'): Promise<Uint8Array | null>;
}

async function bytes(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

/** An archive refused for its size before anything was read from it. */
export class ZipLimitError extends Error {}

/** How strictly `openZip` checks an archive. Without options it reads like before, for slicer files. */
export interface ZipOptions {
  /** Refuse a directory that is damaged or does not match its end record, and entries whose header is wrong. */
  strict?: boolean;
  /** Largest central directory to read, checked before reading it. */
  maxDirectoryBytes?: number;
}

async function directory(file: Blob, opts: ZipOptions): Promise<ZipEntryInfo[]> {
  const tailLen = Math.min(file.size, 66000);
  const tail = await bytes(file, file.size - tailLen, file.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--)
    if (tail.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('not a zip file');
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOffset = tail.getUint32(eocd + 16, true);
  if (cdSize > (opts.maxDirectoryBytes ?? Infinity)) throw new ZipLimitError('zip directory too large');
  // the directory sits before its end record; anything else is a damaged or ZIP64 archive
  if (opts.strict && (cdOffset + cdSize !== file.size - tailLen + eocd || tail.getUint16(eocd + 8, true) !== count))
    throw new Error('damaged zip directory');
  const cd = await bytes(file, cdOffset, cdOffset + cdSize);
  const dec = new TextDecoder();
  const out: ZipEntryInfo[] = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    const next = p + 46 + nameLen + extraLen + commentLen;
    if (opts.strict && next > cd.byteLength) break;
    out.push({
      method: cd.getUint16(p + 10, true),
      compSize: cd.getUint32(p + 20, true),
      size: cd.getUint32(p + 24, true),
      localOffset: cd.getUint32(p + 42, true),
      name: dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen)),
    });
    p = next;
  }
  if (opts.strict && (out.length !== count || p !== cd.byteLength)) throw new Error('damaged zip directory');
  return out;
}

async function readEntry(
  file: Blob,
  e: ZipEntryInfo,
  maxBytes: number,
  overflow: 'cut' | 'null',
  strict: boolean,
): Promise<Uint8Array | null> {
  const lh = await bytes(file, e.localOffset, e.localOffset + 30);
  if (strict && (lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50)) throw new Error('damaged zip entry');
  const start = e.localOffset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  if (strict && start + e.compSize > file.size) throw new Error('damaged zip entry');
  const raw = file.slice(start, start + e.compSize);
  let stream = raw.stream();
  if (e.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  else if (e.method !== 0) throw new Error(`unsupported compression ${e.method}`);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  // one byte past the limit is enough to know the entry is too big
  const stopAt = overflow === 'null' ? maxBytes + 1 : maxBytes;
  while (total < stopAt) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  void reader.cancel().catch(() => {});
  if (overflow === 'null' && total > maxBytes) return null;
  const all = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.length;
  }
  return all.subarray(0, Math.min(total, maxBytes));
}

/** Read the archive's directory once, for reading several entries from it. */
export async function openZip(file: Blob, opts: ZipOptions = {}): Promise<ZipReader> {
  const entries = await directory(file, opts);
  const byName = new Map<string, ZipEntryInfo[]>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    const same = byName.get(key);
    if (same) same.push(e);
    else byName.set(key, [e]);
  }
  return {
    entries,
    all: (name) => byName.get(name.toLowerCase()) ?? [],
    find: (name) => byName.get(name.toLowerCase())?.[0],
    read: (entry, maxBytes = Infinity, overflow = 'cut') => readEntry(file, entry, maxBytes, overflow, !!opts.strict),
  };
}

/**
 * Read one entry as bytes. With `maxBytes`, stop after that many decompressed
 * bytes (enough to read the metadata at the top of a huge model file). With
 * `overflow` 'null', an entry larger than that is refused instead of cut, so a
 * file built to decompress to gigabytes cannot fill the memory.
 */
export async function readZipBytes(
  file: Blob,
  name: string,
  maxBytes = Infinity,
  overflow: 'cut' | 'null' = 'cut',
): Promise<Uint8Array | null> {
  const zip = await openZip(file);
  const e = zip.find(name);
  return e ? zip.read(e, maxBytes, overflow) : null;
}

/** Read one entry as text; `maxBytes` and `overflow` as for `readZipBytes`. */
export async function readZipText(
  file: Blob,
  name: string,
  maxBytes = Infinity,
  overflow: 'cut' | 'null' = 'cut',
): Promise<string | null> {
  const b = await readZipBytes(file, name, maxBytes, overflow);
  return b && new TextDecoder().decode(b);
}
