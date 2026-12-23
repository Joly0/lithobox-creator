/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { fillUiText, notFoundPage, pageSlug, sitemapXml, localizePage, shapePage, SHAPE_PAGES } from './src/i18n/pages.ts';
import { shapeTexts } from './src/i18n/shapepages.ts';
import { guidePage, guidesIndex, guidesSitemapEntries, loadGuides, notFoundGuideLinks } from './src/i18n/guides.ts';

/** The last commit (short hash, date), shown on the page as its version; "dev" outside git. */
function version(): { commit: string; date: string } {
  try {
    const [commit, date] = execSync('git log -1 --format=%h%n%cs', { encoding: 'utf8' }).trim().split('\n');
    return { commit, date };
  } catch {
    return { commit: 'dev', date: new Date().toISOString().slice(0, 10) };
  }
}

/**
 * After the build, one copy of the page per language and shape: the language homes (/de/, /fr/, ...)
 * and every shape's page in every language (/lithophane-lamp/, /de/lithophanie-zylinderlampe/, ...).
 * The same two lists feed the sitemap, so the pages and it cannot drift.
 */
function languagePages(): Plugin {
  return {
    name: 'language-pages',
    apply: 'build',
    // Umami's error list groups by release
    transformIndexHtml: (html) => html.replaceAll('%APP_VERSION%', version().commit),
    closeBundle() {
      const html = readFileSync('dist/index.html', 'utf8');
      // the language list comes from the locale files; the root page is the English home,
      // every other locale gets a folder, and the same list feeds the sitemap so they cannot drift
      const fileLangs = readdirSync('src/i18n/locales').map((file) => file.replace(/\.json$/, '')).sort();
      if (!fileLangs.includes('en')) throw new Error('src/i18n/locales has no en.json');
      const languages = ['en', ...fileLangs.filter((lang) => lang !== 'en')];
      const dicts = Object.fromEntries(languages.map((lang) => [lang, JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'))]));
      const guides = loadGuides();
      // the English root page gets its labels written in too (the copies below fill their own language)
      writeFileSync('dist/index.html', fillUiText(html, dicts.en));
      for (const lang of languages) {
        if (lang === 'en') continue;
        mkdirSync(`dist/${lang}`, { recursive: true });
        writeFileSync(`dist/${lang}/index.html`, localizePage(html, lang, dicts[lang], guides));
      }
      // every shape's page in every language: English keeps its live root address, the others
      // live under their language folder with their localized slug, two folders deep
      for (const page of SHAPE_PAGES) {
        for (const lang of languages) {
          const dir = lang === 'en' ? `dist/${page.slug}` : `dist/${lang}/${pageSlug(page, lang)}`;
          mkdirSync(dir, { recursive: true });
          writeFileSync(`${dir}/index.html`, shapePage(html, page, lang, dicts[lang], shapeTexts(lang, page.textShape ?? page.shape), languages, guides));
        }
      }
      // the guide pages: the Markdown in content/guides/<slug>/<lang>.md, rendered into the
      // built guide.html template, next to the language and shape pages
      for (const guide of guides)
        if (!languages.includes(guide.lang)) throw new Error(`${guide.source}: language ${guide.lang} has no locale file`);
      // the template itself is not a page: only its filled-in copies are
      const template = readFileSync('dist/guide.html', 'utf8');
      rmSync('dist/guide.html');
      if (guides.length) {
        for (const guide of guides) {
          const dir = `${guide.lang === 'en' ? '' : `${guide.lang}/`}guides/${guide.slug}`;
          mkdirSync(`dist/${dir}`, { recursive: true });
          writeFileSync(`dist/${dir}/index.html`, guidePage(template, guide, guides, languages));
        }
        // the index page of every language that has at least one guide
        for (const lang of languages.filter((lang) => guides.some((guide) => guide.lang === lang))) {
          mkdirSync(`dist/${lang === 'en' ? '' : `${lang}/`}guides`, { recursive: true });
          writeFileSync(
            `dist/${lang === 'en' ? '' : `${lang}/`}guides/index.html`,
            guidesIndex(template, lang, guides, languages),
          );
        }
      }
      // the sitemap: generated here from the same lists that made the pages above, so sitemap and pages cannot drift
      writeFileSync('dist/sitemap.xml', sitemapXml(version().date, languages, guidesSitemapEntries(guides, languages)));
      // the 404 page: the page's own stylesheet with an absolute address, because GitHub Pages
      // serves this file at whatever address the visitor asked for
      const stylesheet = (/<link rel="stylesheet" crossorigin href="([^"]+)"/.exec(html)?.[1] ?? '').replace('./', '/');
      if (!stylesheet) throw new Error('dist/index.html has no stylesheet link');
      writeFileSync(
        'dist/404.html',
        notFoundPage(
          stylesheet,
          [
            ...SHAPE_PAGES.map((page) => ({ slug: page.slug, heading: shapeTexts('en', page.textShape ?? page.shape)['seo.heading'] })),
            ...notFoundGuideLinks(guides),
          ],
        ),
      );
    },
  };
}

export default defineConfig({
  plugins: [languagePages()],
  // Relative base so the build works from any GitHub Pages sub-path.
  base: './',
  // Two page templates: the app (index.html) and the guides (guide.html), which
  // carries its own small CSS and script entry and no app bundle.
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: fileURLToPath(new URL('index.html', import.meta.url)), guide: fileURLToPath(new URL('guide.html', import.meta.url)) } },
  },
  define: { __APP_VERSION__: JSON.stringify(version()) },
  worker: { format: 'es' },
  server: {
    // Wait until a changed file has stopped growing before reloading it: scripted edits
    // otherwise get picked up half-written (an empty stylesheet, for example).
    watch: { awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 } },
  },
  test: {
    // the geometry tests build whole lamps: slow on shared CI runners
    testTimeout: 60000,
    // unit tests only: the browser suite in test/e2e runs with Playwright (npm run test:e2e)
    include: ['test/*.test.ts'],
  },
});
