import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { languageFromPath, languages } from '../src/i18n';
import { getShape } from '../src/shapes';
import { localizePage, SHAPE_PAGES, shapeFromPath, shapePage } from '../src/i18n/pages';

const html = readFileSync('index.html', 'utf8');
const dict = (lang: string) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'));

describe('language pages', () => {
  it('translates the head and intro of the German page', () => {
    const de = localizePage(html, 'de', dict('de'));
    expect(de).toContain('<html lang="de">');
    expect(de).toContain('<link rel="canonical" href="https://lithobox.app/de/" />');
    expect(de).toContain('<meta property="og:url" content="https://lithobox.app/de/" />');
    expect(de).toContain(`>${dict('de')['seo.intro']}</p>`);
    expect(de).not.toContain(dict('en')['seo.intro']);
    // the nav labels, shape links and noscript text are translated too
    expect(de).toContain(`>${dict('de')['seo.nav.makers']}</span>`);
    expect(de).toContain(`>${dict('de')['seo.nav.arc']}</a>`);
    expect(de).toContain(`>${dict('de')['seo.noscript']}</p>`);
    expect(de).not.toContain('>Lithophane makers:</span>');
    expect(de).not.toContain('>Languages:</span>');
    // the alternate links stay the same on every page
    expect(de).toContain('<link rel="alternate" hreflang="en" href="https://lithobox.app/" />');
  });

  it('leads every home page title with the keyword', () => {
    for (const lang of languages) {
      const title = dict(lang)['app.pageTitle'];
      expect(title, lang).toContain('| Lithobox Creator');
      expect(title.startsWith('Lithobox Creator'), lang).toBe(false);
    }
    expect(html).toContain(`<title data-seo="app.pageTitle">${dict('en')['app.pageTitle']}</title>`);
  });

  it('has the nav and noscript strings in every language', () => {
    const keys = [
      'seo.nav.makers',
      'seo.nav.languages',
      'seo.nav.box',
      'seo.nav.frame',
      'seo.nav.cylinder',
      'seo.nav.arc',
      'seo.nav.polygon',
      'seo.nav.ball',
      'seo.nav.shade',
      'seo.nav.ornament',
      'seo.nav.heart',
      'seo.noscript',
      'seo.noscript.links',
    ];
    for (const lang of languages) for (const key of keys) expect(dict(lang)[key], `${lang} ${key}`).toBeTruthy();
  });

  it('builds every language and points built assets one folder up', () => {
    const built = html.replace('href="/favicon.svg"', 'href="./favicon.svg"');
    for (const lang of languages.filter((l) => l !== 'en')) {
      expect(localizePage(built, lang, dict(lang))).toContain('href="../favicon.svg"');
    }
  });

  it('reads the language from a page address', () => {
    expect(languageFromPath('/de/')).toBe('de');
    expect(languageFromPath('/repo/fr/')).toBe('fr');
    expect(languageFromPath('/')).toBeNull();
    expect(languageFromPath('/en/')).toBeNull();
    expect(languageFromPath('/xx/')).toBeNull();
  });

  it('links every shape page and language from the About panel', () => {
    const about = html.slice(html.indexOf('<details class="about"'), html.indexOf('</details>', html.indexOf('<details class="about"')));
    for (const page of SHAPE_PAGES) expect(about).toContain(`href="https://lithobox.app/${page.slug}/"`);
    for (const lang of languages) expect(about).toContain(`href="https://lithobox.app/${lang === 'en' ? '' : `${lang}/`}"`);
  });

  it('builds each shape page with its own texts and no language alternates', () => {
    const en = dict('en');
    for (const page of SHAPE_PAGES) {
      expect(getShape(page.shape).id, page.slug).toBe(page.shape);
      expect(shapeFromPath(`/${page.slug}/`)).toBe(page.shape);
      const out = shapePage(html, page, en);
      expect(out).toContain(`<link rel="canonical" href="https://lithobox.app/${page.slug}/" />`);
      expect(out).toContain(`>${page.texts['seo.intro']}</p>`);
      expect(out).toContain(`>${page.texts['seo.shapes']}</p>`);
      expect(out).toContain(`>${page.texts['seo.features']}</p>`);
      expect(out).not.toContain(`>${en['seo.features']}</p>`);
      expect(out).not.toContain('hreflang');
    }
    expect(shapeFromPath('/')).toBeNull();
    expect(shapeFromPath('/de/')).toBeNull();
  });

  it('gives every shape page its own shapes and features text', () => {
    const en = dict('en');
    const shapes = SHAPE_PAGES.map((page) => page.texts['seo.shapes']);
    const features = SHAPE_PAGES.map((page) => page.texts['seo.features']);
    expect(new Set(shapes).size).toBe(SHAPE_PAGES.length);
    expect(new Set(features).size).toBe(SHAPE_PAGES.length);
    expect(shapes).not.toContain(en['seo.shapes']);
    expect(features).not.toContain(en['seo.features']);
  });

  it('lists every shape page in the sitemap', () => {
    const sitemap = readFileSync('public/sitemap.xml', 'utf8');
    for (const page of SHAPE_PAGES) expect(sitemap, page.slug).toContain(`https://lithobox.app/${page.slug}/`);
  });
});
