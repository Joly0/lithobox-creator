// The controls that change how the model is drawn: explode, section, edges, the hidden parts
// and re-centre, the View menu that holds most of them, and their state kept between visits.
// The lamp and the print view also need photos and builds, so main.ts handles those two.
import type { BuildResult } from '../core/types';
import { COMPACT_QUERY } from './breakpoints';
import { hiddenParts, isLamp, isLithophane } from './hidden';
import type { ViewerSetup } from './viewerSetup';

interface ViewControlsHost {
  viewer: Pick<ViewerSetup, 'current'>;
  /** The last finished build, if any. */
  lastBuild(): BuildResult | null;
}

export interface ViewControls {
  /** Hide or show the lithophanes and the lamp; re-applied after every build. */
  applyGhosts(): void;
  /** Hide the view controls that change nothing for the parts of the current shape. */
  showFor(result: BuildResult | null): void;
  /** Set a viewer that just started to what the controls say. */
  reapply(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function wireViewControls({ viewer, lastBuild }: ViewControlsHost): ViewControls {
  $<HTMLInputElement>('explode').addEventListener('input', (e) =>
    viewer.current.setExplode(+(e.target as HTMLInputElement).value),
  );
  $<HTMLInputElement>('section').addEventListener('change', (e) =>
    viewer.current.setSection((e.target as HTMLInputElement).checked),
  );
  function applyGhosts(): void {
    const last = lastBuild();
    viewer.current.setHidden(
      last
        ? hiddenParts(last.parts, $<HTMLInputElement>('ghosts').checked, $<HTMLInputElement>('showLamp').checked)
        : [],
    );
  }
  $<HTMLInputElement>('ghosts').addEventListener('change', applyGhosts);
  $<HTMLInputElement>('showLamp').addEventListener('change', applyGhosts);
  $<HTMLInputElement>('edges').addEventListener('change', (e) =>
    viewer.current.setEdges((e.target as HTMLInputElement).checked),
  );
  $('frame').addEventListener('click', () => viewer.current.frame());

  const tools = document.querySelector<HTMLElement>('.tools')!;
  const viewMenu = $<HTMLElement>('viewMenu');
  const viewToggle = $<HTMLButtonElement>('viewToggle');
  const explodeTool = document.querySelector<HTMLElement>('.tool-explode')!;
  const showLampTool = $('showLamp').closest('label')!;
  const ghostsTool = $('ghosts').closest('label')!;

  function showFor(r: BuildResult | null): void {
    const parts = (r?.parts ?? []).filter((p) => !p.printOnly);
    // a one-part shape has nothing to pull apart
    explodeTool.hidden = !parts.some((p) => p.explode.some((v) => Math.abs(v) > 0.001));
    // no preview lamp, nothing to hide
    showLampTool.hidden = !parts.some(isLamp);
    // hiding every lithophane only makes sense while something else is left standing
    ghostsTool.hidden = !(parts.some(isLithophane) && parts.some((p) => !isLithophane(p)));
  }
  showFor(null);

  // On a phone the explode slider lives inside the View menu; on a wider preview it is
  // inline in the toolbar. Moving the same input keeps its id and its saved state.
  const compactToolbar = matchMedia(COMPACT_QUERY);
  function placeExplode(): void {
    const host = compactToolbar.matches ? viewMenu : tools;
    if (explodeTool.parentElement === host) return;
    if (compactToolbar.matches) viewMenu.prepend(explodeTool);
    else tools.insertBefore(explodeTool, viewToggle);
  }

  /** The menu is fixed: above the toolbar, left of the Rate tab and inside the preview's height. */
  function positionViewMenu(): void {
    const r = viewToggle.getBoundingClientRect();
    const preview = $('viewport').getBoundingClientRect();
    const tab = document.getElementById('rateTab');
    let right = Math.max(8, window.innerWidth - r.right);
    if (tab) {
      const box = tab.getBoundingClientRect();
      // the tab stays on the preview's right edge: never slide the menu under it
      if (box.width > 0 && getComputedStyle(tab).display !== 'none')
        right = Math.max(right, window.innerWidth - box.left + 8);
    }
    const width = Math.max(180, Math.min(280, window.innerWidth - right - 8));
    viewMenu.style.width = `${width}px`;
    viewMenu.style.right = `${right}px`;
    viewMenu.style.bottom = `${window.innerHeight - r.top + 8}px`;
    viewMenu.style.maxHeight = `${Math.max(120, r.top - preview.top - 4)}px`;
  }

  function setViewMenu(open: boolean): void {
    viewMenu.hidden = !open;
    viewToggle.setAttribute('aria-expanded', String(open));
    if (open) positionViewMenu();
  }

  viewToggle.addEventListener('click', () => {
    setViewMenu(viewToggle.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('click', (e) => {
    if (!viewMenu.hidden && !viewMenu.contains(e.target as Node) && !viewToggle.contains(e.target as Node))
      setViewMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || viewMenu.hidden) return;
    e.preventDefault();
    setViewMenu(false);
    viewToggle.focus();
  });
  window.addEventListener('resize', () => {
    if (!viewMenu.hidden) positionViewMenu();
  });
  compactToolbar.addEventListener('change', () => {
    placeExplode();
    setViewMenu(false);
  });
  placeExplode();

  return {
    applyGhosts,
    showFor,
    reapply() {
      viewer.current.setExplode(+$<HTMLInputElement>('explode').value);
      viewer.current.setSection($<HTMLInputElement>('section').checked);
      viewer.current.setEdges($<HTMLInputElement>('edges').checked);
      applyGhosts();
    },
  };
}

const VIEW_KEY = 'viewToggles';

/**
 * The view's toggles are also kept in this browser: Firefox brings them back only on a plain
 * reload, not a hard one or a fresh visit. Call it before replayRestored, which then applies them.
 */
export function keepViewToggles(inputs: HTMLInputElement[]): void {
  const viewToggles = inputs.filter((el) => el.type === 'checkbox' && el.closest('.tools, .view-menu'));
  try {
    const kept = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') as Record<string, boolean>;
    for (const el of viewToggles) if (typeof kept[el.id] === 'boolean') el.checked = kept[el.id];
  } catch {
    /* private mode, or nothing kept yet */
  }
  for (const el of viewToggles)
    el.addEventListener('change', () => {
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(Object.fromEntries(viewToggles.map((x) => [x.id, x.checked]))));
      } catch {
        /* private mode */
      }
    });
}
