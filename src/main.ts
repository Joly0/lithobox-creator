import './style.css';
import { linkFormat, settleFormats } from './core/format';
import { allParams, defaultValues, matchingPreset, round, sanitize, settleLimits } from './core/shape';
import { track } from './track';
import type { BuildResult, Message, ParamValues } from './core/types';
import { loadProfile, profileFromFile, saveProfile, type StoredProfile } from './export/profile';
import { PROJECT_EXT, PROJECT_LIMITS, ProjectError, readProject, writeProject } from './export/project';
import { GeometryClient } from './geometry/client';
import { detectLanguage, languageFromPath, languages, loadLanguage, onLanguageChange, setLanguage, shapeKey, t } from './i18n';
import { shapeFromPath, shapePageFromPath, shapePagePath } from './i18n/pages';
import { getShape, resolveShapeId, shapes } from './shapes';
import { ParamPanel } from './ui/panel';
import { PicturesPanel } from './ui/pictures';
import { PresetChips, ShapePicker } from './ui/shapepicker';
import { CHRISTMAS, ChristmasRow } from './ui/christmas';
import { christmasSeason } from './ui/season';
import { loadLastShape, loadSettings, saveSettings } from './ui/storage';
import { colourPicture, evenLight, inColour, photoSlots, pictureArea, PREVIEW_RES, QUALITY_RES, stitchRound, thinnest } from './litho/build';
import { photoBitmaps, SampleCache } from './litho/photoCache';
import { sampleLuminance, sampleSize } from './litho/image';
import { triangleEstimate, type Luminance } from './litho/mesh';
import { browserFamily } from './ui/browser';
import { COMPACT_QUERY, TABLET_QUERY } from './ui/breakpoints';
import { replayRestored } from './ui/restore';
import { printLayout } from './ui/printlayout';
import { oversizedPart } from './core/printBed';
import { isPrintablePart } from './core/printObjects';
import { renderChanges, wireChanges } from './ui/changes';
import { wireDesign } from './ui/design';
import { renderFeedback, wireFeedback } from './ui/feedback';
import { renderRating, wireRating } from './ui/rating';
import { MissingPartError, NoPrintablePartsError, save, wireExports, type ExportContext } from './ui/export';
import { changedValues, hashFor, readHash } from './ui/hash';
import { NoViewer, PendingViewer, webglAvailable, type ModelViewer } from './ui/noviewer';
import type { LampMap } from './ui/lampmaterial';
import { hiddenParts, isLamp, isLithophane } from './ui/hidden';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** The page's own controls, before the settings panels add theirs (see the end of this file). */
const staticInputs = [...document.querySelectorAll<HTMLInputElement>('input')];

// ------------------------------------------------------------ state from URL
function writeHash(): void {
  const changed = changedValues(shape, values);
  history.replaceState(null, '', `#${hashFor(shape.id, changed)}`);
  // also remember them in this browser for the next visit
  saveSettings(shape.id, changed);
}

const fromLink = readHash(location.hash);
const fromPage = shapePageFromPath(location.pathname);
// a shape page (/lithophane-lamp/) opens its shape, unless a share link names another
const initial = resolveShapeId(fromLink.shape ?? fromPage?.shape ?? loadLastShape() ?? shapes[0].id, fromLink.params);
let shape = getShape(initial.id);
// a share link (settings in the address) wins; otherwise the last visit's settings
const hasLink = new URLSearchParams(location.hash.slice(1)).has('p');
const storedValues = (id: string) => (loadSettings(id) as Partial<ParamValues> | null) ?? {};
// a page for one kind of a shape (the heart page opens the ornament) shows that kind, whatever was last made
const pageValues = !fromLink.shape && fromPage?.shape === initial.id ? fromPage.values : {};
let values = sanitize(shape, hasLink ? { ...pageValues, ...initial.values } : { ...storedValues(shape.id), ...pageValues, ...initial.values });
/** The values as last built: a 'custom' picture format keeps their proportions. */
let before: ParamValues = { ...values };
let last: BuildResult | null = null;
/** Re-centre the camera after the next build (set when the size jumps). */
let reframe = false;

{
  // the page's own language before the first render; a failed fetch leaves English
  const lang = detectLanguage();
  await loadLanguage(lang).catch(() => {});
  setLanguage(lang);
}

// ------------------------------------------------------------ viewer + worker
let viewer: ModelViewer;
let noViewer: NoViewer | null = null;
/** While the three.js chunk loads: keeps the latest state for the real viewer. */
let pending: PendingViewer | null = null;
/** One start at a time: a second click on the fallback's retry must not build two viewers. */
let starting = false;

async function startViewer(): Promise<boolean> {
  if (starting) return false;
  starting = true;
  try {
    // ?no3d simulates a browser without WebGL, to check the fallback
    if (new URLSearchParams(location.search).has('no3d') || !webglAvailable()) throw new Error('no3d');
    // three.js is most of the old main bundle, so it loads in its own chunk and the page
    // paints first; what the app builds and sets meanwhile waits in the pending viewer
    const { Viewer } = await import('./ui/viewer');
    const v = new Viewer($('viewport'));
    viewer = v;
    if (pending) {
      pending.replay(v);
      pending = null;
    }
    return true;
  } catch {
    return false;
  } finally {
    starting = false;
  }
}

/** No 3D in this browser: explain how to turn it on; settings and downloads still work. */
function showNoViewer(): void {
  noViewer?.remove();
  // the retry below re-applies everything from the page's own state, so nothing is kept
  pending = null;
  const fam = browserFamily();
  const steps: string[] = [];
  for (let i = 1; i <= 4 && t(`ui.noWebgl.${fam}.${i}`) !== `ui.noWebgl.${fam}.${i}`; i++) steps.push(t(`ui.noWebgl.${fam}.${i}`));
  viewer = noViewer = new NoViewer(
    $('viewport'),
    { title: t('ui.noWebglTitle'), body: t('ui.noWebgl'), howTitle: t('ui.noWebglHow'), steps, retry: t('ui.noWebglRetry') },
    () => {
      void startViewer().then((ok) => {
        if (!ok) return;
        noViewer?.remove();
        noViewer = null;
        document.body.classList.remove('no-3d');
        if (last) viewer.setParts(last.parts);
        viewer.setExplode(+$<HTMLInputElement>('explode').value);
        viewer.setSection($<HTMLInputElement>('section').checked);
        viewer.setEdges($<HTMLInputElement>('edges').checked);
        applyGhosts();
        viewer.setLamp($<HTMLInputElement>('lamp').checked);
      });
    },
  );
  document.body.classList.add('no-3d');
}

// the worker can return the first build before the viewer chunk has loaded, and the toggles
// restored from the last visit apply at once: both land in the pending viewer and are
// replayed on the real one when it is ready
viewer = pending = new PendingViewer();
void startViewer().then((ok) => {
  if (!ok) showNoViewer();
});
const status = $('status');
const statusError = $('statusError');
// Changes invalidate the preview immediately, including during the debounce window.
// A replacement request inherits the waiters of a superseded one.
let revision = 0;
// A background refinement can finish while the user is retrying a failed export.
let exportErrorRevision: number | undefined;
let ready: Promise<boolean> = Promise.resolve(false);
let finishPreview: ((ok: boolean) => void) | undefined;

async function currentPreview(): Promise<boolean> {
  await pictures.restore();
  while (true) {
    const requested = revision;
    const ok = await ready;
    if (requested === revision) return ok;
  }
}

const client = new GeometryClient(
  (r, ms, res, builtRevision) => {
    if (builtRevision !== revision) return;
    last = r;
    lastRes = res ?? PREVIEW_RES;
    if (!printView) viewer.setParts(r.parts);
    pictures.setSlots(photoSlots(r.slots, values).map((s) => ({ id: s.id, width: s.width, height: s.height, outline: s.slot.outline, margin: values.lithoMargin as number, kind: s.slot.kind })));
    // A changed slot layout can request another build with newly assigned photos.
    if (builtRevision === revision) {
      pruneGrids();
      void updateLampMaps();
      finishPreview?.(true);
      finishPreview = undefined;
      if (printView) void showPrintView();
    }
    // a Christmas card's design, once the sides it fits are built (an earlier build may still come in)
    if (pendingDesign && pictures.slotsFit(pendingDesign)) {
      const d = pendingDesign;
      pendingDesign = null;
      void pictures.useDesign(d);
    }
    applyGhosts();
    hasReliefs = r.parts.some((p) => p.relief);
    document.body.classList.toggle('has-pictures', hasReliefs);
    applyViewControls(r);
    applyLamp();
    if (reframe) viewer.frame();
    reframe = false;
    renderInfo(r);
    // say whether the relief shown is the quick sketch or the chosen detail
    const fine = lastRes < PREVIEW_RES && r.parts.some((p) => p.relief);
    status.textContent = fine ? t('status.builtFine', { ms: Math.round(ms), res: lastRes }) : t('status.built', { ms: Math.round(ms) });
    if (exportErrorRevision !== revision) statusError.textContent = '';
    applyShare();
  },
  previewFailed,
  (busy) => {
    workerBusy = busy;
    updateBusy();
  },
);

let workerBusy = false;
let sampling: symbol | undefined;
function updateBusy(): void {
  document.body.classList.toggle('busy', workerBusy || !!sampling);
}

function previewFailed(err: string, failedRevision: number): void {
  if (failedRevision !== revision) return;
  clearTimeout(refineTimer);
  sampling = undefined;
  updateBusy();
  finishPreview?.(false);
  finishPreview = undefined;
  exportErrorRevision = undefined;
  status.textContent = '';
  statusError.textContent = t('status.error', { error: err });
  applyShare();
}

let timer = 0;
let refineTimer = 0;
/** Grid of the relief now shown (the coarse preview grid or the chosen detail). */
let lastRes = PREVIEW_RES;
/** After the last change, wait this long and then show the relief at the chosen detail. */
const REFINE_DELAY = 500;

function rebuild(): void {
  revision++;
  printSeq++;
  pruneGrids();
  sampling = undefined;
  updateBusy();
  if (!finishPreview) ready = new Promise((resolve) => { finishPreview = resolve; });
  before = { ...values };
  clearTimeout(timer);
  clearTimeout(refineTimer);
  // coarse while editing, so sliders stay quick; the address bar is updated in the same
  // pause, since browsers limit how often replaceState may be called
  timer = window.setTimeout(() => {
    writeHash();
    void requestPreview();
  }, 30);
}

async function requestPreview(resolution?: number): Promise<void> {
  const requested = revision;
  const ticket = Symbol();
  const current = () => sampling === ticket;
  sampling = ticket;
  updateBusy();
  try {
    const grids = await pictureGrids(resolution ?? PREVIEW_RES, current);
    if (!current()) return;
    // Wait for the coarse samples, but arm before posting so a synchronous
    // worker failure can cancel refinement too.
    if (!resolution) refineTimer = window.setTimeout(refine, REFINE_DELAY);
    client.request({ revision, shape: shape.id, params: values, pictures: grids, resolution });
  } catch {
    if (current()) previewFailed(t('pictures.loadError'), requested);
  } finally {
    if (current()) {
      sampling = undefined;
      updateBusy();
    }
  }
}

function detailResolution(): number {
  return QUALITY_RES[String(values.lithoQuality)] ?? QUALITY_RES.normal;
}

/** Rebuild once at the chosen detail when editing has paused (the print view does its own). */
function refine(): void {
  const res = detailResolution();
  if (printView || !pictures.placements.size || res >= PREVIEW_RES) return;
  void requestPreview(res);
}

// ------------------------------------------------------------ settings panel
const onParam = (k: string, v: ParamValues) => {
  values = v;
  // a picture format keeps width and height in proportion
  // e.g. a post grows with its magnet and never shrinks below it; a grown width may leave its picture format
  const grown = settleLimits(shape, values);
  if (grown) settleFormats(values, allParams(shape));
  if (linkFormat(values, allParams(shape), k, before) || grown) panels.forEach((p) => p.setValues(values));
  syncPreset();
  rebuild();
};
// step 1 shows the shape's design groups, step 2 the groups about pictures, step 3 the printer
const panels = [
  new ParamPanel($('params'), shape, values, onParam, (g) => (g.step ?? 'design') === 'design'),
  new ParamPanel($('lithoParams'), shape, values, onParam, (g) => g.step === 'pictures'),
  new ParamPanel($('printParams'), shape, values, onParam, (g) => g.step === 'print'),
];

// ------------------------------------------------------------ steps
/** The last build had lithophanes (after a reload the photos arrive a moment after the first build). */
let hasReliefs = false;
type Step = 'design' | 'pictures' | 'print';
const STEPS: Step[] = ['design', 'pictures', 'print'];
function setStep(step: Step): void {
  document.body.dataset.step = step;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.steps .step')) {
    const selected = b.dataset.step === step;
    b.setAttribute('aria-selected', String(selected));
    b.tabIndex = selected ? 0 : -1;
  }
  for (const s of STEPS) $(`step-${s}`).hidden = s !== step;
  applyLamp();
  document.querySelector('.side')?.scrollTo({ top: 0 });
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.steps .step, [data-goto]'))
  b.addEventListener('click', () => setStep((b.dataset.step ?? b.dataset.goto) as Step));
// A tablist: Left and Right move along the tabs, Home and End jump to the ends.
const stepTabs = [...document.querySelectorAll<HTMLButtonElement>('.steps .step')];
document.querySelector<HTMLElement>('.steps')!.addEventListener('keydown', (e) => {
  const current = stepTabs.findIndex((b) => b.getAttribute('aria-selected') === 'true');
  let next = current;
  if (e.key === 'ArrowRight') next = (current + 1) % stepTabs.length;
  else if (e.key === 'ArrowLeft') next = (current - 1 + stepTabs.length) % stepTabs.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = stepTabs.length - 1;
  else return;
  e.preventDefault();
  setStep(stepTabs[next].dataset.step as Step);
  stepTabs[next].focus();
});
setStep('design');

// ------------------------------------------------------------ shape picker
// The visual cards of step 1: one per shape, a radio group driven with the arrow keys.
// A pick of the card that is checked already does nothing, like the old dropdown: its
// change event never fired for the option that was selected.
const shapePicker = new ShapePicker($('shapes'), shape.id, (id) => {
  // the shape's own card takes the outline back from a Christmas card of the same shape
  if (id === shape.id) {
    christmasPicked = null;
    syncChristmas();
    return;
  }
  setShape(id);
  track('shape', { shape: shape.id });
});
$('shapeRow').hidden = shapes.length < 2;

// ------------------------------------------------------------ Christmas row
// In season: ready-made ornaments, each a shape, a size and one of our designs (put on only
// when there is no photo yet, so a pick never replaces the visitor's own).
let pendingDesign: string | null = null;
let christmasPicked: string | null = null;
const christmasRow = new ChristmasRow($('christmas'), (card) => {
  if (card.shape !== shape.id) setShape(card.shape);
  pickPreset(card.preset);
  if (card.values) {
    values = sanitize(shape, { ...values, ...card.values });
    panels.forEach((p) => p.setValues(values));
    rebuild();
  }
  if (card.design && !pictures.placements.size) pendingDesign = card.design;
  christmasPicked = card.id;
  syncChristmas();
  track('christmas', { card: card.id });
});
$('christmasRow').hidden = !christmasSeason();
if (christmasSeason()) christmasRow.render();

function renderShapes(): void {
  shapePicker.setSelected(shape.id);
  shapePicker.render();
  if (christmasSeason()) christmasRow.render();
}

/** Switch to another shape, with the given settings or the ones last used for it. */
function setShape(id: string, params?: Partial<ParamValues>): void {
  shape = getShape(id);
  values = sanitize(shape, params ?? storedValues(shape.id));
  panels.forEach((p) => p.setShape(shape, values));
  shapePicker.setSelected(shape.id);
  $('presetRow').hidden = !shape.presets?.length;
  loadPicked();
  renderPresets();
  reframe = true;
  rebuild();
}

// ------------------------------------------------------------ presets
// The size chips: one per preset plus "Custom", a radio group like the shape cards.
const chips = new PresetChips($('presets'), (id) => pickPreset(id));
$('presetRow').hidden = !shape.presets?.length;

function renderPresets(): void {
  chips.setShape(shape);
  syncPreset();
}

/** Show the preset the current values match, or "your own size". */
function syncPreset(): void {
  chips.sync(matchingPreset(shape, values)?.id ?? null);
  syncChristmas();
}

/**
 * The Christmas card picked last keeps the outline while the settings still match it (its shape,
 * its preset's values and its own); the shape card has it otherwise.
 */
function syncChristmas(): void {
  const card = CHRISTMAS.find((c) => c.id === christmasPicked);
  // the card's preset with its own values on top (a house's size overrides the preset's)
  const want = card && card.shape === shape.id ? { ...shape.presets?.find((x) => x.id === card.preset)?.values, ...card.values } : null;
  const still = !!want && Object.entries(want).every(([k, v]) => values[k] === v);
  if (!still) christmasPicked = null;
  christmasRow.sync(christmasPicked);
  shapePicker.setSelected(christmasPicked ? '' : shape.id);
}

// The preset picked last for this shape, remembered in this browser: each setting's reset goes
// back to its value there, and shows only where the settings differ from it. "Custom" is
// checked as soon as one setting differs; picking a preset chip goes back to its values.
let picked: string | null = null;

function setPicked(id: string | null): void {
  picked = id;
  try {
    if (id) localStorage.setItem(`preset.${shape.id}`, id);
    else localStorage.removeItem(`preset.${shape.id}`);
  } catch {
    /* private mode */
  }
  const pr = shape.presets?.find((x) => x.id === picked);
  const baseline = pr ? sanitize(shape, { ...defaultValues(shape), ...pr.values }) : null;
  panels.forEach((p) => p.setBaseline(baseline));
}

/** After loading settings: the preset they match (a share link, say), else the one picked last. */
function loadPicked(): void {
  let id: string | null = null;
  try {
    id = localStorage.getItem(`preset.${shape.id}`);
  } catch {
    /* private mode */
  }
  setPicked(matchingPreset(shape, values)?.id ?? (shape.presets?.some((x) => x.id === id) ? id : null));
}
loadPicked();

function pickPreset(id: string): void {
  // the chip that is checked already is not a pick: no rebuild, no re-centring, no count
  if (matchingPreset(shape, values)?.id === id) return;
  const pr = shape.presets?.find((x) => x.id === id);
  if (!pr) return;
  values = sanitize(shape, { ...values, ...pr.values });
  reframe = true;
  panels.forEach((p) => p.setValues(values));
  setPicked(pr.id);
  syncPreset();
  rebuild();
  track('preset', { shape: shape.id, preset: pr.id });
}

$<HTMLInputElement>('advanced').addEventListener('change', (e) => panels.forEach((p) => p.setAdvanced((e.target as HTMLInputElement).checked)));
$('reset').addEventListener('click', () => {
  values = defaultValues(shape);
  reframe = true;
  panels.forEach((p) => p.setValues(values));
  setPicked(matchingPreset(shape, values)?.id ?? null);
  syncPreset();
  rebuild();
});

// ------------------------------------------------------------ view controls
$<HTMLInputElement>('explode').addEventListener('input', (e) => viewer.setExplode(+(e.target as HTMLInputElement).value));
$<HTMLInputElement>('section').addEventListener('change', (e) => viewer.setSection((e.target as HTMLInputElement).checked));
/** Hide or show the lithophanes and the lamp; re-applied after every build. */
function applyGhosts(): void {
  viewer.setHidden(last ? hiddenParts(last.parts, $<HTMLInputElement>('ghosts').checked, $<HTMLInputElement>('showLamp').checked) : []);
}
$<HTMLInputElement>('ghosts').addEventListener('change', applyGhosts);
$<HTMLInputElement>('showLamp').addEventListener('change', applyGhosts);
$<HTMLInputElement>('edges').addEventListener('change', (e) => viewer.setEdges((e.target as HTMLInputElement).checked));

const tools = document.querySelector<HTMLElement>('.tools')!;
const viewMenu = $<HTMLElement>('viewMenu');
const viewToggle = $<HTMLButtonElement>('viewToggle');
const explodeTool = document.querySelector<HTMLElement>('.tool-explode')!;
const showLampTool = $('showLamp').closest('label')!;
const ghostsTool = $('ghosts').closest('label')!;

/** Hide the view controls that change nothing for the parts of the current shape. */
function applyViewControls(r: BuildResult | null): void {
  const parts = (r?.parts ?? []).filter((p) => !p.printOnly);
  // a one-part shape has nothing to pull apart
  explodeTool.hidden = !parts.some((p) => p.explode.some((v) => Math.abs(v) > 0.001));
  // no preview lamp, nothing to hide
  showLampTool.hidden = !parts.some(isLamp);
  // hiding every lithophane only makes sense while something else is left standing
  ghostsTool.hidden = !(parts.some(isLithophane) && parts.some((p) => !isLithophane(p)));
}
applyViewControls(null);

// On a phone the explode slider lives inside the View menu; on a wider preview it is
// inline in the toolbar. Moving the same input keeps its id and its saved state.
const compactToolbar = matchMedia(COMPACT_QUERY);
function placeExplode(): void {
  const host = compactToolbar.matches ? viewMenu : tools;
  if (explodeTool.parentElement === host) return;
  if (compactToolbar.matches) viewMenu.prepend(explodeTool);
  else tools.insertBefore(explodeTool, viewToggle);
}

/** The menu is fixed: above the toolbar, left of the Rate tab and inside the preview's height. */
function positionViewMenu(): void {
  const r = viewToggle.getBoundingClientRect();
  const preview = $('viewport').getBoundingClientRect();
  const tab = document.getElementById('rateTab');
  let right = Math.max(8, window.innerWidth - r.right);
  if (tab) {
    const box = tab.getBoundingClientRect();
    // the tab stays on the preview's right edge: never slide the menu under it
    if (box.width > 0 && getComputedStyle(tab).display !== 'none') right = Math.max(right, window.innerWidth - box.left + 8);
  }
  const width = Math.max(180, Math.min(280, window.innerWidth - right - 8));
  viewMenu.style.width = `${width}px`;
  viewMenu.style.right = `${right}px`;
  viewMenu.style.bottom = `${window.innerHeight - r.top + 8}px`;
  viewMenu.style.maxHeight = `${Math.max(120, r.top - preview.top - 4)}px`;
}

function setViewMenu(open: boolean): void {
  viewMenu.hidden = !open;
  viewToggle.setAttribute('aria-expanded', String(open));
  if (open) positionViewMenu();
}

viewToggle.addEventListener('click', () => {
  setViewMenu(viewToggle.getAttribute('aria-expanded') !== 'true');
});
document.addEventListener('click', (e) => {
  if (!viewMenu.hidden && !viewMenu.contains(e.target as Node) && !viewToggle.contains(e.target as Node)) setViewMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || viewMenu.hidden) return;
  e.preventDefault();
  setViewMenu(false);
  viewToggle.focus();
});
window.addEventListener('resize', () => {
  if (!viewMenu.hidden) positionViewMenu();
});
compactToolbar.addEventListener('change', () => {
  placeExplode();
  setViewMenu(false);
});
placeExplode();

// ------------------------------------------------------------ print view
/** Show the parts as they go to the slicer: print orientation, fins, the chosen detail. */
let printView = false;
let printSeq = 0;
let printError: string | undefined;

function clearPrintError(): void {
  if (printError && statusError.textContent === printError) {
    statusError.textContent = '';
    applyShare();
  }
  printError = undefined;
}

/** The bed the print view lays plates out on: the slicer profile's, else the setting, else 256 mm. */
function printBed(): [number, number] {
  if (profile) return profile.bed;
  return typeof values.bedSize === 'number' ? [values.bedSize, values.bedSize] : [256, 256];
}

async function showPrintView(): Promise<void> {
  if (finishPreview) return; // the new preview will refresh the plates
  const seq = ++printSeq;
  status.textContent = t('status.printViewBusy');
  let r: BuildResult | null;
  try {
    r = await fullQualityResult();
  } catch (error) {
    if (seq !== printSeq || !printView) return;
    status.textContent = '';
    if (exportErrorRevision !== revision) {
      printError = t('status.error', { error: error instanceof Error ? error.message : String(error) });
      statusError.textContent = printError;
      applyShare();
    }
    return;
  }
  if (!r || seq !== printSeq || !printView) return;
  clearPrintError();
  const { parts, plates } = printLayout(r.parts, printBed());
  viewer.setParts(parts);
  viewer.setPlates(plates);
  const res = detailResolution();
  const tris = parts.reduce((n, p) => n + p.mesh.indices.length / 3, 0);
  status.textContent = t(r.parts.some((p) => p.relief) ? 'status.printView' : 'status.printViewPlain', { res, tris: Math.round(tris) });
}

$<HTMLInputElement>('printView').addEventListener('change', (e) => {
  printView = (e.target as HTMLInputElement).checked;
  printSeq++;
  if (printView) void showPrintView();
  else if (last) {
    clearPrintError();
    viewer.setPlates(null);
    viewer.setParts(last.parts);
    applyGhosts();
    void updateLampMaps();
    status.textContent = '';
    if (!finishPreview && lastRes >= PREVIEW_RES) refine();
  }
});
/**
 * The lamp view only makes sense with a picture: the switch keeps its state, so it comes back
 * on by itself once a photo is there, and stays off while its Glow button is hidden.
 */
function applyLamp(): void {
  viewer.setLamp($<HTMLInputElement>('lamp').checked && hasReliefs);
}
$<HTMLInputElement>('lamp').addEventListener('change', () => {
  applyLamp();
  // Fine detail shares the lamp resolution. Its grids can survive switch-off,
  // but the colour separation computed only for the lamp can be released.
  if (!$<HTMLInputElement>('lamp').checked) colourCache = new WeakMap();
  pruneGrids();
  void updateLampMaps();
});

/** The lamp view samples the pictures finer than the preview mesh (only while it is on). */
const LAMP_RES = 0.2;
/** A picture that is all white: a ball with only its back photo. */
const WHITE: Luminance = { cols: 2, rows: 2, data: new Float32Array(4).fill(1) };
/** Colour pictures' stacks per lamp grid, so a rebuild with the same colours reuses them. */
let colourCache = new WeakMap<Luminance, { key: string } & ReturnType<typeof colourPicture>>();
let lampRequest = 0;
async function updateLampMaps(): Promise<void> {
  const request = ++lampRequest, requested = revision;
  if (!$<HTMLInputElement>('lamp').checked || !last) {
    viewer.setLampMaps({});
    return;
  }
  const current = () => request === lampRequest && requested === revision;
  const grids = await pictureGrids(LAMP_RES, current).catch(() => null);
  if (!current()) return;
  if (!grids) {
    viewer.setLampMaps({});
    statusError.textContent = t('pictures.loadError');
    return;
  }
  const maps: Record<string, LampMap> = {};
  for (const [id, grid] of Object.entries(grids)) {
    const slot = last.slots.find((s) => s.id === id)!;
    const area = pictureArea(slot, values);
    // as in src/litho/build.ts: the thickness range, and a colour picture's stacks
    // a tree's picture evened for the light, as it is built (evenLight in src/litho/build.ts)
    let lum = evenLight(grid, slot, values), tint: LampMap['tint'];
    if (inColour(slot, values)) {
      const key = ['colourLayers', 'filamentCyan', 'filamentMagenta', 'filamentYellow'].map((k) => values[k]).join() + `:${slot.thickness}:${area.width}x${area.height}`;
      let c = colourCache.get(grid);
      if (c?.key !== key) colourCache.set(grid, (c = { key, ...colourPicture(grid, area.width, area.height, slot, values) }));
      lum = c.lum;
      tint = c.colour;
    }
    maps[`litho-${id}`] = { lum, width: area.width, height: area.height, minThickness: thinnest(slot, values), thickness: slot.thickness, curve: values.lithoCurve === 'linear' ? 'linear' : 'light', tint };
  }
  // a ball's second photo goes into its main picture's map (a white one when that has no photo)
  for (const s of last.slots) {
    if (!s.pictureOf) continue;
    const back = maps[`litho-${s.id}`];
    delete maps[`litho-${s.id}`];
    if (!back) continue;
    const key = `litho-${s.pictureOf}`;
    maps[key] = { ...(maps[key] ?? { ...back, lum: WHITE }), back: back.lum };
  }
  viewer.setLampMaps(maps);
}
$('frame').addEventListener('click', () => viewer.frame());

// ------------------------------------------------------------ info + warnings
// ------------------------------------------------------------ pictures (lithophanes)
const pictures = new PicturesPanel($('pictures'), () => rebuild());
// photos and their placements from the last visit
void pictures.restore();
const gridCache = new SampleCache();

function pruneGrids(): void {
  const resolutions = [PREVIEW_RES, detailResolution()];
  if ($<HTMLInputElement>('lamp').checked) resolutions.push(LAMP_RES);
  gridCache.retain(pictures.placements, resolutions);
}

/** Snapshot edits before decoding. A download finishes its snapshot even when
 * a later edit cancels the preview, but never repopulates a stale cache. */
async function pictureGrids(resolution: number, current: () => boolean = () => true): Promise<Record<string, Luminance>> {
  const requested = revision;
  const slots = last?.slots ?? [];
  const entries = await Promise.all(photoSlots(slots, values).map(({ id, slot, ...area }) => {
    const pic = pictures.placements.get(id);
    if (!pic) return;
    const { cols, rows } = sampleSize(area.width, area.height, resolution);
    const colour = inColour(slot, values);
    const cached = gridCache.get(id, pic, resolution, cols, rows, colour);
    if (cached) return [id, cached] as const;
    const snapshot = { ...pic, edit: { ...pic.edit } };
    return photoBitmaps.read(pic.photo.blob, bitmap => {
      const grid = sampleLuminance(bitmap, snapshot, cols, rows, resolution, colour);
      if (requested === revision) gridCache.put(id, pic, resolution, grid);
      return [id, grid] as const;
    }, current);
  }));
  if (!current()) return {};
  // Preserve slot order even when only some photos need decoding.
  const out: Record<string, Luminance> = Object.fromEntries(entries.filter(e => e !== undefined));
  // several photos round one wrap make one picture
  for (const s of slots) {
    const ids = Array.from({ length: s.pictures ?? 0 }, (_, i) => `${s.id}${i + 1}`);
    if (ids.length < 2) continue;
    const strips = ids.map((id) => out[id]);
    for (const id of ids) delete out[id];
    // a ball's photos fade into each other, and turn only when they go all the way round
    const ball = s.wrap?.sphere;
    if (strips.some((g) => g)) out[s.id] = stitchRound(strips, ball ? { blend: true, turn: (ball.around ?? 2 * Math.PI) > 2 * Math.PI - 1e-6 } : {});
  }
  return out;
}

/** Print view and downloads use the same geometry, but report errors separately. */
async function fullQualityResult(): Promise<BuildResult | null> {
  if (!last) return null;
  if (!pictures.placements.size) return last;
  const res = detailResolution();
  const job = { shape: shape.id, params: { ...values }, resolution: res };
  const grids = await pictureGrids(res);
  return client.buildOnce({ ...job, pictures: grids });
}

async function exportResult(): Promise<BuildResult | null> {
  if (!pictures.placements.size) return last;
  const requested = revision;
  status.textContent = t('status.exporting');
  try {
    return await fullQualityResult();
  } catch (e) {
    if (requested === revision) downloadFailed(t('export.errBuild', { error: e instanceof Error ? e.message : String(e) }));
    return null;
  } finally {
    if (requested === revision) status.textContent = '';
  }
}

/** Display name of a part; lithophanes are named after their slot. */
function partName(id: string, shapeId = shape.id): string {
  const m = id.match(/^litho-(\w+?)(-fins|-cyan|-magenta|-yellow)?$/);
  if (m) return t(m[2] ? `litho.${m[2].slice(1)}` : 'litho.part', { slot: t(`slot.${m[1]}`) });
  return t(shapeKey(shapeId, `part.${id}`));
}

function bedLabel(): string {
  const [width, depth] = printBed();
  return width === depth ? String(width) : `${width} × ${depth}`;
}

function bedIssue(r: BuildResult): Message | null {
  const f = oversizedPart(r, printBed());
  if (!f) return null;
  const own = r.warnings.find((w) => w.key === 'warn.bed');
  if (own && !profile) return own;
  return { key: 'warn.bedPart', vars: { x: round(f.x), y: round(f.y), bed: bedLabel() } };
}

/** The size facts under the preview, and the same facts on the Print step. */
function renderFacts(r: BuildResult, warning: Message | null, parts: number): void {
  // most shapes report the outer size; a plain flat picture only has its panel size
  const outer = r.info.find((m) => m.key === 'info.outer')?.vars;
  const panel = r.info.find((m) => m.key === 'info.panel')?.vars;
  const size = outer ? `${outer.x} × ${outer.y} × ${outer.z} mm` : panel ? `${panel.w} × ${panel.h} × ${panel.t} mm` : '';
  const partsText = parts === 1 ? t('export.part', { n: parts }) : t('export.parts', { n: parts });
  const bedText = warning ? t(warning.key, warning.vars) : t('export.fitsBed', { bed: bedLabel() });
  const hasSize = size !== '';
  const hasParts = parts > 0;

  $('factSize').textContent = size;
  $('factSize').hidden = !hasSize;
  const factParts = $('factParts');
  factParts.textContent = hasParts ? partsText : '';
  factParts.hidden = !hasParts;
  const factBed = $('factBed');
  factBed.textContent = hasParts ? bedText : '';
  factBed.hidden = !hasParts;
  factBed.classList.toggle('ok', hasParts && !warning);
  factBed.classList.toggle('warn', hasParts && !!warning);
  $('facts').classList.toggle('warn', hasParts && !!warning);

  $('printSize').textContent = size;
  $('printSize').hidden = !hasSize;
  $('printSizeLabel').hidden = !hasSize;
  $('printParts').textContent = hasParts ? partsText : '';
  $('printParts').hidden = !hasParts;
  $('printPartsLabel').hidden = !hasParts;
  $('printBed').textContent = hasParts ? bedText : '';
  $('printBed').hidden = !hasParts;
  $('printBedLabel').hidden = !hasParts;
}

function renderInfo(r: BuildResult): void {
  const list = $('info');
  list.replaceChildren();
  // The shape checks the manual bed size. An imported profile supersedes it.
  const warnings = profile ? r.warnings.filter((w) => w.key !== 'warn.bed') : r.warnings;
  const issue = bedIssue(r);
  const allWarnings = issue && !warnings.includes(issue) ? [...warnings, issue] : warnings;
  const printable = r.parts.filter(isPrintablePart);
  const listed = printable.filter(p => !p.printOnly);
  renderFacts(r, issue, listed.length);
  warningCount = allWarnings.length;
  renderExportLabel();
  const warnBadge = $('exportWarn');
  warnBadge.textContent = '!';
  warnBadge.hidden = warningCount === 0;
  for (const w of allWarnings) {
    const li = document.createElement('li');
    li.className = 'warn';
    li.textContent = t(w.key, w.vars);
    list.append(li);
  }
  // support fins only stay a separate part in the slicer 3MF (see supports.ts): a note for the
  // other formats in this menu, not a warning, since the main download is fine
  const notes = printable.some((p) => p.id.endsWith('-fins')) ? [{ key: 'warn.finsMerged' }, ...r.info] : r.info;
  for (const i of notes) {
    const li = document.createElement('li');
    li.textContent = t(i.key, 'vars' in i ? i.vars : undefined);
    list.append(li);
  }
  // lithophanes make big files: say how big before the download
  if (pictures.placements.size) {
    // the reliefs: slots with a photo, or whose second photo (a ball's back) or a strip of it has one
    const reliefs = r.slots.filter((s) => !s.pictureOf && photoSlots([s, ...r.slots.filter((b) => b.pictureOf === s.id)], values).some((b) => pictures.placements.has(b.id)));
    const res = detailResolution();
    let tris = 0;
    for (const s of reliefs)
      tris += triangleEstimate({ width: s.width, height: s.height, thickness: s.thickness, margin: 2, minThickness: 0.8, resolution: res, wrapRadius: s.wrap?.radius, wrapOpen: s.wrap?.open });
    const li = document.createElement('li');
    // about 12 bytes per triangle once compressed (measured with photo-like pictures)
    li.textContent = t(reliefs.length === 1 ? 'info.lithoSizeOne' : 'info.lithoSize', { n: reliefs.length, tris: (tris / 1e6).toFixed(1), mb: Math.max(1, Math.round((tris * 12) / 1e6)) });
    list.append(li);
  }
  const parts = $('parts');
  parts.replaceChildren();
  for (const p of listed) {
    const b = document.createElement('button');
    b.className = 'part';
    b.innerHTML = `<span class="sw" style="background:${p.color}"></span>`;
    b.append(partName(p.id));
    b.title = t('export.stlOne');
    b.addEventListener('click', () => downloadStl(p.id));
    parts.append(b);
  }
}

// ------------------------------------------------------------ export
const baseName = () => `lithobox-${shape.id}`;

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
  if (last) renderInfo(last);
  if (printView) void showPrintView();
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

async function exportSnapshot(): Promise<ExportContext | null> {
  hideDownloadToast();
  if (!await currentPreview()) return null;
  const requested = revision;
  const shapeId = shape.id;
  return {
    isCurrent: () => requested === revision,
    result: exportResult(),
    partName: (id) => partName(id, shapeId),
    baseName: baseName(),
    title: t('app.title'),
    bed: printBed(),
    profile,
  };
}

/** A download that did not happen: say what to do, in the alert under the preview, until the design changes or a download works. */
function downloadFailed(message: string): void {
  exportErrorRevision = revision;
  statusError.textContent = message;
  applyShare();
}

const downloadStl = wireExports(exportSnapshot, { bambu: $('export3mf'), plain: $('exportPlain'), stl: $('exportStl') }, {
  done() {
    if (exportErrorRevision !== revision) return;
    exportErrorRevision = undefined;
    statusError.textContent = '';
    applyShare();
  },
  failed(err) {
    if (err instanceof NoPrintablePartsError) downloadFailed(t('export.errEmpty'));
    else if (err instanceof MissingPartError) downloadFailed(t('export.errPart'));
    else downloadFailed(t('export.errFile'));
  },
});
// shortcut: counts the click, also in the rare case the build fails and nothing downloads
for (const [format, id] of [['3mf', 'export3mf'], ['plain3mf', 'exportPlain'], ['stl', 'exportStl']]) {
  $(id).addEventListener('click', () => track('export', { format, shape: shape.id, preset: matchingPreset(shape, values)?.id ?? 'custom' }));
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
  const label = warningCount === 0 ? t('export.other') : warningCount === 1 ? t('export.otherWarning', { n: warningCount }) : t('export.otherWarnings', { n: warningCount });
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
for (const b of [splitArrow, factsDetails]) b.addEventListener('click', () => setExportMenu(Boolean(exportMenu.hidden)));
for (const b of [$<HTMLButtonElement>('exportPlain'), $<HTMLButtonElement>('exportStl'), $<HTMLButtonElement>('exportMenuClose')]) b.addEventListener('click', () => setExportMenu(false, true));
document.addEventListener('click', (e) => {
  const target = e.target as Node;
  if (!exportMenu.hidden && !exportMenu.contains(target) && !splitArrow.contains(target) && !factsDetails.contains(target)) setExportMenu(false);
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
  statusTimer = window.setTimeout(() => { $('downloadStatus').textContent = message; }, 50);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $('downloadToast').hidden = true; }, 12_000);
});
/** Take back the last "downloaded" note, including its announcement that may still be pending. */
function hideDownloadToast(): void {
  clearTimeout(toastTimer);
  clearTimeout(statusTimer);
  $('downloadToast').hidden = true;
  $('downloadStatus').textContent = '';
}
$('toastClose').addEventListener('click', hideDownloadToast);
$('printSave').addEventListener('click', () => $('saveProject').click());

// ------------------------------------------------------------ phone layout

// The handle between the preview and the settings shares the screen between them. The
// preview's height is kept as a share of the room both have, so it still fits after the
// phone turns. Dragged near the top the preview folds to a thin strip (a tap opens it again),
// near the bottom the settings close. Remembered in this browser.
// The two queries come from src/ui/breakpoints.ts (compact and stacked tablet), so the
// CSS and this logic can not drift apart; test/breakpoints.test.ts checks the match.
const compact = matchMedia(COMPACT_QUERY);
const tablet = matchMedia(TABLET_QUERY);
// the splitter works wherever the app stacks in one column
const stacked = { matches: () => compact.matches || tablet.matches };
const splitter = $('splitter');
let share: number | null = null; // null: the stylesheet's default height

/** Height the preview and the settings share: the column minus the bar, the handle, the stage's border and the status rows. */
function room(): number {
  const layout = document.querySelector('.layout')!.getBoundingClientRect().height;
  // the status line and the failure alert live in the stage too, so the preview must leave room for them
  const statusRows = $('status').offsetHeight + $('statusError').offsetHeight;
  return layout - document.querySelector<HTMLElement>('.outbar')!.offsetHeight - splitter.offsetHeight - 1 - statusRows;
}

function applyShare(): void {
  const closed = stacked.matches() && share !== null && share >= 1;
  document.body.classList.toggle('settings-closed', closed);
  $('viewport').style.height = stacked.matches() && share !== null ? `${Math.round(Math.min(1, share) * room())}px` : '';
}

function foldPreview(folded: boolean): void {
  document.body.classList.toggle('preview-folded', folded);
  $('foldPreview').setAttribute('aria-expanded', String(!folded));
  $('foldPreview').title = t(folded ? 'ui.previewShow' : 'ui.previewHide');
}

function saveSplit(): void {
  try {
    localStorage.setItem('previewFolded', document.body.classList.contains('preview-folded') ? '1' : '');
    localStorage.setItem('previewShare', share === null ? '' : String(share));
  } catch {
    /* private mode */
  }
}

/** Ends a drag or a key press at height h: snaps to folded or to closed settings near the ends. */
function settle(h: number): void {
  const r = room();
  if (h < 80) {
    share = null;
    foldPreview(true);
  } else share = r - h < 80 ? 1 : h / r;
  applyShare();
  saveSplit();
}

$('previewFold').addEventListener('click', () => {
  share = null;
  foldPreview(true);
  applyShare();
  saveSplit();
  $('foldPreview').focus();
});

$('foldPreview').addEventListener('click', () => {
  share = null;
  foldPreview(false);
  applyShare();
  saveSplit();
});

splitter.addEventListener('pointerdown', (e) => {
  const folded = document.body.classList.contains('preview-folded');
  const startY = e.clientY;
  const startH = folded ? 0 : $('viewport').getBoundingClientRect().height;
  if (folded) foldPreview(false);
  document.body.classList.remove('settings-closed');
  splitter.setPointerCapture(e.pointerId);
  let h = startH;
  const move = (m: PointerEvent) => {
    h = Math.max(0, Math.min(room(), startH + m.clientY - startY));
    $('viewport').style.height = `${Math.round(h)}px`;
  };
  const up = () => {
    splitter.removeEventListener('pointermove', move);
    splitter.removeEventListener('pointerup', up);
    splitter.removeEventListener('pointercancel', up);
    settle(h);
  };
  splitter.addEventListener('pointermove', move);
  splitter.addEventListener('pointerup', up);
  splitter.addEventListener('pointercancel', up);
});

splitter.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  const folded = document.body.classList.contains('preview-folded');
  if (folded) foldPreview(false);
  const h = folded ? 0 : $('viewport').getBoundingClientRect().height;
  settle(h + (e.key === 'ArrowDown' ? 1 : -1) * room() * 0.1);
});

// Keep the crawlable links, but do not replace the design stored in the share hash.
for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="#learn"]'))
  link.addEventListener('click', (e) => {
    e.preventDefault();
    closeMenus(); // the phone reaches it from the header menu
    $('learn').scrollIntoView();
    $('learn').focus({ preventScroll: true });
  });

// The app shell uses svh with a vh fallback, so toolbar-only resizes should leave it unchanged.
// Some mobile browsers still change that measured height during a scroll. Keep the applied pixel
// height while scrolled, but leave the pending measurement untouched so a real change applies at
// the top. Catch up an off-screen resize as soon as any part of the app returns.
const app = $('app');
const learn = $('learn');
const heightProbe = document.createElement('div');
heightProbe.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;height:100vh;height:100svh';
heightProbe.setAttribute('aria-hidden', 'true');
document.body.append(heightProbe);
let lastResizeWidth = window.innerWidth;
// A restored mobile tab can briefly report zero viewport units and a zero window height at
// startup. Never pin such a height: without the pin the CSS svh rule sizes the app once the
// window has one, and the first positive measurement is applied even while scrolled.
const startHeight = heightProbe.clientHeight || window.innerHeight;
let lastResizeHeight = startHeight;
let catchUpResize = false;
function setStableHeight(height: number): void {
  app.style.height = `${height}px`;
  learn.style.minHeight = `${height}px`;
}
if (startHeight > 0) setStableHeight(startHeight);
function resizePreview(e?: Event): void {
  const bounds = app.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) {
    if (e?.type === 'resize') catchUpResize = true;
    return;
  }
  const height = heightProbe.clientHeight;
  if (height === 0) return;
  if (!catchUpResize && window.innerWidth === lastResizeWidth && height === lastResizeHeight) return;
  if (!catchUpResize && window.innerWidth === lastResizeWidth && lastResizeHeight > 0 && window.scrollY > 0) return;
  catchUpResize = false;
  lastResizeWidth = window.innerWidth;
  lastResizeHeight = height;
  setStableHeight(height);
  applyShare();
}

addEventListener('resize', resizePreview);
addEventListener('scroll', resizePreview, { passive: true });
compact.addEventListener('change', applyShare);
tablet.addEventListener('change', applyShare);
try {
  foldPreview(localStorage.getItem('previewFolded') === '1');
  const s = parseFloat(localStorage.getItem('previewShare') ?? '');
  share = Number.isFinite(s) ? s : null;
} catch {
  foldPreview(false);
}
applyShare();

// ------------------------------------------------------------ project file
// One .lithobox file with the settings and the placed photos: a backup, or a design to send.
$('saveProject').addEventListener('click', async () => {
  // a project save is no download: an earlier "downloaded" note must not stand for it
  hideDownloadToast();
  try {
    if (!await currentPreview()) return;
    const name = baseName();
    const { photos, slots } = pictures.snapshot();
    // Do not offer a project file that the app would refuse to reopen.
    const large = photos.find(p => p.blob.size > PROJECT_LIMITS.photoBytes);
    if (large) {
      alert(t('project.errSavePhoto', { name: large.name, max: PROJECT_LIMITS.photoBytes / (1 << 20) }));
      return;
    }
    save(await writeProject({ shape: shape.id, params: { ...values }, photos, slots }), `${name}${PROJECT_EXT}`, false);
  } catch (err) {
    // packing the photos or handing the file over failed; the design itself is untouched
    console.error(err);
    alert(t('project.errSave'));
  }
});
$('projectOpen').addEventListener('click', () => $<HTMLInputElement>('projectFile').click());
$<HTMLInputElement>('projectFile').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  let read: Awaited<ReturnType<typeof readProject>>;
  try {
    read = await readProject(file);
  } catch (err) {
    alert(t(err instanceof ProjectError ? err.message : 'project.errInvalid'));
    return;
  }
  const { project } = read;
  const resolved = resolveShapeId(project.shape, project.params);
  if (!shapes.some((s) => s.id === resolved.id)) {
    alert(t('project.errShape'));
    return;
  }
  await pictures.restore();
  const defs = defaultValues(shape);
  const hasWork = pictures.library.length > 0 || Object.entries(values).some(([k, v]) => defs[k] !== v);
  if (hasWork && !confirm(t('project.replaceConfirm'))) return;
  // Keep the old design intact during decoding, then switch photos and settings together.
  const failed = await pictures.replace(project.photos, project.slots);
  setShape(resolved.id, resolved.values);
  if (read.missing + failed) alert(t('project.photosMissing', { n: read.missing + failed }));
});

// ------------------------------------------------------------ language
// The language button shows the current code and opens a menu of the languages. Choosing
// one does exactly what the old select did: translate, remember it, and rewrite the path.
const langButton = $<HTMLButtonElement>('langButton');
const langMenu = $<HTMLDivElement>('langMenu');
const langNames = new Map<string, string>();
async function chooseLanguage(l: string): Promise<void> {
  closeMenus();
  try {
    await loadLanguage(l);
  } catch {
    return; // offline: stay in the current language rather than half-switch
  }
  setLanguage(l);
  try {
    localStorage.setItem('lang', l);
  } catch {
    /* private mode */
  }
  // move to that language's page, so a reload or a link keeps it
  const path = location.pathname;
  const shape = shapeFromPath(path);
  if (shape) {
    // a shape page has its own address per language: keep the shape, go to its page there
    const target = shapePagePath(shape, l);
    if (!target) return;
    const withoutSlug = path.replace(/[^/]+\/$/, '');
    const langFolder = languageFromPath(withoutSlug);
    const root = langFolder ? withoutSlug.slice(0, -langFolder.length - 1) : withoutSlug;
    const next = root + target.slice(1) + location.hash;
    if (next !== path + location.hash) location.assign(next);
    return;
  }
  if (path.endsWith('/')) {
    const root = languageFromPath(path) ? path.slice(0, -3) : path;
    history.replaceState(null, '', root + (l === 'en' ? '' : `${l}/`) + location.hash);
  }
}
for (const l of languages) {
  // each language in its own name: Deutsch, Français, ...
  let name = l.toUpperCase();
  try {
    const n = new Intl.DisplayNames([l], { type: 'language' }).of(l);
    if (n) name = n.charAt(0).toLocaleUpperCase(l) + n.slice(1);
  } catch {
    /* old browser: keep the code */
  }
  langNames.set(l, name);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'menu-item';
  b.lang = l;
  b.textContent = name;
  b.addEventListener('click', () => void chooseLanguage(l));
  langMenu.append(b);
}
langButton.hidden = languages.length < 2;

// ------------------------------------------------------------ header menus
const menuToggle = $<HTMLButtonElement>('menuToggle');
const headerMenu = $<HTMLDivElement>('headerMenu');
function closeMenus(): void {
  for (const [button, menu] of [[langButton, langMenu], [menuToggle, headerMenu]] as const) {
    button.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
  }
}
function toggleMenu(button: HTMLButtonElement, menu: HTMLElement): void {
  const open = menu.hidden;
  closeMenus();
  menu.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) [...menu.querySelectorAll<HTMLElement>('button, a, summary')].find((el) => el.offsetParent !== null)?.focus();
}
langButton.addEventListener('click', () => toggleMenu(langButton, langMenu));
menuToggle.addEventListener('click', () => toggleMenu(menuToggle, headerMenu));
document.addEventListener('click', (e) => {
  const target = e.target as Node;
  if (!headerMenu.contains(target) && !menuToggle.contains(target) && !langMenu.contains(target) && !langButton.contains(target)) closeMenus();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || (headerMenu.hidden && langMenu.hidden)) return;
  // About closes first, with focus back on its summary; see its own handler below
  if (!headerMenu.hidden && document.getElementById('about')!.hasAttribute('open')) return;
  const returnTo = headerMenu.hidden ? langButton : menuToggle;
  closeMenus();
  returnTo.focus();
});
for (const el of headerMenu.querySelectorAll<HTMLElement>('.menu-save')) el.addEventListener('click', () => { closeMenus(); $('saveProject').click(); });
for (const el of headerMenu.querySelectorAll<HTMLElement>('.menu-open')) el.addEventListener('click', () => { closeMenus(); $('projectOpen').click(); });
for (const el of headerMenu.querySelectorAll<HTMLElement>('.menu-changes')) el.addEventListener('click', () => { closeMenus(); $('version').click(); });
headerMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenus));

function translateStatic(): void {
  // a shape page keeps its own title, which search shows
  if (!shapeFromPath(location.pathname)) document.title = t('app.pageTitle');
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n!)));
  document.querySelectorAll<HTMLElement>('[data-i18n-aria-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel!)));
  // the static SEO copy follows a language switch: the content section everywhere, the
  // head and About on the home pages (a shape page keeps its own built title and copy)
  const onShapePage = !!shapeFromPath(location.pathname);
  document.querySelectorAll<HTMLElement>('[data-seo]').forEach((el) => {
    const key = el.dataset.seo!;
    if (onShapePage && !key.startsWith('content.')) return;
    if (el.tagName === 'TITLE') return;
    if (el.tagName === 'META') el.setAttribute('content', t(key));
    else el.textContent = t(key);
  });
  document.querySelectorAll<HTMLImageElement>('img[data-seo-alt]').forEach((img) => {
    const key = img.dataset.seoAlt!;
    if (!onShapePage || key.startsWith('content.')) img.alt = t(key);
  });
  const lang = document.documentElement.lang;
  const langName = langNames.get(lang) ?? lang.toUpperCase();
  $('langCode').textContent = lang.toUpperCase();
  langButton.setAttribute('aria-label', `${t('header.language')}: ${langName}`);
  for (const item of langMenu.querySelectorAll<HTMLElement>('.menu-item')) {
    if (item.getAttribute('lang') === lang) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  }
  $('saveProject').title = t('project.saveHint');
  $('projectOpen').title = t('project.openHint');
  // on a phone these show only their icon, so each keeps an accessible name
  $('saveProject').setAttribute('aria-label', t('project.save'));
  $('projectOpen').setAttribute('aria-label', t('project.open'));
  $('profileLoad').setAttribute('aria-label', t('profile.load'));
  $('lamp').setAttribute('aria-label', t('ui.lamp'));
  $('frame').setAttribute('aria-label', t('ui.frame'));
  $('frame').title = t('ui.frame');
  $('viewToggle').setAttribute('aria-label', t('ui.view'));
  $('previewFold').title = t('ui.previewHide');
  document.querySelector('#about summary')?.setAttribute('aria-label', t('seo.about'));
  $('foldPreview').title = t(document.body.classList.contains('preview-folded') ? 'ui.previewShow' : 'ui.previewHide');
  splitter.setAttribute('aria-label', t('ui.splitter'));
  splitter.title = t('ui.splitter');
  panels.forEach((p) => p.render());
  renderShapes();
  renderPresets();
  pictures.render();
  if (noViewer) showNoViewer();
  renderProfile();
  renderChanges();
  renderFeedback();
  renderRating();
  renderExportLabel();
  if (last) renderInfo(last);
}
// set by the inline script in index.html before the app stored anything
const returning = (window as { lbReturning?: boolean }).lbReturning === true;
// the new-design popup first: on that visit the What's new card waits for the next one
const introShown = wireDesign(returning);
wireChanges(returning && !introShown, returning);
wireFeedback(() => shape.id);
wireRating();
// the empty preview offers the same sample pictures as the photo step
$('emptySamples').addEventListener('click', () => void pictures.useSamples());
onLanguageChange(translateStatic);
translateStatic();
rebuild();

// The view's toggles are also kept in this browser: Firefox brings them back only on a plain
// reload, not a hard one or a fresh visit. Set before the replay, which then applies them.
const VIEW_KEY = 'viewToggles';
const viewToggles = staticInputs.filter((el) => el.type === 'checkbox' && el.closest('.tools, .view-menu'));
try {
  const kept = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') as Record<string, boolean>;
  for (const el of viewToggles) if (typeof kept[el.id] === 'boolean') el.checked = kept[el.id];
} catch {
  /* private mode, or nothing kept yet */
}
for (const el of viewToggles)
  el.addEventListener('change', () => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(Object.fromEntries(viewToggles.map((x) => [x.id, x.checked]))));
    } catch {
      /* private mode */
    }
  });

// a reload can bring back ticked boxes and moved sliders: apply them like a click would
// the About panel lies over the app: a click anywhere else closes it
const about = document.getElementById('about') as HTMLDetailsElement;
const aboutSummary = about.querySelector('summary') as HTMLElement;
document.addEventListener('click', (e) => { if (!about.contains(e.target as Node)) about.open = false; });
// Escape closes it too, and puts focus back on the summary that opened it. A modal's own
// Escape (the changes list or the feedback form) is left alone.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !about.open) return;
  if (document.querySelector('dialog[open]')) return;
  e.preventDefault();
  about.open = false;
  aboutSummary.focus();
});

replayRestored(staticInputs);
