// The layout's media queries, defined here once. The files in src/styles write
// the same strings verbatim and test/breakpoints.test.ts checks that the two
// agree, so the CSS and the JavaScript can not drift apart (JOL-152).
//
// Three layouts, from the improvement-plan's matrix on JOL-141:
// - COMPACT_QUERY  today's phone layout, also for landscape phones whose
//                  height is 500 px or less while they have a touch pointer
// - TABLET_QUERY   stacked tablet: the side is a full-width column under the
//                  preview, used up to 1023 px and for a portrait 1024 to 1179
//                  (an iPad Pro upright stays a tablet)
// - SIDEBAR_QUERY  today's desktop grid

export const COMPACT_QUERY = '(width < 600px), (any-pointer: coarse) and (height <= 500px)';

export const TABLET_QUERY = '(600px <= width < 1024px), (1024px <= width < 1180px) and (orientation: portrait)';

export const SIDEBAR_QUERY = '(width >= 1180px), (width >= 1024px) and (orientation: landscape)';

/** The complement of SIDEBAR_QUERY: below it Save project and Open move into the header menu. */
export const BEFORE_SIDEBAR_QUERY = '(width < 1024px), (width < 1180px) and (orientation: portrait)';

/** Two settings columns fit side by side from 768 px, still stacked. */
export const TABLET_SETTINGS_QUERY =
  '(768px <= width < 1024px), (1024px <= width < 1180px) and (orientation: portrait)';

/** The compact header (icon-only buttons) is shared with narrow tablets. */
export const NARROW_HEADER_QUERY = '(width < 768px)';

export const TOUCH_TARGETS_QUERY = '(any-pointer: coarse)';

export const NO_HOVER_QUERY = '(hover: none)';
