// The download controls: slicer profile, export snapshots, failure alerts, the download menu
// and the note after a download. Turning a build into files is in export.ts.
import { matchingPreset, type ShapeDefinition } from '../core/shape';
import type { BuildResult, ParamValues } from '../core/types';
import { loadProfile, profileFromFile, saveProfile, type StoredProfile } from '../export/profile';
import type { BuildCoordinator } from '../geometry/buildCoordinator';
import { t } from '../i18n';
import { track, trackProblem } from '../track';
import { MissingPartError, NoPrintablePartsError, wireExports, type ExportContext } from './export';
import type { PicturesPanel } from './pictures';

interface DownloadControls {
  pictures: Pick<PicturesPanel, 'restore' | 'placements'>;
  preview: Pick<BuildCoordinator, 'revision' | 'last' | 'wait' | 'fullQualityResult'>;
  currentDesign(): { shape: ShapeDefinition; values: ParamValues };
  partName(id: string, shapeId: string): string;
  baseName(): string;
  /** The bed plates are laid out on, which follows the profile. */
  printBed(): [number, number];
  /** A profile was loaded or cleared: update the facts and the print view. */
  profileChanged(): void;
  /** The alert under the preview changed its text. */
  alertChanged(): void;
}

export interface Downloads {
  /** The imported slicer profile, if any. */
  readonly profile: StoredProfile | null;
  /** Download one part's STL (the parts list in the menu). */
  downloadStl(partId: string): Promise<void>;
  /** Name the warnings on the menu's arrow. */
  setWarningCount(count: number): void;
  /** Translate the profile line and the arrow's name. */
  render(): void;
  hideDownloadToast(): void;
  /** A failed download's message is showing for the current design. */
  failureShown(): boolean;
  /** A preview error replaced the download's message. */
  forgetFailure(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function wireDownloads(controls: DownloadControls): Downloads {
  const { pictures, preview } = controls;
  const status = $('status');
  const statusError = $('statusError');
  // A background refinement can finish while the user is retrying a failed export.
  let exportErrorRevision: number | undefined;

  // ------------------------------------------------------------ slicer profile
  let profile: StoredProfile | null = loadProfile();
  const profileInfo = $('profileInfo');

  function renderProfile(): void {
    profileInfo.textContent = profile
      ? t('profile.loaded', { printer: profile.printer, print: profile.print, filaments: profile.filaments.join(', ') })
      : t('profile.none');
    $('profileClear').hidden = !profile;
  }

  function refreshProfile(): void {
    saveProfile(profile);
    renderProfile();
    controls.profileChanged();
  }

  $('profileLoad').addEventListener('click', () => $<HTMLInputElement>('profileFile').click());
  $<HTMLInputElement>('profileFile').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      profile = await profileFromFile(file);
    } catch (err) {
      profileInfo.textContent = t(err instanceof Error ? err.message : 'profile.errNotProject');
      return;
    }
    refreshProfile();
  });
  $('profileClear').addEventListener('click', () => {
    profile = null;
    refreshProfile();
  });

  // ------------------------------------------------------------ export
  async function exportResult(): Promise<BuildResult | null> {
    if (!pictures.placements.size) return preview.last;
    const requested = preview.revision;
    status.textContent = t('status.exporting');
    try {
      return await preview.fullQualityResult();
    } catch (e) {
      if (requested === preview.revision)
        downloadFailed(t('export.errBuild', { error: e instanceof Error ? e.message : String(e) }), 'build', e);
      return null;
    } finally {
      if (requested === preview.revision) status.textContent = '';
    }
  }

  async function exportSnapshot(): Promise<ExportContext | null> {
    hideDownloadToast();
    await pictures.restore();
    if (!(await preview.wait())) return null;
    const requested = preview.revision;
    const shapeId = controls.currentDesign().shape.id;
    return {
      isCurrent: () => requested === preview.revision,
      result: exportResult(),
      partName: (id) => controls.partName(id, shapeId),
      baseName: controls.baseName(),
      title: t('app.title'),
      bed: controls.printBed(),
      profile,
    };
  }

  /** A download that did not happen: say what to do, in the alert under the preview, until the design changes or a download works. */
  function downloadFailed(message: string, reason: string, error?: unknown): void {
    trackProblem('download-failed', { reason, shape: controls.currentDesign().shape.id }, error);
    exportErrorRevision = preview.revision;
    statusError.textContent = message;
    controls.alertChanged();
  }

  const downloadStl = wireExports(
    exportSnapshot,
    { bambu: $('export3mf'), plain: $('exportPlain'), stl: $('exportStl') },
    {
      done() {
        if (exportErrorRevision !== preview.revision) return;
        exportErrorRevision = undefined;
        statusError.textContent = '';
        controls.alertChanged();
      },
      failed(err) {
        if (err instanceof NoPrintablePartsError) downloadFailed(t('export.errEmpty'), 'empty');
        else if (err instanceof MissingPartError) downloadFailed(t('export.errPart'), 'part');
        else downloadFailed(t('export.errFile'), 'file', err);
      },
    },
  );
  // shortcut: counts the click, also in the rare case the build fails and nothing downloads
  for (const [format, id] of [
    ['3mf', 'export3mf'],
    ['plain3mf', 'exportPlain'],
    ['stl', 'exportStl'],
  ]) {
    $(id).addEventListener('click', () => {
      const { shape, values } = controls.currentDesign();
      track('export', {
        format,
        shape: shape.id,
        preset: matchingPreset(shape, values)?.id ?? 'custom',
        pictures: String(pictures.placements.size),
      });
    });
  }

  // ------------------------------------------------------------ download details
  // The split arrow and Details open the other formats, the info list and the parts. On a
  // touch screen the panel is a bottom sheet; on a wide screen a small menu above the bar.
  const exportMenu = $<HTMLDivElement>('exportMenu');
  const splitArrow = $<HTMLButtonElement>('exportSplit');
  const factsDetails = $<HTMLButtonElement>('factsDetails');
  let warningCount = 0;
  /** The arrow's name includes the warning count, so a phone still hears what is wrong. */
  function renderExportLabel(): void {
    const label =
      warningCount === 0
        ? t('export.other')
        : warningCount === 1
          ? t('export.otherWarning', { n: warningCount })
          : t('export.otherWarnings', { n: warningCount });
    splitArrow.setAttribute('aria-label', label);
  }
  function setExportMenu(open: boolean, returnFocus = false): void {
    const wasOpen = !exportMenu.hidden;
    exportMenu.hidden = !open;
    splitArrow.setAttribute('aria-expanded', String(open));
    factsDetails.setAttribute('aria-expanded', String(open));
    if (open) $<HTMLButtonElement>('exportPlain').focus();
    else if (wasOpen && returnFocus) splitArrow.focus();
  }
  for (const b of [splitArrow, factsDetails])
    b.addEventListener('click', () => setExportMenu(Boolean(exportMenu.hidden)));
  for (const b of [
    $<HTMLButtonElement>('exportPlain'),
    $<HTMLButtonElement>('exportStl'),
    $<HTMLButtonElement>('exportMenuClose'),
  ])
    b.addEventListener('click', () => setExportMenu(false, true));
  document.addEventListener('click', (e) => {
    const target = e.target as Node;
    if (
      !exportMenu.hidden &&
      !exportMenu.contains(target) &&
      !splitArrow.contains(target) &&
      !factsDetails.contains(target)
    )
      setExportMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || exportMenu.hidden) return;
    setExportMenu(false, true);
  });

  // after a download: name the file and say what to do with it
  let toastTimer = 0;
  let statusTimer = 0;
  document.addEventListener('lithobox:downloaded', (e) => {
    const name = (e as CustomEvent<{ name?: string }>).detail?.name;
    if (!name) return;
    const message = t('export.toast', { name });
    $('toastText').textContent = message;
    $('downloadToast').hidden = false;
    // the status region is always in the page; set its text after the toast is shown
    clearTimeout(statusTimer);
    $('downloadStatus').textContent = '';
    statusTimer = window.setTimeout(() => {
      $('downloadStatus').textContent = message;
    }, 50);
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      $('downloadToast').hidden = true;
    }, 12_000);
  });
  /** Take back the last "downloaded" note, including its announcement that may still be pending. */
  function hideDownloadToast(): void {
    clearTimeout(toastTimer);
    clearTimeout(statusTimer);
    $('downloadToast').hidden = true;
    $('downloadStatus').textContent = '';
  }
  $('toastClose').addEventListener('click', hideDownloadToast);

  return {
    get profile() {
      return profile;
    },
    downloadStl,
    setWarningCount(count) {
      warningCount = count;
      renderExportLabel();
    },
    render() {
      renderProfile();
      renderExportLabel();
    },
    hideDownloadToast,
    failureShown: () => exportErrorRevision === preview.revision,
    forgetFailure() {
      exportErrorRevision = undefined;
    },
  };
}
