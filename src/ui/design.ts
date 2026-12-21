// The switch between this design and the classic one: the app as it was before the
// redesign, built from a frozen tag into /classic/ (scripts/build-classic.sh). The
// choice is stored under `design`; the inline script in index.html sends a visitor who
// chose classic there before the page paints, and the classic page's bar comes back here.
import { languageFromPath } from '../i18n';
import { track } from '../track';

const $ = (id: string) => document.getElementById(id)!;

const DESIGN_KEY = 'design';
const INTRO_KEY = 'designIntroSeen';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice lasts this visit */
  }
}

/** The shape pages the classic build has (English only); any other page maps to its language's home. The inline script in index.html repeats this list. */
const CLASSIC_SHAPE_PAGES = new Set([
  'lithophane-box',
  'lithophane-frame',
  'lithophane-ball-lamp',
  'lithophane-lampshade',
  'lithophane-ornament',
  'lithophane-heart',
  'lithophane-lamp',
]);

/** The classic page for this page, carrying the share hash so the shape and its settings come along. */
export function classicUrl(path = location.pathname, hash = location.hash): string {
  const slug = /^\/([^/]+)\/$/.exec(path)?.[1];
  if (slug && CLASSIC_SHAPE_PAGES.has(slug)) return `/classic/${slug}/${hash}`;
  const lang = languageFromPath(path);
  return `/classic/${lang ? `${lang}/` : ''}${hash}`;
}

// Umami events: how many see the popup, and who switches from where. Continued use of
// classic shows as page views under /classic/, which the classic pages count themselves.
function useClassic(from: string): void {
  track('design-classic', { from });
  store(DESIGN_KEY, 'classic');
  location.assign(classicUrl());
}

/**
 * The menu entry, and once per browser the popup that introduces the new design. The popup
 * only shows to a returning visitor (the inline script saw stored data before the app wrote
 * any): someone on a first visit never knew the old design, so it is marked seen silently.
 */
/** Returns whether the popup opens this time, so nothing else asks for attention at the same moment. */
export function wireDesign(returning: boolean): boolean {
  const dialog = $('designIntro') as HTMLDialogElement;
  $('designIntroOk').addEventListener('click', () => {
    track('design-new', { from: 'popup' });
    dialog.close();
  });
  $('designClassic').addEventListener('click', () => useClassic('popup'));
  for (const el of document.querySelectorAll<HTMLElement>('.menu-classic'))
    el.addEventListener('click', () => useClassic('menu'));
  if (read(INTRO_KEY)) return false;
  store(INTRO_KEY, '1');
  if (!returning) return false;
  dialog.showModal();
  // Umami loads deferred, after this runs: count the popup once it is there
  if (document.readyState === 'complete') track('design-intro', {});
  else addEventListener('load', () => track('design-intro', {}), { once: true });
  return true;
}
