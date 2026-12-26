import type { BuildResult, ParamValues } from '../core/types';
import { PREVIEW_RES, QUALITY_RES } from '../litho/build';
import type { Luminance } from '../litho/mesh';
import { GeometryClient } from './client';
import { PreviewReadiness } from './previewReadiness';

interface Design {
  readonly shape: string;
  readonly params: ParamValues;
  readonly hasPictures: boolean;
  pictureGrids(resolution: number, current?: () => boolean): Promise<Record<string, Luminance>>;
  writeHash(): void;
}

interface BuildView {
  busy(active: boolean): void;
  setPreview(result: BuildResult, printView: boolean): void;
  ready(): void;
  built(result: BuildResult, ms: number, resolution: number): void;
  /** Without a message a picture could not be read: `pictureError` says why. */
  failed(message?: string, pictureError?: unknown): void;
  printing(): void;
  showPrint(result: BuildResult): void;
  printFailed(message: string): void;
  restorePreview(result: BuildResult): void;
}

const EDIT_DELAY = 30;
const REFINE_DELAY = 500;

/** Live previews follow edits. Print plates follow the current view and profile,
 * while an export keeps the design it started with. */
export class BuildCoordinator {
  private readonly readiness = new PreviewReadiness();
  private readonly client = new GeometryClient(
    (result, ms, resolution, revision) => this.built(result, ms, resolution ?? PREVIEW_RES, revision),
    (message, revision) => this.failed(revision, message),
    (busy) => {
      this.workerBusy = busy;
      this.updateBusy();
    },
  );
  private timer?: ReturnType<typeof setTimeout>;
  private refineTimer?: ReturnType<typeof setTimeout>;
  private workerBusy = false;
  private sampling?: symbol;
  private result: BuildResult | null = null;
  private lastRes = PREVIEW_RES;
  private printView = false;
  private printSeq = 0;

  constructor(private design: Design, private view: BuildView) {}

  get revision(): number {
    return this.readiness.revision;
  }

  get last(): BuildResult | null {
    return this.result;
  }

  get detailResolution(): number {
    return QUALITY_RES[String(this.design.params.lithoQuality)] ?? QUALITY_RES.normal;
  }

  wait(): Promise<boolean> {
    return this.readiness.wait();
  }

  rebuild(): void {
    this.readiness.begin();
    this.printSeq++;
    this.sampling = undefined;
    this.updateBusy();
    clearTimeout(this.timer);
    clearTimeout(this.refineTimer);
    // Browsers limit replaceState calls, so update the address in the same pause.
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.design.writeHash();
      void this.requestPreview();
    }, EDIT_DELAY);
  }

  /** Save an edit still waiting in that pause, because the page may be gone before it ends. */
  flush(): void {
    if (this.timer !== undefined) this.design.writeHash();
  }

  private updateBusy(): void {
    this.view.busy(this.workerBusy || !!this.sampling);
  }

  private async requestPreview(resolution?: number): Promise<void> {
    const revision = this.revision;
    const ticket = this.sampling = Symbol();
    const current = () => this.sampling === ticket;
    this.updateBusy();
    try {
      const pictures = await this.design.pictureGrids(resolution ?? PREVIEW_RES, current);
      if (!current()) return;
      // Arm after sampling but before posting so a synchronous worker failure can cancel it.
      if (resolution === undefined) this.refineTimer = setTimeout(() => this.refine(), REFINE_DELAY);
      this.client.request({ revision, shape: this.design.shape, params: this.design.params, pictures, resolution });
    } catch (error) {
      if (current()) this.failed(revision, undefined, error);
    } finally {
      if (current()) {
        this.sampling = undefined;
        this.updateBusy();
      }
    }
  }

  private refine(): void {
    const res = this.detailResolution;
    if (this.printView || !this.design.hasPictures || res >= PREVIEW_RES) return;
    clearTimeout(this.refineTimer);
    void this.requestPreview(res);
  }

  private built(result: BuildResult, ms: number, resolution: number, revision: number): void {
    if (revision !== this.revision) return;
    this.result = result;
    this.lastRes = resolution;
    this.view.setPreview(result, this.printView);
    // Assigning pictures to a changed slot layout can synchronously request another preview.
    if (revision === this.revision) {
      this.view.ready();
      this.readiness.finish(revision, true);
      void this.refreshPrintView();
    }
    this.view.built(result, ms, resolution);
  }

  private failed(revision: number, message?: string, pictureError?: unknown): void {
    if (revision !== this.revision) return;
    clearTimeout(this.refineTimer);
    this.sampling = undefined;
    this.updateBusy();
    this.readiness.finish(revision, false);
    this.view.failed(message, pictureError);
  }

  /** Snapshot before decoding so later edits cannot change a download in progress. */
  async fullQualityResult(): Promise<BuildResult | null> {
    if (!this.result || !this.design.hasPictures) return this.result;
    const job = { shape: this.design.shape, params: { ...this.design.params }, resolution: this.detailResolution };
    const pictures = await this.design.pictureGrids(job.resolution);
    return this.client.buildOnce({ ...job, pictures });
  }

  setPrintView(enabled: boolean): void {
    this.printView = enabled;
    this.printSeq++;
    if (enabled) void this.refreshPrintView();
    else if (this.result) {
      this.view.restorePreview(this.result);
      if (!this.readiness.pending && this.lastRes >= PREVIEW_RES) this.refine();
    }
  }

  async refreshPrintView(): Promise<void> {
    if (!this.printView || this.readiness.pending) return;
    const seq = ++this.printSeq;
    this.view.printing();
    let result: BuildResult | null;
    try {
      result = await this.fullQualityResult();
    } catch (error) {
      if (seq === this.printSeq) this.view.printFailed(error instanceof Error ? error.message : String(error));
      return;
    }
    if (result && seq === this.printSeq) this.view.showPrint(result);
  }
}
