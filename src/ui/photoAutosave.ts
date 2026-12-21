import type { Placement } from '../litho/image';
import { keepPlacements, savePictures, type PictureSnapshot, type PictureState, type StoredPhoto } from './storage';

interface PhotoSource {
  library: readonly StoredPhoto[];
  placements: ReadonlyMap<string, Placement>;
  parked: ReadonlyMap<string, Placement>;
}

function snapshot({ library, placements, parked }: PhotoSource): PictureSnapshot {
  const record = (sides: ReadonlyMap<string, Placement>): PictureState['slots'] =>
    Object.fromEntries([...sides].map(([id, p]) => [id, { photo: p.photo.id, edit: { ...p.edit } }]));
  const photos = library.map(({ id, name, blob }) => ({ id, name, blob }));
  const state = { order: photos.map((p) => p.id), slots: record(placements), parked: record(parked) };
  return { photos, state };
}

/** Snapshot at flush time, but compute the delta only when the previous transaction has settled. */
export class PhotoAutosave {
  private timer?: ReturnType<typeof setTimeout>;
  private saving = Promise.resolve();
  private pending?: PictureSnapshot;
  private epoch = 0;
  private committed = new Map<string, Blob>();
  private generation = '';
  private warned = false;

  constructor(
    private source: PhotoSource,
    private warn: () => void,
  ) {}

  restored(photos: Iterable<StoredPhoto>, generation: string): void {
    this.committed = new Map(Array.from(photos, (p) => [p.id, p.blob]));
    this.generation = generation;
  }

  schedule(debounce = false): void {
    clearTimeout(this.timer);
    if (debounce) this.timer = setTimeout(() => this.enqueue(), 400);
    else this.enqueue();
  }

  private enqueue(): void {
    this.timer = undefined;
    const next = (this.pending = snapshot(this.source));
    const epoch = this.epoch;
    this.saving = this.saving.then(() => {
      if (epoch === this.epoch) return this.write(next, epoch);
    });
  }

  /** Submit the latest snapshot before the page disappears. IndexedDB orders it
   * after any active transaction. Supersede work still waiting in the JS queue.
   * WebKit drops that write, so also keep the placements if the originals are saved. */
  flush(): void {
    const latest = this.timer !== undefined ? snapshot(this.source) : this.pending;
    if (!latest) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
    const { photos, state } = latest;
    const originalsSaved =
      photos.length === this.committed.size && photos.every((p) => this.committed.get(p.id) === p.blob);
    if (originalsSaved && this.generation) keepPlacements(state, this.generation);
    this.saving = this.write(latest, ++this.epoch, true);
  }

  private async write(next: PictureSnapshot, epoch: number, leaving = false): Promise<void> {
    const current = new Map(next.photos.map((p) => [p.id, p.blob]));
    const delta = leaving
      ? undefined
      : {
          generation: this.generation,
          put: next.photos.filter((p) => this.committed.get(p.id) !== p.blob),
          remove: [...this.committed.keys()].filter((id) => !current.has(id)),
        };
    const generation = await savePictures(next, delta).catch(() => null);
    if (epoch !== this.epoch) return;
    if (this.pending === next) this.pending = undefined;
    if (generation !== null) {
      this.committed = current;
      this.generation = generation;
    } else if (!this.warned) this.warn();
    this.warned = generation === null;
  }
}
