import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let umami: { track: ReturnType<typeof vi.fn>; captureException: ReturnType<typeof vi.fn> };
beforeEach(() => {
  vi.resetModules();
  umami = { track: vi.fn(), captureException: vi.fn() };
});
afterEach(() => vi.unstubAllGlobals());

it('keeps what happens before the tracker has loaded', async () => {
  const win: { umami?: typeof umami } = {};
  let loaded = () => {};
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', { readyState: 'interactive' });
  vi.stubGlobal('addEventListener', (_: string, f: () => void) => (loaded = f));
  const { trackProblem } = await import('../src/track');
  trackProblem('no-3d', {});
  win.umami = umami;
  loaded();
  expect(umami.track).toHaveBeenCalledExactlyOnceWith('no-3d', {});
  expect(umami.captureException).not.toHaveBeenCalled();
});

it('reports the same problem once per visit, and its error with it', async () => {
  vi.stubGlobal('window', { umami });
  const { trackProblem } = await import('../src/track');
  trackProblem('preview-failed', { shape: 'box' }, 'out of memory');
  trackProblem('preview-failed', { shape: 'box' }, 'out of memory');
  trackProblem('preview-failed', { shape: 'arc' });
  expect(umami.track.mock.calls).toEqual([
    ['preview-failed', { shape: 'box', error: 'out of memory' }],
    ['preview-failed', { shape: 'arc' }],
  ]);
  expect(umami.captureException).toHaveBeenCalledOnce();
  expect(umami.captureException.mock.calls[0][0]).toEqual(new Error('out of memory'));
});

it('does nothing when the tracker is blocked', async () => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', { readyState: 'complete' });
  const { track } = await import('../src/track');
  expect(() => track('shape', { shape: 'box' })).not.toThrow();
});
