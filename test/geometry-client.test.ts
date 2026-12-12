import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeometryClient } from '../src/geometry/client';
import type { BuildRequest, BuildResponse } from '../src/geometry/worker';

const result = { parts: [], slots: [], info: [], warnings: [] };
const preview = (revision: number, shape = 'box') => ({ revision, shape, params: { width: 100 } });
const download = { shape: 'panel', params: {}, resolution: 0.2 };

// Keep old handlers callable to simulate events already queued when a worker dies.
class FakeWorker {
  sent: BuildRequest[] = [];
  onmessage?: (event: { data: BuildResponse }) => void;
  onerror?: (event: { message: string }) => void;
  onmessageerror?: () => void;
  terminate = vi.fn();

  postMessage(job: BuildRequest) {
    this.sent.push(job);
  }

  finish(index = 0) {
    this.onmessage?.({ data: { id: this.sent[index].id, ok: true, ms: 12, result } });
  }

  crash() {
    this.onerror?.({ message: 'worker crashed' });
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const create = vi.fn(function () {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker;
  });
  vi.stubGlobal('Worker', create);
  const built = vi.fn(), error = vi.fn(), busy = vi.fn();
  return { workers, create, built, error, busy, client: () => new GeometryClient(built, error, busy) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('geometry worker recovery', () => {
  it('keeps only the latest waiting preview and snapshots its settings', () => {
    const { client, workers, built, busy } = setup();
    const c = client();
    c.request(preview(1));
    c.request(preview(2, 'sphere'));
    const last = preview(3, 'panel');
    c.request(last);
    last.params.width = 200;
    const [worker] = workers;
    expect(worker.sent).toHaveLength(1);
    worker.finish();
    expect(worker.sent.map((job) => job.shape)).toEqual(['box', 'panel']);
    expect(worker.sent[1].params.width).toBe(100);
    worker.finish(1);
    expect(built.mock.calls.map((call) => call[3])).toEqual([1, 3]);
    expect(busy).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('survives a constructor failure and retries the preview once', () => {
    const { client, create, workers, built, error } = setup();
    create.mockImplementationOnce(function () { throw new Error('module blocked'); });
    const c = client();
    c.request(preview(1));
    expect(create).toHaveBeenCalledTimes(2);
    workers[0].finish();
    expect(built).toHaveBeenCalledWith(result, 12, undefined, 1);
    expect(error).not.toHaveBeenCalled();
  });

  it('reports persistent startup failure once, then accepts a fresh request', () => {
    const { client, create, workers, built, error, busy } = setup();
    function fail(): never { throw new Error('module blocked'); }
    create.mockImplementationOnce(fail).mockImplementationOnce(fail);
    const c = client();
    c.request(preview(1));
    expect(create).toHaveBeenCalledTimes(2);
    expect(error.mock.calls).toEqual([['module blocked', 1]]);
    expect(busy).toHaveBeenLastCalledWith(false);
    c.request(preview(2));
    workers[0].finish();
    expect(built).toHaveBeenCalledWith(result, 12, undefined, 2);
  });

  it('rejects all interrupted downloads, retries only the newest shape and ignores retired events', async () => {
    const { client, workers, built, error, busy } = setup();
    const c = client();
    c.request(preview(1));
    const a = c.buildOnce(download), b = c.buildOnce(download);
    c.request(preview(2, 'sphere'));
    c.request({ ...preview(3, 'panel'), resolution: 0.3 });
    const [old] = workers;
    old.crash();
    await expect(a).rejects.toThrow('worker crashed');
    await expect(b).rejects.toThrow('worker crashed');
    expect(old.terminate).toHaveBeenCalledOnce();
    const replacement = workers[1];
    expect(replacement.sent.map((job) => job.shape)).toEqual(['panel']);
    const retry = c.buildOnce(download);
    old.finish();
    old.finish(1);
    old.crash();
    expect(built).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(busy).not.toHaveBeenCalledWith(false);
    replacement.finish(1);
    await expect(retry).resolves.toBe(result);
    replacement.finish();
    expect(built.mock.calls).toEqual([[result, 12, 0.3, 3]]);
    expect(busy).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores duplicate preview and download replies on a live worker', async () => {
    const { client, workers, built, busy } = setup();
    const c = client();
    c.request(preview(1));
    const [worker] = workers;
    const once = c.buildOnce(download);
    worker.finish(1);
    await expect(once).resolves.toBe(result);
    worker.finish();
    c.request(preview(2));
    worker.finish(1);
    worker.finish();
    expect(built).toHaveBeenCalledTimes(1);
    expect(busy).toHaveBeenLastCalledWith(true);
    worker.finish(2);
    expect(built).toHaveBeenLastCalledWith(result, 12, undefined, 2);
  });

  it('bounds a silent worker and its replacement, then lets the next edit build', () => {
    const { client, workers, built, busy, error } = setup();
    const c = client();
    c.request(preview(1));
    c.request(preview(2, 'panel'));
    vi.advanceTimersToNextTimer();
    expect(workers).toHaveLength(2);
    expect(workers[1].sent.map((job) => job.shape)).toEqual(['panel']);
    expect(error).not.toHaveBeenCalled();
    vi.advanceTimersToNextTimer();
    expect(workers).toHaveLength(2);
    expect(error.mock.calls).toEqual([[expect.stringMatching(/timed out/i), 2]]);
    expect(busy).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
    c.request(preview(3));
    workers[2].finish();
    expect(built).toHaveBeenCalledWith(result, 12, undefined, 3);
  });

  it('times out a download even without a preview and does not replay it', async () => {
    const { client, workers, error } = setup();
    const c = client();
    const rejected = vi.fn();
    void c.buildOnce(download).catch(rejected);
    await vi.advanceTimersToNextTimerAsync();
    expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/timed out/i) }));
    expect(error).not.toHaveBeenCalled();
    expect(workers).toHaveLength(1);
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    const retry = c.buildOnce(download);
    workers[1].finish();
    await expect(retry).resolves.toBe(result);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not let a refinement of the same revision start another retry cycle', () => {
    const { client, workers, error, busy } = setup();
    const c = client();
    c.request(preview(1));
    workers[0].crash();
    c.request({ ...preview(1), resolution: 0.3 });
    workers[1].crash();
    expect(workers).toHaveLength(2);
    expect(error.mock.calls).toEqual([['worker crashed', 1]]);
    expect(busy).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps a new edit queued during a failed retry', () => {
    const { client, workers, built } = setup();
    const c = client();
    c.request(preview(1));
    workers[0].crash();
    c.request(preview(2, 'panel'));
    c.request(preview(3, 'sphere'));
    workers[1].crash();
    expect(workers[2].sent.map((job) => job.shape)).toEqual(['sphere']);
    workers[2].finish();
    expect(built.mock.calls).toEqual([[result, 12, undefined, 3]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives a download queued behind a slow preview its full two minutes', async () => {
    const { client, workers } = setup();
    const c = client();
    c.request(preview(1));
    const file = c.buildOnce(download);
    vi.advanceTimersByTime(110_000);
    workers[0].finish();
    vi.advanceTimersByTime(119_999);
    workers[0].finish(1);
    await expect(file).resolves.toBe(result);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not extend a stuck download when a later preview replies first', async () => {
    const { client, workers } = setup();
    const c = client();
    const file = c.buildOnce(download);
    c.request(preview(1));
    vi.advanceTimersByTime(119_999);
    workers[0].finish(1);
    vi.advanceTimersByTime(1);
    await expect(file).rejects.toThrow(/timed out/i);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the original deadline when more work arrives and rejects all affected jobs', async () => {
    const { client, workers, built } = setup();
    const c = client();
    c.request(preview(1));
    vi.advanceTimersByTime(119_999);
    expect(workers).toHaveLength(1);
    c.request(preview(2, 'panel'));
    const once = c.buildOnce(download);
    vi.advanceTimersByTime(1);
    expect(workers).toHaveLength(2);
    await expect(once).rejects.toThrow(/timed out/i);
    workers[0].finish();
    workers[1].finish();
    expect(built.mock.calls).toEqual([[result, 12, undefined, 2]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('handles a failed post and a message decoding failure without looping', () => {
    const { client, workers, error, busy } = setup();
    const c = client();
    c.request(preview(1));
    workers[0].finish();
    workers[0].postMessage = () => { throw new Error('post failed'); };
    c.request(preview(2));
    expect(workers).toHaveLength(2);
    workers[1].onmessageerror?.();
    expect(error.mock.calls).toEqual([[expect.any(String), 2]]);
    expect(vi.getTimerCount()).toBe(0);
    expect(busy).toHaveBeenLastCalledWith(false);
  });

  it('keeps a healthy worker after a normal build error', () => {
    const { client, workers, built, error } = setup();
    const c = client();
    c.request(preview(1));
    c.request(preview(2));
    const [worker] = workers;
    worker.onmessage?.({ data: { id: worker.sent[0].id, ok: false, error: 'invalid size' } });
    expect(error.mock.calls).toEqual([['invalid size', 1]]);
    worker.finish(1);
    expect(built).toHaveBeenCalledWith(result, 12, undefined, 2);
    expect(workers).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['startup', 'runtime'])('restarts after a kernel %s failure', async (stage) => {
    vi.resetModules();
    const { client, workers, built, error } = setup();
    const c = client();
    c.request(preview(1));
    const [worker] = workers;
    // Exercise the real worker's error classification before and during a build.
    const kernel = await import('../src/geometry/kernel');
    const load = vi.spyOn(kernel, 'loadKernel');
    const build = vi.spyOn(kernel, 'withScope');
    if (stage === 'startup') load.mockRejectedValue(new Error('WASM unavailable'));
    else {
      load.mockResolvedValue({} as Awaited<ReturnType<typeof kernel.loadKernel>>);
      build.mockImplementation(() => { throw new WebAssembly.RuntimeError('unreachable'); });
    }
    const scope = {
      onmessage: undefined as ((event: { data: BuildRequest }) => Promise<void>) | undefined,
      postMessage: (data: BuildResponse) => worker.onmessage?.({ data }),
    };
    vi.stubGlobal('self', scope);
    try {
      await import('../src/geometry/worker');
      await scope.onmessage!({ data: worker.sent[0] });
    } finally {
      build.mockRestore();
      load.mockRestore();
    }
    expect(workers).toHaveLength(2);
    workers[1].finish();
    expect(built).toHaveBeenCalledWith(result, 12, undefined, 1);
    expect(error).not.toHaveBeenCalled();
  });
});
