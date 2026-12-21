// The picker cards' picture sizes. Each card is shown at 84 px (desktop), 72 px (tablet) or 52 px
// (phone), so a screen up to 2x takes the 168 px copy (scripts/render-shapes.ts scales it from the
// 320 px card); only a 3x tablet or desktop screen needs the 320 px original.
// index.html's head script preloads with the same sizes (CARD PICTURES there); keep both in step,
// test/season.test.ts fails when they differ.

/** The `sizes` of a card picture: the card's width in CSS pixels at each layout (shape-picker.css, tablet.css, phone.css). */
export const CARD_SIZES =
  '(max-width: 599px) 52px, (any-pointer: coarse) and (max-height: 500px) 52px, (max-width: 1023px) 72px, (max-width: 1179px) and (orientation: portrait) 72px, 84px';

/** The `srcset` of a card picture whose 320 px original is `url` (`.../x-card.jpg`). */
export const cardSrcset = (url: string): string => `${url.replace(/-card\.jpg$/, '-card-168.jpg')} 168w, ${url} 320w`;
