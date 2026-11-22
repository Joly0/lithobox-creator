/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { notFoundPage, sitemapXml, localizePage, SHAPE_PAGES, shapePage } from './src/i18n/pages.ts';

/** The last commit (short hash, date), shown on the page as its version; "dev" outside git. */
function version(): { commit: string; date: string } {
  try {
    const [commit, date] = execSync('git log -1 --format=%h%n%cs', { encoding: 'utf8' }).trim().split('\n');
    return { commit, date };
  } catch {
    return { commit: 'dev', date: new Date().toISOString().slice(0, 10) };
  }
}

/** After the build, a translated copy of the page for each language but English (dist/de/index.html, ...) and one per shape page. */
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
      for (const lang of languages) {
        if (lang === 'en') continue;
        mkdirSync(`dist/${lang}`, { recursive: true });
        writeFileSync(`dist/${lang}/index.html`, localizePage(html, lang, JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'))));
      }
      const en = JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8'));
      for (const page of SHAPE_PAGES) {
        mkdirSync(`dist/${page.slug}`, { recursive: true });
        writeFileSync(`dist/${page.slug}/index.html`, shapePage(html, page, en));
      }
      // the sitemap: generated here from the same lists that made the pages above, so sitemap and pages cannot drift
      writeFileSync('dist/sitemap.xml', sitemapXml(version().date, languages));
      // the 404 page: the page's own stylesheet with an absolute address, because GitHub Pages
      // serves this file at whatever address the visitor asked for
      const stylesheet = (/<link rel="stylesheet" crossorigin href="([^"]+)"/.exec(html)?.[1] ?? '').replace('./', '/');
      if (!stylesheet) throw new Error('dist/index.html has no stylesheet link');
      writeFileSync('dist/404.html', notFoundPage(stylesheet));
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
