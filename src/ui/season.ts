/** The Christmas season, when the Christmas row and designs show: 15 November to 6 January. */
export function christmasSeason(d = new Date()): boolean {
  const m = d.getMonth(), day = d.getDate();
  return (m === 10 && day >= 15) || m === 11 || (m === 0 && day <= 6);
}
