import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { languageFromPath, languages } from '../src/i18n';
import { getShape } from '../src/shapes';
import { HOME_IMAGE, localizePage, notFoundPage, SHAPE_PAGES, shapeFromPath, shapePage, SITE, sitemapXml } from '../src/i18n/pages';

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

  it('links every shape page and language from the content footer, and keeps About short', () => {
    const start = html.indexOf('<footer class="learn-footer">');
    const footer = html.slice(start, html.indexOf('</footer>', start));
    for (const page of SHAPE_PAGES) expect(footer).toContain(`href="https://lithobox.app/${page.slug}/"`);
    for (const lang of languages) expect(footer).toContain(`href="https://lithobox.app/${lang === 'en' ? '' : `${lang}/`}"`);
    // the About panel no longer repeats the intro or carries an h1, and links to the content
    const about = html.slice(html.indexOf('<details class="about"'), html.indexOf('</details>', html.indexOf('<details class="about"')));
    expect(about).not.toContain('<h1');
    expect(about).not.toContain(dict('en')['seo.intro']);
    expect(about).toContain('href="#learn"');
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
    const sitemap = sitemapXml('2026-11-22', languages);
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">');
    // one entry per page: one home page per language plus one per shape page, each with the commit date
    expect(sitemap.match(/<url>/g)!.length).toBe(languages.length + SHAPE_PAGES.length);
    const slice = (after: string) => sitemap.slice(sitemap.indexOf(after)).slice(0, sitemap.slice(sitemap.indexOf(after)).indexOf('</url>'));
    for (const lang of languages) {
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

  it('picks up a new locale in both the pages and the sitemap, from the same list', () => {
    // a new locale file would add a built page and a sitemap entry, alternates included
    const sitemap = sitemapXml('2026-11-22', [...languages, 'nl']);
    expect(sitemap).toContain('<url><loc>https://lithobox.app/nl/</loc><lastmod>2026-11-22</lastmod>');
    expect(sitemap).toContain('<xhtml:link rel="alternate" hreflang="nl" href="https://lithobox.app/nl/"/>');
  });

  it('keeps the home page hreflang list and the locale files in step', () => {
    // the sitemap's home entries are the built language pages; the HTML alternates must name them all
    const hreflangs = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)"/g)].map((m) => m[1]).filter((lang) => lang !== 'x-default');
    expect([...hreflangs].sort()).toEqual(languages);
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

  it('keeps &, quotes and < raw in the JSON-LD', () => {
    // inside a script no HTML entities are decoded, so the JSON must carry the raw text
    const raw = localizePage(html, 'de', { ...dict('de'), 'seo.heading': 'Leuchtboxen & Lampen "XL" <3' });
    const app = jsonLd(raw).find((node) => node["@type"] === 'WebApplication')!;
    expect(app["name"]).toBe('Leuchtboxen & Lampen "XL" <3');
    expect(app["description"]).toBe(dict('de')['seo.description']);
    // the < is JSON-escaped in the script text, so a </script> inside a string cannot close the tag
    expect(raw).toContain('Leuchtboxen & Lampen \\"XL\\" \\u003c3');
    // and the other JSON-LD texts still fail loudly when a locale misses them
    expect(() => localizePage(html, 'de', { ...dict('de'), 'seo.heading': '' })).toThrow('https://lithobox.app/de/ has no seo.heading');
  });

  it('keeps a breadcrumb list off the home pages and gives shape pages Home then the shape', () => {
    // the organization node stays next to the application on every page
    const nodes = jsonLd(localizePage(html, 'de', dict('de')));
    const org = nodes.find((node) => node["@type"] === 'Organization')!;
    expect(org["name"]).toBe('Lithobox');
    expect(org["url"]).toBe('https://lithobox.app/');
    expect(org["logo"]).toBe('https://lithobox.app/apple-touch-icon.png');
    expect(org["sameAs"]).toEqual(['https://github.com/Joly0/lithobox-creator']);
    // a home page has no visible breadcrumb, so it has no BreadcrumbList node
    expect(localizePage(html, 'de', dict('de'))).not.toContain('BreadcrumbList');
    expect(html).not.toContain('BreadcrumbList');
    // a shape page shows Home then the shape, and carries the matching structured data
    for (const page of SHAPE_PAGES) {
      const out = shapePage(html, page, dict('en'));
      const crumb = jsonLd(out).find((node) => node["@type"] === 'BreadcrumbList') as { itemListElement: Array<Record<string, unknown>> } | undefined;
      expect(crumb, page.slug).toBeTruthy();
      expect(crumb!.itemListElement).toHaveLength(2);
      expect(crumb!.itemListElement[0]).toMatchObject({ '@type': 'ListItem', position: 1, name: 'Home', item: SITE });
      expect(crumb!.itemListElement[1]).toMatchObject({ '@type': 'ListItem', position: 2, name: page.texts['seo.heading'], item: `${SITE}${page.slug}/` });
      expect(out).toContain('class="breadcrumb"');
      expect(out).toContain('>Home</a>');
    }
  });

  it('builds an unindexed 404 page with the stylesheet and a link to every page', () => {
    const page = notFoundPage('/assets/x.css');
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(page).toContain('<link rel="stylesheet" crossorigin href="/assets/x.css" />');
    expect(page).toContain(`<a href="${SITE}">lithobox.app</a>`);
    for (const p of SHAPE_PAGES) expect(page, p.slug).toContain(`href="${SITE}${p.slug}/"`);
  });
});

describe('crawlable content section', () => {
  const en = dict('en');
  /** Every built page: the English source, the other language homes, then the English shape pages. */
  const pages = [
    { url: SITE, html },
    ...languages.filter((lang) => lang !== 'en').map((lang) => ({ url: `${SITE}${lang}/`, html: localizePage(html, lang, dict(lang)) })),
    ...SHAPE_PAGES.map((page) => ({ url: `${SITE}${page.slug}/`, html: shapePage(html, page, en) })),
  ];
  const h1s = (page: string) => [...page.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => match[1].trim());

  it('gives every generated page exactly one h1', () => {
    for (const page of pages) {
      expect(h1s(page.html).length, page.url).toBe(1);
      expect(h1s(page.html)[0].length, page.url).toBeGreaterThan(10);
    }
  });

  it('puts a real 4:3 gallery image with size, lazy loading and a translated alt on every card', () => {
    for (const page of pages) {
      const cards = page.html.match(/<a class="learn-card"[\s\S]*?<\/a>/g) ?? [];
      expect(cards.length, page.url).toBe(SHAPE_PAGES.length);
      for (const card of cards) {
        const img = /<img\b[^>]*>/.exec(card)?.[0] ?? '';
        expect(img, page.url).toContain('width="1600"');
        expect(img, page.url).toContain('height="1200"');
        expect(img, page.url).toContain('loading="lazy"');
        expect(img, page.url).toMatch(/alt="[^"]{20,}"/);
        const src = /src="([^"]+)"/.exec(img)?.[1] ?? '';
        const file = src.replace(/^\.\.\//, '').replace(/^\.\//, '');
        expect(file, `${page.url} ${src}`).toMatch(/-gallery\.jpg$/);
        expect(existsSync(join('public', file)), `${page.url} ${src}`).toBe(true);
      }
    }
  });

  it('shows each shape page its own shape first in the gallery', () => {
    for (const page of SHAPE_PAGES) {
      const out = shapePage(html, page, en);
      const cards = [...out.matchAll(/<a class="learn-card"[^>]*data-shape-card="([^"]+)"/g)].map((match) => match[1]);
      expect(cards[0], page.slug).toBe(page.slug);
    }
  });

  it('writes different content and alt text per language', () => {
    const keys = ['content.step1.body', 'content.step2.body', 'content.step3.body', 'content.faq.light.a', 'content.shape.lithophane-box'];
    for (const key of keys) {
      const values = languages.map((lang) => dict(lang)[key]);
      for (const lang of languages) expect(dict(lang)[key], `${lang} ${key}`).toBeTruthy();
      expect(new Set(values).size, key).toBe(languages.length);
    }
    const alts = languages.map((lang) => dict(lang)['content.shape.lithophane-box.alt']);
    expect(new Set(alts).size).toBe(languages.length);
    // a built page carries its own language, not the English copy
    for (const lang of languages.filter((l) => l !== 'en')) {
      const out = localizePage(html, lang, dict(lang));
      expect(out).toContain(dict(lang)['content.step1.body']);
      expect(out).not.toContain(en['content.step1.body']);
      expect(out).toContain(`alt="${dict(lang)['content.shape.lithophane-box.alt']}"`);
    }
  });
});

describe('share images and the image sitemap', () => {
  const en = dict('en');
  /** Every built page: the language home pages, then the English shape pages, with the image each one owns. */
  const pages = [
    { url: `${SITE}`, lang: 'en', html, image: HOME_IMAGE, alt: en['seo.image.alt'] },
    ...languages.filter((lang) => lang !== 'en').map((lang) => ({
      url: `${SITE}${lang}/`,
      lang,
      html: localizePage(html, lang, dict(lang)),
      image: HOME_IMAGE,
      alt: dict(lang)['seo.image.alt'],
    })),
    ...SHAPE_PAGES.map((page) => ({
      url: `${SITE}${page.slug}/`,
      lang: 'en',
      html: shapePage(html, page, en),
      image: page.image,
      alt: page.texts['seo.image.alt'],
    })),
  ];
  const meta = (html: string, attr: string, name: string): string => {
    const value = new RegExp(`<meta ${attr}="${name}"( data-seo="[^"]+")? content="([^"]+)"`).exec(html)?.[2];
    expect(value, `${attr} ${name}`).toBeTruthy();
    return value!;
  };

  it('gives every page an absolute og:image and twitter:image that exists in public/img/', () => {
    for (const page of pages) {
      const share = `${SITE}img/${page.image}-share.jpg`;
      expect(page.image, page.url).toMatch(/^[a-z-]+$/);
      const og = meta(page.html, 'property', 'og:image');
      const tw = meta(page.html, 'name', 'twitter:image');
      // absolute, from the share image this page owns, and a real checked-in file
      expect(og, page.url).toBe(share);
      expect(tw, page.url).toBe(share);
      expect(og.startsWith(`${SITE}img/`), page.url).toBe(true);
      expect(existsSync(join('public/img', `${page.image}-share.jpg`)), `${page.url} file`).toBe(true);
      // the large summary card, so the image is not scaled down to a thumbnail
      expect(meta(page.html, 'name', 'twitter:card'), page.url).toBe('summary_large_image');
    }
  });

  it('sizes every page image and describes it in an alt text', () => {
    for (const page of pages) {
      expect(meta(page.html, 'property', 'og:image:width'), page.url).toBe('1200');
      expect(meta(page.html, 'property', 'og:image:height'), page.url).toBe('630');
      expect(meta(page.html, 'property', 'og:image:alt'), page.url).toBe(page.alt);
      expect(meta(page.html, 'name', 'twitter:image:alt'), page.url).toBe(page.alt);
      // every alt is descriptive (a bare image name would tell link scrapers nothing)
      expect(page.alt.length, page.url).toBeGreaterThan(20);
    }
    // all image:alt pairs are distinct, except the one real duplication: the root page and
    // the box shape page share the brand image, so their English alts must describe it alike
    expect(new Set(pages.map((p) => `${p.image}:${p.alt}`)).size).toBe(pages.length - 1);
    expect(SHAPE_PAGES.find((p) => p.image === HOME_IMAGE)!.texts['seo.image.alt']).toBe(en['seo.image.alt']);
  });

  it('adds the image nodes to the JSON-LD of every page', () => {
    for (const page of pages) {
      const graph = jsonLd(page.html);
      const app = graph.find((node) => node["@type"] === 'WebApplication')!;
      const share = `${SITE}img/${page.image}-share.jpg`;
      const gallery = `${SITE}img/${page.image}-gallery.jpg`;
      expect(app["image"], page.url).toEqual({ '@type': 'ImageObject', '@id': share, url: share, width: 1200, height: 630 });
      expect(app["screenshot"], page.url).toEqual({ '@type': 'ImageObject', url: gallery, width: 1600, height: 1200 });
      // primaryImageOfPage belongs to the page, not the application, and points at this page's share card
      expect(app["primaryImageOfPage"], page.url).toBeUndefined();
      const pageNode = graph.find((node) => node["@type"] === 'WebPage')!;
      expect(pageNode["url"], page.url).toBe(page.url);
      expect(pageNode["inLanguage"], page.url).toBe(page.lang);
      expect(pageNode["primaryImageOfPage"], page.url).toEqual({ '@id': share });
    }
  });

  it('lists the share and gallery images in the sitemap, absolute and checked in', () => {
    const sitemap = sitemapXml('2026-11-22', languages);
    expect(sitemap).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    // every image:loc is an absolute address of a real file
    const locs = [...sitemap.matchAll(/<image:loc>(https:\/\/lithobox\.app\/img\/([^<]+))<\/image:loc>/g)].map((m) => m[1]);
    expect(locs.length).toBe((languages.length + SHAPE_PAGES.length) * 2);
    for (const loc of locs) expect(existsSync(join('public/img', loc.slice(SITE.length + 4))), loc).toBe(true);
    // no deprecated image tags, only loc
    expect(sitemap).not.toMatch(/<image:(caption|title|license|geo_location)/);
    // the home pages carry the light box images, each shape page its own
    const slice = (after: string) => sitemap.slice(sitemap.indexOf(after)).slice(0, sitemap.slice(sitemap.indexOf(after)).indexOf('</url>'));
    const home = slice('<loc>https://lithobox.app/</loc>');
    expect(home).toContain(`<image:loc>${SITE}img/${HOME_IMAGE}-share.jpg</image:loc>`);
    expect(home).toContain(`<image:loc>${SITE}img/${HOME_IMAGE}-gallery.jpg</image:loc>`);
    for (const page of SHAPE_PAGES) {
      const entry = slice(`<loc>https://lithobox.app/${page.slug}/</loc>`);
      expect(entry, page.slug).toContain(`<image:loc>${SITE}img/${page.image}-share.jpg</image:loc>`);
      expect(entry, page.slug).toContain(`<image:loc>${SITE}img/${page.image}-gallery.jpg</image:loc>`);
    }
    // the image entries double, not drift: exactly the two images per url
    const boxEntry = slice('<loc>https://lithobox.app/</loc>');
    expect(boxEntry.match(/<image:image>/g)!.length).toBe(2);
  });
});
