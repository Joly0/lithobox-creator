import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BEFORE_SIDEBAR_QUERY,
  COMPACT_QUERY,
  NARROW_HEADER_QUERY,
  NO_HOVER_QUERY,
  SIDEBAR_QUERY,
  TABLET_QUERY,
  TABLET_SETTINGS_QUERY,
  TOUCH_TARGETS_QUERY,
} from '../src/ui/breakpoints';

// Every layout media query lives in src/ui/breakpoints.ts, written verbatim into
// the files src/style.css imports. The JavaScript and the stylesheet must not
// drift apart, so this test cross-checks the raw files: each exported query must
// appear in the CSS, and every layout @media in the CSS must come from the module.

// src/style.css only lists the files in src/styles, in cascade order
const entry = readFileSync('src/style.css', 'utf8');
const imports = [...entry.matchAll(/^@import '\.\/(.+)';$/gm)].map((m) => `src/${m[1]}`);
const css = imports.map((file) => readFileSync(file, 'utf8')).join('\n');
// main.ts and every UI module: whichever asks for a media query takes it from the module
const scripts = ['src/main.ts', ...readdirSync('src/ui').map((file) => `src/ui/${file}`)]
  .map((file) => ({ file, source: readFileSync(file, 'utf8') }));

const QUERIES = [COMPACT_QUERY, TABLET_QUERY, TABLET_SETTINGS_QUERY, NARROW_HEADER_QUERY, BEFORE_SIDEBAR_QUERY, TOUCH_TARGETS_QUERY, NO_HOVER_QUERY];

// SIDEBAR_QUERY stays out of the CSS: the desktop grid is the base layout, so it
// needs no media rule. This is its only test.

// media rules that do not describe the layout matrix
const NON_LAYOUT = ['prefers-color-scheme', 'prefers-reduced-motion'];

const cssQueries = [...css.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1].trim());

describe('breakpoints', () => {
  it('imports every file in src/styles once and keeps no rules beside the imports', () => {
    const files = readdirSync('src/styles', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.css'));
    expect(files.length).toBeGreaterThan(0);
    expect([...imports].sort()).toEqual(files.map((file) => `src/styles/${file}`).sort());
    expect(entry.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^@import '[^']+';$/gm, '').trim()).toBe('');
  });

  it('defines the three layouts from the matrix', () => {
    expect(SIDEBAR_QUERY).toBe('(width >= 1180px), (width >= 1024px) and (orientation: landscape)');
  });

  it('writes every exported query verbatim into the CSS', () => {
    for (const q of QUERIES) expect(cssQueries, q).toContain(q);
  });

  it('has no layout media query in the CSS that the module does not define', () => {
    for (const q of cssQueries) {
      const known = QUERIES.some((e) => q === e) || NON_LAYOUT.some((n) => q.includes(n));
      expect(known, `@media ${q}`).toBe(true);
    }
  });

  it('reads the queries from the module, not from a literal', () => {
    const using = (query: string) => scripts.filter(({ source }) => source.includes(`matchMedia(${query})`)).map(({ file }) => file);
    expect(using('COMPACT_QUERY')).toEqual(['src/ui/layout.ts', 'src/ui/viewControls.ts']);
    expect(using('TABLET_QUERY')).toEqual(['src/ui/layout.ts']);
    for (const { file, source } of scripts)
      for (const [, literal] of source.matchAll(/matchMedia\(['"`]([^'"`]*)/g))
        expect(NON_LAYOUT.some((n) => literal.includes(n)), `${file}: ${literal}`).toBe(true);
  });
});
