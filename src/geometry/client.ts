// UI-side handle to the geometry worker. Live previews go through a one-slot queue
// (only the newest request matters); one-off builds (export at full resolution) get
// their own promise.
import type { BuildResult, ParamValues } from '../core/types';
import type { Luminance } from '../litho/mesh';
import type { BuildRequest, BuildResponse } from './worker';

type Job = { shape: string; params: ParamValues; pictures?: Record<string, Luminance>; resolution?: number };

type Preview = Job & { revision: number };
type Timer = ReturnType<typeof setTimeout>;

// Allow for large, full-quality reliefs on slow devices.
const BUILD_TIMEOUT = 120_000;

export class GeometryClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private deadline?: { id: number; timer: Timer };
  private pending: Preview | null = null;
  private running: { id: number; job: Preview; retry: boolean } | null = null;
  private once = new Map<number, { resolve: (r: BuildResult) => void; reject: (e: Error) => void }>();

  constructor(
    private onResult: (r: BuildResult, ms: number, resolution: number | undefined, revision: number) => void,
    private onError: (msg: string, revision: number) => void,
    private onBusy: (busy: boolean) => void,
  ) {}

  private start(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<BuildResponse>) => {
      if (worker !== this.worker) return;
      const d = ev.data;
      const waiter = this.once.get(d.id);
      if (!waiter && this.running?.id !== d.id) return;
      if (!d.ok && d.fatal) return this.fail(d.error);
      if (waiter) {
        this.once.delete(d.id);
        this.watchOldest();
        if (d.ok) waiter.resolve(d.result);
        else waiter.reject(new Error(d.error));
        return;
      }
      if (!this.running) return;
      const { job } = this.running;
      this.running = null;
      this.watchOldest();
      try {
        if (d.ok) this.onResult(d.result, d.ms, job.resolution, job.revision);
        else this.onError(d.error, job.revision);
      } finally {
        this.flush();
      }
    };
    worker.onerror = (e) => {
      if (worker === this.worker) this.fail(e.message || 'geometry worker failed');
    };
    worker.onmessageerror = () => {
      if (worker === this.worker) this.fail('could not read geometry worker reply');
    };
    return worker;
  }

  private post(req: BuildRequest): void {
    this.watchOldest();
    try {
      this.worker ??= this.start();
      this.worker.postMessage(req);
    } catch (e) {
      this.fail(e instanceof Error ? e.message : String(e));
    }
  }

  // The synchronous geometry step blocks other builds. Time only the oldest
  // outstanding request, so later requests and replies cannot extend its deadline.
  private watchOldest(): void {
    const firstDownload = this.once.keys().next().value;
    const preview = this.running?.id;
    const id = preview === undefined || (firstDownload !== undefined && firstDownload < preview)
      ? firstDownload : preview;
    if (this.deadline?.id === id) return;
    clearTimeout(this.deadline?.timer);
    this.deadline = id === undefined ? undefined : {
      id,
      timer: setTimeout(() => this.fail('geometry build timed out'), BUILD_TIMEOUT),
    };
  }

  private fail(message: string): void {
    clearTimeout(this.deadline?.timer);
    this.deadline = undefined;
    this.worker?.terminate();
    this.worker = null;
    for (const waiter of this.once.values()) {
      waiter.reject(new Error(message));
    }
    this.once.clear();

    // Only previews can be replayed. Keep the UI waiting through one restart,
    // using the newest settings even if the previous build was still running.
    const running = this.running;
    if (!running) return;
    this.running = null;
    if (!running.retry) {
      this.pending ??= running.job;
      this.flush(true);
    } else {
      // A finer grid for the same edit shares its retry budget.
      if (this.pending?.revision === running.job.revision) this.pending = null;
      this.onError(message, running.job.revision);
      this.flush();
    }
  }

  /** Live preview: replaces any request still waiting. */
  request(job: Preview): void {
    this.pending = { ...job, params: { ...job.params } };
    this.flush();
  }

  /** One build whose result is returned instead of shown (e.g. full-resolution export). */
  buildOnce(job: Job): Promise<BuildResult> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.once.set(id, { resolve, reject });
      this.post({ id, ...job });
    });
  }

  private flush(retry = false): void {
    if (this.running || !this.pending) {
      this.onBusy(!!this.running);
      return;
    }
    const id = this.nextId++;
    const job = this.pending;
    this.running = { id, job, retry };
    this.pending = null;
    this.onBusy(true);
    this.post({ id, ...job });
  }
}
