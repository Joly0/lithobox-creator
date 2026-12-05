// Marks the classic app's pages (dist/classic/**/index.html, made by build-classic.sh)
// for their place next to the new design: noindex, so search engines keep only the
// new pages, and a bar at the top that switches back to the new design. The classic
// code itself stays as it was released; everything added here is in this file.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/classic-page.ts dist/classic');

// the bar's text per page language, in each locale's own form of address
const TEXT: Record<string, [string, string]> = {
  en: ['You are using the classic design.', 'Switch to the new design'],
  de: ['Du nutzt das klassische Design.', 'Zum neuen Design wechseln'],
  fr: ['Vous utilisez le design classique.', 'Passer au nouveau design'],
  es: ['Estás usando el diseño clásico.', 'Cambiar al nuevo diseño'],
  it: ['Stai usando il design classico.', 'Passa al nuovo design'],
};

// The old body is a full-height flex column, so a flex: none bar first in it takes its
// own row and the app shrinks by its height instead of being covered.
const bar = (lang: string) => {
  const [text, link] = TEXT[lang] ?? TEXT.en;
  return `<div class="classic-bar" lang="${lang}"><span>${text}</span> <a id="classicSwitch" href="/">${link}</a></div>
    <style>
      .classic-bar { flex: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 10px; padding: 6px 12px; background: #fff3d6; color: #3d2a00; font: 13px/1.4 system-ui, sans-serif; text-align: center; }
      .classic-bar a { color: #8a4b00; font-weight: 700; }
    </style>
    <script>
      // back to the new design at the same language and the same design: the classic page's
      // path without /classic/, and its share hash; the choice is remembered
      (function () {
        var a = document.getElementById('classicSwitch');
        function target() { return location.pathname.replace(/^\\/classic\\//, '/') + location.hash; }
        a.href = target();
        a.addEventListener('click', function (e) {
          e.preventDefault();
          try { localStorage.setItem('design', 'new'); } catch (err) { /* private mode */ }
          if (window.umami) window.umami.track('design-new', { from: 'bar' });
          location.assign(target());
        });
      })();
    </script>`;
};

function pages(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    if (statSync(path).isDirectory()) return name === 'assets' ? [] : pages(path);
    return name === 'index.html' ? [path] : [];
  });
}

const found = pages(dir);
if (!found.length) throw new Error(`${dir} has no index.html`);
for (const file of found) {
  let html = readFileSync(file, 'utf8');
  const lang = /<html lang="([\w-]+)"/.exec(html)?.[1] ?? 'en';
  if (!html.includes('<head>') || !/<body[^>]*>/.test(html)) throw new Error(`${file}: no <head> or <body>`);
  html = html.replace('<head>', '<head>\n    <meta name="robots" content="noindex" />');
  html = html.replace(/<body[^>]*>/, (body) => `${body}\n    ${bar(lang)}`);
  writeFileSync(file, html);
  console.log(`classic page: ${file} (${lang})`);
}
