// The guide pages: plain content pages at /guides/<slug>/ (English) and
// /<lang>/guides/<slug>/ (de, fr, es, it), built next to the language and shape
// pages. Each guide's text is Markdown in content/guides/<slug>/<lang>.md with a
// small front matter (title, description, slug, image, updated date, and an optional published date); this
// module reads it, renders it and fills the guide.html template. It runs in the
// build (vite.config.ts) and in the page tests only: nothing in the browser
// bundle imports it, so the Markdown dependency stays build time only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { marked } from 'marked';
import { SITE } from './pages';

/** A JPEG's pixel size from its frame header, so every checked-in image carries its true size. */
export function jpegSize(file: string): [number, number] {
  const b = readFileSync(file);
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error(`${file} is not a JPEG`);
  // walk the segments to the first start-of-frame marker (baseline, extended or progressive)
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) throw new Error(`${file}: broken JPEG segment at ${i}`);
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`${file}: no JPEG frame header`);
}

/** One image the article shows: where it lives in public/img and its pixel size. */
export interface GuideImage {
  /** Site-root path, e.g. "/img/lithophane-box-gallery.jpg". */
  src: string;
  w: number;
  h: number;
  alt: string;
}

/** One guide in one language, rendered and ready to become a page. */
export interface Guide {
  /** The topic: the folder name under content/guides, the same in every language, and the English slug. */
  topic: string;
  /** This language's own address slug (front matter `slug`): the topic itself in English, localized elsewhere. */
  slug: string;
  lang: string;
  title: string;
  description: string;
  /** The public/img/ base name of the share image (front matter `image`). */
  image: string;
  imageAlt: string;
  /** YYYY-MM-DD from the front matter: the page's modified date. */
  updated: string;
  /** YYYY-MM-DD from the optional front matter `published`: the first publication date; `updated` when missing. */
  published: string;
  /** The rendered article body: no h1 (the page adds it), figures instead of bare img. */
  body: string;
  images: GuideImage[];
  /** The source file, for error messages. */
  source: string;
}

/** The front matter keys every guide file must carry. */
const FRONT_KEYS = ['title', 'description', 'slug', 'image', 'updated'] as const;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Parse a guide file: front matter between --- markers, then Markdown. */
function parseGuide(source: string, markdown: string): Guide {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(markdown);
  if (!match) throw new Error(`${source}: no front matter`);
  const front: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const kv = /^(\w+):\s*(.+)$/.exec(line);
    if (!kv) throw new Error(`${source}: front matter line is not "key: value": ${line}`);
    front[kv[1]] = kv[2].trim();
  }
  for (const key of FRONT_KEYS) if (!front[key]) throw new Error(`${source}: front matter has no ${key}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(front.slug)) throw new Error(`${source}: slug "${front.slug}" is not ASCII lower-case hyphens`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(front.updated)) throw new Error(`${source}: updated is not YYYY-MM-DD: ${front.updated}`);
  if (front.published !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(front.published)) throw new Error(`${source}: published is not YYYY-MM-DD: ${front.published}`);
  const raw = marked.parse(markdown.slice(match[0].length), { async: false }) as string;
  const { body, images } = guideBody(raw, source);
  return {
    topic: '',
    slug: front.slug,
    lang: '',
    title: front.title,
    description: front.description,
    image: front.image,
    imageAlt: front.imageAlt ?? `A lit lithophane made with Lithobox Creator`,
    updated: front.updated,
    published: front.published ?? front.updated,
    body,
    images,
    source,
  };
}

/**
 * Turn rendered Markdown into article HTML: each image becomes a lazy figure
 * with its true checked-in size, and a paragraph that is only a link becomes
 * the call-to-action button. Returns the body and the images it uses (for the
 * sitemap and the tests).
 */
function guideBody(html: string, source: string): { body: string; images: GuideImage[] } {
  const images: GuideImage[] = [];
  const body = html
    .replace(/<p><img src="\/img\/([^"]+)" alt="([^"]*)"><\/p>/g, (_, file: string, alt: string) => {
      if (!alt || alt.length < 20) throw new Error(`${source}: /img/${file} needs a descriptive alt text`);
      if (!existsSync(`public/img/${file}`)) throw new Error(`${source}: public/img/${file} does not exist (npm run render:shapes)`);
      const size = jpegSize(`public/img/${file}`);
      images.push({ src: `/img/${file}`, w: size[0], h: size[1], alt });
      return `<figure class="guide-fig"><img src="/img/${file}" alt="${escape(alt)}" width="${size[0]}" height="${size[1]}" loading="lazy" decoding="async"></figure>`;
    })
    .replace(/<p><a href="(https:\/\/lithobox\.app\/[^"]*)">([^<]+)<\/a><\/p>/g, (_, href: string, text: string) => {
      // the "make one" link into the app: the guide's one big button
      return `<p class="guide-cta"><a class="btn primary guide-make" href="${href}">${text}</a></p>`;
    });
  if (!images.length) throw new Error(`${source}: the article shows no image`);
  return { body: steps(body), images };
}

/**
 * Each h2 section is one step: a numbered card with its text beside (on a phone,
 * above) its picture. What comes before the first h2 is the intro; the "make one"
 * button leaves its step and closes the article.
 */
function steps(html: string): string {
  const parts = html.split(/(?=<h2[\s>])/);
  const intro = parts[0].startsWith('<h2') ? '' : parts.shift()!;
  if (!parts.length) return html;
  let cta = '';
  const items = parts.map((part) => {
    part = part.replace(/<p class="guide-cta">[\s\S]*?<\/p>\n?/, (m) => ((cta = m), ''));
    const figures = part.match(/<figure[\s\S]*?<\/figure>/g) ?? [];
    const text = figures.reduce((rest, fig) => rest.replace(fig, ''), part).trim();
    return `<li class="guide-step"><div class="guide-step-text">${text}</div>${figures.join('')}</li>`;
  });
  return `${intro}<ol class="guide-steps">\n${items.join('\n')}\n</ol>\n${cta}`;
}

/** Every guide in every language that has one. */
export function loadGuides(dir = 'content/guides'): Guide[] {
  const guides: Guide[] = [];
  for (const slug of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    for (const file of readdirSync(join(dir, slug))) {
      const lang = /^([\w-]+)\.md$/.exec(file)?.[1];
      if (!lang) continue;
      const source = join(dir, slug, file);
      const guide = parseGuide(source, readFileSync(source, 'utf8'));
      // English keeps the topic as its slug (its live address); the other languages localize it
      if (lang === 'en' && guide.slug !== slug) throw new Error(`${source}: slug "${guide.slug}" does not match the folder "${slug}"`);
      guide.topic = slug;
      guide.lang = lang;
      guides.push(guide);
    }
  }
  for (const guide of guides) {
    const twin = guides.find((g) => g !== guide && g.lang === guide.lang && g.slug === guide.slug);
    if (twin) throw new Error(`${guide.source}: slug "${guide.slug}" is also used by ${twin.source}`);
  }
  return guides;
}

/** The address of a guide in one language: /guides/<slug>/ in English, /<lang>/guides/<slug>/ otherwise. */
export function guideUrl(lang: string, slug: string): string {
  return `${SITE}${lang === 'en' ? '' : `${lang}/`}guides/${slug}/`;
}

/** The address of a language's guides index. */
export function guidesIndexUrl(lang: string): string {
  return `${SITE}${lang === 'en' ? '' : `${lang}/`}guides/`;
}

/** The languages a guide exists in, in the site's language order. */
export function guideLanguages(guides: Guide[], topic: string, languages: string[]): string[] {
  return languages.filter((lang) => guides.some((g) => g.topic === topic && g.lang === lang));
}

/** The address of a guide topic in one language (its localized slug); throws when that language has no such guide. */
export function guideTopicUrl(guides: Guide[], topic: string, lang: string): string {
  const guide = guides.find((g) => g.topic === topic && g.lang === lang);
  if (!guide) throw new Error(`no ${lang} guide for ${topic}`);
  return guideUrl(lang, guide.slug);
}

/** The languages that have at least one guide, in the order the guide files were found. */
export function languagesWithGuides(guides: Guide[]): string[] {
  return [...new Set(guides.map((g) => g.lang))];
}

/** The site's language names, each written in that language. */
const LANG_NAME: Record<string, string> = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano' };

/** The words around a guide (breadcrumb, date line, index page, footer, language switch), per language. */
interface GuideLabels {
  home: string;
  guides: string;
  updated: string;
  indexTitle: string;
  indexDescription: string;
  footerNote: string;
  breadcrumb: string;
  language: string;
}

/**
 * The guide pages' own texts come from the locale files (guides.* keys, and
 * content.footer.note for the footer), so every language reads them from the
 * same place as the app. A missing key fails the build: no page ships half in
 * English.
 */
function labels(lang: string): GuideLabels {
  const file = `src/i18n/locales/${lang}.json`;
  if (!existsSync(file)) throw new Error(`${file} does not exist`);
  const dict = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  const get = (key: string) => {
    if (!dict[key]) throw new Error(`${file} has no "${key}"`);
    return dict[key];
  };
  return {
    home: get('guides.home'),
    guides: get('guides.title'),
    updated: get('guides.updated'),
    indexTitle: get('guides.indexTitle'),
    indexDescription: get('guides.indexDescription'),
    footerNote: get('content.footer.note'),
    breadcrumb: get('guides.breadcrumb'),
    language: get('guides.language'),
  };
}

/** A language's home page: the site root in English, /<lang>/ otherwise. */
const homeUrlOf = (lang: string) => (lang === 'en' ? SITE : `${SITE}${lang}/`);

/**
 * The language switch of a guide or index page: a plain details popover with
 * one link per site language. Each points at the same guide in that language
 * when it exists, at that language's guides index when it has guides, and at
 * its home page otherwise, so the switch never dead-ends.
 */
function langSwitch(topic: string | null, lang: string, all: Guide[], languages: string[]): string {
  const l10n = labels(lang);
  const target = (l: string) => {
    if (topic && all.some((g) => g.topic === topic && g.lang === l)) return guideTopicUrl(all, topic, l);
    if (languagesWithGuides(all).includes(l)) return guidesIndexUrl(l);
    return homeUrlOf(l);
  };
  const items = languages
    .map((l) => {
      const current = l === lang ? ' aria-current="true"' : '';
      return `<a class="menu-item" lang="${l}"${current} href="${target(l)}">${LANG_NAME[l] ?? l.toUpperCase()}</a>`;
    })
    .join('\n      ');
  return `<details id="langSwitch" class="lang-switch">
      <summary class="btn small lang-button" aria-haspopup="true"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></svg><span class="lang-code">${lang.toUpperCase()}</span></summary>
      <div class="header-menu lang-pop" role="group" aria-label="${escape(l10n.language)}">
      ${items}
      </div>
    </details>`;
}

/** Replace one template slot; a missing slot means the template changed under us. */
function fill(template: string, slot: string, value: string): string {
  const token = `<!-- ${slot} -->`;
  if (!template.includes(token)) throw new Error(`guide template has no ${token}`);
  return template.replace(token, value);
}

/** Asset paths climb from the page to the site root, one ../ per folder below it. */
function rewriteAssets(html: string, url: string): string {
  const up = '../'.repeat(url.slice(SITE.length).split('/').filter(Boolean).length);
  return html
    .replace(/(src|href)="\.\//g, `$1="${up}`)
    .replace(/(src|href)="\/img\//g, `$1="${up}img/`);
}

/** The visible breadcrumb: Home, Guides, then this guide; the current page is plain text. */
function breadcrumbHtml(homeUrl: string, lang: string, title: string, l: { home: string; guides: string; breadcrumb: string }): string {
  const sep = '<span aria-hidden="true">/</span>';
  const guides = title ? `<a href="${guidesIndexUrl(lang)}">${escape(l.guides)}</a>` : `<span aria-current="page">${escape(l.guides)}</span>`;
  const current = title ? `${sep}<span aria-current="page">${escape(title)}</span>` : '';
  return `<nav class="breadcrumb" aria-label="${escape(l.breadcrumb)}"><a href="${homeUrl}">${escape(l.home)}</a>${sep}${guides}${current}</nav>\n    `;
}

/** The shared footer of the guide pages: the app, the guides and the source repository. */
function footerHtml(lang: string): string {
  const l = labels(lang);
  return `      <nav class="learn-links" aria-label="Lithobox Creator">
        <a href="${homeUrlOf(lang)}">Lithobox Creator</a>
        <a href="${guidesIndexUrl(lang)}">${escape(l.guides)}</a>
        <a href="https://github.com/Joly0/lithobox-creator" target="_blank" rel="noopener">GitHub</a>
      </nav>
      <p class="learn-note">${escape(l.footerNote)}</p>`;
}

/**
 * What every guide page and index shares: the html lang, the brand link to the
 * language's own home, the language switch, the breadcrumb and the footer.
 */
function frame(template: string, lang: string, topic: string | null, crumb: string, all: Guide[], languages: string[]): string {
  const l = labels(lang);
  let out = template;
  if (!out.includes('<html lang="en">')) throw new Error('guide template has no <html lang="en">');
  out = out.replace('<html lang="en">', `<html lang="${lang}">`);
  if (!out.includes('class="brand-link" href="./"')) throw new Error('guide template has no brand link');
  out = out.replace('class="brand-link" href="./"', `class="brand-link" href="${homeUrlOf(lang)}"`);
  out = fill(out, 'guide:lang', langSwitch(topic, lang, all, languages));
  out = fill(out, 'guide:breadcrumb', breadcrumbHtml(homeUrlOf(lang), lang, crumb, l));
  out = fill(out, 'guide:footer', footerHtml(lang));
  return out;
}

/** The BreadcrumbList that matches the visible breadcrumb. */
function breadcrumbLd(lang: string, last?: { name: string; item: string }): Record<string, unknown> {
  const l = labels(lang);
  const crumbs = [
    { name: l.home, item: homeUrlOf(lang) },
    { name: l.guides, item: guidesIndexUrl(lang) },
    ...(last ? [last] : []),
  ];
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
  };
}

/** JSON-LD as a script tag, with < escaped so no string can close the tag early. */
const ldScript = (graph: Record<string, unknown>[]) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;

/**
 * The head of a guide page: title, description, self canonical, the hreflang
 * set over the languages the guide exists in with x-default on English, the
 * share image in Open Graph and Twitter form, and the Article and
 * BreadcrumbList JSON-LD. No FAQPage, no HowTo.
 */
function headHtml(guide: Guide, all: Guide[], languages: string[]): string {
  const url = guideUrl(guide.lang, guide.slug);
  const share = `${SITE}img/${guide.image}-share.jpg`;
  const alts = guideLanguages(all, guide.topic, languages);
  const alternates = alts
    .map((l) => `<link rel="alternate" hreflang="${l}" href="${guideTopicUrl(all, guide.topic, l)}" />`)
    .concat(`<link rel="alternate" hreflang="x-default" href="${guideTopicUrl(all, guide.topic, 'en')}" />`)
    .join('\n    ');
  const graph = [
    {
      '@type': 'Article',
      headline: guide.title,
      description: guide.description,
      image: [share, ...guide.images.map((i) => `${SITE}${i.src.slice(1)}`)],
      datePublished: guide.published,
      dateModified: guide.updated,
      inLanguage: guide.lang,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      author: { '@type': 'Organization', name: 'Lithobox', url: SITE },
    },
    breadcrumbLd(guide.lang, { name: guide.title, item: url }),
  ];
  return `<title>${escape(guide.title)} | Lithobox Creator</title>
    <meta name="description" content="${escape(guide.description)}" />
    <link rel="canonical" href="${url}" />
    ${alternates}
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="Lithobox Creator" />
    <meta property="og:title" content="${escape(guide.title)}" />
    <meta property="og:description" content="${escape(guide.description)}" />
    <meta property="og:image" content="${share}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escape(guide.imageAlt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${share}" />
    <meta name="twitter:image:alt" content="${escape(guide.imageAlt)}" />
    ${ldScript(graph)}`;
}

/** The guide's article: its own h1, lead, updated date and rendered Markdown body. */
function articleHtml(guide: Guide): string {
  const when = new Intl.DateTimeFormat(guide.lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${guide.updated}T00:00:00Z`));
  return `      <article>
        <header class="guide-head">
          <h1>${escape(guide.title)}</h1>
          <p class="guide-lead">${escape(guide.description)}</p>
          <p class="guide-meta">${escape(labels(guide.lang).updated)} <time datetime="${guide.updated}">${when}</time></p>
        </header>
${guide.body}
      </article>`;
}

/** One guide's page from the built guide.html template. */
export function guidePage(template: string, guide: Guide, all: Guide[], languages: string[]): string {
  const url = guideUrl(guide.lang, guide.slug);
  let out = frame(template, guide.lang, guide.topic, guide.title, all, languages);
  out = fill(out, 'guide:head', headHtml(guide, all, languages));
  out = fill(out, 'guide:article', articleHtml(guide));
  out = out.replace('<body data-guide="">', `<body data-guide="${guide.topic}">`);
  if (!out.includes(`data-guide="${guide.topic}"`)) throw new Error('guide template has no data-guide body attribute');
  return rewriteAssets(out, url);
}

/** The guides index page of one language: its guides as a list of links. */
export function guidesIndex(template: string, lang: string, all: Guide[], languages: string[]): string {
  const url = guidesIndexUrl(lang);
  const l = labels(lang);
  const own = all.filter((g) => g.lang === lang);
  if (!own.length) throw new Error(`${lang} has no guides, so it gets no guides index`);
  const alternates = languagesWithGuides(all)
    .filter((x) => languages.includes(x))
    .map((x) => `<link rel="alternate" hreflang="${x}" href="${guidesIndexUrl(x)}" />`)
    .concat(`<link rel="alternate" hreflang="x-default" href="${guidesIndexUrl('en')}" />`)
    .join('\n    ');
  const share = `${SITE}img/${own[0].image}-share.jpg`;
  const title = `${l.indexTitle} | Lithobox Creator`;
  // each guide with its card picture: the share image's square sibling in public/img
  const list = own
    .map(
      (g) =>
        `          <li><img src="/img/${g.image}-card.jpg" alt="" width="320" height="320" loading="lazy" decoding="async">` +
        `<div><a href="${guideUrl(lang, g.slug)}">${escape(g.title)}</a><p>${escape(g.description)}</p></div></li>`,
    )
    .join('\n');
  const graph = [
    {
      '@type': 'CollectionPage',
      name: l.indexTitle,
      description: l.indexDescription,
      url,
      inLanguage: lang,
      hasPart: own.map((g) => ({ '@type': 'Article', headline: g.title, url: guideUrl(lang, g.slug) })),
    },
    breadcrumbLd(lang),
  ];
  let out = frame(template, lang, null, '', all, languages);
  out = fill(
    out,
    'guide:head',
    `<title>${escape(title)}</title>
    <meta name="description" content="${escape(l.indexDescription)}" />
    <link rel="canonical" href="${url}" />
    ${alternates}
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="Lithobox Creator" />
    <meta property="og:title" content="${escape(title)}" />
    <meta property="og:description" content="${escape(l.indexDescription)}" />
    <meta property="og:image" content="${share}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${share}" />
    ${ldScript(graph)}`,
  );
  out = fill(
    out,
    'guide:article',
    `      <article>
        <header class="guide-head">
          <h1>${escape(l.indexTitle)}</h1>
          <p class="guide-lead">${escape(l.indexDescription)}</p>
        </header>
        <ul class="guide-list">
${list}
        </ul>
      </article>`,
  );
  out = out.replace('<body data-guide="">', '<body data-guide="guides-index">');
  if (!out.includes('data-guide="guides-index"')) throw new Error('guide template has no data-guide body attribute');
  return rewriteAssets(out, url);
}

/**
 * The guides' sitemap entries: the index page of every language that has
 * guides, and every guide page in every language it exists in, each with the
 * guide's updated date as its lastmod, the hreflang set its HTML carries and
 * its images as image entries. The same lists that build the pages feed this,
 * so pages and sitemap cannot drift.
 */
export function guidesSitemapEntries(guides: Guide[], languages: string[]): string[] {
  const entry = (loc: string, lastmod: string, alternates: string, images: string) =>
    `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod>${alternates}${images}</url>`;
  const img = (src: string) => `<image:image><image:loc>${src.startsWith('http') ? src : `${SITE}${src.slice(1)}`}</image:loc></image:image>`;
  const out: string[] = [];
  for (const lang of languagesWithGuides(guides).filter((l) => languages.includes(l))) {
    const own = guides.filter((g) => g.lang === lang);
    const lastmod = own.map((g) => g.updated).sort().at(-1)!;
    const alternates = languagesWithGuides(guides)
      .map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${guidesIndexUrl(l)}"/>`)
      .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${guidesIndexUrl('en')}"/>`)
      .join('');
    out.push(entry(guidesIndexUrl(lang), lastmod, alternates, img(`${SITE}img/${own[0].image}-share.jpg`) + img(`${SITE}img/${own[0].image}-gallery.jpg`)));
  }
  for (const guide of guides) {
    const alts = guideLanguages(guides, guide.topic, languages)
      .map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${guideTopicUrl(guides, guide.topic, l)}"/>`)
      .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${guideTopicUrl(guides, guide.topic, 'en')}"/>`)
      .join('');
    const images = img(`${SITE}img/${guide.image}-share.jpg`) + guide.images.map((i) => img(i.src)).join('');
    out.push(entry(guideUrl(guide.lang, guide.slug), guide.updated, alts, images));
  }
  return out;
}

/** The 404 page's links to the English guides index and every English guide. */
export function notFoundGuideLinks(guides: Guide[]): { slug: string; heading: string }[] {
  const en = guides.filter((g) => g.lang === 'en');
  if (!en.length) return [];
  return [{ slug: 'guides', heading: labels('en').indexTitle }, ...en.map((g) => ({ slug: `guides/${g.slug}`, heading: g.title }))];
}
