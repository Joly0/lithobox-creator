import { describe, expect, it } from 'vitest';
import type { ChangeDay } from '../src/changes';
import { dayLine, unseenDays } from '../src/ui/changes';

const days: ChangeDay[] = [
  { date: '2026-12-05', headline: { en: 'A new design.', de: 'Ein neues Design.' }, items: [{ en: 'Long text. More.' }] },
  { date: '2026-11-18', items: [{ en: 'You can rate it. And more.', de: 'Du kannst bewerten. Und mehr.' }] },
  { date: '2026-11-08', items: [{ en: 'Older.' }] },
];

describe('the What\'s new card', () => {
  it('lists only the days after the last one seen', () => {
    expect(unseenDays('2026-11-18', days).map((d) => d.date)).toEqual(['2026-12-05']);
    expect(unseenDays('2026-12-05', days)).toEqual([]);
    expect(unseenDays(null, days)).toHaveLength(3);
  });
  it('shows a day by its headline, or its first item\'s first sentence', () => {
    expect(dayLine(days[0], 'de')).toBe('Ein neues Design.');
    expect(dayLine(days[0], 'fr')).toBe('A new design.');
    expect(dayLine(days[1], 'de')).toBe('Du kannst bewerten.');
  });
});
