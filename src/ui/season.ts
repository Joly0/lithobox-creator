/**
 * The Christmas season, when the Christmas row and designs show: 15 November to 6 January.
 *
 * SEASON DATES: index.html has a copy of this rule in its inline head script, which marks
 * `<html class="christmas">` before the first paint so the row's space is kept (no layout shift).
 * Change the dates in both places; test/season.test.ts fails when they differ.
 */
export function christmasSeason(d = new Date()): boolean {
  const m = d.getMonth(), day = d.getDate();
  return (m === 10 && day >= 15) || m === 11 || (m === 0 && day <= 6);
}
