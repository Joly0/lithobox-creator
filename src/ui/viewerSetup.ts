// Starts the 3D viewer and stands in for it while it loads or where there is no WebGL.
// The viewer itself (viewer.ts, with three.js) is only ever imported on demand from here.
import { t } from '../i18n';
import { trackProblem } from '../track';
import { browserFamily } from './browser';
import { reloadIfOutdated } from './outdated';
import { NoViewer, PendingViewer, webglAvailable, type ModelViewer } from './noviewer';

export interface ViewerSetup {
  /** The viewer in use now. It is replaced when 3D starts, so read it at every call. */
  readonly current: ModelViewer;
  /** Translate the explanation shown without 3D. */
  render(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** `restarted` runs when 3D starts after the fallback was shown: the new viewer knows nothing of the page's state. */
export function setUpViewer(restarted: (viewer: ModelViewer) => void): ViewerSetup {
  let viewer: ModelViewer;
  let noViewer: NoViewer | null = null;
  /** While the three.js chunk loads: keeps the latest state for the real viewer. */
  let pending: PendingViewer | null = null;
  /** One start at a time: a second click on the fallback's retry must not build two viewers. */
  let starting = false;
  /** Why the last start failed: no WebGL, the viewer's files did not load, or it could not start. */
  let failure: { reason: 'no-webgl' | 'load' | 'start'; error?: unknown } = { reason: 'no-webgl' };

  async function startViewer(): Promise<boolean> {
    if (starting) return false;
    starting = true;
    try {
      // ?no3d simulates a browser without WebGL, to check the fallback
      if (new URLSearchParams(location.search).has('no3d') || !webglAvailable()) {
        failure = { reason: 'no-webgl' };
        return false;
      }
      // three.js is most of the old main bundle, so it loads in its own chunk and the page
      // paints first; what the app builds and sets meanwhile waits in the pending viewer
      failure = { reason: 'load' };
      const { Viewer } = await import('./viewer');
      failure = { reason: 'start' };
      const v = new Viewer($('viewport'));
      viewer = v;
      if (pending) {
        pending.replay(v);
        pending = null;
      }
      return true;
    } catch (error) {
      failure.error = error;
      return false;
    } finally {
      starting = false;
    }
  }

  /** No 3D in this browser: explain how to turn it on; settings and downloads still work. */
  function showNoViewer(): void {
    trackProblem('no-3d', { reason: failure.reason }, failure.error);
    noViewer?.remove();
    // the retry below re-applies everything from the page's own state, so nothing is kept
    pending = null;
    const fam = browserFamily();
    const steps: string[] = [];
    for (let i = 1; i <= 4 && t(`ui.noWebgl.${fam}.${i}`) !== `ui.noWebgl.${fam}.${i}`; i++)
      steps.push(t(`ui.noWebgl.${fam}.${i}`));
    viewer = noViewer = new NoViewer(
      $('viewport'),
      {
        title: t('ui.noWebglTitle'),
        body: t('ui.noWebgl'),
        howTitle: t('ui.noWebglHow'),
        steps,
        retry: t('ui.noWebglRetry'),
      },
      () => {
        void startViewer().then((ok) => {
          if (!ok) return;
          noViewer?.remove();
          noViewer = null;
          document.body.classList.remove('no-3d');
          restarted(viewer);
        });
      },
    );
    document.body.classList.add('no-3d');
  }

  // the worker can return the first build before the viewer chunk has loaded, and the toggles
  // restored from the last visit apply at once: both land in the pending viewer and are
  // replayed on the real one when it is ready
  viewer = pending = new PendingViewer();
  void startViewer().then(async (ok) => {
    if (ok || (failure.reason === 'load' && (await reloadIfOutdated()))) return;
    showNoViewer();
  });

  return {
    get current() {
      return viewer;
    },
    render() {
      if (noViewer) showNoViewer();
    },
  };
}
