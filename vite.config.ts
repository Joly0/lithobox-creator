/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { notFoundPage, pageSlug, sitemapXml, localizePage, shapePage, SHAPE_PAGES } from './src/i18n/pages.ts';
import { shapeTexts } from './src/i18n/shapepages.ts';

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
    closeBundle() {
      const html = readFileSync('dist/index.html', 'utf8');
      // the language list comes from the locale files; the root page is the English home,
      // every other locale gets a folder, and the same list feeds the sitemap so they cannot drift
      const fileLangs = readdirSync('src/i18n/locales').map((file) => file.replace(/\.json$/, '')).sort();
      if (!fileLangs.includes('en')) throw new Error('src/i18n/locales has no en.json');
      const languages = ['en', ...fileLangs.filter((lang) => lang !== 'en')];
      const dicts = Object.fromEntries(languages.map((lang) => [lang, JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'))]));
      for (const lang of languages) {
        if (lang === 'en') continue;
        mkdirSync(`dist/${lang}`, { recursive: true });
        writeFileSync(`dist/${lang}/index.html`, localizePage(html, lang, dicts[lang]));
      }
      // every shape's page in every language: English keeps its live root address, the others
      // live under their language folder with their localized slug, two folders deep
      for (const page of SHAPE_PAGES) {
        for (const lang of languages) {
          const dir = lang === 'en' ? `dist/${page.slug}` : `dist/${lang}/${pageSlug(page, lang)}`;
          mkdirSync(dir, { recursive: true });
          writeFileSync(`${dir}/index.html`, shapePage(html, page, lang, dicts[lang], shapeTexts(lang, page.shape), languages));
        }
      }
      // the sitemap: generated here from the same lists that made the pages above, so sitemap and pages cannot drift
      writeFileSync('dist/sitemap.xml', sitemapXml(version().date, languages));
      // the 404 page: the page's own stylesheet with an absolute address, because GitHub Pages
      // serves this file at whatever address the visitor asked for
      const stylesheet = (/<link rel="stylesheet" crossorigin href="([^"]+)"/.exec(html)?.[1] ?? '').replace('./', '/');
      if (!stylesheet) throw new Error('dist/index.html has no stylesheet link');
      writeFileSync(
        'dist/404.html',
        notFoundPage(
          stylesheet,
          SHAPE_PAGES.map((page) => ({ slug: page.slug, heading: shapeTexts('en', page.shape)['seo.heading'] })),
        ),
      );
    },
  };
}

export default defineConfig({
  plugins: [languagePages()],
  // Relative base so the build works from any GitHub Pages sub-path.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version()) },
  worker: { format: 'es' },
  build: { target: 'es2022' },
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
