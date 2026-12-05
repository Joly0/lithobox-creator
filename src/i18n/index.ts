// Tiny i18n: one JSON dictionary per language in ./locales, `{name}` placeholders.
// To add a language, drop e.g. de.json next to en.json; it is picked up automatically.
// English ships with the page as every key's fallback; each other language is its own chunk,
// fetched by loadLanguage(), so a visitor downloads one or two dictionaries instead of all of them.
const english = import.meta.glob<Record<string, string>>('./locales/en.json', { eager: true, import: 'default' });
const loaders = import.meta.glob<Record<string, string>>('./locales/*.json', { import: 'default' });
const code = (path: string) => path.match(/([\w-]+)\.json$/)![1];
const pathOf = new Map(Object.keys(loaders).map((path) => [code(path), path]));

const dictionaries: Record<string, Record<string, string>> = { en: Object.values(english)[0] };

export const languages = [...pathOf.keys()].sort();

/** Fetch a language's dictionary once; call before setLanguage(). Unknown codes do nothing. */
export async function loadLanguage(lang: string): Promise<void> {
  const path = pathOf.get(lang);
  if (path && !dictionaries[lang]) dictionaries[lang] = await loaders[path]();
}
let current = 'en';
const listeners: (() => void)[] = [];

export function setLanguage(lang: string): void {
  if (!dictionaries[lang]) return;
  current = lang;
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

export function getLanguage(): string {
  return current;
}

export function onLanguageChange(fn: () => void): void {
  listeners.push(fn);
}

export function has(key: string): boolean {
  return key in (dictionaries[current] ?? {}) || key in dictionaries.en;
}

/** Settings other shapes borrow from the box keep the box's wording unless they have their own. */
const SHARED_SHAPE = 'box';

/** The key `shape.<shape>.<rest>`, or the box's one when this shape has no text of its own. */
export function shapeKey(shape: string, rest: string): string {
  const key = `shape.${shape}.${rest}`;
  return has(key) ? key : `shape.${SHARED_SHAPE}.${rest}`;
}

const numberFormats = new Map<string, Intl.NumberFormat>();

/** A number written the way the current language writes it (3.2 / 3,2). */
export function fmt(n: number): string {
  let f = numberFormats.get(current);
  if (!f) numberFormats.set(current, (f = new Intl.NumberFormat(current, { maximumFractionDigits: 2, useGrouping: false })));
  return f.format(n);
}

/** Translate; falls back to English, then to the key itself. Numbers follow the language. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const s = dictionaries[current]?.[key] ?? dictionaries.en?.[key] ?? key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => {
    if (!(k in vars)) return `{${k}}`;
    const v = vars[k];
    if (typeof v === 'number') return fmt(v);
    // numbers that were pre-formatted as text (e.g. "1.1") get the language's decimal mark
    return /^-?\d+\.\d+$/.test(v) ? fmt(parseFloat(v)) : v;
  });
}

/** The language a page address stands for, /de/ or /de/lithophanie-box/: the first language folder; null when there is none. */
export function languageFromPath(path: string): string | null {
  for (const folder of path.matchAll(/\/([a-z]{2})\//g)) {
    if (folder[1] !== 'en' && pathOf.has(folder[1])) return folder[1];
  }
  return null;
}

export function detectLanguage(): string {
  // a language page (/de/) wins: that is the language the visitor searched or clicked for
  const fromPath = languageFromPath(location.pathname);
  if (fromPath) return fromPath;
  const saved = (() => {
    try {
      return localStorage.getItem('lang');
    } catch {
      return null;
    }
  })();
  if (saved && pathOf.has(saved)) return saved;
  for (const l of navigator.languages ?? []) {
    const base = l.split('-')[0];
    if (pathOf.has(base)) return base;
  }
  return 'en';
}
