import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { languageFromPath, languages } from '../src/i18n';
import { getShape } from '../src/shapes';
import { shapeTexts } from '../src/i18n/shapepages';
import { guideLanguages, guidePage, guidesIndex, guidesIndexUrl, guidesSitemapEntries, guideTopicUrl, guideUrl, loadGuides, notFoundGuideLinks } from '../src/i18n/guides';
import { fillUiText, HOME_IMAGE, localizePage, notFoundPage, pageSlug, SHAPE_PAGES, shapeFromPath, shapePage, shapePagePath, shapePageUrl, SITE, sitemapXml } from '../src/i18n/pages';

const html = readFileSync('index.html', 'utf8');
const dict = (lang: string) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'));

/** Every shape page in every language, built the way the vite plugin builds them. */
const shapePages = languages.flatMap((lang) =>
  SHAPE_PAGES.map((page) => ({
    lang,
    page,
    url: shapePageUrl(page, lang),
    texts: shapeTexts(lang, page.textShape ?? page.shape),
    html: shapePage(html, page, lang, dict(lang), shapeTexts(lang, page.textShape ?? page.shape), languages),
  })),
);
/** Every built page: the language homes, then the shape pages in every language. */
const builtUrls = [languages.map((lang) => `${SITE}${lang === 'en' ? '' : `${lang}/`}`), shapePages.map((p) => p.url)].flat();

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
      'seo.breadcrumb.home',
    ];
    for (const lang of languages) for (const key of keys) expect(dict(lang)[key], `${lang} ${key}`).toBeTruthy();
  });

  it('builds every language and points built assets the right number of folders up', () => {
    const built = html.replace('href="/favicon.svg"', 'href="./favicon.svg"');
    // one folder down: the language homes, two folders down: the localized shape pages
    for (const lang of languages.filter((l) => l !== 'en')) {
      expect(localizePage(built, lang, dict(lang))).toContain('href="../favicon.svg"');
      const box = shapePage(built, SHAPE_PAGES[0], lang, dict(lang), shapeTexts(lang, SHAPE_PAGES[0].shape), languages);
      expect(box, `${lang} box`).toContain('href="../../favicon.svg"');
    }
  });

  it('reads the language from a page address, home or shape page', () => {
    expect(languageFromPath('/de/')).toBe('de');
    expect(languageFromPath('/repo/fr/')).toBe('fr');
    expect(languageFromPath('/de/lithophanie-zylinderlampe/')).toBe('de');
    expect(languageFromPath('/')).toBeNull();
    expect(languageFromPath('/lithophane-lamp/')).toBeNull();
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
});

describe('localized shape page addresses', () => {
  it('gives every shape a distinct localized ASCII slug per language', () => {
    for (const lang of languages.filter((l) => l !== 'en')) {
      const slugs = SHAPE_PAGES.map((page) => pageSlug(page, lang));
      // ASCII only, lowercase, hyphen separated: no umlauts, no accents, no percent encoding
      for (const slug of slugs) expect(slug, `${lang} ${slug}`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(new Set(slugs).size, lang).toBe(SHAPE_PAGES.length);
      // every page's own slug is the localized one, and the English slug stays where it is
      for (const page of SHAPE_PAGES) {
        expect(pageSlug(page, lang), lang).not.toBe(page.slug);
        expect(shapePageUrl(page, lang), lang).toBe(`${SITE}${lang}/${page.slugs[lang]}/`);
      }
    }
    for (const page of SHAPE_PAGES) expect(shapePageUrl(page, 'en'), page.slug).toBe(`${SITE}${page.slug}/`);
  });

  it('resolves a shape from its address in every language, and names the page path', () => {
    for (const page of SHAPE_PAGES) {
      expect(getShape(page.shape).id, page.slug).toBe(page.shape);
      for (const lang of languages) {
        const url = shapePageUrl(page, lang);
        expect(shapeFromPath(`/${url.slice(SITE.length)}`), url).toBe(page.shape);
        const canonical = SHAPE_PAGES.find((p) => p.shape === page.shape)!;
        expect(shapePagePath(page.shape, lang), url).toBe(shapePageUrl(canonical, lang).slice(SITE.length - 1));
      }
    }
    expect(shapeFromPath('/')).toBeNull();
    expect(shapeFromPath('/de/')).toBeNull();
    expect(shapePagePath('no-such-shape', 'de')).toBeNull();
  });

  it('opens the heart page as an ornament without taking the ornament page address', () => {
    const page = SHAPE_PAGES.find((p) => p.slug === 'lithophane-heart')!;
    expect(page.shape).toBe('ornament');
    expect(page.textShape).toBe('heart');
    expect(page.values).toEqual({ outline: 'heart', ornamentSize: 120, heartFlat: 25, ornamentStand: 'universal', lampKind: 'puck' });
    expect(shapePagePath('ornament', 'en')).toBe('/lithophane-ornament/');
  });
});

describe('shape pages', () => {
  it('builds every shape page in every language with its own texts and language', () => {
    expect(shapePages.map((p) => p.url).length).toBe(languages.length * SHAPE_PAGES.length);
    for (const entry of shapePages) {
      const { lang, url, texts, html: out } = entry;
      expect(out, url).toContain(`<html lang="${lang}">`);
      expect(out, url).toContain(`<link rel="canonical" href="${url}" />`);
      expect(out, url).toContain(`<title data-seo="app.pageTitle">${texts['app.pageTitle']}</title>`);
      expect(out, url).toContain(`>${texts['seo.intro']}</p>`);
      expect(out, url).toContain(`>${texts['seo.shapes']}</p>`);
      expect(out, url).toContain(`>${texts['seo.features']}</p>`);
      expect(out, url).toContain(`content="${texts['seo.image.alt']}"`);
      // not the language's generic home texts: every page carries its shape's own
      expect(out, url).not.toContain(`>${dict(lang)['seo.intro']}</p>`);
      expect(out, url).not.toContain(`>${dict(lang)['seo.features']}</p>`);
    }
  });

  it('carries the full hreflang set on every shape page in every language', () => {
    for (const entry of shapePages) {
      const { url, html: out } = entry;
      const links = [...out.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map((m) => [m[1], m[2]]);
      expect(links, url).toHaveLength(languages.length + 1);
      expect(Object.fromEntries(links)['x-default'], url).toBe(`${SITE}${entry.page.slug}/`);
      for (const lang of languages) {
        expect(Object.fromEntries(links)[lang], `${url} ${lang}`).toBe(shapePageUrl(entry.page, lang));
      }
      // the home cluster's alternates are gone: this page speaks for its own cluster only
      for (const l of languages) {
        expect(out, url).not.toContain(`<link rel="alternate" hreflang="${l}" href="${SITE}${l === 'en' ? '' : `${l}/`}" />`);
      }
    }
  });

  it('points every hreflang alternate at a page the build also writes', () => {
    for (const entry of shapePages) {
      const links = [...entry.html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map((m) => m[2]);
      for (const href of links) expect(builtUrls, `${entry.url} ${href}`).toContain(href);
    }
  });

  it('keeps the shape links of a localized page in that language', () => {
    for (const lang of languages.filter((l) => l !== 'en')) {
      const home = localizePage(html, lang, dict(lang));
      // the language home links each shape's localized page, with translated link text
      for (const page of SHAPE_PAGES) {
        expect(home, `${lang} home`).toContain(`href="${shapePageUrl(page, lang)}"`);
        expect(home, `${lang} home`).not.toContain(`href="${SITE}${page.slug}/"`);
      }
      const box = shapePages.find((p) => p.lang === lang && p.page.shape === 'box')!;
      // a localized shape page also points at the other shapes' pages in its language
      for (const page of SHAPE_PAGES) {
        expect(box.html, `${lang} box`).toContain(`href="${shapePageUrl(page, lang)}"`);
      }
      // the one English shape address left is the x-default alternate, which stays English
      const english = [...box.html.matchAll(/href="(https:\/\/lithobox\.app\/lithophane[a-z-]*\/)"/g)].map((m) => m[1]);
      expect(new Set(english), `${lang} box`).toEqual(new Set([`${SITE}${box.page.slug}/`]));
    }
  });

  it('gives every shape distinct texts, translated in every language', () => {
    for (const lang of languages) {
      const keys = ['seo.heading', 'seo.intro', 'seo.shapes', 'seo.features'] as const;
      for (const key of keys) {
        // no two shape pages share a body text, in any language
        const values = SHAPE_PAGES.map((page) => shapeTexts(lang, page.textShape ?? page.shape)[key]);
        expect(new Set(values).size, `${lang} ${key}`).toBe(SHAPE_PAGES.length);
      }
      // and none of them repeats the generic home sentences the About panel and homes carry
      for (const page of SHAPE_PAGES) {
        const own = shapeTexts(lang, page.textShape ?? page.shape);
        expect(own['seo.shapes'], `${lang} ${page.slug}`).not.toBe(dict(lang)['seo.shapes']);
        expect(own['seo.features'], `${lang} ${page.slug}`).not.toBe(dict(lang)['seo.features']);
      }
      // translated, not copies of the English page
      if (lang === 'en') continue;
      for (const page of SHAPE_PAGES) {
        const own = shapeTexts(lang, page.textShape ?? page.shape);
        expect(own['seo.heading'], `${lang} ${page.slug}`).not.toBe(shapeTexts('en', page.textShape ?? page.shape)['seo.heading']);
        expect(own['seo.intro'], `${lang} ${page.slug}`).not.toBe(shapeTexts('en', page.textShape ?? page.shape)['seo.intro']);
        expect(own['seo.description'], `${lang} ${page.slug}`).not.toBe(dict('en')['seo.description']);
      }
    }
  });

  it('generates a sitemap from the same lists: every page once, with its hreflang set and images', () => {
    const sitemap = sitemapXml('2026-11-22', languages);
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">');
    // one entry per page: every home page and every shape page in every language, each with the commit date
    expect(sitemap.match(/<url>/g)!.length).toBe(languages.length * (1 + SHAPE_PAGES.length));
    const entry = (loc: string) => {
      const slice = sitemap.slice(sitemap.indexOf(`<loc>${loc}</loc>`));
      expect(slice, loc).toBeTruthy();
      return slice.slice(0, slice.indexOf('</url>'));
    };
    for (const lang of languages) {
      const loc = `${SITE}${lang === 'en' ? '' : `${lang}/`}`;
      const home = entry(loc);
      expect(home, loc).toContain('<lastmod>2026-11-22</lastmod>');
      // every home page carries the same hreflang alternates the HTML has, x-default included
      expect(home, loc).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://lithobox.app/"/>');
      expect(home, loc).toContain(`<xhtml:link rel="alternate" hreflang="${lang}" href="${loc}"/>`);
      expect(home, loc).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://lithobox.app/"/>');
      // and no shape page alternates: only the shape page entries carry those
      expect(home, loc).not.toMatch(/<xhtml:link[^>]+\/lithophan/);
    }
    for (const p of shapePages) {
      const url = entry(p.url);
      expect(url, p.url).toContain('<lastmod>2026-11-22</lastmod>');
      // the same hreflang set the page's HTML carries, mirroring it
      for (const lang of languages) expect(url, p.url).toContain(`<xhtml:link rel="alternate" hreflang="${lang}" href="${shapePageUrl(p.page, lang)}"/>`);
      expect(url, p.url).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${p.page.slug}/"/>`);
      // the page's own share and gallery images
      expect(url, p.url).toContain(`<image:loc>${SITE}img/${p.page.image}-share.jpg</image:loc>`);
      expect(url, p.url).toContain(`<image:loc>${SITE}img/${p.page.image}-gallery.jpg</image:loc>`);
    }
  });

  it('picks up a new locale in both the pages and the sitemap, from the same list', () => {
    // a new locale file would add a built page and a sitemap entry, alternates included,
    // and its shape pages keep the English slug under their prefix until slugs are proofread
    const sitemap = sitemapXml('2026-11-22', [...languages, 'nl']);
    expect(sitemap).toContain('<url><loc>https://lithobox.app/nl/</loc><lastmod>2026-11-22</lastmod>');
    expect(sitemap).toContain('<xhtml:link rel="alternate" hreflang="nl" href="https://lithobox.app/nl/"/>');
    expect(sitemap).toContain('<loc>https://lithobox.app/nl/lithophane-box/</loc>');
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
    for (const entry of shapePages) {
      const shape = jsonLd(entry.html).find((node) => node["@type"] === 'WebApplication')!;
      expect(shape["url"], entry.url).toBe(entry.url);
      expect(shape["inLanguage"], entry.url).toBe(entry.lang);
      expect(shape["name"], entry.url).toBe(entry.texts['seo.heading']);
      expect(shape["description"], entry.url).toBe(entry.texts['seo.description']);
    }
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
    // a shape page whose texts are missing fails loudly as well
    expect(() => shapePage(html, SHAPE_PAGES[0], 'de', dict('de'), { ...shapeTexts('de', 'box'), 'seo.intro': '' }, languages)).toThrow(
      'https://lithobox.app/de/lithophanie-box/ has no seo.intro',
    );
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
    // a shape page shows Home then the shape in its own language, and carries the matching structured data
    for (const entry of shapePages) {
      const home = dict(entry.lang)['seo.breadcrumb.home'];
      // the Home crumb points at the language's own home page, the English page at the site root
      const homeUrl = entry.lang === 'en' ? SITE : `${SITE}${entry.lang}/`;
      const crumb = jsonLd(entry.html).find((node) => node["@type"] === 'BreadcrumbList') as { itemListElement: Array<Record<string, unknown>> } | undefined;
      expect(crumb, entry.url).toBeTruthy();
      expect(crumb!.itemListElement, entry.url).toHaveLength(2);
      expect(crumb!.itemListElement[0], entry.url).toMatchObject({ '@type': 'ListItem', position: 1, name: home, item: homeUrl });
      expect(crumb!.itemListElement[1], entry.url).toMatchObject({ '@type': 'ListItem', position: 2, name: entry.texts['seo.heading'], item: entry.url });
      expect(entry.html, entry.url).toContain('class="breadcrumb"');
      expect(entry.html, entry.url).toContain(`<a href="${homeUrl}">${home}</a>`);
    }
  });

  it('builds an unindexed 404 page with the stylesheet and a link to every page', () => {
    const links = SHAPE_PAGES.map((page) => ({ slug: page.slug, heading: shapeTexts('en', page.textShape ?? page.shape)['seo.heading'] }));
    const page = notFoundPage('/assets/x.css', links);
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(page).toContain('<link rel="stylesheet" crossorigin href="/assets/x.css" />');
    expect(page).toContain(`<a href="${SITE}">lithobox.app</a>`);
    for (const link of links) expect(page, link.slug).toContain(`href="${SITE}${link.slug}/">${link.heading}</a>`);
  });
});

describe('crawlable content section', () => {
  const en = dict('en');
  /** Every built page: the language homes, then the shape pages in every language. */
  const pages = [
    { url: SITE, html },
    ...languages.filter((lang) => lang !== 'en').map((lang) => ({ url: `${SITE}${lang}/`, html: localizePage(html, lang, dict(lang)) })),
    ...shapePages.map((entry) => ({ url: entry.url, html: entry.html })),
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
        // the build writes pages one and two folders deep, so the image path climbs back to the root
        const file = src.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '');
        expect(file, `${page.url} ${src}`).toMatch(/-gallery\.jpg$/);
        expect(existsSync(join('public', file)), `${page.url} ${src}`).toBe(true);
      }
    }
  });

  it('shows each shape page its own shape first in the gallery', () => {
    for (const entry of shapePages) {
      const cards = [...entry.html.matchAll(/<a class="learn-card"[^>]*data-shape-card="([^"]+)"/g)].map((match) => match[1]);
      expect(cards[0], entry.url).toBe(entry.page.slug);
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
  /** Every built page with the image each one owns. */
  const pages = [
    { url: `${SITE}`, lang: 'en', html, image: HOME_IMAGE, alt: en['seo.image.alt'] },
    ...languages.filter((lang) => lang !== 'en').map((lang) => ({
      url: `${SITE}${lang}/`,
      lang,
      html: localizePage(html, lang, dict(lang)),
      image: HOME_IMAGE,
      alt: dict(lang)['seo.image.alt'],
    })),
    ...shapePages.map((entry) => ({
      url: entry.url,
      lang: entry.lang,
      html: entry.html,
      image: entry.page.image,
      alt: entry.texts['seo.image.alt'],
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
    // all image:alt pairs are distinct, except the one real duplication per language: the language
    // home page and the box shape page share the brand image, so their alts must describe it alike
    expect(new Set(pages.map((p) => `${p.image}:${p.alt}`)).size).toBe(pages.length - languages.length);
    for (const lang of languages) {
      const box = pages.find((p) => p.lang === lang && p.image === HOME_IMAGE && p.url !== `${SITE}${lang === 'en' ? '' : `${lang}/`}`)!;
      expect(box.alt, lang).toBe(dict(lang)['seo.image.alt']);
    }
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
    expect(locs.length).toBe(languages.length * (1 + SHAPE_PAGES.length) * 2);
    for (const loc of locs) expect(existsSync(join('public/img', loc.slice(SITE.length + 4))), loc).toBe(true);
    // no deprecated image tags, only loc
    expect(sitemap).not.toMatch(/<image:(caption|title|license|geo_location)/);
    // the home pages carry the light box images, each shape page its own
    const slice = (after: string) => sitemap.slice(sitemap.indexOf(after)).slice(0, sitemap.slice(sitemap.indexOf(after)).indexOf('</url>'));
    const home = slice('<loc>https://lithobox.app/</loc>');
    expect(home).toContain(`<image:loc>${SITE}img/${HOME_IMAGE}-share.jpg</image:loc>`);
    expect(home).toContain(`<image:loc>${SITE}img/${HOME_IMAGE}-gallery.jpg</image:loc>`);
    for (const p of shapePages) {
      const entry = slice(`<loc>${p.url}</loc>`);
      expect(entry, p.url).toContain(`<image:loc>${SITE}img/${p.page.image}-share.jpg</image:loc>`);
      expect(entry, p.url).toContain(`<image:loc>${SITE}img/${p.page.image}-gallery.jpg</image:loc>`);
    }
    // the image entries double, not drift: exactly the two images per url
    const boxEntry = slice('<loc>https://lithobox.app/</loc>');
    expect(boxEntry.match(/<image:image>/g)!.length).toBe(2);
  });
});

describe('guide pages', () => {
  const template = readFileSync('guide.html', 'utf8');
  const guides = loadGuides();
  /** Every guide in every language that has it, built the way the vite plugin builds them. */
  const pages = guides.map((guide) => ({ guide, url: guideUrl(guide.lang, guide.slug), html: guidePage(template, guide, guides, languages) }));
  const guideLangs = languages.filter((lang) => guides.some((g) => g.lang === lang));
  const indexes = guideLangs.map((lang) => ({ lang, url: guidesIndexUrl(lang), html: guidesIndex(template, lang, guides, languages) }));
  const sitemap = sitemapXml('2026-12-03', languages, guidesSitemapEntries(guides, languages));
  const link = (page: string, rel: string) => [...page.matchAll(new RegExp(`<link rel="${rel}"[^>]*>`, 'g'))].map((m) => m[0]);

  it('has all four English guides at their addresses, listed on the index', () => {
    for (const slug of ['how-to-print-a-lithophane', 'best-filament-for-lithophanes', 'lithophane-blurry', 'lithophane-light']) {
      expect(pages.map((p) => p.url), slug).toContain(`${SITE}guides/${slug}/`);
      expect(indexes.find((i) => i.lang === 'en')!.html, slug).toContain(`<a href="${SITE}guides/${slug}/">`);
    }
  });

  it('has every guide in all five languages with its own ASCII slug, the same pictures and links as English', () => {
    const topics = ['how-to-print-a-lithophane', 'best-filament-for-lithophanes', 'lithophane-blurry', 'lithophane-light'];
    for (const topic of topics) {
      const en = guides.find((g) => g.topic === topic && g.lang === 'en')!;
      const hrefs = (g: (typeof guides)[number]) => [...g.body.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
      // numbers as written in a text (decimal comma or point, thousands none), compared by value
      const numbers = (g: (typeof guides)[number]) => (g.body.replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ').match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.')).sort();
      for (const lang of languages) {
        const g = guides.find((x) => x.topic === topic && x.lang === lang);
        expect(g, `${topic} ${lang}`).toBeDefined();
        expect(g!.slug, `${topic} ${lang}`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        if (lang !== 'en') expect(g!.slug, `${topic} ${lang}`).not.toBe(en.slug);
        expect(g!.images.map((i) => i.src), `${topic} ${lang}`).toEqual(en.images.map((i) => i.src));
        expect(g!.image, `${topic} ${lang}`).toBe(en.image);
        expect(numbers(g!), `${topic} ${lang}`).toEqual(numbers(en));
        // outside links are the same; the "make one" button leads to the shape page in this language
        const outside = (x: (typeof guides)[number]) => hrefs(x).filter((h) => !h.startsWith(SITE));
        expect(outside(g!), `${topic} ${lang}`).toEqual(outside(en));
        expect(g!.body.match(/<li class="guide-step">/g)!.length, `${topic} ${lang}`).toBe(en.body.match(/<li class="guide-step">/g)!.length);
      }
    }
  });

  it('takes datePublished from published and dateModified from updated, and falls back to updated', () => {
    const dir = mkdtempSync(join(tmpdir(), 'guides-'));
    try {
      const write = (slug: string, extra: string) => {
        mkdirSync(join(dir, slug));
        writeFileSync(
          join(dir, slug, 'en.md'),
          `---\ntitle: T ${slug}\ndescription: D\nslug: ${slug}\nimage: lithophane-box\nupdated: 2027-02-01\n${extra}---\n\n## Step\n\n![A finished lithophane light box, glowing with a sun and hills photo lit from inside](/img/lithophane-box-gallery.jpg)\n`,
        );
      };
      write('with-published', 'published: 2026-12-03\n');
      write('without-published', '');
      const loaded = loadGuides(dir);
      const dates = (slug: string) => {
        const g = loaded.find((x) => x.slug === slug)!;
        const article = jsonLd(guidePage(template, g, loaded, languages))[0];
        return [article.datePublished, article.dateModified];
      };
      expect(dates('with-published')).toEqual(['2026-12-03', '2027-02-01']);
      expect(dates('without-published')).toEqual(['2027-02-01', '2027-02-01']);
      write('bad-published', 'published: yesterday\n');
      expect(() => loadGuides(dir)).toThrow(/published is not YYYY-MM-DD/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('has guide 1 in English at its address', () => {
    expect(pages.map((p) => p.url)).toContain(`${SITE}guides/how-to-print-a-lithophane/`);
    expect(indexes.map((p) => p.url)).toContain(`${SITE}guides/`);
  });

  it('gives every guide one h1, its language and a self canonical', () => {
    for (const { guide, url, html: page } of pages) {
      expect(page.match(/<h1[\s>]/g)?.length, url).toBe(1);
      expect(page, url).toContain(`<h1>${guide.title}</h1>`);
      expect(page, url).toContain(`<html lang="${guide.lang}">`);
      expect(link(page, 'canonical'), url).toEqual([`<link rel="canonical" href="${url}" />`]);
      expect(page, url).toContain(`<meta property="og:url" content="${url}" />`);
      // no template slot is left unfilled
      expect(page, url).not.toMatch(/<!-- guide:/);
    }
  });

  it('carries the complete hreflang set: every language the guide exists in, and x-default on English', () => {
    for (const { guide, url, html: page } of pages) {
      const langs = guideLanguages(guides, guide.topic, languages);
      expect(langs, url).toEqual(languages);
      const expected = [
        ...langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${guideTopicUrl(guides, guide.topic, l)}" />`),
        `<link rel="alternate" hreflang="x-default" href="${guideUrl('en', guide.topic)}" />`,
      ];
      expect(link(page, 'alternate'), url).toEqual(expected);
    }
  });

  it('points og:image and twitter:image at a share image that exists', () => {
    for (const { guide, url, html: page } of pages) {
      const share = `${SITE}img/${guide.image}-share.jpg`;
      expect(page, url).toContain(`<meta property="og:image" content="${share}" />`);
      expect(page, url).toContain(`<meta name="twitter:image" content="${share}" />`);
      expect(page, url).toContain('<meta name="twitter:card" content="summary_large_image" />');
      expect(existsSync(join('public/img', `${guide.image}-share.jpg`)), url).toBe(true);
      expect(guide.imageAlt.length, url).toBeGreaterThan(20);
    }
  });

  it('shows real, sized, lazy images with a descriptive alt, all checked in', () => {
    for (const { guide, url, html: page } of pages) {
      // the header logo is the site's icon, not a guide image
      const imgs = [...page.matchAll(/<img [^>]*>/g)].map((m) => m[0]).filter((img) => !img.includes('class="logo"'));
      expect(imgs.length, url).toBe(guide.images.length);
      for (const img of imgs) {
        expect(img, url).toMatch(/ width="\d+" height="\d+"/);
        expect(img, url).toContain('loading="lazy"');
        expect(/ alt="([^"]{20,})"/.exec(img), `${url} ${img}`).toBeTruthy();
        // two folders up from /guides/<slug>/ (three from /<lang>/guides/<slug>/) to the checked-in file
        const src = / src="((?:\.\.\/)+)img\/([^"]+)"/.exec(img);
        expect(src, img).toBeTruthy();
        expect(src![1], img).toBe('../'.repeat(guide.lang === 'en' ? 2 : 3));
        expect(existsSync(join('public/img', src![2])), img).toBe(true);
      }
    }
  });

  it('writes valid Article and BreadcrumbList JSON-LD that matches the visible breadcrumb', () => {
    for (const { guide, url, html: page } of pages) {
      const graph = jsonLd(page);
      expect(graph.map((n) => n['@type']), url).toEqual(['Article', 'BreadcrumbList']);
      const article = graph[0];
      expect(article.headline, url).toBe(guide.title);
      expect(article.description, url).toBe(guide.description);
      expect(article.datePublished, url).toBe(guide.published);
      expect(guide.published <= guide.updated, `${url}: published is after updated`).toBe(true);
      expect(article.dateModified, url).toBe(guide.updated);
      expect(article.author, url).toEqual({ '@type': 'Organization', name: 'Lithobox', url: SITE });
      expect((article.image as string[])[0], url).toBe(`${SITE}img/${guide.image}-share.jpg`);
      // the breadcrumb data and the breadcrumb on the page name the same three steps
      const crumbs = (graph[1].itemListElement as { position: number; name: string; item: string }[]).map((c) => [c.name, c.item]);
      const home = guide.lang === 'en' ? SITE : `${SITE}${guide.lang}/`;
      expect(crumbs[0][1], url).toBe(home);
      expect(crumbs[1][1], url).toBe(guidesIndexUrl(guide.lang));
      expect(crumbs[2], url).toEqual([guide.title, url]);
      const nav = /<nav class="breadcrumb"[^>]*>([\s\S]*?)<\/nav>/.exec(page)![1];
      const visible = [...nav.matchAll(/<(?:a href="([^"]+)"|span aria-current="page")>([^<]+)</g)].map((m) => [m[2], m[1] ?? url]);
      expect(visible, url).toEqual(crumbs);
      // dead rich result types stay out
      expect(page, url).not.toMatch(/FAQPage|HowTo/);
    }
  });

  it('lists every guide of a language on its index, which has its own canonical and hreflang set', () => {
    for (const { lang, url, html: page } of indexes) {
      expect(page.match(/<h1[\s>]/g)?.length, url).toBe(1);
      expect(link(page, 'canonical'), url).toEqual([`<link rel="canonical" href="${url}" />`]);
      expect(link(page, 'alternate'), url).toEqual([
        ...guideLangs.map((l) => `<link rel="alternate" hreflang="${l}" href="${guidesIndexUrl(l)}" />`),
        `<link rel="alternate" hreflang="x-default" href="${guidesIndexUrl('en')}" />`,
      ]);
      for (const guide of guides.filter((g) => g.lang === lang)) expect(page, url).toContain(`<a href="${guideUrl(lang, guide.slug)}">${guide.title}</a>`);
      expect(jsonLd(page).map((n) => n['@type']), url).toEqual(['CollectionPage', 'BreadcrumbList']);
    }
  });

  it('puts every guide and index into the sitemap with lastmod, alternates and images that exist', () => {
    for (const { guide, url } of pages) {
      const start = sitemap.indexOf(`<loc>${url}</loc>`);
      expect(start, url).toBeGreaterThan(0);
      const entry = sitemap.slice(start, sitemap.indexOf('</url>', start));
      expect(entry, url).toContain(`<lastmod>${guide.updated}</lastmod>`);
      for (const l of guideLanguages(guides, guide.topic, languages))
        expect(entry, url).toContain(`<xhtml:link rel="alternate" hreflang="${l}" href="${guideTopicUrl(guides, guide.topic, l)}"/>`);
      expect(entry, url).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${guideUrl('en', guide.topic)}"/>`);
      const images = [...entry.matchAll(/<image:loc>https:\/\/lithobox\.app\/img\/([^<]+)<\/image:loc>/g)].map((m) => m[1]);
      expect(images, url).toEqual([`${guide.image}-share.jpg`, ...guide.images.map((i) => i.src.slice('/img/'.length))]);
      for (const file of images) expect(existsSync(join('public/img', file)), file).toBe(true);
    }
    for (const { url } of indexes) expect(sitemap, url).toContain(`<loc>${url}</loc>`);
    // the sitemap stays well formed: one <url> per page, closed
    expect(sitemap.match(/<url>/g)!.length).toBe(sitemap.match(/<\/url>/g)!.length);
  });

  it('links the English guides and their index from the 404 page', () => {
    const page = notFoundPage('/assets/x.css', notFoundGuideLinks(guides));
    expect(page).toContain(`<a href="${SITE}guides/">`);
    for (const guide of guides.filter((g) => g.lang === 'en')) expect(page).toContain(`<a href="${guideUrl('en', guide.slug)}">${guide.title}</a>`);
  });

  it('loads no app bundle on a guide page: only the guide entry', () => {
    const scripts = [...template.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]);
    expect(scripts).toEqual(['/src/guide.ts']);
    // the entry imports the translations, the feedback module and its stylesheet, nothing else
    const imports = [...readFileSync('src/guide.ts', 'utf8').matchAll(/^import .*'([^']+)';$/gm)].map((m) => m[1]);
    expect(imports).toEqual(['./i18n', './ui/feedback', './guide.css']);
  });
});


describe('guide links on the app pages', () => {
  const guides = loadGuides();
  const topics = ['how-to-print-a-lithophane', 'best-filament-for-lithophanes', 'lithophane-light'];
  /** Every home and shape page in every language, built with the guides like the vite plugin builds them. */
  const apps = languages.flatMap((lang) => [
    { name: `${lang} home`, lang, html: lang === 'en' ? html : localizePage(html, lang, dict(lang), guides) },
    ...SHAPE_PAGES.map((page) => ({
      name: `${lang} ${page.slug}`,
      lang,
      html: shapePage(html, page, lang, dict(lang), shapeTexts(lang, page.textShape ?? page.shape), languages, guides),
    })),
  ]);
  /** The addresses of the guide pages and guide indexes the build generates, by language. */
  const generated = (lang: string) => new Set([...guides.filter((g) => g.lang === lang).map((g) => guideUrl(lang, g.slug)), guidesIndexUrl(lang)]);
  const guideHrefs = (page: string) => [...page.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]).filter((h) => /^https:\/\/lithobox\.app\/(?:[a-z]{2}\/)?guides\//.test(h));

  it('links the print, filament and light answers and the footer, and nothing else, to the guides', () => {
    for (const { name, lang, html: page } of apps) {
      const hrefs = guideHrefs(page);
      expect(hrefs, name).toEqual([...topics.map((topic) => guideTopicUrl(guides, topic, lang)), guidesIndexUrl(lang)]);
      // the colour answer has no guide
      const colour = /data-seo="content\.faq\.colour\.a"[\s\S]*?<\/section>/.exec(page)![0];
      expect(colour, name).not.toContain('guides/');
    }
  });

  it('resolves every guide link on every home and shape page to a generated guide page in the same language', () => {
    for (const { name, lang, html: page } of apps) {
      for (const href of guideHrefs(page)) expect(generated(lang).has(href), `${name}: ${href}`).toBe(true);
    }
  });

  it('puts each link under its own question, with the language\'s own link text', () => {
    for (const { name, lang, html: page } of apps) {
      for (const topic of topics) {
        const url = guideTopicUrl(guides, topic, lang);
        expect(page, name).toContain(`<a href="${url}" data-guide="${topic}" data-seo="content.faq.guide">${dict(lang)['content.faq.guide']}</a>`);
      }
      expect(page, name).toContain(`<a href="${guidesIndexUrl(lang)}" data-guides-index data-seo="guides.title">${dict(lang)['guides.title']}</a>`);
    }
  });
});

describe('fillUiText', () => {
  const dict = { 'a.b': 'Save & go', 'c': 'Menu "main"' };
  it('writes labels into empty elements and aria-labels, escaped', () => {
    expect(fillUiText('<span class="x" data-i18n="a.b"></span>', dict)).toBe('<span class="x" data-i18n="a.b">Save &amp; go</span>');
    expect(fillUiText('<button data-i18n-aria-label="c" id="m">', dict)).toBe('<button data-i18n-aria-label="c" aria-label="Menu &quot;main&quot;" id="m">');
  });
  it('leaves filled elements, existing aria-labels and missing keys alone', () => {
    for (const html of ['<span data-i18n="a.b">kept</span>', '<span data-i18n="zz"></span>', '<b data-i18n-aria-label="c" aria-label="kept">']) expect(fillUiText(html, dict)).toBe(html);
  });
});
