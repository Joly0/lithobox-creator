// "Pictures" step: a library of photos (add any number at once) and one placement per
// panel slot. A slot takes any photo from the library: click to choose, drag a photo onto
// a slot, or drag one slot onto another to swap them. Each slot keeps its own crop and
// tone. Photos stay in this browser tab; nothing is uploaded.
import { has, t } from '../i18n';
import { round } from '../core/shape';
import { DEFAULT_EDIT, loadPhoto, samplePhoto, type Photo, type PictureEdit, type Placement } from '../litho/image';
import { designPhoto, designsFor } from '../litho/designs';
import { christmasSeason } from './season';
import { loadPictures, savePictures, type PictureState, type StoredPhoto } from './storage';
import { button, cleanEdit, pictureEditor, THUMB } from './editor';
import { photoBitmaps } from '../litho/photoCache';
import { maskKey, paintPlacement, type SlotInfo } from './paint';
import { TOUCH_TARGETS_QUERY } from './breakpoints';

export type { SlotInfo } from './paint';

const DRAG_TYPE = 'text/x-lithobox';

export class PicturesPanel {
  readonly library: Photo[] = [];
  readonly placements = new Map<string, Placement>();
  private slots: SlotInfo[] = [];
  /**
   * Placements of sides the current shape doesn't have (after a switch to another shape), by
   * their old side: they come back when that side does, or fill the new shape's empty sides.
   */
  private parked = new Map<string, Placement>();
  private editing: string | null = null;
  private choosing: string | null = null;
  /** The side whose "Move to..." menu is open, set while the photo list of target sides shows. */
  private moving: string | null = null;
  /** File decode in progress: `Adding 3 of 10`, and the add buttons stay disabled until it ends. */
  private adding: { done: number; total: number } | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer = 0;
  private box = document.createElement('details');

  constructor(host: HTMLElement, private onChange: () => void) {
    this.box.className = 'group pictures';
    this.box.open = true;
    host.append(this.box);
    window.addEventListener('pagehide', () => this.flushSave());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flushSave();
    });
  }

  private saveTimer = 0;
  private committed = new Map<string, Blob>();
  private saving = Promise.resolve();
  private warned = false;
  private slotsReady = false;
  private restoring?: Promise<void>;

  private changed(debounce = false): void {
    this.saveLater();
    if (!debounce) this.flushSave();
    this.onChange();
  }

  private saveLater(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSave(), 400);
  }

  private flushSave(): void {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    const record = (m: Map<string, Placement>): PictureState['slots'] =>
      Object.fromEntries([...m].map(([id, p]) => [id, { photo: p.photo.id, edit: { ...p.edit } }]));
    const photos = this.library.map(({ id, name, blob }) => ({ id, name, blob }));
    const state = { order: photos.map((p) => p.id), slots: record(this.placements), parked: record(this.parked) };
    // Compare against the last committed library, even when a previous save failed.
    // Moving or cropping a photo only writes metadata.
    this.saving = this.saving.then(async () => {
      const current = new Map(photos.map((p) => [p.id, p.blob]));
      const put = photos.filter((p) => this.committed.get(p.id) !== p.blob);
      const remove = [...this.committed.keys()].filter((id) => !current.has(id));
      const ok = await savePictures(put, remove, state);
      if (ok) this.committed = current;
      if (!ok && !this.warned) alert(t('pictures.saveFailed'));
      this.warned = !ok;
    });
  }

  /** Decode once. A slow restore must finish before new library changes can be saved. */
  restore(): Promise<void> {
    return this.restoring ??= this.restoreLibrary();
  }

  private async restoreLibrary(): Promise<void> {
    const saved = await loadPictures();
    if (!saved?.photos.length) return;
    const { photos: stored, state } = saved;
    const photos = new Map<string, Photo>();
    for (const sp of stored) {
      try {
        photos.set(sp.id, await loadPhoto(sp.blob, sp.name, sp.id));
      } catch {
        /* a photo the browser can no longer decode: skip it */
      }
    }
    this.committed = new Map([...photos].map(([id, p]) => [id, p.blob]));
    const order = state?.order ?? [...photos.keys()];
    this.library.push(...order.map((id) => photos.get(id)).filter((p): p is Photo => !!p));
    for (const [slot, s] of Object.entries(state?.slots ?? {})) {
      const photo = photos.get(s.photo);
      if (photo) this.placements.set(slot, { photo, edit: { ...DEFAULT_EDIT, ...s.edit }, version: 1 });
    }
    for (const [slot, s] of Object.entries(state?.parked ?? {})) {
      const photo = photos.get(s.photo);
      if (photo && !this.placements.has(slot)) this.parked.set(slot, { photo, edit: { ...DEFAULT_EDIT, ...s.edit }, version: 1 });
    }
    if (this.slotsReady && this.reconcileSlots()) this.saveLater();
    this.render();
    this.onChange();
  }

  /** The photos placed on a side (in library order) and every side's placement, for a project file. */
  snapshot(): { photos: Photo[]; slots: Record<string, { photo: string; edit: PictureEdit }> } {
    const slots: Record<string, { photo: string; edit: PictureEdit }> = {};
    const used = new Set<Photo>();
    for (const { id } of this.slots) {
      const p = this.placements.get(id);
      if (!p) continue;
      slots[id] = { photo: p.photo.id, edit: { ...p.edit } };
      used.add(p.photo);
    }
    return { photos: this.library.filter((p) => used.has(p)), slots };
  }

  /** Replace the library and every placement with a project's. Returns how many photos could not be decoded. */
  async replace(stored: StoredPhoto[], slots: Record<string, { photo: string; edit: Partial<PictureEdit> }>): Promise<number> {
    this.dismissToast(); // an Undo from the project open before would corrupt the new one
    const photos = new Map<string, Photo>();
    let failed = 0;
    for (const sp of stored) {
      try {
        photos.set(sp.id, await loadPhoto(sp.blob, sp.name, sp.id));
      } catch {
        failed++;
      }
    }
    const versions = new Map([...this.placements].map(([id, p]) => [id, p.version]));
    this.slotsReady = false; // reconcile against the incoming project on its next build
    this.library.length = 0;
    this.placements.clear();
    this.parked.clear();
    this.editing = this.choosing = this.moving = null;
    this.library.push(...photos.values());
    for (const [slot, s] of Object.entries(slots)) {
      const photo = photos.get(s.photo);
      // a new version, so cached samples of the side's old photo are not reused
      if (photo) this.placements.set(slot, { photo, edit: cleanEdit(s.edit), version: (versions.get(slot) ?? 0) + 1 });
    }
    this.render();
    this.changed();
    return failed;
  }

  /** Called after every build: the slots (and their sizes) can change with the settings. */
  setSlots(slots: SlotInfo[]): void {
    const key = (s: SlotInfo[]) => s.map((x) => `${x.id}:${x.width.toFixed(1)}x${x.height.toFixed(1)}:${maskKey(x)}`).join('|');
    if (this.slotsReady && key(slots) === key(this.slots)) return;
    this.slotsReady = true;
    this.slots = slots;
    if (this.reconcileSlots()) this.saveLater();
    this.render();
    if (this.placements.size) this.onChange();
  }

  /** Both the worker and photo decoding can finish first. */
  private reconcileSlots(): boolean {
    const slots = this.slots;
    const has = (id: string) => slots.some((s) => s.id === id);
    let moved = false;
    for (const [id, p] of [...this.placements]) {
      if (has(id)) continue;
      moved = true;
      this.parked.delete(id);
      this.parked.set(id, p);
      this.placements.delete(id);
    }
    // empty sides take back their own photo, else the next photo a missing side left behind
    for (const s of slots) {
      if (this.placements.has(s.id)) continue;
      const from = this.parked.has(s.id) ? s.id : [...this.parked.keys()].find((id) => !has(id));
      if (from === undefined) continue;
      const p = this.parked.get(from)!;
      this.parked.delete(from);
      this.placements.set(s.id, { ...p, version: p.version + 1 });
      moved = true;
    }
    return moved;
  }

  render(): void {
    photoBitmaps.retain([...this.placements.values()].map(p => p.photo.blob));
    this.box.replaceChildren();
    const sum = document.createElement('summary');
    sum.textContent = t('pictures.title');
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = t('pictures.hint');
    const rows = document.createElement('div');
    rows.className = 'pic-list';
    rows.append(...this.slots.map((s) => this.row(s)));
    this.box.append(sum, hint, this.libraryBlock(), rows);
  }

  // ---------------------------------------------------------------- library

  private libraryBlock(): HTMLElement {
    const lib = document.createElement('div');
    lib.className = 'pic-library';
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.multiple = true;
    file.hidden = true;
    file.addEventListener('change', () => {
      if (file.files?.length) void this.addFiles([...file.files]);
      file.value = '';
    });
    lib.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        lib.classList.add('drop');
      }
    });
    lib.addEventListener('dragleave', () => lib.classList.remove('drop'));
    lib.addEventListener('drop', (e) => {
      const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      lib.classList.remove('drop');
      void this.addFiles(files);
    });
    // "Drop photos here" leads with an action a touch device does not have
    const touch = matchMedia(TOUCH_TARGETS_QUERY).matches;
    // "Adding 3 of 10": the files decode one after another, and nothing can be added meanwhile
    const progress = (): HTMLElement => {
      const p = document.createElement('p');
      p.className = 'pic-adding';
      p.setAttribute('role', 'status');
      if (!this.adding) {
        p.hidden = true;
        return p;
      }
      p.textContent = t('pictures.adding', { n: Math.min(this.adding.done + 1, this.adding.total), total: this.adding.total });
      return p;
    };

    if (!this.library.length) {
      const empty = document.createElement('button');
      empty.type = 'button';
      empty.className = 'pic-empty';
      empty.textContent = t(touch ? 'pictures.choosePhotos' : 'pictures.dropHere');
      empty.disabled = this.adding !== null;
      empty.addEventListener('click', () => file.click());
      const fills = document.createElement('p');
      fills.className = 'hint pic-fills';
      fills.textContent = t('pictures.autoFill');
      const demo = document.createElement('button');
      demo.type = 'button';
      demo.className = 'link pic-demo';
      demo.textContent = t('pictures.samples');
      demo.addEventListener('click', () => void this.useSamples());
      lib.append(empty, fills, progress(), demo, ...this.designsBlock(), file);
      return lib;
    }

    const head = document.createElement('div');
    head.className = 'pic-lib-head';
    const title = document.createElement('strong');
    title.textContent = t('pictures.library', { n: this.library.length });
    const add = button(t('pictures.add'), () => file.click(), 'primary');
    add.disabled = this.adding !== null;
    head.append(title, add);
    const clearAll = document.createElement('button');
    clearAll.type = 'button';
    clearAll.className = 'link pic-clear-all';
    clearAll.textContent = t('pictures.removeAll');
    clearAll.addEventListener('click', () => {
      if (!confirm(t('pictures.removeAllConfirm'))) return;
      this.dismissToast(); // the last undo would restore a photo this wipe throws away
      this.library.length = 0;
      this.placements.clear();
      this.parked.clear();
      this.editing = this.choosing = this.moving = null;
      this.render();
      this.changed();
    });
    const grid = document.createElement('div');
    grid.className = 'pic-grid';
    for (const photo of this.library) {
      const cell = document.createElement('div');
      cell.className = 'pic-cell';
      cell.draggable = true;
      cell.title = photo.name;
      cell.addEventListener('dragstart', (e) => e.dataTransfer?.setData(DRAG_TYPE, `photo:${photo.id}`));
      const c = document.createElement('canvas');
      c.width = c.height = photo.thumbnail.width;
      c.getContext('2d')!.putImageData(photo.thumbnail, 0, 0);
      const used = [...this.placements.entries()].filter(([, p]) => p.photo === photo).map(([id]) => this.label(id));
      if (used.length) {
        const tag = document.createElement('span');
        tag.className = 'pic-used';
        tag.textContent = used.join(', ');
        cell.append(tag);
      }
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'pic-del';
      del.textContent = '✕';
      del.title = t('pictures.removePhoto');
      del.addEventListener('click', () => this.removePhoto(photo));
      cell.prepend(c);
      cell.append(del);
      grid.append(cell);
    }
    const tip = document.createElement('p');
    tip.className = 'hint';
    tip.textContent = t(touch ? 'pictures.libraryHintTouch' : 'pictures.libraryHint');
    lib.append(head, progress(), grid, tip, ...this.designsBlock(), clearAll, file);
    return lib;
  }

  private async addFiles(files: File[]): Promise<void> {
    await this.restore();
    if (this.adding) return; // a second batch is dropped, not queued: the add buttons are disabled while this one decodes
    this.adding = { done: 0, total: files.length };
    const added: Photo[] = [];
    for (const f of files) {
      try {
        added.push(await loadPhoto(f));
      } catch {
        /* skip files that are not pictures */
      }
      this.adding.done++;
      this.render();
    }
    this.adding = null;
    this.render();
    if (!added.length) {
      alert(t('pictures.loadError'));
      return;
    }
    this.library.push(...added);
    // new photos fill the sides that are still empty, in order
    const queue = [...added];
    for (const s of this.slots) if (!this.placements.has(s.id) && queue.length) this.place(s.id, queue.shift()!);
    this.render();
    this.changed();
  }

  /** In the Christmas season: our own designs, any picture's and those drawn for its outline. */
  private designsBlock(): HTMLElement[] {
    if (!christmasSeason()) return [];
    const ids = [...new Set(this.slots.flatMap((s) => designsFor(s).map((d) => d.id)))];
    if (!ids.length) return [];
    const box = document.createElement('div');
    box.className = 'pic-designs';
    const title = document.createElement('p');
    title.className = 'hint';
    title.textContent = t('pictures.designs');
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const id of ids) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = t(`design.${id}`);
      chip.disabled = this.adding !== null;
      chip.addEventListener('click', () => void this.useDesign(id));
      chips.append(chip);
    }
    box.append(title, chips);
    return [box];
  }

  /** Whether a side of the current shape takes design `id`. */
  slotsFit(id: string): boolean {
    return this.slots.some((s) => designsFor(s).some((d) => d.id === id));
  }

  /** Put design `id` on every side that has no photo yet (or the first side when all have one); a fitted design only where it fits. */
  async useDesign(id: string): Promise<void> {
    await this.restore();
    const fits = this.slots.filter((s) => designsFor(s).some((d) => d.id === id));
    const empty = fits.filter((s) => !this.placements.has(s.id));
    const targets = empty.length ? empty : fits.slice(0, 1);
    // a design for any picture is the same everywhere: one photo; a fitted one is drawn per side
    let shared: Photo | null = null;
    for (const s of targets) {
      const fitted = !!designsFor(s).find((d) => d.id === id)?.kinds;
      const photo: Photo = fitted || !shared ? await designPhoto(id, s, t(`design.${id}`)) : shared;
      if (!fitted) shared = photo;
      if (!this.library.includes(photo)) this.library.push(photo);
      this.place(s.id, photo);
    }
    this.render();
    this.changed();
  }

  /** Fill every side with a sample picture: the empty preview and its "try sample pictures" link. */
  async useSamples(): Promise<void> {
    await this.restore();
    let i = 0;
    for (const s of this.slots) {
      const photo = await samplePhoto(this.label(s.id), i++);
      this.library.push(photo);
      this.place(s.id, photo);
    }
    this.render();
    this.changed();
  }

  /**
   * The undo toast: a misplaced tap can destroy a crop and all its placements, so
   * removing something shows for a few seconds what went and one button to put it back.
   * It counts down about six seconds, but only while the app is not busy rebuilding:
   * a slow or blocking build must not eat the window in which Undo still works.
   * Its bottom edge sits above the download bar's measured viewport position,
   * including the app footer below the bar, so it never covers the Download button.
   */
  private toast(message: string, undo: () => void): void {
    this.dismissToast();
    const el = document.createElement('div');
    el.className = 'pic-toast';
    el.setAttribute('role', 'status');
    this.placeToast(el);
    const text = document.createElement('span');
    text.textContent = message;
    el.append(text, button(t('pictures.undo'), () => {
      this.dismissToast();
      undo();
    }));
    document.body.append(el);
    this.toastEl = el;
    this.countdown(el, 6000);
  }

  /** No toast outlives the state it would put back: Remove all and opening a project drop it. */
  private dismissToast(): void {
    clearTimeout(this.toastTimer);
    this.toastEl?.remove();
    this.toastEl = null;
  }

  /** The toast's bottom edge sits above the download bar, wherever the app places it. */
  private placeToast(el: HTMLElement): void {
    const barTop = document.querySelector('.outbar')?.getBoundingClientRect().top ?? window.innerHeight;
    el.style.bottom = `${Math.max(12, window.innerHeight - barTop + 12)}px`;
  }

  private countdown(el: HTMLElement, remaining: number): void {
    this.toastTimer = window.setTimeout(() => {
      if (!el.isConnected) return;
      // "More" can grow the download bar while the toast is up: follow it
      this.placeToast(el);
      const left = document.body.classList.contains('busy') ? remaining : remaining - 500;
      if (left > 0) this.countdown(el, left);
      else this.dismissToast();
    }, 500);
  }

  private removePhoto(photo: Photo): void {
    const index = this.library.indexOf(photo);
    // what goes: the photo, its crops and tones, and every side it was on
    const lost = [...this.placements].filter(([, p]) => p.photo === photo);
    const parkedLost = [...this.parked].filter(([, p]) => p.photo === photo);
    const sides = lost.map(([id]) => this.label(id));
    this.library.splice(index, 1);
    for (const [id, p] of [...this.placements]) if (p.photo === photo) this.placements.delete(id);
    for (const [id, p] of [...this.parked]) if (p.photo === photo) this.parked.delete(id);
    if (this.editing && !this.placements.has(this.editing)) this.editing = null;
    if (this.moving && !this.placements.has(this.moving)) this.moving = null;
    this.render();
    this.changed();
    this.toast(
      sides.length === 1
        ? t('pictures.removedFromSide', { side: sides[0] })
        : sides.length
          ? t('pictures.removedFromSides', { sides: sides.join(', ') })
          : t('pictures.removedPhoto'),
      () => {
        this.library.splice(Math.min(index, this.library.length), 0, photo);
        for (const [id, p] of lost) this.placements.set(id, { ...p, version: p.version + 1 });
        for (const [id, p] of parkedLost) this.parked.set(id, p);
        this.render();
        this.changed();
      },
    );
  }

  private place(slotId: string, photo: Photo): void {
    const old = this.placements.get(slotId);
    this.placements.set(slotId, { photo, edit: { ...DEFAULT_EDIT }, version: (old?.version ?? 0) + 1 });
  }

  /** Swap two slots, each photo keeping its crop and tone. */
  private swap(a: string, b: string): void {
    const pa = this.placements.get(a), pb = this.placements.get(b);
    if (pa) this.placements.set(b, { ...pa, version: pa.version + 1 });
    else this.placements.delete(b);
    if (pb) this.placements.set(a, { ...pb, version: pb.version + 1 });
    else this.placements.delete(a);
  }

  // ---------------------------------------------------------------- slots

  private label(id: string): string {
    return has(`slot.${id}`) ? t(`slot.${id}`) : id;
  }

  // Import progress and menus redraw the panel. Keep each unchanged side's
  // small canvas so those redraws don't re-decode every original in the box.
  private thumbs = new WeakMap<SlotInfo, { pl: Placement; version: number; thumb: HTMLCanvasElement }>();

  private thumbnail(slot: SlotInfo, pl?: Placement): HTMLCanvasElement {
    const cached = this.thumbs.get(slot);
    if (cached && cached.pl === pl && cached.version === pl.version) return cached.thumb;
    this.thumbs.delete(slot);
    const thumb = document.createElement('canvas');
    thumb.className = 'pic-thumb';
    thumb.width = THUMB;
    thumb.height = Math.max(8, Math.round((THUMB * slot.height) / slot.width));
    if (pl) {
      this.thumbs.set(slot, { pl, version: pl.version, thumb });
      paintPlacement(thumb, pl, slot.width / THUMB, slot);
      thumb.draggable = true;
      thumb.addEventListener('dragstart', (e) => e.dataTransfer?.setData(DRAG_TYPE, `slot:${slot.id}`));
    }

    return thumb;
  }

  private row(slot: SlotInfo): HTMLElement {
    const pl = this.placements.get(slot.id);
    const row = document.createElement('div');
    row.className = 'pic-row' + (pl ? '' : ' empty');
    const head = document.createElement('div');
    head.className = 'pic-head';

    const thumb = this.thumbnail(slot, pl);
    if (pl) thumb.title = t('pictures.dragToSwap');
    const text = document.createElement('div');
    text.className = 'pic-text';
    const name = document.createElement('strong');
    name.textContent = this.label(slot.id);
    const sub = document.createElement('span');
    sub.textContent = pl ? pl.photo.name : t('pictures.size', { w: round(slot.width), h: round(slot.height) });
    // a photo named like its side (the samples on "Picture 1, 2, 3") would say the same thing twice:
    // keep the text for assistive tech, hide the repeat
    if (sub.textContent === name.textContent) sub.className = 'visually-hidden';
    text.append(name, sub);

    const actions = document.createElement('div');
    actions.className = 'pic-actions';
    if (this.library.length)
      actions.append(button(pl ? t('pictures.change') : t('pictures.choose'), () => {
        this.choosing = this.choosing === slot.id ? null : slot.id;
        this.render();
      }, pl ? '' : 'primary'));
    if (pl) {
      actions.append(button(this.editing === slot.id ? t('pictures.done') : t('pictures.edit'), () => {
        this.editing = this.editing === slot.id ? null : slot.id;
        this.render();
      }));
      // a non-drag way to move or swap a photo: drag and drop stays as an extra
      actions.append(button(t('pictures.moveTo'), () => {
        this.moving = this.moving === slot.id ? null : slot.id;
        this.render();
      }));
      actions.append(button('✕', () => {
        const cleared = this.placements.get(slot.id)!;
        this.placements.delete(slot.id);
        if (this.editing === slot.id) this.editing = null;
        if (this.moving === slot.id) this.moving = null;
        this.render();
        this.changed();
        this.toast(t('pictures.removedFromSide', { side: this.label(slot.id) }), () => {
          this.placements.set(slot.id, { ...cleared, version: cleared.version + 1 });
          this.render();
          this.changed();
        });
      }, 'ghost', t('pictures.clear')));
    }
    head.append(thumb, text, actions);
    row.append(head);

    // the sides this photo can move to; choosing one swaps the two placements
    if (pl && this.moving === slot.id) {
      const menu = document.createElement('div');
      menu.className = 'pic-move';
      for (const other of this.slots) {
        if (other.id === slot.id) continue;
        menu.append(button(this.label(other.id), () => {
          this.swap(slot.id, other.id);
          this.moving = null;
          this.render();
          this.changed();
        }));
      }
      row.append(menu);
    }

    // drop a library photo here, or another slot to swap with it
    row.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types.includes(DRAG_TYPE)) {
        e.preventDefault();
        row.classList.add('drop');
      }
    });
    row.addEventListener('dragleave', () => row.classList.remove('drop'));
    row.addEventListener('drop', (e) => {
      const data = e.dataTransfer?.getData(DRAG_TYPE);
      if (!data) return;
      e.preventDefault();
      row.classList.remove('drop');
      const [kind, id] = data.split(':');
      if (kind === 'photo') {
        const photo = this.library.find((p) => p.id === id);
        if (photo) this.place(slot.id, photo);
      } else if (kind === 'slot' && id !== slot.id) this.swap(id, slot.id);
      this.render();
      this.changed();
    });

    if (this.choosing === slot.id) row.append(this.chooser(slot));
    if (pl && this.editing === slot.id) row.append(pictureEditor(slot, pl, thumb, () => this.changed(true)));
    return row;
  }

  /** The photo list for one side: a scrollable sheet, each item saying which sides use its photo. */
  private chooser(slot: SlotInfo): HTMLElement {
    const strip = document.createElement('div');
    strip.className = 'pic-chooser';
    for (const photo of this.library) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'pic-choice' + (this.placements.get(slot.id)?.photo === photo ? ' current' : '');
      const c = document.createElement('canvas');
      c.width = c.height = photo.thumbnail.width;
      c.getContext('2d')!.putImageData(photo.thumbnail, 0, 0);
      item.append(c);
      const used = [...this.placements.entries()].filter(([, p]) => p.photo === photo).map(([id]) => this.label(id));
      if (used.length) {
        const tag = document.createElement('span');
        tag.className = 'pic-used';
        tag.textContent = used.join(', ');
        item.append(tag);
      }
      item.title = photo.name;
      item.setAttribute('aria-label', used.length ? `${photo.name}, ${used.join(', ')}` : photo.name);
      item.addEventListener('click', () => {
        this.place(slot.id, photo);
        this.choosing = null;
        this.render();
        this.changed();
      });
      strip.append(item);
    }
    return strip;
  }
}
