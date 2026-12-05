// The guide pages' only script: the same Feedback dialog as the app pages
// (src/ui/feedback.ts) and the language popover's open and close behaviour.
// No app, no 3D viewer, no three.js: the content is baked into the page by
// the build, so this stays small on purpose.
import { loadLanguage, setLanguage, t } from './i18n';
import { renderFeedback, wireFeedback } from './ui/feedback';
import './guide.css';

// The built page carries its language in <html lang>: what it says decides,
// not a saved preference or the browser's locale.
const lang = document.documentElement.lang || 'en';
await loadLanguage(lang).catch(() => {});
setLanguage(lang);

// the dialog and button texts, translated the same way the app does it
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset.i18n!);
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-aria-label]')) el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel!));

renderFeedback();
wireFeedback(() => document.body.dataset.guide ?? '');

// the language switch is a plain <details> (no menu code from the app): close it
// by hand when the click lands elsewhere or Escape is pressed
const langSwitch = document.getElementById('langSwitch') as HTMLDetailsElement | null;
if (langSwitch) {
  document.addEventListener('click', (e) => {
    if (!langSwitch.contains(e.target as Node)) langSwitch.removeAttribute('open');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !langSwitch.open) return;
    langSwitch.removeAttribute('open');
    (langSwitch.querySelector('summary') as HTMLElement).focus();
  });
}
