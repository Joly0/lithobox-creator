import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHRISTMAS, christmasCardImage } from '../src/ui/christmas';
import { CARD_SIZES, cardSrcset } from '../src/ui/cardimage';
import { christmasSeason } from '../src/ui/season';
import { pickerShapes, shapeCardImage } from '../src/ui/shapepicker';

const html = readFileSync('index.html', 'utf8');

// index.html repeats the season rule in its head script so the Christmas row's space is kept
// before the first paint. This fails when someone changes the dates in only one of the two places.
describe('Christmas season', () => {
  const rule = /var season = (.+);/.exec(html)?.[1];

  it('index.html marks the season before the first paint', () => {
    expect(rule).toBeDefined();
  });

  it('index.html uses the same dates as christmasSeason()', () => {
    const inHead = new Function('m', 'day', `return ${rule};`) as (m: number, day: number) => boolean;
    // a leap year, so 29 February is checked too
    for (let d = new Date(2028, 0, 1); d.getFullYear() === 2028; d.setDate(d.getDate() + 1)) {
      expect(inHead(d.getMonth(), d.getDate()), d.toDateString()).toBe(christmasSeason(d));
    }
  });

  it('runs from 15 November to 6 January', () => {
    expect(christmasSeason(new Date(2026, 10, 14))).toBe(false);
    expect(christmasSeason(new Date(2026, 10, 15))).toBe(true);
    expect(christmasSeason(new Date(2027, 0, 6))).toBe(true);
    expect(christmasSeason(new Date(2027, 0, 7))).toBe(false);
  });
});

// The head script preloads every picker card's picture (CARD PICTURES in index.html), since on
// desktop one of them is the LCP. This fails when cards are added, renamed or reordered and the
// lists there are not.
describe('card picture preloads', () => {
  const list = (name: string) => {
    const found = new RegExp(`var ${name} = (\\[.*?\\]);`).exec(html)?.[1] ?? '[]';
    return (JSON.parse(found.replace(/'/g, '"')) as string[]).map((card) => `/img/${card}-card.jpg`);
  };

  it('lists every Christmas card, in order', () => {
    expect(list('christmasCards')).toEqual(CHRISTMAS.map((c) => christmasCardImage(c.id)));
  });

  it('lists every shape card, in order', () => {
    expect(list('shapeCards')).toEqual(pickerShapes().map((s) => shapeCardImage(s.id)));
  });

  it('preloads pictures that exist', () => {
    for (const url of [...list('christmasCards'), ...list('shapeCards')]) expect(existsSync(`public${url}`), url).toBe(true);
  });

  it('preloads with the sizes and srcset the cards use', () => {
    expect(/var cardSizes = '(.*?)';/.exec(html)?.[1]).toBe(CARD_SIZES);
    expect(html).toContain("'imagesrcset', '/img/' + cards[i] + '-card-168.jpg 168w, /img/' + cards[i] + '-card.jpg 320w'");
    expect(cardSrcset('/img/x-card.jpg')).toBe('/img/x-card-168.jpg 168w, /img/x-card.jpg 320w');
  });
});
