/** Tracks the first preview of each edit, independently of later refinements. */
export class PreviewReadiness {
  private current = 0;
  private ready = Promise.resolve(false);
  private resolve?: (ok: boolean) => void;

  get revision(): number {
    return this.current;
  }

  get pending(): boolean {
    return this.resolve !== undefined;
  }

  /** Invalidate immediately, before the debounce. A replacement inherits existing waiters. */
  begin(): number {
    if (!this.pending) this.ready = new Promise((resolve) => { this.resolve = resolve; });
    return ++this.current;
  }

  finish(revision: number, ok: boolean): void {
    if (revision !== this.current) return;
    this.resolve?.(ok);
    this.resolve = undefined;
  }

  async wait(): Promise<boolean> {
    // An edit may start after the promise settles but before this continuation runs.
    while (true) {
      const requested = this.current;
      const ok = await this.ready;
      if (requested === this.current) return ok;
    }
  }
}
