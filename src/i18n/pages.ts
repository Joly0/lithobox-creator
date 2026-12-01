// The build writes copies of index.html for search: one per language (/de/, /fr/, ...) and one per shape
// page (/lithophane-lamp/, ...), each with its own title, description and intro.
export const SITE = 'https://lithobox.app/';

// The public/img/ base name of the home pages' share image (the light box brand image):
// the build swaps it for the shape's own share and gallery image on each shape page.
export const HOME_IMAGE = 'lithophane-box';

/** A page about one shape: it opens the app with that shape, and its texts replace the main page's. */
export interface ShapePage {
  slug: string;
  shape: string;
  /** The public/img/ base name of this shape's share and gallery images, e.g. "lithophane-cylinder-lamp". */
  image: string;
  texts: Record<'app.pageTitle' | 'seo.heading' | 'seo.description' | 'seo.intro' | 'seo.image.alt' | 'seo.shapes' | 'seo.features', string>;
}

export const SHAPE_PAGES: ShapePage[] = [
  {
    slug: 'lithophane-box',
    shape: 'box',
    image: 'lithophane-box',
    texts: {
      'app.pageTitle': 'Lithophane light box generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Lithophane light box generator',
      'seo.description':
        'Free lithophane box maker in the browser: put up to five photos on a 3D printable light box with a lid, lamp seat and cable exit, from a 7 cm mini box to a 21 cm XL box. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn your photos into a lithophane light box you can 3D print. Four pictures go on the sides and an optional fifth one in the lid, and a puck light or tea light in the base makes them glow. Pick a size from a 7 cm mini box to a 21 cm box that fits a 256 mm print bed, or set your own, then choose one of five lid closures, a cable exit, a battery tray and text on the base. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed lithophane light box with a sun and hills photo glowing on its sides from the light inside',
      'seo.shapes':
        'Box shapes: a four sided light box with an optional fifth picture in the lid, from a 7 cm mini box to a 21 cm XL box.',
      'seo.features':
        'Features: up to five photos, five lid closures, a cable exit, a battery tray and text on the base, with a live lamp preview before you export.',
    },
  },
  {
    slug: 'lithophane-frame',
    shape: 'panel',
    image: 'lithophane-frame',
    texts: {
      'app.pageTitle': 'Lithophane frame and light box generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Flat lithophane, frame and light box generator',
      'seo.description':
        'Free flat lithophane maker in the browser: turn a photo into a 3D printable lithophane on its own, in a light box, on a lamp stand or in a slim LED strip frame. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn a photo into a flat lithophane you can 3D print, and choose how it lights up: a light box behind the picture, an open stand with a holder for a puck light, a slim frame with a groove for an LED strip, or just the lithophane on its own. Square, landscape and portrait sizes are ready to go, or set your own. Flat pictures can also be made as colour lithophanes with cyan, magenta and yellow layers on printers with four filaments. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A framed flat lithophane glowing with a sun and hills photo, lit from behind',
      'seo.shapes':
        'Frame shapes: a flat lithophane on its own, in a light box, on an open stand or in a slim LED strip frame, in square, landscape and portrait.',
      'seo.features':
        'Features: square, landscape and portrait sizes, a groove for an LED strip, a puck light holder and colour lithophanes in cyan, magenta and yellow.',
    },
  },
  {
    slug: 'lithophane-ball-lamp',
    shape: 'sphere',
    image: 'lithophane-ball-lamp',
    texts: {
      'app.pageTitle': 'Lithophane ball lamp generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Lithophane ball lamp generator',
      'seo.description':
        'Free lithophane ball lamp maker in the browser: wrap a photo around a 3D printable globe that replaces a glass lamp ball or stands on a base with an E27 socket or puck light. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn your photos into a lithophane ball lamp you can 3D print. A band of photo runs around the ball, with an optional second photo on the back. Use it to replace the glass ball of an existing lamp, or stand it on a printed base with an E27 socket or a puck light, from 16 to 25 cm across. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed lithophane ball lamp glowing with a sun and hills photo wrapped around it, lit from inside',
      'seo.shapes':
        'Ball lamp shapes: a photo band around a globe that replaces a glass lamp ball, or stands on a base with an E27 socket or a puck light.',
      'seo.features':
        'Features: a second photo on the back, an E27 socket base or a puck light base, a choice of diameters and a lamp preview that shows the glow.',
    },
  },
  {
    slug: 'lithophane-lampshade',
    shape: 'shade',
    image: 'lithophane-lampshade',
    texts: {
      'app.pageTitle': 'Lithophane lampshade generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Lithophane lampshade generator',
      'seo.description':
        'Free lithophane lampshade maker in the browser: put up to four photos on a 3D printable cone or cylinder shade for an E14 or E27 socket, hanging from the ceiling or as a table lamp. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn your photos into a lithophane lampshade you can 3D print. One to four pictures go around a cone or cylinder shade that fits an E14 or E27 lamp socket. Hang it from a ceiling socket, stand it on a printed base as a table lamp, or put it on a lamp foot. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed lithophane lampshade glowing with a sun and hills photo, lit by the lamp inside',
      'seo.shapes':
        'Lampshade shapes: a cone or cylinder shade with one to four pictures, for an E14 or E27 socket, hanging or on a base.',
      'seo.features':
        'Features: one to four photos around the shade, cone and cylinder profiles, E14 and E27 sockets, and a ceiling, table lamp or lamp foot mount.',
    },
  },
  {
    slug: 'lithophane-ornament',
    shape: 'ornament',
    image: 'lithophane-ornament',
    texts: {
      'app.pageTitle': 'Lithophane ornament generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Lithophane ornament generator',
      'seo.description':
        'Free lithophane ornament maker in the browser: turn a photo into a small 3D printable ornament shaped as a circle, star, hexagon or heart, with a loop for hanging. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn a photo into a small lithophane ornament you can 3D print, for the Christmas tree, a window or as a gift. Pick a circle, star, hexagon or heart outline, from a 6 cm bauble to an 8 cm star, add a loop for hanging, and print it lying flat. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed round lithophane ornament with a hanging loop, glowing with a sun and hills photo',
      'seo.shapes':
        'Ornament shapes: a circle, star, hexagon or heart outline with a loop for hanging, from a 6 cm bauble to an 8 cm star.',
      'seo.features':
        'Features: four outlines, a hanging loop, sizes from 6 to 8 cm, a flat print orientation and a lamp preview of the glow.',
    },
  },
  {
    slug: 'lithophane-heart',
    shape: 'heart',
    image: 'lithophane-heart',
    texts: {
      'app.pageTitle': 'Heart lithophane generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Heart lithophane generator',
      'seo.description':
        'Free heart lithophane maker in the browser: turn a photo into a 3D printable heart lithophane to hang, or light it with a light box, stand or base. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn a photo into a heart shaped lithophane you can 3D print, a personal gift for Valentine\'s Day, a wedding or an anniversary. Hang the heart on its own, or light it from behind with a light box, an open stand with a puck light holder, or a base with the light lying behind it. Sizes from 9 to 16 cm, or set your own. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed heart lithophane standing on its base, glowing with a sun and hills photo lit from behind',
      'seo.shapes':
        'Heart shapes: a heart lithophane to hang on its own, or lit from behind by a light box, an open stand or a base.',
      'seo.features':
        'Features: a hanging hole, light box, stand and base options, sizes from 9 to 16 cm, and a lamp preview that shows the glow.',
    },
  },
  {
    slug: 'lithophane-lamp',
    shape: 'cylinder',
    image: 'lithophane-cylinder-lamp',
    texts: {
      'app.pageTitle': 'Cylinder lithophane lamp generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Cylinder lithophane lamp generator',
      'seo.description':
        'Free lithophane lamp maker in the browser: wrap a photo around a cylinder lamp with a base for a USB puck light, optionally with a second picture in the top. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn your photos into a cylinder lithophane lamp you can 3D print. One picture wraps all the way around the cylinder, or several sit side by side, and they glow when the puck light in the base shines through. Pick a size (8 cm or 10 cm across, or 18 cm tall) or set your own, add a second lithophane in the top, and download the lamp as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed cylinder lithophane lamp glowing with a sun and hills photo wrapped around it, lit by the light in its base',
      'seo.shapes':
        'Cylinder shapes: a lamp with one picture wrapped all the way round or several side by side, with an optional second lithophane in the top.',
      'seo.features':
        'Features: one wrapped photo or several side by side, an optional top lithophane, a puck light base, custom sizes and a live lamp preview.',
    },
  },
  {
    slug: 'lithophane-arc',
    shape: 'arc',
    image: 'lithophane-arc',
    texts: {
      'app.pageTitle': 'Lithophane arc generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Lithophane arc generator',
      'seo.description':
        'Free lithophane arc maker in the browser: bend one photo into a curved lithophane on a base with a lamp seat, an open stand with a puck light, or two feet. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn a photo into a curved lithophane you can 3D print. One picture bends around a shallow arc, and the bend radius controls how much it curves and how firmly it stands. Put it in a base with a lamp seat behind the picture, on an open stand with a holder for a puck light, or on two small feet if you light it another way. Presets are 10, 15 and 20 cm wide, or set your own. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A curved lithophane standing on its base, glowing with a sun and hills photo',
      'seo.shapes':
        'Arc shapes: one picture bent in a shallow curve, on a base with a lamp seat, on an open stand with a puck light holder, or on two plain feet.',
      'seo.features':
        'Features: a bend radius you can set, three lighting options, rim and wall thickness controls, preset widths from 10 to 20 cm and a live lamp preview.',
    },
  },
  {
    slug: 'lithophane-polygon-lamp',
    shape: 'polygon',
    image: 'lithophane-polygon-lamp',
    texts: {
      'app.pageTitle': 'Polygon lithophane lamp generator (STL/3MF) | Lithobox Creator',
      'seo.heading': 'Polygon lithophane lamp generator',
      'seo.description':
        'Free polygon lithophane lamp maker in the browser: build a 3, 5, 6 or 8 sided lamp with one photo per side, a lid and a lamp inside. Download STL or 3MF, nothing is uploaded.',
      'seo.intro':
        'Turn your photos into a polygon lithophane lamp you can 3D print. Choose 3, 5, 6 or 8 flat sides and one picture goes in each side, with a polygon lid on top that holds their top edges and can close with magnets. A puck light or lamp inside makes the pictures glow. The presets build a small or medium hexagon, or an 8 sided lantern, and you can set the side width, height and lid yourself. Download it as STL or 3MF for Bambu Studio, OrcaSlicer or any slicer. Free, open source, and your photos never leave your device.',
      'seo.image.alt':
        'A 3D printed hexagon lithophane lamp glowing with a sun and hills photo on its sides, lit from inside',
      'seo.shapes':
        'Polygon shapes: a lamp with 3, 5, 6 or 8 flat sides, one lithophane per side, a polygon lid and a lantern preset for the 8 sided version.',
      'seo.features':
        'Features: 3, 5, 6 or 8 sides, a lithophane per side, a lid with optional magnets, a lantern preset and a live lamp preview before export.',
    },
  },
];

/** The shape a shape page's address stands for, if it is one. */
export function shapeFromPath(path: string): string | null {
  return SHAPE_PAGES.find((p) => path.endsWith(`/${p.slug}/`))?.shape ?? null;
}

/**
 * The sitemap for the built pages: one entry per language home page (each with the hreflang
 * alternates the home pages carry) and one per shape page, all with the last commit date
 * as their lastmod, plus the page's share and gallery images as image entries for Google
 * Images. The language list is the same one that builds the pages, so the two cannot drift.
 */
export function sitemapXml(lastmod: string, languages: string[]): string {
  const homeUrl = (lang: string) => `${SITE}${lang === 'en' ? '' : `${lang}/`}`;
  const alternates = languages.map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${homeUrl(lang)}"/>`)
    .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>`)
    .join('');
  // only image:loc: image:caption, image:title, image:license and image:geo_location are deprecated
  const images = (name: string) => `<image:image><image:loc>${SITE}img/${name}-share.jpg</image:loc></image:image><image:image><image:loc>${SITE}img/${name}-gallery.jpg</image:loc></image:image>`;
  const home = (lang: string) => `  <url><loc>${homeUrl(lang)}</loc><lastmod>${lastmod}</lastmod>${alternates}${images(HOME_IMAGE)}</url>`;
  const shape = (page: ShapePage) => `  <url><loc>${SITE}${page.slug}/</loc><lastmod>${lastmod}</lastmod>${images(page.image)}</url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...languages.map(home),
    ...SHAPE_PAGES.map(shape),
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * The GitHub Pages 404 page: the site's own styles, one sentence and links to the home page
 * and every shape page, so a visitor never dead-ends. Asset addresses are absolute because
 * GitHub Pages shows this page at whatever address was requested, where relative ones would
 * resolve against a folder that does not exist. It stays English and unindexed.
 */
export function notFoundPage(stylesheet: string): string {
  const links = SHAPE_PAGES.map((page) => `      <a href="${SITE}${page.slug}/">${page.texts['seo.heading']}</a>`).join('\n');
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
      <div class="brand"><span class="logo"></span><span>Lithobox Creator</span></div>
    </header>
    <main class="not-found">
      <h1>Page not found</h1>
      <p>That address does not exist: Lithobox Creator lives at <a href="${SITE}">lithobox.app</a>, and every shape has its own page.</p>
      <nav aria-label="Lithophane makers">
${links}
      </nav>
    </main>
  </body>
</html>
`;
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The built index.html as the page at `url`, one folder down: data-seo texts from `dict`, assets one folder up. */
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
  // A BreadcrumbList is not added: no page shows a visible breadcrumb yet (the
  // content-section issue adds one with the node).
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
  return (
    html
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
      .replace(/(src|href)="\.\//g, '$1="../')
  );
}

/** The page at /<lang>/: the main page in that language. */
export function localizePage(html: string, lang: string, dict: Record<string, string>): string {
  return pageAt(html, `${SITE}${lang}/`, lang, dict);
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

/** The visible breadcrumb on a shape page: Home, then the shape's own heading. */
function breadcrumbHtml(name: string): string {
  return `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="${SITE}">Home</a><span aria-hidden="true">/</span><span>${escape(name)}</span></nav>\n    `;
}

/** The page at /<slug>/, in English. It has no translations, so it drops the language alternates. */
export function shapePage(html: string, page: ShapePage, en: Record<string, string>): string {
  const url = `${SITE}${page.slug}/`;
  const name = page.texts['seo.heading'];
  const withGallery = shapeCardFirst(html, page.slug);
  const withBreadcrumb = withGallery.replace('<!-- shape breadcrumb -->', breadcrumbHtml(name));
  return pageAt(
    withBreadcrumb.replace(/ *<link rel="alternate" hreflang="[^"]+" href="[^"]+" \/>\n/g, ''),
    url,
    'en',
    { ...en, ...page.texts },
    page.image,
    [
      { name: 'Home', item: SITE },
      { name, item: url },
    ],
  );
}
