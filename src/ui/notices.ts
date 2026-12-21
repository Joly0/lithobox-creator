// What the status line and the alert under the preview say about builds and the print view.
// Both are live regions, so a screen reader hears each text as it is set. A failed download
// shares the alert: its message stays until the design changes or a download works.
import type { BuildResult } from '../core/types';
import { t } from '../i18n';
import { PREVIEW_RES } from '../litho/build';

interface NoticesHost {
  /** The alert shows a failed download of the current design, which other messages leave alone. */
  downloadFailureShown(): boolean;
  /** The alert changed its text, so the space it takes may have changed. */
  alertChanged(): void;
}

export interface Notices {
  built(result: BuildResult, ms: number, resolution: number): void;
  buildFailed(message?: string): void;
  printing(): void;
  printShown(result: BuildResult, resolution: number, triangles: number): void;
  printFailed(error: string): void;
  printClosed(): void;
  /** Take back the print view's own error, and only that. */
  clearPrintError(): void;
}

export function previewNotices({ downloadFailureShown, alertChanged }: NoticesHost): Notices {
  const status = document.getElementById('status')!;
  const statusError = document.getElementById('statusError')!;
  let printError: string | undefined;

  return {
    built(r, ms, lastRes) {
      // say whether the relief shown is the quick sketch or the chosen detail
      const fine = lastRes < PREVIEW_RES && r.parts.some((p) => p.relief);
      status.textContent = fine
        ? t('status.builtFine', { ms: Math.round(ms), res: lastRes })
        : t('status.built', { ms: Math.round(ms) });
      if (!downloadFailureShown()) statusError.textContent = '';
      alertChanged();
    },
    buildFailed(message) {
      status.textContent = '';
      statusError.textContent = t('status.error', { error: message ?? t('pictures.loadError') });
      alertChanged();
    },
    printing() {
      status.textContent = t('status.printViewBusy');
    },
    printShown(r, res, tris) {
      status.textContent = t(r.parts.some((p) => p.relief) ? 'status.printView' : 'status.printViewPlain', {
        res,
        tris: Math.round(tris),
      });
    },
    printFailed(error) {
      status.textContent = '';
      if (downloadFailureShown()) return;
      printError = t('status.error', { error });
      statusError.textContent = printError;
      alertChanged();
    },
    printClosed() {
      status.textContent = '';
    },
    clearPrintError() {
      if (printError && statusError.textContent === printError) {
        statusError.textContent = '';
        alertChanged();
      }
      printError = undefined;
    },
  };
}
