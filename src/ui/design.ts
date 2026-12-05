// The switch between this design and the classic one: the app as it was before the
// redesign, built from a frozen tag into /classic/ (scripts/build-classic.sh). The
// choice is stored under `design`; the inline script in index.html sends a visitor who
// chose classic there before the page paints, and the classic page's bar comes back here.
import { languageFromPath } from '../i18n';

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

/** The classic page for this page's language, carrying the share hash so the design comes along. */
export function classicUrl(path = location.pathname, hash = location.hash): string {
  const lang = languageFromPath(path);
  return `/classic/${lang ? `${lang}/` : ''}${hash}`;
}

function useClassic(): void {
  store(DESIGN_KEY, 'classic');
  location.assign(classicUrl());
}

/**
 * The menu entry, and once per browser the popup that introduces the new design. The popup
 * only shows to a returning visitor (the inline script saw stored data before the app wrote
 * any): someone on a first visit never knew the old design, so it is marked seen silently.
 */
export function wireDesign(returning: boolean): void {
  const dialog = $('designIntro') as HTMLDialogElement;
  $('designIntroOk').addEventListener('click', () => dialog.close());
  $('designClassic').addEventListener('click', useClassic);
  for (const el of document.querySelectorAll<HTMLElement>('.menu-classic')) el.addEventListener('click', useClassic);
  if (read(INTRO_KEY)) return;
  store(INTRO_KEY, '1');
  if (returning) dialog.showModal();
}
