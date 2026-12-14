import { describe, expect, it } from 'vitest';
import { PreviewReadiness } from '../src/geometry/previewReadiness';

describe('preview readiness', () => {
  it('starts idle with no usable preview', async () => {
    const preview = new PreviewReadiness();
    expect(preview.revision).toBe(0);
    expect(preview.pending).toBe(false);
    expect(await preview.wait()).toBe(false);
  });

  it.each([true, false])('ignores a stale result (%s) while waiting for an edit', async (ok) => {
    const preview = new PreviewReadiness();
    const first = preview.begin();
    const waiting = preview.wait();
    const latest = preview.begin();
    expect(first).toBe(1);
    expect(latest).toBe(2);
    expect(preview.revision).toBe(latest);

    preview.finish(first, ok);
    expect(preview.pending).toBe(true);
    preview.finish(latest, !ok);
    expect(preview.pending).toBe(false);
    expect(await waiting).toBe(!ok);
    expect(await preview.wait()).toBe(!ok);
  });

  it('follows an edit made after completion but before the waiter resumes', async () => {
    const preview = new PreviewReadiness();
    const first = preview.begin();
    const waiting = preview.wait();
    preview.finish(first, true);
    const latest = preview.begin();
    await Promise.resolve();
    preview.finish(latest, false);
    expect(await waiting).toBe(false);
  });

  it.each([true, false])('keeps the settled result (%s) when refinement finishes', async (ok) => {
    const preview = new PreviewReadiness();
    const revision = preview.begin();
    preview.finish(revision, ok);
    preview.finish(revision, !ok);
    expect(preview.pending).toBe(false);
    expect(await preview.wait()).toBe(ok);
  });
});
