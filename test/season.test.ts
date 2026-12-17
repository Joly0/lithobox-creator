import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { christmasSeason } from '../src/ui/season';

// index.html repeats the season rule in its head script so the Christmas row's space is kept
// before the first paint. This fails when someone changes the dates in only one of the two places.
describe('Christmas season', () => {
  const html = readFileSync('index.html', 'utf8');
  const rule = /if \((.+)\) document\.documentElement\.classList\.add\('christmas'\)/.exec(html)?.[1];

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
