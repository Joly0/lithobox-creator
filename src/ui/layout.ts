// The responsive layout: the split between preview and settings where the app stacks in one
// column, the folded preview, and an app height that stays put while a phone's browser bars move.
import { t } from '../i18n';
import { COMPACT_QUERY, TABLET_QUERY } from './breakpoints';

export interface Layout {
  /** Fit the preview to its share again, after the space around it changed (a status row, say). */
  applyShare(): void;
  /** Translate the handle and the fold buttons. */
  render(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function wireLayout(): Layout {
  // The handle between the preview and the settings shares the screen between them. The
  // preview's height is kept as a share of the room both have, so it still fits after the
  // phone turns. Dragged near the top the preview folds to a thin strip (a tap opens it again),
  // near the bottom the settings close. Remembered in this browser.
  // The two queries come from src/ui/breakpoints.ts (compact and stacked tablet), so the
  // CSS and this logic can not drift apart; test/breakpoints.test.ts checks the match.
  const compact = matchMedia(COMPACT_QUERY);
  const tablet = matchMedia(TABLET_QUERY);
  // the splitter works wherever the app stacks in one column
  const stacked = { matches: () => compact.matches || tablet.matches };
  const splitter = $('splitter');
  let share: number | null = null; // null: the stylesheet's default height

  /** Height the preview and the settings share: the column minus the bar, the handle, the stage's border and the status rows. */
  function room(): number {
    const layout = document.querySelector('.layout')!.getBoundingClientRect().height;
    // the status line and the failure alert live in the stage too, so the preview must leave room for them
    const statusRows = $('status').offsetHeight + $('statusError').offsetHeight;
    return (
      layout - document.querySelector<HTMLElement>('.outbar')!.offsetHeight - splitter.offsetHeight - 1 - statusRows
    );
  }

  function applyShare(): void {
    const closed = stacked.matches() && share !== null && share >= 1;
    document.body.classList.toggle('settings-closed', closed);
    $('viewport').style.height =
      stacked.matches() && share !== null ? `${Math.round(Math.min(1, share) * room())}px` : '';
  }

  function foldPreview(folded: boolean): void {
    document.body.classList.toggle('preview-folded', folded);
    $('foldPreview').setAttribute('aria-expanded', String(!folded));
    $('foldPreview').title = t(folded ? 'ui.previewShow' : 'ui.previewHide');
  }

  function saveSplit(): void {
    try {
      localStorage.setItem('previewFolded', document.body.classList.contains('preview-folded') ? '1' : '');
      localStorage.setItem('previewShare', share === null ? '' : String(share));
    } catch {
      /* private mode */
    }
  }

  /** Ends a drag or a key press at height h: snaps to folded or to closed settings near the ends. */
  function settle(h: number): void {
    const r = room();
    if (h < 80) {
      share = null;
      foldPreview(true);
    } else share = r - h < 80 ? 1 : h / r;
    applyShare();
    saveSplit();
  }

  $('previewFold').addEventListener('click', () => {
    share = null;
    foldPreview(true);
    applyShare();
    saveSplit();
    $('foldPreview').focus();
  });

  $('foldPreview').addEventListener('click', () => {
    share = null;
    foldPreview(false);
    applyShare();
    saveSplit();
  });

  splitter.addEventListener('pointerdown', (e) => {
    const folded = document.body.classList.contains('preview-folded');
    const startY = e.clientY;
    const startH = folded ? 0 : $('viewport').getBoundingClientRect().height;
    if (folded) foldPreview(false);
    document.body.classList.remove('settings-closed');
    splitter.setPointerCapture(e.pointerId);
    let h = startH;
    const move = (m: PointerEvent) => {
      h = Math.max(0, Math.min(room(), startH + m.clientY - startY));
      $('viewport').style.height = `${Math.round(h)}px`;
    };
    const up = () => {
      splitter.removeEventListener('pointermove', move);
      splitter.removeEventListener('pointerup', up);
      splitter.removeEventListener('pointercancel', up);
      settle(h);
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', up);
    splitter.addEventListener('pointercancel', up);
  });

  splitter.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const folded = document.body.classList.contains('preview-folded');
    if (folded) foldPreview(false);
    const h = folded ? 0 : $('viewport').getBoundingClientRect().height;
    settle(h + (e.key === 'ArrowDown' ? 1 : -1) * room() * 0.1);
  });

  // The app shell uses svh with a vh fallback, so toolbar-only resizes should leave it unchanged.
  // Some mobile browsers still change that measured height during a scroll. Keep the applied pixel
  // height while scrolled, but leave the pending measurement untouched so a real change applies at
  // the top. Catch up an off-screen resize as soon as any part of the app returns.
  const app = $('app');
  const learn = $('learn');
  const heightProbe = document.createElement('div');
  heightProbe.style.cssText =
    'position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;height:100vh;height:100svh';
  heightProbe.setAttribute('aria-hidden', 'true');
  document.body.append(heightProbe);
  let lastResizeWidth = window.innerWidth;
  // A restored mobile tab can briefly report zero viewport units and a zero window height at
  // startup. Never pin such a height: without the pin the CSS svh rule sizes the app once the
  // window has one, and the first positive measurement is applied even while scrolled.
  const startHeight = heightProbe.clientHeight || window.innerHeight;
  let lastResizeHeight = startHeight;
  let catchUpResize = false;
  function setStableHeight(height: number): void {
    app.style.height = `${height}px`;
    learn.style.minHeight = `${height}px`;
  }
  if (startHeight > 0) setStableHeight(startHeight);
  function resizePreview(e?: Event): void {
    const bounds = app.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) {
      if (e?.type === 'resize') catchUpResize = true;
      return;
    }
    const height = heightProbe.clientHeight;
    if (height === 0) return;
    if (!catchUpResize && window.innerWidth === lastResizeWidth && height === lastResizeHeight) return;
    if (!catchUpResize && window.innerWidth === lastResizeWidth && lastResizeHeight > 0 && window.scrollY > 0) return;
    catchUpResize = false;
    lastResizeWidth = window.innerWidth;
    lastResizeHeight = height;
    setStableHeight(height);
    applyShare();
  }

  addEventListener('resize', resizePreview);
  addEventListener('scroll', resizePreview, { passive: true });
  compact.addEventListener('change', applyShare);
  tablet.addEventListener('change', applyShare);
  try {
    foldPreview(localStorage.getItem('previewFolded') === '1');
    const s = parseFloat(localStorage.getItem('previewShare') ?? '');
    share = Number.isFinite(s) ? s : null;
  } catch {
    foldPreview(false);
  }
  applyShare();

  return {
    applyShare,
    render() {
      $('previewFold').title = t('ui.previewHide');
      $('foldPreview').title = t(
        document.body.classList.contains('preview-folded') ? 'ui.previewShow' : 'ui.previewHide',
      );
      splitter.setAttribute('aria-label', t('ui.splitter'));
      splitter.title = t('ui.splitter');
    },
  };
}
