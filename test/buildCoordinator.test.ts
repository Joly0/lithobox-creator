import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuildResult } from '../src/core/types';
import { BuildCoordinator } from '../src/geometry/buildCoordinator';
import type { BuildRequest, BuildResponse } from '../src/geometry/worker';
import { PREVIEW_RES } from '../src/litho/build';
import type { Luminance } from '../src/litho/mesh';

const result = (): BuildResult => ({ parts: [], slots: [], info: [], warnings: [] });
const advance = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

function delayedGrids() {
  let resolve!: (grids: Record<string, Luminance>) => void;
  const promise = new Promise<Record<string, Luminance>>(done => { resolve = done; });
  return { promise, finish: () => resolve({}) };
}

function setup() {
  const sent: BuildRequest[] = [];
  const worker = {
    postMessage: vi.fn((job: BuildRequest) => { sent.push(job); }),
    onmessage: (_event: { data: BuildResponse }) => {},
    terminate: vi.fn(),
  };
  vi.stubGlobal('Worker', function () { return worker; });

  function complete(index: number, reply: BuildResult | string = result()) {
    const { id } = sent[index];
    worker.onmessage({ data: typeof reply === 'string'
      ? { id, ok: false, error: reply }
      : { id, ok: true, ms: 12, result: reply } });
  }

  const design = {
    shape: 'box',
    params: { width: 100, lithoQuality: 'fine' },
    hasPictures: true,
    pictureGrids: vi.fn(async (_resolution: number, _current?: () => boolean): Promise<Record<string, Luminance>> => ({})),
    writeHash: vi.fn(),
  };
  const view = {
    busy: vi.fn(), setPreview: vi.fn(), ready: vi.fn(), built: vi.fn(), failed: vi.fn(),
    printing: vi.fn(), showPrint: vi.fn(), printFailed: vi.fn(), restorePreview: vi.fn(),
  };
  const preview = new BuildCoordinator(design, view);
  preview.rebuild();
  return { preview, sent, worker, complete, design, view };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('preview scheduling', () => {
  it('saves an edit still waiting when the page goes away, and only then', async () => {
    const { preview, design, sent } = setup();
    preview.flush();
    expect(design.writeHash).toHaveBeenCalledOnce();
    // a page that comes back from the browser's cache still builds the edit
    await advance(30);
    expect(sent).toHaveLength(1);
    design.writeHash.mockClear();
    preview.flush();
    expect(design.writeHash).not.toHaveBeenCalled();
  });

  it('debounces the address and coarse build together, then refines 500 ms after sampling', async () => {
    const { preview, design, view, sent, complete } = setup();
    const grids = delayedGrids();
    design.pictureGrids.mockReturnValueOnce(grids.promise);
    await advance(20);
    design.params.width = 190;
    preview.rebuild();
    await advance(29);
    expect(design.writeHash).not.toHaveBeenCalled();
    expect(design.pictureGrids).not.toHaveBeenCalled();
    await advance(1);
    expect(design.writeHash).toHaveBeenCalledOnce();
    expect(design.pictureGrids).toHaveBeenCalledWith(PREVIEW_RES, expect.any(Function));
    await advance(600);
    expect(design.pictureGrids).toHaveBeenCalledOnce();
    expect(view.busy).toHaveBeenLastCalledWith(true);

    grids.finish();
    await advance();
    expect(sent[0]).toMatchObject({ params: { width: 190 }, resolution: undefined });
    expect(view.busy).toHaveBeenLastCalledWith(true);
    complete(0);
    expect(await preview.wait()).toBe(true);
    expect(view.busy).toHaveBeenLastCalledWith(false);
    await advance(499);
    expect(sent).toHaveLength(1);
    await advance(1);
    expect(sent[1]).toMatchObject({ resolution: 0.2 });
    expect(design.writeHash).toHaveBeenCalledOnce();
    complete(1, 'late refinement failure');
    expect(await preview.wait()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels the old refinement and ignores a late sample without clearing the new busy flag', async () => {
    const { preview, design, sent, complete, view } = setup();
    await advance(30);
    complete(0);
    await advance(499);
    const old = delayedGrids(), latest = delayedGrids();
    design.pictureGrids.mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise);
    preview.rebuild();
    await advance(30);
    expect(design.pictureGrids).toHaveBeenCalledTimes(2);
    const current = design.pictureGrids.mock.calls[1][1]!;
    expect(current()).toBe(true);
    preview.rebuild();
    expect(current()).toBe(false);
    await advance(30);
    old.finish();
    await advance();
    expect(sent).toHaveLength(1);
    expect(view.busy).toHaveBeenLastCalledWith(true);
    latest.finish();
    await advance();
    expect(sent).toHaveLength(2);
    complete(1);
    expect(view.busy).toHaveBeenLastCalledWith(false);
  });

  it.each(['success', 'failure'])('ignores a stale worker %s while the next edit is sampling', async outcome => {
    const { preview, view, design, complete } = setup();
    const waiting = vi.fn();
    void preview.wait().then(waiting);
    await advance(30);
    const next = delayedGrids();
    design.pictureGrids.mockReturnValueOnce(next.promise);
    preview.rebuild();
    expect(view.busy).toHaveBeenLastCalledWith(true);
    await advance(30);
    complete(0, outcome === 'success' ? result() : 'old error');
    await advance();
    expect(view.busy).toHaveBeenLastCalledWith(true);
    expect(view.setPreview).not.toHaveBeenCalled();
    expect(view.failed).not.toHaveBeenCalled();
    expect(waiting).not.toHaveBeenCalled();
    next.finish();
    await advance();
    complete(1);
    await advance();
    expect(waiting).toHaveBeenCalledWith(true);
  });

  it('settles a sampling error without posting a job', async () => {
    const { preview, design, view, sent } = setup();
    design.pictureGrids.mockRejectedValueOnce(new Error('decode'));
    await advance(530);
    expect(await preview.wait()).toBe(false);
    expect(view.failed).toHaveBeenCalledOnce();
    expect(view.busy).toHaveBeenLastCalledWith(false);
    expect(sent).toHaveLength(0);
  });

  it('cancels refinement when posting fails synchronously through the worker retry', async () => {
    const { preview, worker, view } = setup();
    worker.postMessage.mockImplementation(() => { throw new Error('blocked'); });
    await advance(530);
    expect(await preview.wait()).toBe(false);
    expect(view.failed).toHaveBeenCalledWith('blocked', undefined);
    expect(view.busy).toHaveBeenLastCalledWith(false);
    expect(worker.postMessage).toHaveBeenCalledTimes(2);
  });

  it('keeps a download snapshot intact across an edit during full-quality sampling', async () => {
    const { preview, design, sent, complete } = setup();
    await advance(30);
    complete(0);
    const grids = delayedGrids();
    design.pictureGrids.mockReturnValueOnce(grids.promise);
    const download = preview.fullQualityResult();
    design.params.width = 250;
    design.params.lithoQuality = 'draft';
    preview.rebuild();
    await advance(30);
    complete(1);
    grids.finish();
    await advance();
    expect(sent[2]).toMatchObject({ params: { width: 100 }, resolution: 0.2 });
    const file = result();
    complete(2, file);
    expect(await download).toBe(file);
    expect(preview.last).not.toBe(file);
  });
});

describe('print view', () => {
  it('waits through slot reassignment and skips refinement while showing plates', async () => {
    const { preview, view, sent, complete } = setup();
    view.setPreview.mockImplementationOnce(() => preview.rebuild());
    preview.setPrintView(true);
    const ready = vi.fn();
    void preview.wait().then(ready);
    await advance(30);
    complete(0);
    await advance(30);
    expect(ready).not.toHaveBeenCalled();
    expect(view.printing).not.toHaveBeenCalled();
    complete(1);
    await advance(500);
    expect(ready).toHaveBeenCalledWith(true);
    expect(view.ready).toHaveBeenCalledOnce();
    expect(view.printing).toHaveBeenCalledOnce();
    expect(sent.map(job => job.resolution)).toEqual([undefined, undefined, 0.2]);
    complete(2);
    await advance();
    expect(view.showPrint).toHaveBeenCalledOnce();
  });

  it('shows only the latest profile, even when older plates and errors arrive last', async () => {
    const { preview, complete, view } = setup();
    await advance(30);
    complete(0);
    preview.setPrintView(true);
    void preview.refreshPrintView();
    void preview.refreshPrintView();
    await advance();
    const latest = result();
    complete(3, latest);
    complete(2, 'old profile');
    complete(1);
    await advance();
    expect(view.showPrint).toHaveBeenCalledOnce();
    expect(view.showPrint.mock.calls[0][0]).toBe(latest);
    expect(view.printFailed).not.toHaveBeenCalled();
  });

  it('invalidates plates immediately on edit and reports only the current failure', async () => {
    const { preview, view, complete } = setup();
    await advance(30);
    complete(0);
    preview.setPrintView(true);
    await advance();
    preview.rebuild();
    complete(1, 'old design');
    await advance(30);
    expect(view.printFailed).not.toHaveBeenCalled();
    complete(2);
    await advance();
    complete(3, 'current design');
    await advance();
    expect(view.printFailed.mock.calls).toEqual([['current design']]);
  });

  it('restores the preview and refines once on exit, ignoring late print success and failure', async () => {
    const { preview, view, complete, sent } = setup();
    await advance(30);
    const coarse = result();
    complete(0, coarse);
    preview.setPrintView(true);
    void preview.refreshPrintView();
    await advance();
    preview.setPrintView(false);
    expect(view.restorePreview).toHaveBeenCalledWith(coarse);
    complete(2, 'closed');
    complete(1);
    await advance();
    expect(sent[3].resolution).toBe(0.2);
    complete(3);
    await advance(500);
    expect(sent).toHaveLength(4);
    expect(view.showPrint).not.toHaveBeenCalled();
    expect(view.printFailed).not.toHaveBeenCalled();
  });

  it('uses the preview directly when there are no pictures', async () => {
    const { preview, design, complete, sent, view } = setup();
    design.hasPictures = false;
    await advance(30);
    const plain = result();
    complete(0, plain);
    preview.setPrintView(true);
    await advance();
    expect(view.showPrint.mock.calls[0][0]).toBe(plain);
    preview.setPrintView(false);
    await advance(500);
    expect(sent).toHaveLength(1);
  });
});
