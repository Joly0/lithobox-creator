// The "Feedback" button in the header and its dialog. The text goes to our own small server
// (server/feedback), which files it as an issue in a private repository.
import { VERSION } from '../changes';
import { getLanguage, t } from '../i18n';

const ENDPOINT = 'https://feedback.lithobox.app/';

const $ = (id: string) => document.getElementById(id)!;

let shapeId = () => '';

const MAX_SHOTS = 3; // the server takes no more
const MAX_IMAGE = 1024 * 1024;
const MAX_BODY = 16 * 1024 + MAX_SHOTS * Math.ceil((MAX_IMAGE * 4) / 3);
const SHOT_SIZE = 1600; // longest side in pixels: text stays readable, the upload stays small

/** A picture made smaller for sending: WebP where the browser can write it, JPEG otherwise. */
async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SHOT_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
  const webp = await encode('image/webp');
  // Safari writes PNG when asked for WebP
  if (webp?.type === 'image/webp') return webp;
  const jpeg = await encode('image/jpeg');
  if (!jpeg) throw new Error('feedback: picture could not be encoded');
  return jpeg;
}

/** What the server expects: the type and the bytes as base64. */
async function encodeShot(blob: Blob): Promise<{ type: string; data: string }> {
  const url = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
  return { type: blob.type, data: url.slice(url.indexOf(',') + 1) };
}

/** What every message carries besides the text. */
export const feedbackContext = () => ({
  version: `${VERSION.date} (${VERSION.commit})`,
  shape: shapeId(),
  browser: navigator.userAgent,
  language: getLanguage(),
});

type Failure = 'failed' | 'uncertain' | 'limited' | 'limitedUncertain' | 'tooLarge';

async function sendFeedback(body: string): Promise<Failure | null> {
  if (new Blob([body]).size > MAX_BODY) return 'tooLarge';
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      // Allow 60 seconds for the request body, 50 for GitHub and some network overhead.
      signal: AbortSignal.timeout(120_000),
    });
    if (res.ok) return null;
    if (res.status === 413) return 'tooLarge';
    const result = await res.json().catch(() => null);
    if (res.status === 429) return result?.uncertain ? 'limitedUncertain' : 'limited';
    if (res.status === 408 || result?.uncertain || (res.status >= 500 && result?.uncertain !== false))
      return 'uncertain';
    return 'failed';
  } catch {
    // A disconnected browser can't tell whether the message arrived.
    return 'uncertain';
  }
}

function label(el: HTMLElement, key: string): void {
  el.dataset.i18n = key;
  el.textContent = t(key);
}

/** One draft per form, kept only in this page. Edits start a different submission. */
export function feedbackSender(send: HTMLButtonElement, error: HTMLElement) {
  let last: { digest: string; requestId: string; started: number; uncertain: boolean } | undefined;
  return async (prepare: () => Promise<Record<string, unknown> | null>): Promise<boolean> => {
    if (send.disabled) return false;
    send.disabled = true;
    send.form!.inert = true;
    label(send, 'feedback.sending');
    error.hidden = true;
    let failure: Failure | null = null;
    try {
      const data = await prepare();
      if (data) {
        // Keep only a fingerprint so removing a picture also releases its encoded bytes.
        const bytes = new TextEncoder().encode(JSON.stringify(data));
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).join(',');
        if (last?.digest !== digest)
          last = { digest, requestId: crypto.randomUUID(), started: Date.now(), uncertain: false };
        const ageMs = last.uncertain ? Date.now() - last.started : undefined;
        const body = JSON.stringify({
          ...data,
          ...feedbackContext(),
          requestId: last.requestId,
          retry: last.uncertain,
          ageMs,
        });
        failure = await sendFeedback(body);
        // A later rejection (for example a proxy limit) can't rule out an earlier delivery.
        last.uncertain ||= failure === 'uncertain' || failure === 'limitedUncertain';
        if (failure === 'limited' && last.uncertain) failure = 'limitedUncertain';
      }
    } catch {
      failure = 'failed';
    } finally {
      send.form!.inert = false;
      send.disabled = false;
    }
    if (failure) {
      label(error, `feedback.${failure}`);
      error.hidden = false;
      label(send, 'feedback.retry');
      return false;
    }
    last = undefined;
    label(send, 'feedback.send');
    return true;
  };
}

/** The labels that are not plain text in the page; call again after a language change. */
export function renderFeedback(): void {
  $('feedbackOpen').setAttribute('aria-label', t('feedback.button'));
  $('feedbackShotAdd').setAttribute('aria-label', t('feedback.shotAdd'));
  $('feedbackShots')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-label', t('feedback.shotRemove')));
  ($('feedbackMessage') as HTMLTextAreaElement).placeholder = t('feedback.placeholder');
}

export function wireFeedback(shape: () => string): void {
  shapeId = shape;
  const dialog = $('feedback') as HTMLDialogElement;
  const form = $('feedbackForm') as HTMLFormElement;
  const send = $('feedbackSend') as HTMLButtonElement;
  const submit = feedbackSender(send, $('feedbackError'));
  const thanks = $('feedbackThanks');
  const list = $('feedbackShots');
  let shots: Blob[] = [];

  const renderShots = () => {
    list.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
    list.replaceChildren(
      ...shots.map((blob, i) => {
        const item = document.createElement('div');
        item.className = 'shot';
        const img = document.createElement('img');
        img.src = URL.createObjectURL(blob);
        img.alt = '';
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '✕';
        remove.setAttribute('aria-label', t('feedback.shotRemove'));
        remove.addEventListener('click', () => {
          shots.splice(i, 1);
          renderShots();
        });
        item.append(img, remove);
        return item;
      }),
    );
    $('feedbackShotAdd').hidden = shots.length >= MAX_SHOTS;
  };
  const prepareShots = async (files: Iterable<Blob>) => {
    for (const file of files) {
      if (shots.length >= MAX_SHOTS) break;
      if (!file.type.startsWith('image/')) continue;
      try {
        const shot = await shrink(file);
        if (shots.length < MAX_SHOTS) shots.push(shot);
      } catch {
        // a format this browser can't open (e.g. HEIC on some systems) is left out
      }
    }
    renderShots();
  };
  let preparing = 0;
  const addShots = (files: Iterable<Blob>) => {
    if (form.inert) return;
    preparing++;
    send.disabled = true;
    prepareShots(files)
      .finally(() => {
        send.disabled = --preparing > 0;
      })
      .catch((error) => {
        // Never send new pictures if their previews could not be displayed.
        shots.splice(list.childElementCount);
        console.error('Could not prepare feedback screenshots', error);
      });
  };
  const picker = $('feedbackShotFile') as HTMLInputElement;
  $('feedbackShotAdd').addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    addShots([...(picker.files ?? [])]);
    picker.value = '';
  });
  // Ctrl+V with a picture on the clipboard, anywhere in the dialog
  dialog.addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    addShots(files);
  });

  $('feedbackOpen').addEventListener('click', () => {
    form.hidden = false;
    thanks.hidden = true;
    const c = feedbackContext();
    // shows exactly what is sent, so nobody has to take our word for it
    $('feedbackContext').replaceChildren(
      ...[
        ['feedback.version', c.version],
        ['ui.shape', c.shape],
        ['feedback.browser', c.browser],
        ['feedback.language', c.language],
      ].map(([key, value]) => {
        const li = document.createElement('li');
        li.textContent = `${t(key)}: ${value}`;
        return li;
      }),
    );
    dialog.showModal();
  });
  $('feedbackClose').addEventListener('click', () => dialog.close());
  // a click on the backdrop lands on the dialog itself
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  const submitForm = async () => {
    if (shots.some((shot) => shot.size > MAX_IMAGE)) {
      label($('feedbackError'), 'feedback.tooLarge');
      $('feedbackError').hidden = false;
      return;
    }
    const sent = await submit(async () => ({
      ...Object.fromEntries(new FormData(form)),
      screenshots: await Promise.all(shots.map(encodeShot)),
    }));
    if (!sent) return;
    form.reset();
    shots = [];
    renderShots();
    form.hidden = true;
    thanks.hidden = false;
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitForm().catch((error) => {
      // The sender handles delivery errors. A UI failure can also occur after success.
      form.inert = false;
      send.disabled = false;
      console.error('Could not update the feedback form', error);
    });
  });
}
