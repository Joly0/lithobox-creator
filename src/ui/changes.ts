// The version label in the header and the "What's new" dialog it opens.
import { CHANGES, VERSION, type ChangeDay } from '../changes';
import { getLanguage, t } from '../i18n';

const $ = (id: string) => document.getElementById(id)!;

/** A YYYY-MM-DD date in the page's language (noon, so no time zone moves it a day). */
function day(date: string): string {
  return new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium' }).format(new Date(`${date}T12:00:00`));
}

/** Fill the label and the dialog in the current language; call again after a language change. */
export function renderChanges(): void {
  // a small button: a star, "What's new" and the version's date (the hash is in the dialog)
  const label = $('version');
  label.innerHTML =
    '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" /></svg>';
  const text = document.createElement('span');
  text.className = 'version-text';
  text.textContent = t('changes.title');
  const date = document.createElement('span');
  date.className = 'version-date';
  date.textContent = day(VERSION.date);
  label.append(text, date);
  for (const el of document.querySelectorAll('.menu-changes-date')) el.textContent = day(VERSION.date);
  label.title = t('changes.version', { commit: VERSION.commit, date: day(VERSION.date) });
  label.setAttribute('aria-label', t('changes.title'));
  const lang = getLanguage();
  const list = $('changesList');
  list.replaceChildren();
  for (const d of CHANGES) {
    const h = document.createElement('h3');
    h.textContent = day(d.date);
    const ul = document.createElement('ul');
    for (const item of d.items) {
      const li = document.createElement('li');
      li.textContent = item[lang] ?? item.en;
      ul.append(li);
    }
    list.append(h, ul);
  }
  $('changesVersion').textContent = t('changes.version', { commit: VERSION.commit, date: day(VERSION.date) });
  if (!$('newsCard').hidden) renderNews();
}

const SEEN_KEY = 'changesSeen';
/** The newest changelog day: a deploy without a new entry (a dependency update) shows nothing new. */
const NEWEST = CHANGES[0].date;

/** The last changelog day this browser has seen; storage errors count as the newest, so nothing sticks. */
function lastSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return NEWEST;
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, NEWEST);
  } catch {
    /* private mode */
  }
  $('menuToggle').classList.remove('has-news');
  $('newsCard').hidden = true;
}

/** The changelog days after the last one seen, newest first (all of them for a browser that never opened the list). */
export function unseenDays(last: string | null, changes: ChangeDay[] = CHANGES): ChangeDay[] {
  return changes.filter((d) => last === null || d.date > last);
}

/** One line per day for the card: its headline, or else its first item's first sentence. */
export function dayLine(d: ChangeDay, lang: string): string {
  if (d.headline) return d.headline[lang] ?? d.headline.en;
  const first = d.items[0][lang] ?? d.items[0].en;
  return first.split(/(?<=[.!?])\s/)[0];
}

/** Only the newest unseen day, in one line: the card is a nudge, the dialog has the rest. */
function renderNews(): void {
  const [newest] = unseenDays(lastSeen());
  if (newest) $('newsText').textContent = dayLine(newest, getLanguage());
  $('newsClose').setAttribute('aria-label', t('changes.close'));
}

/**
 * `offerNews`: a returning visitor who is not seeing the new-design popup this time. They get a
 * small card above the download bar once per changelog update; it takes no focus and goes away
 * on close or when the list is opened. A first visit marks everything seen without a card.
 */
export function wireChanges(offerNews: boolean, returning: boolean): void {
  const dialog = $('changes') as HTMLDialogElement;
  const last = lastSeen();
  if (!returning && last === null) markSeen();
  // the phone menu button carries a dot until the newest changes were opened once
  $('menuToggle').classList.toggle('has-news', lastSeen() !== NEWEST);
  dialog.addEventListener('close', markSeen);
  $('newsClose').addEventListener('click', markSeen);
  $('newsAll').addEventListener('click', () => dialog.showModal());
  if (offerNews && unseenDays(lastSeen()).length) {
    // after the first paint and build, so it never covers the page while it loads
    setTimeout(() => {
      renderNews();
      const card = $('newsCard');
      const barTop = document.querySelector('.outbar')?.getBoundingClientRect().top ?? window.innerHeight;
      card.style.bottom = `${Math.max(12, window.innerHeight - barTop + 12)}px`;
      card.hidden = false;
    }, 1500);
  }
  $('version').addEventListener('click', () => dialog.showModal());
  $('changesClose').addEventListener('click', () => dialog.close());
  // a click on the backdrop lands on the dialog itself
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
}
