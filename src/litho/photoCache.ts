import type { Placement } from './image';
import type { Luminance } from './mesh';

// Two 4000 x 3000 originals (~92 MiB RGBA). One more decode can be in flight.
// A bitmap only lives through a synchronous draw unless an active side can reuse it.
export class PhotoBitmaps {
  private cache = new Map<Blob, ImageBitmap>();
  private active = new Set<Blob>();
  private pixels = 0;
  private queue = Promise.resolve();

  constructor(private limit = 24_000_000) {}

  retain(files: Iterable<Blob>): void {
    this.active = new Set(files);
    for (const file of this.cache.keys()) if (!this.active.has(file)) this.drop(file);
  }

  private drop(file: Blob): void {
    const b = this.cache.get(file)!;
    this.cache.delete(file);
    this.pixels -= b.width * b.height;
    b.close();
  }

  // Serialise imports, thumbnails and sampling. Never lend a bitmap across
  // an await, where removing a photo or decoding the next one could close it.
  read<T>(file: Blob, draw: (bitmap: ImageBitmap) => T): Promise<T>;
  read<T>(file: Blob, draw: (bitmap: ImageBitmap) => T, needed: () => boolean): Promise<T | undefined>;
  read<T>(file: Blob, draw: (bitmap: ImageBitmap) => T, needed: () => boolean = () => true): Promise<T | undefined> {
    const job = this.queue.then(async () => {
      if (!needed()) return;
      const cached = this.cache.get(file);
      if (cached) {
        this.cache.delete(file);
        this.cache.set(file, cached);
        return draw(cached);
      }
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const size = bitmap.width * bitmap.height;
      try {
        if (!needed()) return;
        if (this.active.has(file) && size <= this.limit) {
          while (this.pixels + size > this.limit) this.drop(this.cache.keys().next().value!);
          this.cache.set(file, bitmap);
          this.pixels += size;
        }
        return draw(bitmap);
      } finally {
        if (!this.cache.has(file)) bitmap.close();
      }
    });
    this.queue = job.then(() => {}, () => {});
    return job;
  }
}

export const photoBitmaps = new PhotoBitmaps();

interface Entry {
  id: string;
  placement: Placement;
  version: number;
  resolution: number;
  lum: Luminance;
  bytes: number;
}

// The default five-sided colour box uses ~25 MiB including coarse and normal.
// A larger grid still goes to its caller, even when it cannot be cached.
export class SampleCache {
  private entries = new Map<string, Entry>();
  private bytes = 0;

  constructor(private limit = 32 * 1024 * 1024) {}

  private drop(key: string): void {
    const entry = this.entries.get(key);
    if (entry) this.bytes -= entry.bytes;
    this.entries.delete(key);
  }

  retain(placements: Map<string, Placement>, resolutions: number[]): void {
    for (const [key, e] of this.entries) {
      if (placements.get(e.id) !== e.placement || e.placement.version !== e.version || !resolutions.includes(e.resolution))
        this.drop(key);
    }
  }

  get(id: string, placement: Placement, resolution: number, cols: number, rows: number, colour: boolean): Luminance | undefined {
    const key = id + '@' + resolution;
    const e = this.entries.get(key);
    if (!e) return;
    this.drop(key);
    if (e.placement !== placement || e.version !== placement.version || e.lum.cols !== cols || e.lum.rows !== rows || !!e.lum.rgb !== colour) return;
    this.entries.set(key, e);
    this.bytes += e.bytes;
    return e.lum;
  }

  put(id: string, placement: Placement, resolution: number, lum: Luminance): void {
    const key = id + '@' + resolution;
    this.drop(key);
    const bytes = lum.data.byteLength + (lum.rgb?.byteLength ?? 0);
    if (bytes > this.limit) return;
    while (this.bytes + bytes > this.limit) this.drop(this.entries.keys().next().value!);
    this.entries.set(key, { id, placement, version: placement.version, resolution, lum, bytes });
    this.bytes += bytes;
  }
}
