// The build writes copies of index.html for search: one per language (/de/, /fr/, ...) and one per
// shape page in every language (/lithophane-lamp/, /de/lithophanie-zylinderlampe/, ...), each with
// its own title, description and intro. The seven live English shape pages keep their addresses.
import type { ParamValues } from '../core/types';

export const SITE = 'https://lithobox.app/';

/** What the page builder needs to know of a guide to link it: the type only, so the browser bundle never loads the guide code. */
export type GuideRef = { topic: string; lang: string; slug: string };

// The public/img/ base name of the home pages' share image (the light box brand image):
// the build swaps it for the shape's own share and gallery image on each shape page.
export const HOME_IMAGE = 'lithophane-box';

/** The texts a shape page swaps in for the main page's, in one language, keyed as the page uses them. */
export type ShapeTexts = Record<
  'app.pageTitle' | 'seo.heading' | 'seo.description' | 'seo.intro' | 'seo.image.alt' | 'seo.shapes' | 'seo.features',
  string
>;

/** A page about one shape: it opens the app with that shape, and its texts replace the main page's. */
export interface ShapePage {
  /** The English slug, the live address of the English page: never change it. */
  slug: string;
  /** The localized ASCII slugs, one per language (en is `slug` and not repeated here). */
  slugs: Record<string, string>;
  shape: string;
  /** The text file key when a page keeps its own copy but opens another shape. */
  textShape?: string;
  /** The settings this page adds to the shape's defaults. */
  values?: ParamValues;
  /** The public/img/ base name of this shape's share and gallery images, e.g. "lithophane-cylinder-lamp". */
  image: string;
}

export const SHAPE_PAGES: ShapePage[] = [
  {
    slug: 'lithophane-box',
    slugs: { de: 'lithophanie-box', fr: 'lithophanie-boite', es: 'litofania-caja', it: 'litofania-scatola' },
    shape: 'box',
    image: 'lithophane-box',
  },
  {
    slug: 'lithophane-frame',
    slugs: { de: 'lithophanie-bild', fr: 'lithophanie-image-plate', es: 'litofania-imagen-plana', it: 'litofania-immagine-piatta' },
    shape: 'panel',
    image: 'lithophane-frame',
  },
  {
    slug: 'lithophane-ball-lamp',
    slugs: { de: 'lithophanie-kugellampe', fr: 'lithophanie-lampe-boule', es: 'litofania-lampara-de-bola', it: 'litofania-lampada-a-sfera' },
    shape: 'sphere',
    image: 'lithophane-ball-lamp',
  },
  {
    slug: 'lithophane-lampshade',
    slugs: { de: 'lithophanie-lampenschirm', fr: 'lithophanie-abat-jour', es: 'litofania-pantalla-de-lampara', it: 'litofania-paralume' },
    shape: 'shade',
    image: 'lithophane-lampshade',
  },
  {
    slug: 'lithophane-ornament',
    slugs: { de: 'lithophanie-anhaenger', fr: 'lithophanie-pendentif', es: 'litofania-colgante', it: 'litofania-pendente' },
    shape: 'ornament',
    image: 'lithophane-ornament',
  },
  {
    slug: 'lithophane-heart',
    slugs: { de: 'lithophanie-herz', fr: 'lithophanie-coeur', es: 'litofania-corazon', it: 'litofania-cuore' },
    shape: 'ornament',
    textShape: 'heart',
    values: { outline: 'heart', ornamentSize: 120, heartFlat: 25, ornamentStand: 'universal', lampKind: 'puck' },
    image: 'lithophane-heart',
  },
  {
    slug: 'lithophane-lamp',
    slugs: { de: 'lithophanie-zylinderlampe', fr: 'lithophanie-lampe-cylindrique', es: 'litofania-lampara-cilindrica', it: 'litofania-lampada-cilindrica' },
    shape: 'cylinder',
    image: 'lithophane-cylinder-lamp',
  },
  {
    slug: 'lithophane-arc',
    slugs: { de: 'lithophanie-bogen', fr: 'lithophanie-arc', es: 'litofania-arco', it: 'litofania-arco' },
    shape: 'arc',
    image: 'lithophane-arc',
  },
  {
    slug: 'lithophane-polygon-lamp',
    slugs: { de: 'lithophanie-vielecklampe', fr: 'lithophanie-lampe-polygonale', es: 'litofania-lampara-poligonal', it: 'litofania-lampada-poligonale' },
    shape: 'polygon',
    image: 'lithophane-polygon-lamp',
  },
];

/** A shape page's slug in a language: its own localized one, or the English slug under that language's prefix. */
export function pageSlug(page: ShapePage, lang: string): string {
  return page.slugs[lang] ?? page.slug;
}

/** The absolute address of a shape's page in a language: /<slug>/ in English, /<lang>/<slug>/ otherwise. */
export function shapePageUrl(page: ShapePage, lang: string): string {
  return `${SITE}${lang === 'en' ? '' : `${lang}/`}${pageSlug(page, lang)}/`;
}

/** The address of a shape's page in a language relative to the site root, or null for no such shape. */
export function shapePagePath(shape: string, lang: string): string | null {
  const page = SHAPE_PAGES.find((p) => p.shape === shape);
  return page ? `/${lang === 'en' ? '' : `${lang}/`}${pageSlug(page, lang)}/` : null;
}

/** The shape page an address stands for, in any language, if it is one. */
export function shapePageFromPath(path: string): ShapePage | null {
  for (const page of SHAPE_PAGES)
    for (const slug of [page.slug, ...Object.values(page.slugs)]) if (path.endsWith(`/${slug}/`)) return page;
  return null;
}

/** The shape a shape page's address opens, in any language, if it is one. */
export function shapeFromPath(path: string): string | null {
  return shapePageFromPath(path)?.shape ?? null;
}

/**
 * The sitemap for the built pages: one entry per language home page and one per shape page in every
 * language, each with the last commit date as its lastmod, the full hreflang set the page's HTML
 * carries and the page's share and gallery images as image entries for Google Images. The language
 * list is the same one that builds the pages, so the two cannot drift. The guides pass their own
 * ready-made entries (src/i18n/guides.ts): the same list that writes their pages.
 */
export function sitemapXml(lastmod: string, languages: string[], extraUrls: string[] = []): string {
  const homeUrl = (lang: string) => `${SITE}${lang === 'en' ? '' : `${lang}/`}`;
  const homeAlternates = languages
    .map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${homeUrl(lang)}"/>`)
    .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>`)
    .join('');
  const shapeAlternates = (page: ShapePage) =>
    languages
      .map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${shapePageUrl(page, lang)}"/>`)
      .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${page.slug}/"/>`)
      .join('');
  // only image:loc: image:caption, image:title, image:license and image:geo_location are deprecated
  const images = (name: string) => `<image:image><image:loc>${SITE}img/${name}-share.jpg</image:loc></image:image><image:image><image:loc>${SITE}img/${name}-gallery.jpg</image:loc></image:image>`;
  const home = (lang: string) => `  <url><loc>${homeUrl(lang)}</loc><lastmod>${lastmod}</lastmod>${homeAlternates}${images(HOME_IMAGE)}</url>`;
  const shape = (page: ShapePage, lang: string) =>
    `  <url><loc>${shapePageUrl(page, lang)}</loc><lastmod>${lastmod}</lastmod>${shapeAlternates(page)}${images(page.image)}</url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...languages.map(home),
    ...languages.flatMap((lang) => SHAPE_PAGES.map((page) => shape(page, lang))),
    ...extraUrls,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * The GitHub Pages 404 page: the site's own styles, one sentence and links to the home page
 * and every English shape page, so a visitor never dead-ends. Asset addresses are absolute because
 * GitHub Pages shows this page at whatever address was requested, where relative ones would
 * resolve against a folder that does not exist. It stays English and unindexed.
 */
export function notFoundPage(stylesheet: string, links: { slug: string; heading: string }[]): string {
  const anchors = links.map((link) => `      <a href="${SITE}${link.slug}/">${escape(link.heading)}</a>`).join('\n');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/svg+xml" href="${SITE}favicon.svg" />
    <title>Page not found | Lithobox Creator</title>
    <link rel="stylesheet" crossorigin href="${stylesheet}" />
    <style>
      main.not-found { max-width: 640px; margin: 0 auto; padding: 32px 16px; }
      main.not-found h1 { font-size: 20px; }
      main.not-found nav { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 12px; }
      main.not-found a { color: var(--accent-strong); }
    </style>
  </head>
  <body>
    <header class="top">
      <div class="brand"><img class="logo" src="${SITE}favicon.svg" alt="" width="22" height="22" /><span>Lithobox Creator</span></div>
    </header>
    <main class="not-found">
      <h1>Page not found</h1>
      <p>That address does not exist: Lithobox Creator lives at <a href="${SITE}">lithobox.app</a>, and every shape has its own page.</p>
      <nav aria-label="Lithophane makers">
${anchors}
      </nav>
    </main>
  </body>
</html>
`;
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * The app's own labels written into the page, as main.ts would set them: the first paint then
 * shows real text instead of an empty shell that jumps once the script runs. Only empty elements
 * are filled; a key the language lacks stays empty for the script's English fallback.
 */
export function fillUiText(html: string, dict: Record<string, string>): string {
  return html
    .replace(/<(\w+)([^>]*) data-i18n="([\w.-]+)"([^>]*)><\/\1>/g, (tag, name, a, key, b) =>
      dict[key] ? `<${name}${a} data-i18n="${key}"${b}>${escape(dict[key])}</${name}>` : tag,
    )
    .replace(/<(\w+)([^>]*) data-i18n-aria-label="([\w.-]+)"([^>]*)>/g, (tag, name, a, key, b) =>
      dict[key] && !/ aria-label="/.test(tag) ? `<${name}${a} data-i18n-aria-label="${key}" aria-label="${escape(dict[key])}"${b}>` : tag,
    );
}

/**
 * A localized page's shape links point at each shape's page in the same language, so a German
 * visitor never lands on an English shape page from the gallery, the footer or the noscript list.
 * It runs before a shape page's alternates are rewritten, whose x-default keeps the English URL.
 */
function localizeShapeLinks(html: string, lang: string, guides: GuideRef[]): string {
  if (lang === 'en') return html;
  const shapes = SHAPE_PAGES.reduce((acc, page) => acc.replaceAll(`${SITE}${page.slug}/`, shapePageUrl(page, lang)), html);
  return localizeGuideLinks(shapes, lang, guides);
}

/**
 * The guide links of a localized page (the "Read the guide" links under the FAQ answers and the
 * "Guides" link in the footer) point at the same guide in the page's language, by that language's
 * own slug, and at its guides index. A language without the guide fails the build.
 */
function localizeGuideLinks(html: string, lang: string, guides: GuideRef[]): string {
  const url = (l: string, slug: string) => `${SITE}${l}/guides/${slug}/`;
  let out = html;
  for (const en of guides.filter((g) => g.lang === 'en')) {
    const own = guides.find((g) => g.topic === en.topic && g.lang === lang);
    if (!own) throw new Error(`no ${lang} guide for ${en.topic}`);
    out = out.replaceAll(`href="${SITE}guides/${en.slug}/"`, `href="${url(lang, own.slug)}"`);
  }
  return guides.length ? out.replaceAll(`href="${SITE}guides/"`, `href="${SITE}${lang}/guides/"`) : out;
}

/**
 * The built index.html as the page at `url`: data-seo texts from `dict`, assets as many folders
 * up as the page sits below the site root (one for /de/, two for /de/lithophanie-box/).
 */
function pageAt(
  html: string,
  url: string,
  lang: string,
  dict: Record<string, string>,
  image = HOME_IMAGE,
  breadcrumb?: { name: string; item: string }[],
): string {
  const raw = (key: string) => {
    if (!dict[key]) throw new Error(`${url} has no ${key}`);
    return dict[key];
  };
  // HTML text in attribute or element position; the JSON-LD uses raw() because
  // entities are never decoded inside a script, so & would end up there literally
  const text = (key: string) => escape(raw(key));
  const swap = (from: string, to: string) => {
    if (!html.includes(from)) throw new Error(`${url}: ${from} not found`);
    html = html.replace(from, to);
  };
  swap('<html lang="en">', `<html lang="${lang}">`);
  swap(`<link rel="canonical" href="${SITE}" />`, `<link rel="canonical" href="${url}" />`);
  swap(`<meta property="og:url" content="${SITE}" />`, `<meta property="og:url" content="${url}" />`);
  // the share card: the home pages carry the light box image, every shape page its own shape's
  // (the og:image:width and og:image:height stay 1200 and 630: true of every share image)
  const share = `${SITE}img/${image}-share.jpg`;
  const gallery = `${SITE}img/${image}-gallery.jpg`;
  const homeShare = `${SITE}img/${HOME_IMAGE}-share.jpg`;
  swap(`<meta property="og:image" content="${homeShare}" />`, `<meta property="og:image" content="${share}" />`);
  swap(`<meta name="twitter:image" content="${homeShare}" />`, `<meta name="twitter:image" content="${share}" />`);
  // the JSON-LD block from index.html is only true of the home page: give it this page's
  // address, one language and the texts instead of the five-language list. The Organization
  // and WebPage nodes carry over with their url, language and primary image set below.
  const jsonLd = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  if (!jsonLd) throw new Error(`${url} has no JSON-LD script`);
  const graph = JSON.parse(jsonLd[1]) as { '@graph': Array<{ '@type': string; name?: string; description?: string; url?: string; inLanguage?: string | string[]; image?: unknown; screenshot?: unknown; primaryImageOfPage?: unknown; itemListElement?: unknown }> };
  const app = graph['@graph'].find((node) => node['@type'] === 'WebApplication');
  if (!app) throw new Error(`${url} JSON-LD has no WebApplication node`);
  app.name = raw('seo.heading');
  app.description = raw('seo.description');
  app.url = url;
  app.inLanguage = lang;
  // the images behind the og:image tags: the share card and the lit gallery shot
  app.image = { '@type': 'ImageObject', '@id': share, url: share, width: 1200, height: 630 };
  app.screenshot = { '@type': 'ImageObject', url: gallery, width: 1600, height: 1200 };
  // primaryImageOfPage belongs to the page itself: the share card of this page
  const pageNode = graph['@graph'].find((node) => node['@type'] === 'WebPage');
  if (!pageNode) throw new Error(`${url} JSON-LD has no WebPage node`);
  pageNode.url = url;
  pageNode.inLanguage = lang;
  pageNode.primaryImageOfPage = { '@id': share };
  // shape pages show a visible Home > shape breadcrumb, so they also carry its structured data
  if (breadcrumb?.length) {
    graph['@graph'].push({
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumb.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: crumb.item })),
    });
  }
  // JSON with the < characters escaped as \u003c: JSON parses them back as <, but the
  // HTML parser can no longer find a </script> inside a string value and close the tag early
  swap(jsonLd[0], `<script type="application/ld+json">${JSON.stringify(graph).replace(/</g, '\\u003c')}</script>`);
  const up = '../'.repeat(url.startsWith(SITE) ? url.slice(SITE.length).split('/').filter(Boolean).length : 1);
  return (
    fillUiText(html, dict)
      // tags marked data-seo="key": a meta tag's content, or an element's text
      .replace(/<meta([^>]*) data-seo="([\w.-]+)" content="[^"]*"/g, (_, a, key) => `<meta${a} data-seo="${key}" content="${text(key)}"`)
      .replace(/<(\w+)([^>]*) data-seo="([\w.-]+)"([^>]*)>[^<]*<\/\1>/g, (_, tag, a, key, b) => `<${tag}${a} data-seo="${key}"${b}>${text(key)}</${tag}>`)
      // a translated alt on the gallery images, which have no text content
      .replace(/<img\b[^>]*>/g, (tag) => {
        const key = / data-seo-alt="([\w.-]+)"/.exec(tag)?.[1];
        if (!key) return tag;
        const alt = ` alt="${text(key)}"`;
        return / alt="[^"]*"/.test(tag) ? tag.replace(/ alt="[^"]*"/, alt) : tag.replace(/>$/, `${alt} />`);
      })
      .replace(/(src|href)="\.\//g, `$1="${up}`)
      // every candidate of a srcset, not only the first
      .replace(/ srcset="([^"]*)"/g, (_, set: string) => ` srcset="${set.replaceAll('./', up)}"`)
  );
}

/** The page at /<lang>/: the main page in that language. */
export function localizePage(html: string, lang: string, dict: Record<string, string>, guides: GuideRef[] = []): string {
  return pageAt(localizeShapeLinks(html, lang, guides), `${SITE}${lang}/`, lang, dict);
}

/** Move this shape's gallery card to the front, so a shape page does not repeat the home gallery order. */
function shapeCardFirst(html: string, slug: string): string {
  const open = '<div class="learn-gallery" data-gallery>';
  const start = html.indexOf(open);
  if (start < 0) throw new Error(`gallery not found for ${slug}`);
  const innerStart = start + open.length;
  const innerEnd = html.indexOf('</div>', innerStart);
  const cards = html.slice(innerStart, innerEnd).match(/<a class="learn-card"[\s\S]*?<\/a>/g) ?? [];
  const first = cards.find((card) => card.includes(`data-shape-card="${slug}"`));
  if (!first) throw new Error(`gallery has no card for ${slug}`);
  const ordered = [first, ...cards.filter((card) => card !== first)];
  return `${html.slice(0, innerStart)}\n          ${ordered.join('\n          ')}\n        ${html.slice(innerEnd)}`;
}

/** The visible breadcrumb on a shape page: the language's own home page, then the shape's heading. */
function breadcrumbHtml(homeUrl: string, home: string, name: string): string {
  return `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="${homeUrl}">${escape(home)}</a><span aria-hidden="true">/</span><span>${escape(name)}</span></nav>\n    `;
}

/**
 * The page at a shape's address in one language: /<slug>/ in English, /<lang>/<localized slug>/
 * otherwise. Unlike the home pages it carries its own hreflang set, one alternate per language,
 * with x-default on the English shape page, and its own texts from `texts` over `dict`.
 */
export function shapePage(
  html: string,
  page: ShapePage,
  lang: string,
  dict: Record<string, string>,
  texts: ShapeTexts,
  languages: string[],
  guides: GuideRef[] = [],
): string {
  const url = shapePageUrl(page, lang);
  const name = texts['seo.heading'];
  const home = dict['seo.breadcrumb.home'];
  if (!home) throw new Error(`${lang} has no seo.breadcrumb.home`);
  // the Home crumb goes to the language's own home page, never the English one
  const homeUrl = lang === 'en' ? SITE : `${SITE}${lang}/`;
  // the shape links follow the language first; only then do this page's own alternates land,
  // so their x-default (the English shape page) is not rewritten to this language's URL
  let out = localizeShapeLinks(html, lang, guides);
  out = shapeCardFirst(out, page.slug);
  out = out.replace('<!-- shape breadcrumb -->', breadcrumbHtml(homeUrl, home, name));
  // the home cluster's alternates become this shape's cluster: every language's own page,
  // and x-default on the English shape page, which is what a visitor without a language gets
  const swap = (from: string, to: string) => {
    if (!out.includes(from)) throw new Error(`${url}: ${from} not found`);
    out = out.replace(from, to);
  };
  for (const l of languages) {
    swap(
      `<link rel="alternate" hreflang="${l}" href="${SITE}${l === 'en' ? '' : `${l}/`}" />`,
      `<link rel="alternate" hreflang="${l}" href="${shapePageUrl(page, l)}" />`,
    );
  }
  swap(`<link rel="alternate" hreflang="x-default" href="${SITE}" />`, `<link rel="alternate" hreflang="x-default" href="${SITE}${page.slug}/" />`);
  return pageAt(
    out,
    url,
    lang,
    { ...dict, ...texts },
    page.image,
    [
      { name: home, item: homeUrl },
      { name, item: url },
    ],
  );
}
