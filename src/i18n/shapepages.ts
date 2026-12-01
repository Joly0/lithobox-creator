// The per-language texts of the shape pages: title, description, intro and the About texts each
// shape page swaps in. Build-time data, kept out of the runtime bundle's locale files (the app
// never shows these: the pages carry them in their built HTML), so one file per language sits
// next to this loader. Missing keys fail the build loudly, never silently.
import { readFileSync } from 'node:fs';
import type { ShapeTexts } from './pages';

interface ShapePageFile {
  title: string;
  heading: string;
  description: string;
  intro: string;
  shapes: string;
  features: string;
  imageAlt: string;
}

const cache = new Map<string, Record<string, ShapePageFile>>();

function allTexts(lang: string): Record<string, ShapePageFile> {
  let file = cache.get(lang);
  if (!file) {
    file = JSON.parse(readFileSync(`src/i18n/shapepages/${lang}.json`, 'utf8')) as Record<string, ShapePageFile>;
    cache.set(lang, file);
  }
  return file;
}

/** One shape's page texts in one language, in the keys the page build swaps in. */
export function shapeTexts(lang: string, shape: string): ShapeTexts {
  const t = allTexts(lang)[shape];
  if (!t) throw new Error(`src/i18n/shapepages/${lang}.json has no ${shape}`);
  const texts: ShapeTexts = {
    'app.pageTitle': t.title,
    'seo.heading': t.heading,
    'seo.description': t.description,
    'seo.intro': t.intro,
    'seo.shapes': t.shapes,
    'seo.features': t.features,
    'seo.image.alt': t.imageAlt,
  };
  for (const [key, value] of Object.entries(texts)) if (!value) throw new Error(`src/i18n/shapepages/${lang}.json has no ${key} text for ${shape}`);
  return texts;
}
