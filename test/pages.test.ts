import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { languageFromPath, languages } from '../src/i18n';
import { getShape } from '../src/shapes';
import { HOME_LANGUAGES, localizePage, SHAPE_PAGES, shapeFromPath, shapePage, sitemapXml } from '../src/i18n/pages';

const html = readFileSync('index.html', 'utf8');
const dict = (lang: string) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'));

/** The @graph of a page's JSON-LD script. */
function jsonLd(page: string): Record<string, unknown>[] {
  const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(page);
  expect(match, 'JSON-LD script').toBeTruthy();
  return (JSON.parse(match![1]) as { '@graph': Record<string, unknown>[] })['@graph'];
}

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

  it('generates a sitemap from the page lists: every page once, a lastmod, alternates only on the home pages', () => {
    const sitemap = sitemapXml('2026-11-22');
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">');
    // one entry per page: five home pages plus one per shape page, each with the commit date
    expect(sitemap.match(/<url>/g)!.length).toBe(HOME_LANGUAGES.length + SHAPE_PAGES.length);
    const slice = (after: string) => sitemap.slice(sitemap.indexOf(after)).slice(0, sitemap.slice(sitemap.indexOf(after)).indexOf('</url>'));
    for (const lang of HOME_LANGUAGES) {
      const loc = lang === 'en' ? '<loc>https://lithobox.app/</loc>' : `<loc>https://lithobox.app/${lang}/</loc>`;
      const entry = slice(loc);
      expect(entry, loc).toContain('<lastmod>2026-11-22</lastmod>');
      // every home page carries the same hreflang alternates the HTML has, x-default included
      expect(entry, loc).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://lithobox.app/"/>');
      expect(entry, loc).toContain(`<xhtml:link rel="alternate" hreflang="${lang}" href="https://lithobox.app/${lang === 'en' ? '' : `${lang}/`}"/>`);
      expect(entry, loc).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://lithobox.app/"/>');
    }
    for (const page of SHAPE_PAGES) {
      const entry = slice(`<loc>https://lithobox.app/${page.slug}/</loc>`);
      expect(entry, page.slug).toContain('<lastmod>2026-11-22</lastmod>');
      // no language variants exist, so no alternates on a shape page
      expect(entry, page.slug).not.toContain('xhtml:link');
    }
  });

  it('rewrites the JSON-LD per page: the page url, one language and the page texts', () => {
    // the source page speaks for the English home page: its own url, one language
    const rootApp = jsonLd(html).find((node) => node["@type"] === 'WebApplication')!;
    expect(rootApp["url"]).toBe('https://lithobox.app/');
    expect(rootApp["inLanguage"]).toBe('en');
    expect(rootApp["name"]).toBe(dict('en')['seo.heading']);
    expect(rootApp["description"]).toBe(dict('en')['seo.description']);
    // and every generated copy speaks for its own page
    const de = jsonLd(localizePage(html, 'de', dict('de'))).find((node) => node["@type"] === 'WebApplication')!;
    expect(de["url"]).toBe('https://lithobox.app/de/');
    expect(de["inLanguage"]).toBe('de');
    expect(de["name"]).toBe(dict('de')['seo.heading']);
    expect(de["description"]).toBe(dict('de')['seo.description']);
    const page = SHAPE_PAGES[0];
    const shape = jsonLd(shapePage(html, page, dict('en'))).find((node) => node["@type"] === 'WebApplication')!;
    expect(shape["url"]).toBe(`https://lithobox.app/${page.slug}/`);
    expect(shape["inLanguage"]).toBe('en');
    expect(shape["name"]).toBe(page.texts['seo.heading']);
    expect(shape["description"]).toBe(page.texts['seo.description']);
  });

  it('names the organization next to the application and adds no breadcrumb node', () => {
    const nodes = jsonLd(localizePage(html, 'de', dict('de')));
    const org = nodes.find((node) => node["@type"] === 'Organization')!;
    expect(org["name"]).toBe('Lithobox');
    expect(org["url"]).toBe('https://lithobox.app/');
    expect(org["logo"]).toBe('https://lithobox.app/apple-touch-icon.png');
    expect(org["sameAs"]).toEqual(['https://github.com/Joly0/lithobox-creator']);
    // no page shows a visible breadcrumb yet, so there is no BreadcrumbList node
    const pageHtml = localizePage(html, 'de', dict('de'));
    const shapeHtml = shapePage(html, SHAPE_PAGES[0], dict('en'));
    expect(pageHtml).not.toContain('BreadcrumbList');
    expect(shapeHtml).not.toContain('BreadcrumbList');
  });
});
