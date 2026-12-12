// Project files are checked as a whole before any photo is decoded: one directory read,
// unique photo ids, and limits on photo count and bytes. All data here is synthetic.
import { describe, expect, it } from 'vitest';
import { PROJECT_LIMITS, ProjectError, readProject, writeProject, type ProjectLimits } from '../src/export/project';
import { openZip, readZipText } from '../src/export/unzip';
import { zip, type ZipEntry } from '../src/export/zip';

const enc = new TextEncoder();
const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) & 255);

/** Counts reads: `tail` is the end-of-archive read that starts every directory parse. */
class Counting extends Blob {
  tail = 0;
  slices = 0;
  slice(start?: number, end?: number, type?: string): Blob {
    this.slices++;
    if (start === this.size - Math.min(this.size, 66000) && end === this.size) this.tail++;
    return super.slice(start, end, type);
  }
}
const counted = async (b: Blob) => new Counting([await b.arrayBuffer()]);

type Listed = { id?: unknown; name?: string; type?: string; file?: string };
const manifest = (photos: Listed[], slots: Record<string, unknown> = {}) =>
  ({ format: 'lithobox', version: 1, shape: 'box', params: {}, photos, slots });
const project = (photos: Listed[], files: ZipEntry[], slots: Record<string, unknown> = {}) =>
  zip([{ name: 'project.json', data: enc.encode(JSON.stringify(manifest(photos, slots))) }, ...files]);
const listed = (n: number, file = (i: number) => `photos/${i + 1}.jpg`) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `${i}.jpg`, type: 'image/jpeg', file: file(i) }));
const files = (n: number, size: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `photos/${i + 1}.jpg`, data: bytes(size, i), store: true }));

const failure = (file: Blob, limits?: ProjectLimits) => readProject(file, limits).then(() => null, (e: unknown) => e);
const failsWith = async (file: Blob, key: string, limits?: ProjectLimits) => {
  const err = await failure(file, limits);
  expect(err).toBeInstanceOf(ProjectError);
  expect((err as Error).message).toBe(key);
};

/** Change bytes of a finished zip, to make files the writer never would. */
async function patched(file: Blob, edit: (v: DataView) => void): Promise<Blob> {
  const buf = new Uint8Array(await file.arrayBuffer());
  edit(new DataView(buf.buffer));
  return new Blob([buf]);
}
/** Offsets of every central directory record. */
function centralRecords(v: DataView): number[] {
  const out: number[] = [];
  for (let i = 0; i + 4 <= v.byteLength; i++) if (v.getUint32(i, true) === 0x02014b50) out.push(i);
  return out;
}
const endRecord = (v: DataView) => v.byteLength - 22;

const small: ProjectLimits = { ...PROJECT_LIMITS, photoBytes: 1000, totalBytes: 2500 };

describe('project import limits', () => {
  it('limits cover every current design: 9 photos at the largest size fit the total', () => {
    expect(PROJECT_LIMITS.photos).toBeGreaterThanOrEqual(9);
    expect(9 * PROJECT_LIMITS.photoBytes).toBeLessThanOrEqual(PROJECT_LIMITS.totalBytes);
  });

  it('reads the archive directory once, however many photos there are', async () => {
    for (const n of [1, 9, 17]) {
      const f = await counted(await project(listed(n), files(n, 200)));
      const { project: p, missing } = await readProject(f);
      expect([p.photos.length, missing]).toEqual([n, 0]);
      expect(f.tail).toBe(1);
      // the directory, the manifest, then a header and the data for each photo
      expect(f.slices).toBe(4 + 2 * n);
    }
  });

  it('refuses a photo id listed twice, also when one of them has no file', async () => {
    await failsWith(await project([...listed(2), { id: 'p0', name: 'again', type: 'image/jpeg', file: 'photos/2.jpg' }], files(2, 10)), 'project.errInvalid');
    await failsWith(await project([...listed(1), { id: 'p0', name: 'no file' }], files(1, 10)), 'project.errInvalid');
    // ids that are not strings were never usable: those photos are left out, nothing refused
    const { project: p, missing } = await readProject(await project([{ id: 7, file: 'photos/1.jpg' }, { id: 7, file: 'photos/1.jpg' }, ...listed(1)], files(1, 10)));
    expect([p.photos.map((x) => x.id), missing]).toEqual([['p0'], 2]);
  });

  it('refuses an archive with two entries of the same name', async () => {
    await failsWith(await project(listed(1), [...files(1, 10), { name: 'PHOTOS/1.JPG', data: bytes(10, 9) }]), 'project.errInvalid');
    await failsWith(await zip([{ name: 'project.json', data: enc.encode(JSON.stringify(manifest([]))) }, { name: 'Project.json', data: enc.encode('{}') }]), 'project.errInvalid');
  });

  it('opens up to the photo limit and refuses one more, before reading any photo', async () => {
    const at = await readProject(await project(listed(PROJECT_LIMITS.photos, () => 'photos/1.jpg'), files(1, 10)));
    expect(at.project.photos).toHaveLength(PROJECT_LIMITS.photos);
    const f = await counted(await project(listed(PROJECT_LIMITS.photos + 1, () => 'photos/1.jpg'), files(1, 10)));
    await failsWith(f, 'project.errTooLarge');
    expect(f.slices).toBe(4); // tail, directory, manifest header and data
  });

  it('refuses a single photo past the size limit; one at the limit opens', async () => {
    const ok = await readProject(await project(listed(1), files(1, 1000)), small);
    expect(ok.project.photos[0].blob.size).toBe(1000);
    await failsWith(await project(listed(1), files(1, 1001)), 'project.errTooLarge', small);
  });

  it('refuses a photo that decompresses past its declared size and the limit', async () => {
    // compressible, so the entry is deflated and only decompression shows its real size
    const file = await project(listed(1), [{ name: 'photos/1.jpg', data: new Uint8Array(5000) }]);
    const lying = await patched(file, (v) => {
      for (const r of centralRecords(v)) if (v.getUint32(r + 24, true) === 5000) v.setUint32(r + 24, 10, true);
    });
    await failsWith(lying, 'project.errTooLarge', small);
  });

  it('refuses photos whose declared total is past the limit, before reading any of them', async () => {
    const f = await counted(await project(listed(3), files(3, 900)));
    await failsWith(f, 'project.errTooLarge', small);
    expect(f.slices).toBe(4);
    const at = await readProject(await project(listed(3), [...files(2, 1000), { name: 'photos/3.jpg', data: bytes(500, 3) }]), small);
    expect(at.project.photos).toHaveLength(3);
  });

  it('refuses a small file that would expand one entry many times', async () => {
    // one 20 MiB entry of zeros (about 20 KB packed) listed 40 times: 800 MiB before the limit
    const bomb = await counted(await project(listed(40, () => 'photos/1.jpg'), [{ name: 'photos/1.jpg', data: new Uint8Array(20 << 20) }]));
    expect(bomb.size).toBeLessThan(100_000);
    await failsWith(bomb, 'project.errTooLarge');
    expect(bomb.slices).toBe(4);
  });

  it('stops reading at the total even when the declared sizes are small', async () => {
    const lying = await patched(await project(listed(3), Array.from({ length: 3 }, (_, i) => ({ name: `photos/${i + 1}.jpg`, data: new Uint8Array(900) }))), (v) => {
      for (const r of centralRecords(v)) if (v.getUint32(r + 24, true) === 900) v.setUint32(r + 24, 1, true);
    });
    await failsWith(lying, 'project.errTooLarge', small);
  });

  it('refuses a manifest past its limit as too large', async () => {
    const big = await project([{ id: 'x', name: 'n'.repeat(PROJECT_LIMITS.manifestBytes), file: 'photos/1.jpg' }], files(1, 10));
    await failsWith(big, 'project.errTooLarge');
  });

  it('refuses a directory past its limit before reading it', async () => {
    const f = await counted(await project(listed(3), files(3, 10)));
    await failsWith(f, 'project.errTooLarge', { ...PROJECT_LIMITS, directoryBytes: 100 });
    expect(f.slices).toBe(1);
    // an end record claiming a 4 GiB directory is refused without allocating it
    const huge = await counted(await patched(await project(listed(1), files(1, 10)), (v) => v.setUint32(endRecord(v) + 12, 0xffffffff, true)));
    await failsWith(huge, 'project.errTooLarge');
    expect(huge.slices).toBe(1);
  });

  it('rejects a directory that undercounts its records instead of dropping a photo', async () => {
    const file = await project(listed(2), files(2, 10));
    const short = await patched(file, v => {
      v.setUint16(endRecord(v) + 8, 2, true);
      v.setUint16(endRecord(v) + 10, 2, true);
    });
    await failsWith(short, 'project.errInvalid');
  });

  it('rejects a final comment that runs past the directory', async () => {
    const file = await project(listed(2), files(2, 10));
    const extra = await patched(file, v => v.setUint16(centralRecords(v)[2] + 32, 77, true));
    await failsWith(extra, 'project.errInvalid');
  });

  it('refuses a damaged directory', async () => {
    const file = await project(listed(1), files(1, 10));
    const count = await patched(file, (v) => {
      v.setUint16(endRecord(v) + 8, 3, true);
      v.setUint16(endRecord(v) + 10, 3, true);
    });
    await failsWith(count, 'project.errInvalid');
    const outside = await patched(file, (v) => v.setUint32(endRecord(v) + 16, v.byteLength, true));
    await failsWith(outside, 'project.errInvalid');
  });

  it('opens with a warning when a photo is missing or its data is damaged', async () => {
    const file = await project([...listed(3), { id: 'gone', file: 'photos/9.jpg' }], files(3, 50), { front: { photo: 'p0' }, back: { photo: 'p1' }, left: { photo: 'gone' } });
    const damaged = await patched(file, (v) => {
      const r = centralRecords(v).find((o) => new TextDecoder().decode(new Uint8Array(v.buffer, o + 46, v.getUint16(o + 28, true))) === 'photos/2.jpg')!;
      v.setUint32(v.getUint32(r + 42, true), 0, true); // its local header no longer starts right
    });
    const { project: p, missing } = await readProject(damaged);
    expect(missing).toBe(2);
    expect(p.photos.map((x) => x.id)).toEqual(['p0', 'p2']);
    expect(Object.keys(p.slots)).toEqual(['front']);
  });

  it('opens a large valid project with nine photos', async () => {
    const photos = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `${i}.jpg`, blob: new Blob([bytes(4 << 20, i)], { type: 'image/jpeg' }) }));
    const slots = Object.fromEntries(photos.map((p, i) => [i < 8 ? `side${i + 1}` : 'top', { photo: p.id, edit: {} }]));
    const f = await counted(await writeProject({ shape: 'polygon', params: { sides: '8', topPanel: true }, photos, slots }));
    const { project: p, missing } = await readProject(f);
    expect(missing).toBe(0);
    expect(p.photos.map((x) => x.blob.size)).toEqual(Array(9).fill(4 << 20));
    expect(Object.keys(p.slots)).toHaveLength(9);
    expect(f.tail).toBe(1);
  });
});

describe('slicer files keep the lenient reader', () => {
  it('still reads entries when the end record miscounts them', async () => {
    const file = await zip([{ name: '3D/3dmodel.model', data: enc.encode('<model/>') }]);
    const miscounted = await patched(file, (v) => {
      v.setUint16(endRecord(v) + 8, 2, true);
      v.setUint16(endRecord(v) + 10, 2, true);
    });
    expect(await readZipText(miscounted, '3D/3dmodel.model')).toBe('<model/>');
    await expect(openZip(miscounted, { strict: true })).rejects.toThrow();
  });

  it('groups entries of the same name in archive order', async () => {
    const z = await openZip(await zip([{ name: 'a', data: bytes(1, 1) }, { name: 'A', data: bytes(2, 2) }, { name: 'b', data: bytes(3, 3) }]));
    expect(z.all('a').map((e) => e.size)).toEqual([1, 2]);
    expect(z.find('B')!.size).toBe(3);
  });
});
