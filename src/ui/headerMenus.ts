// The header: the language menu, the menu that holds the header's actions on small screens,
// and the About panel inside it. Only one menu is open at a time.
import { languageFromPath, languages, loadLanguage, setLanguage, t } from '../i18n';
import { shapeFromPath, shapePagePath } from '../i18n/pages';

export interface HeaderMenus {
  /** Show the current language on the button and in its menu. */
  render(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function wireHeaderMenus(): HeaderMenus {
  // Keep the crawlable links, but do not replace the design stored in the share hash.
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="#learn"]'))
    link.addEventListener('click', (e) => {
      e.preventDefault();
      closeMenus(); // the phone reaches it from the header menu
      $('learn').scrollIntoView();
      $('learn').focus({ preventScroll: true });
    });

  // ------------------------------------------------------------ language
  // The language button shows the current code and opens a menu of the languages. Choosing
  // one does exactly what the old select did: translate, remember it, and rewrite the path.
  const langButton = $<HTMLButtonElement>('langButton');
  const langMenu = $<HTMLDivElement>('langMenu');
  const langNames = new Map<string, string>();
  async function chooseLanguage(l: string): Promise<void> {
    closeMenus();
    try {
      await loadLanguage(l);
    } catch {
      return; // offline: stay in the current language rather than half-switch
    }
    setLanguage(l);
    try {
      localStorage.setItem('lang', l);
    } catch {
      /* private mode */
    }
    // move to that language's page, so a reload or a link keeps it
    const path = location.pathname;
    const shape = shapeFromPath(path);
    if (shape) {
      // a shape page has its own address per language: keep the shape, go to its page there
      const target = shapePagePath(shape, l);
      if (!target) return;
      const withoutSlug = path.replace(/[^/]+\/$/, '');
      const langFolder = languageFromPath(withoutSlug);
      const root = langFolder ? withoutSlug.slice(0, -langFolder.length - 1) : withoutSlug;
      const next = root + target.slice(1) + location.hash;
      if (next !== path + location.hash) location.assign(next);
      return;
    }
    if (path.endsWith('/')) {
      const root = languageFromPath(path) ? path.slice(0, -3) : path;
      history.replaceState(null, '', root + (l === 'en' ? '' : `${l}/`) + location.hash);
    }
  }
  for (const l of languages) {
    // each language in its own name: Deutsch, Français, ...
    let name = l.toUpperCase();
    try {
      const n = new Intl.DisplayNames([l], { type: 'language' }).of(l);
      if (n) name = n.charAt(0).toLocaleUpperCase(l) + n.slice(1);
    } catch {
      /* old browser: keep the code */
    }
    langNames.set(l, name);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-item';
    b.lang = l;
    b.textContent = name;
    b.addEventListener('click', () => {
      chooseLanguage(l).catch((error) => console.error('Could not switch language', error));
    });
    langMenu.append(b);
  }
  langButton.hidden = languages.length < 2;

  // ------------------------------------------------------------ header menus
  const menuToggle = $<HTMLButtonElement>('menuToggle');
  const headerMenu = $<HTMLDivElement>('headerMenu');
  function closeMenus(): void {
    for (const [button, menu] of [
      [langButton, langMenu],
      [menuToggle, headerMenu],
    ] as const) {
      button.setAttribute('aria-expanded', 'false');
      menu.hidden = true;
    }
  }
  function toggleMenu(button: HTMLButtonElement, menu: HTMLElement): void {
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open)
      [...menu.querySelectorAll<HTMLElement>('button, a, summary')].find((el) => el.offsetParent !== null)?.focus();
  }
  langButton.addEventListener('click', () => toggleMenu(langButton, langMenu));
  menuToggle.addEventListener('click', () => toggleMenu(menuToggle, headerMenu));
  document.addEventListener('click', (e) => {
    const target = e.target as Node;
    if (
      !headerMenu.contains(target) &&
      !menuToggle.contains(target) &&
      !langMenu.contains(target) &&
      !langButton.contains(target)
    )
      closeMenus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || (headerMenu.hidden && langMenu.hidden)) return;
    // About closes first, with focus back on its summary; see wireAbout
    if (!headerMenu.hidden && document.getElementById('about')!.hasAttribute('open')) return;
    const returnTo = headerMenu.hidden ? langButton : menuToggle;
    closeMenus();
    returnTo.focus();
  });
  for (const el of headerMenu.querySelectorAll<HTMLElement>('.menu-save'))
    el.addEventListener('click', () => {
      closeMenus();
      $('saveProject').click();
    });
  for (const el of headerMenu.querySelectorAll<HTMLElement>('.menu-open'))
    el.addEventListener('click', () => {
      closeMenus();
      $('projectOpen').click();
    });
  for (const el of headerMenu.querySelectorAll<HTMLElement>('.menu-changes'))
    el.addEventListener('click', () => {
      closeMenus();
      $('version').click();
    });
  headerMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenus));

  return {
    render() {
      const lang = document.documentElement.lang;
      const langName = langNames.get(lang) ?? lang.toUpperCase();
      $('langCode').textContent = lang.toUpperCase();
      langButton.setAttribute('aria-label', `${t('header.language')}: ${langName}`);
      for (const item of langMenu.querySelectorAll<HTMLElement>('.menu-item')) {
        if (item.getAttribute('lang') === lang) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
      }
    },
  };
}

/**
 * The About panel lies over the app: a click anywhere else closes it. Call this after
 * wireHeaderMenus, whose Escape leaves the open menu alone until About has closed.
 */
export function wireAbout(): void {
  const about = document.getElementById('about') as HTMLDetailsElement;
  const aboutSummary = about.querySelector('summary') as HTMLElement;
  document.addEventListener('click', (e) => {
    if (!about.contains(e.target as Node)) about.open = false;
  });
  // Escape closes it too, and puts focus back on the summary that opened it. A modal's own
  // Escape (the changes list or the feedback form) is left alone.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !about.open) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    about.open = false;
    aboutSummary.focus();
  });
}
