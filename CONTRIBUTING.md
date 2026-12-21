# Contributing to Lithobox Creator

Run `npm ci` then `npm run dev` from the repository root. CI uses Node 26.

## Follow an arc from settings to STL

Open `/?no3d#s=arc&p=e30%3D` on the Vite server in a fresh browser profile.
This loads the default arc without WebGL. Only the base is printable.

1. [Arc parameters](src/shapes/arc/params.ts) give the picture a width of 150 mm
   along the curve, height of 100 mm, outside radius of 150 mm and thickness of
   3.2 mm. [`arcLayout`](src/shapes/arc/index.ts) measures width at the middle
   radius (148.4 mm). The straight distance between the ends is shorter.
2. `arcShape.build` returns the base, preview geometry and an `arc` slot with
   an open wrap at the inside radius (146.8 mm). The slot and the groove use
   the same layout so the picture fits.
3. In **Photos**, choose **No photo at hand? Try sample pictures**.
   The UI samples the photo for the slot. In the worker,
   [`addLithophanes`](src/litho/build.ts) replaces `panel-arc` with
   `litho-arc` and adds `litho-arc-fins` to the same print object.
4. Choose **STL (zip)** from the download menu. `lithobox-arc-stl.zip` contains
   `lithobox-arc-base.stl` and `lithobox-arc-litho-arc.stl`. The second file
   includes the fins. Export rotates the picture +90° about X so it stands
   upright from Z = 0 to 100 mm.

## Startup and state ownership

- [index.html](index.html) checks for a returning visitor and the classic design
  preference before [src/main.ts](src/main.ts) starts. Shape selection prefers
  the hash (`s`), then the shape page, last saved shape and first registered shape.
  Resolve aliases such as `heart` to `ornament` before sanitizing values.
- The UI owns the active shape and parameters. [Share links](src/ui/hash.ts)
  encode changes from defaults in `p`. Even an encoded `{}` overrides saved
  settings. A legacy `#s=arc` still uses the arc settings in `localStorage`. Preserve
  page-specific values when the page selects the shape.
- Load the language before rendering controls. [Viewer setup](src/ui/viewerSetup.ts)
  imports Three.js on demand. `PendingViewer` replays updates when it loads.
  `NoViewer` keeps editing and downloads available.
  Wire handlers before [replaying restored controls](src/ui/restore.ts).
  The [view controls](src/ui/viewControls.ts) also keep their toggles in
  `localStorage` and set them just before that replay.
  Photo restoration can finish after the first build.

- [src/main.ts](src/main.ts) wires the UI modules in a fixed order, because
  listeners on `document` run in the order they were added. Escape reaches the
  View menu, then the download menu, the [header menus](src/ui/headerMenus.ts) and
  last About. [Layout](src/ui/layout.ts) owns the split between preview and
  settings. Call `applyShare` when a status row changes height.
  [Notices](src/ui/notices.ts) write build and print view messages and leave a
  failed download's alert alone.
- [src/style.css](src/style.css) only imports the files in `src/styles/`, and the
  import order is the cascade. `base/` has the colour tokens and bare elements,
  `components/` one part of the page per file, `layout/` the grid and the tablet,
  phone and touch overrides, which come last. Write media queries exactly as in
  [breakpoints.ts](src/ui/breakpoints.ts). [The guide pages](src/guide.css) load
  the same styles.

## Edits, worker messages and downloads

The [build coordinator](src/geometry/buildCoordinator.ts) invalidates the
preview immediately on each edit. It waits 30 ms before updating the address
and starting a coarse build. Once coarse sampling finishes, it schedules
refinement for 500 ms later. A new edit cancels that timer.
Leaving the page saves an edit still waiting in that pause.
The [geometry client](src/geometry/client.ts) keeps one running preview and
only the newest pending preview.

- A [`BuildRequest`](src/geometry/worker.ts) carries `id`, `shape`, `params`,
  optional `pictures` (sample grids by slot ID) and optional `resolution` in mm.
  The worker sanitizes again, awaits `prepare`, then builds solids and reliefs
  inside `withScope`. Convert solids to mesh arrays before the scope frees them.
- `BuildResponse` echoes `id` with `ok` and either `result` plus `ms` or `error`
  and optional `fatal`. Mesh buffers transfer to the UI. A fatal failure or
  timeout rejects one-off builds and allows one retry of the latest preview.

Match replies by request ID and ignore results or errors from older edit
revisions. Reconciling slots can trigger another build, so check the revision
again before marking the [preview ready](src/geometry/previewReadiness.ts). Project saves and
downloads wait for photo restoration and the current preview before taking
a snapshot. With placements, print view and downloads use `buildOnce` at
the selected quality. Discard obsolete print views.
[Download controls](src/ui/downloads.ts) take that snapshot, keep the slicer
profile and show a failed download's message until the design changes or a
retry works.

## Photos and project migrations

- [PicturesPanel](src/ui/pictures.ts) owns the library. Use
  [photo state operations](src/ui/photoState.ts) to move placements with their
  crops, park disappearing sides and undo removal. Bump the placement version
  on edits so cached samples expire.
- Keep original blobs. [Bitmap and sample caches](src/litho/photoCache.ts)
  retain up to 24 million decoded pixels and 32 MiB of grids. Draw synchronously
  inside `photoBitmaps.read`. A bitmap can close across an `await`.
- [Autosave](src/ui/photoAutosave.ts) queues snapshots and flushes on hide.
  [Storage](src/ui/storage.ts) commits originals (`photos`) and library order
  with active and parked placements (`kv` key `pictures`) in one IndexedDB v1
  transaction. Keep records without a generation readable. WebKit drops
  IndexedDB writes started on page hide, so the flush also keeps placements of
  an already saved library in `localStorage`, one entry per generation, until
  the next save commits.
- [Project controls](src/ui/project.ts) handle file selection, replacement
  confirmation and saving. A [`.lithobox` project](src/export/project.ts) is a ZIP with `project.json`
  (shape, parameters, photo list and slot edits) and originals for **active
  placements only**. For a manifest change, bump `PROJECT_VERSION` and extend
  `migrate` one version at a time. Keep [v1 fixtures](test/e2e/compatibility-fixtures.ts).
  Reject newer versions, duplicate photo IDs and oversized archives before
  replacement. Confirm before replacing existing work, decode before switching
  designs and warn about missing photos.

## Adding a shape

1. Implement [`ShapeDefinition`](src/core/shape.ts) under `src/shapes/`.
   Define parameter groups, defaults, ranges and presets. Share layout calculations
   between cheap `validate` checks and `build`. Return a `BuildResult`
   with parts, slots, warnings and info using [the shared types](src/core/types.ts).
   See [polygon parameters](src/shapes/polygon/params.ts) for an example of
   deriving preset types from definitions. Keep validation for settings from
   links, stored designs and project files.
2. Register it in [src/shapes/index.ts](src/shapes/index.ts). Keep shape,
   slot and part IDs stable across links, projects and exports. Add labels,
   preset chips and messages in all five [locales](src/i18n/locales/) following
   [translation rules](src/i18n/TRANSLATING.md).
3. For a [picker card](src/ui/shapepicker.ts), [render the image](scripts/RENDER.md)
   and update `SHAPE_IDS` in [the browser tests](test/e2e/shapes.spec.ts).
   For a dedicated page, add [routes](src/i18n/pages.ts) and
   [translated copy](src/i18n/shapepages/).
4. Add dimension checks to `REQUESTED` in [geometry invariants](test/geometry-invariants.test.ts).
   The suite exercises defaults, presets and seeded combinations.

## Coordinates and export conventions

- **Assembly** uses millimetres, Z up, ground at Z = 0. Flat panel coordinates
  start at the centre, X right, Y up, Z outward. The column-major 4×4 slot
  matrix places the mesh in the model. Keep exploded offsets out of exports.
- **Print** uses [printable groups](src/core/printObjects.ts) for bed checks,
  print view and downloads. Skip `preview` and empty meshes, include `printOnly`.
  Group by `object ?? id`. [Orient](src/export/transform.ts) all volumes together
  using the first volume's `printRotation` in degrees (X, Y, Z), centre the
  group in XY and lower it to Z = 0. Ignore the assembly matrix.
- [STL and plain 3MF](src/ui/export.ts) join filament 1 volumes per object
  and keep other volumes separate. A joined STL uses the first joined part's
  ID. [Bambu/Orca 3MF](src/export/bambu3mf.ts) keeps separate volumes, one
  named plate per object and per-object settings. Embed a profile only when
  supplied. Filament slots are 1-based and unavailable slots fall back to 1
  when fitting a profile.

## Regression checklist

Run `npm run format:check` and `npm run lint` before opening a pull request.
Both use the file list in [scripts/check-source.mjs](scripts/check-source.mjs)
for the export and UI modules. To format an opted-in file, run
`npx prettier --config scripts/prettier.mjs --write path/to/file.ts`.
Commit formatter output separately from lint fixes.

Oxlint checks type-only imports, floating promises and misused promises with
type information. The [lint config](scripts/oxlint.jsonc) reports nine existing
promise findings as warnings in five UI modules. Keep the warning limit at or
below the current count as those cases are fixed. The `tooling` job reports
both checks on pull requests. Pages deployment depends on the build job.

Install Playwright's Chromium with `npx playwright install chromium` if needed.
For the Firefox and WebKit smoke checks, run `npx playwright install firefox webkit`.
The handoff test needs the frozen `classic` tag built after the main site.

```sh
npm run typecheck
npm test
npm run build
sh scripts/build-classic.sh
npm run test:e2e
npm run test:e2e:smoke
```

The smoke command runs four functional checks on each additional engine: reload
restoration, photo crop editing, the no-WebGL fallback and a real 3MF download.
It does not compare rendering pixels across engines. The regular `test:e2e`
command remains the full Chromium suite and does not run the smoke projects.

- [ ] Check fresh and returning profiles, old links, aliases, presets, saved
      settings, IndexedDB v1 and the switch from `/classic/`. Stage changes to
      workflows or storage with a working fallback.
- [ ] Edit, save and reopen v1 projects with and without photos and with a
      missing photo. Try switching shapes, Undo and downloading during an edit.
- [ ] For geometry changes, compare actual STL and both 3MF downloads before
      and after. Check names, order, dimensions, alignment, filament assignments,
      rectangular beds and slicer profiles.
- [ ] Use [browser helpers](test/e2e/helpers.ts) for affected UI. Check keyboard,
      touch, English, German, French, Spanish, Italian and `?no3d`. Update
      [What's New](src/changes.ts) only for changes that affect app users.
