// The quick rating that slides in after a download: one tap on a star, then an optional comment.
// Stars and the quick reasons only go to the page statistics; a written comment goes to the feedback server.
import { CHANGES } from '../changes';
import { t } from '../i18n';
import { track } from '../track';
import { feedbackContext, feedbackSender } from './feedback';

const $ = (id: string) => document.getElementById(id)!;

const DAY = 86_400_000;
const KEY = 'rating';
// a new "What's new" entry counts as a new version; the commit hash changes on every deploy
const RELEASE = CHANGES[0]?.date ?? '';

export interface RatingState {
  release: string;
  ratedAt?: number;
  closedAt?: number;
  closes: number;
}

/** Ask once per release, then not for 30 days after a rating or 7 after a close, and never after three closes. */
export function shouldAsk(s: RatingState | null, release: string, now: number): boolean {
  if (!s || s.release !== release) return true;
  if (s.ratedAt && now - s.ratedAt < 30 * DAY) return false;
  if (s.closes >= 3) return false;
  return !s.closedAt || now - s.closedAt >= 7 * DAY;
}

function load(): RatingState | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

function store(s: RatingState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
}

let asked = false; // at most once per visit
let newVersion = false;
let state: RatingState = { release: RELEASE, closes: 0 };
let stars = 0;
let hideTimer = 0;
let trackTimer = 0;
let reasonTimer = 0;
/** Quick answers to "What should be better?", offered below five stars. */
const REASONS = ['hard', 'missing', 'broken', 'print'];
const counted = new Set<string>(); // reasons already sent for this rating
let byHand = false; // opened from the tab: closing it is no answer to a question

/** The texts the page sweep can't set; call again after a language change. */
export function renderRating(): void {
  $('rateTitle').textContent = t(
    stars ? 'feedback.rate.thanks' : newVersion ? 'feedback.rate.titleNew' : 'feedback.rate.title',
  );
  $('rateAsk').textContent = t(stars && stars < 5 ? 'feedback.rate.low' : 'feedback.rate.high');
  $('rateReasons').hidden = !stars || stars === 5;
  reasonChips().forEach((b) => (b.textContent = t(`feedback.rate.reason.${b.value}`)));
  $('rateClose').setAttribute('aria-label', t('changes.close'));
  $('rateStars')
    .querySelectorAll<HTMLInputElement>('input')
    .forEach((b, i) =>
      b.setAttribute('aria-label', t(i === 0 ? 'feedback.rate.starOne' : 'feedback.rate.star', { n: i + 1 })),
    );
}

/** Count the rating once, with the star it ended on. */
function flush(): void {
  if (!trackTimer) return;
  clearTimeout(trackTimer);
  trackTimer = 0;
  track('rating', { stars: String(stars), shape: feedbackContext().shape });
}

const reasonChips = () => $('rateReasons').querySelectorAll<HTMLButtonElement>('button');

/** Count each chosen reason once. */
function flushReasons(): void {
  clearTimeout(reasonTimer);
  if (stars === 5) return;
  for (const b of reasonChips()) {
    if (b.getAttribute('aria-pressed') !== 'true' || counted.has(b.value)) continue;
    counted.add(b.value);
    track('rating-reason', { reason: b.value, stars: String(stars), shape: feedbackContext().shape });
  }
}

const isOpen = () => $('rate').classList.contains('open');

/** Back to the tab on the desktop; gone on a phone. */
function hide(): void {
  flush();
  flushReasons();
  clearTimeout(hideTimer);
  $('rate').classList.remove('open');
  $('rateTab').setAttribute('aria-expanded', 'false');
}

/** Closed without a rating: asked again less often. */
function dismiss(): void {
  hide();
  if (stars || byHand) return;
  state = { ...state, closes: state.closes + 1, closedAt: Date.now() };
  store(state);
}

function show(manual: boolean): void {
  // already out: keep what the person is typing
  if (isOpen()) return;
  byHand = manual;
  // Keep the stars and the retry guidance with a pending or failed comment.
  if ($('rateError').hidden && !$('rateForm').inert) {
    stars = 0;
    counted.clear();
    reasonChips().forEach((b) => b.setAttribute('aria-pressed', 'false'));
    $('rateStars')
      .querySelectorAll('input')
      .forEach((b) => (b.checked = false));
    $('rateStars')
      .querySelectorAll('.star')
      .forEach((b) => b.classList.remove('on'));
    $('rateForm').hidden = true;
  }
  $('rateThanks').hidden = true;
  renderRating();
  $('rate').classList.add('open');
  $('rateTab').setAttribute('aria-expanded', 'true');
  // nobody touched it: it goes back by itself
  if (!manual) hideTimer = window.setTimeout(dismiss, 15_000);
}

/** After a download; shows the panel when the rules above allow it. */
export function offerRating(): void {
  if (asked) return;
  asked = true;
  const s = load();
  if (!shouldAsk(s, RELEASE, Date.now())) return;
  newVersion = !!s?.ratedAt && s.release !== RELEASE;
  state = s?.release === RELEASE ? s : { release: RELEASE, closes: 0 };
  // after the browser's own download prompt, not on top of it
  setTimeout(() => show(false), 2000);
}

function rate(n: number): void {
  stars = n;
  // a change of mind within a few seconds replaces the rating instead of adding one
  clearTimeout(trackTimer);
  trackTimer = window.setTimeout(flush, 5000);
  state = { release: RELEASE, ratedAt: Date.now(), closes: 0 };
  store(state);
  $('rateStars')
    .querySelectorAll<HTMLInputElement>('input')
    .forEach((b, i) => (b.checked = i + 1 === n));
  $('rateStars')
    .querySelectorAll('.star')
    .forEach((b, i) => b.classList.toggle('on', i < n));
  $('rateForm').hidden = false;
  renderRating();
}

export function wireRating(): void {
  const panel = $('rate');
  const form = $('rateForm') as HTMLFormElement;
  const message = $('rateMessage') as HTMLTextAreaElement;
  const send = $('rateSend') as HTMLButtonElement;
  const submit = feedbackSender(send, $('rateError'));

  // the stars are one radio group, so the selected state is announced and the arrow keys work
  $('rateStars').replaceChildren(
    ...[1, 2, 3, 4, 5].map((n) => {
      const label = document.createElement('label');
      label.className = 'star';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'rateStar';
      input.value = String(n);
      input.addEventListener('change', () => rate(n));
      // an SVG star, so it looks the same whatever star glyph the system font has
      const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      glyph.setAttribute('class', 'star-glyph');
      glyph.setAttribute('viewBox', '0 0 24 24');
      glyph.setAttribute('aria-hidden', 'true');
      const star = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      star.setAttribute('d', 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z');
      glyph.append(star);
      label.append(input, glyph);
      return label;
    }),
  );
  $('rateReasons').replaceChildren(
    ...REASONS.map((reason) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.value = reason;
      chip.setAttribute('aria-pressed', 'false');
      chip.addEventListener('click', () => {
        chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
        // like the stars: a change of mind within a few seconds is not counted
        clearTimeout(reasonTimer);
        reasonTimer = window.setTimeout(flushReasons, 5000);
      });
      return chip;
    }),
  );
  $('rateClose').addEventListener('click', dismiss);
  $('rateTab').addEventListener('click', () => {
    if (isOpen()) return dismiss();
    show(true);
    $('rateStars').querySelector<HTMLInputElement>('input')?.focus();
  });
  panel.addEventListener('keydown', (e) => e.key === 'Escape' && dismiss());
  // once someone is using it, it stays until they close it
  addEventListener('pagehide', () => {
    flush();
    flushReasons();
  });
  for (const type of ['pointerdown', 'focusin']) panel.addEventListener(type, () => clearTimeout(hideTimer));

  // more to say: carry the text over to the full form
  $('rateMore').addEventListener('click', () => {
    if ($('feedbackForm').inert) return;
    $('feedbackOpen').click();
    ($('feedbackMessage') as HTMLTextAreaElement).value = message.value;
    hide();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (send.disabled) return;
    flush();
    flushReasons();
    // The stars are already counted. Only a comment goes to the server.
    $('rateStars').inert = true;
    const sent = await submit(async () =>
      message.value.trim() ? { kind: 'rating', stars, message: message.value } : null,
    );
    $('rateStars').inert = false;
    if (!sent) return;
    form.reset();
    form.hidden = true;
    $('rateThanks').hidden = false;
    hideTimer = window.setTimeout(hide, 3000);
  });
}
