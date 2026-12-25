# Core features: the browser regression suite

The safety net for the redesign: every core feature has a named test, so a redesign
step that breaks one says which feature it broke. The suite runs the built app the
way the site deploys it (`vite preview` after `npm run build`), reads state through
stable ids, the status line and downloaded files (not layout or CSS classes), and
proves the canvas really draws by checking a screenshot of the preview is neither
blank nor a flat colour.

## Why Playwright

The suite is a regression suite that must block deployment, so it needs the
machinery around the clicks as much as the clicks: assertions with retries and
timeouts, fixtures for shared setup, `page.route` for mocking the feedback
server and trapping downloads, and a reporter whose output GitHub Actions
understands. Playwright provides all of that out of the box and installs its
browser in one step (`npx playwright install chromium`) on ubuntu-latest, which
the deployment workflow relies on. puppeteer-core would have needed a hand-built
harness around every one of those pieces, with no CI integration to show for it.
Where Playwright's bundled Chromium cannot start at all (containers without its
system libraries), the CDP mode below drives an external Chrome instead, so the
same specs cover both worlds.

## How to run

```sh
npm ci
npm run build
npm run test:e2e
npx playwright install firefox webkit
npm run test:e2e:smoke
```

Playwright launches its own Chromium and starts the preview server itself. The
Chromium launch flags force WebGL through SwiftShader, so the 3D preview also
works on machines and CI runners without a GPU. The same stack and flags also render the
checked-in shape images: `npm run render:shapes`, see `scripts/RENDER.md`.
Those flags belong only to the Chromium project. The smoke command selects five
functional tests on Firefox and WebKit instead of adding work to the Chromium run.
It checks restored settings, photos and crops, photo editing, the no-WebGL fallback
and a real 3MF model, with no cross-engine screenshot comparison. Photo restoration
uses fresh persistent profiles because Playwright's temporary WebKit contexts cannot
store photo Blobs in IndexedDB.

## The core features and their tests

| Core feature | Test |
| --- | --- |
| Every shape builds and shows in the 3D preview with the sample pictures, and the shape cards offer exactly the registered shapes | `shapes.spec.ts`: "the shape picker offers every registered shape", "builds and shows the <shape> in the 3D preview with sample pictures" (box, panel, cylinder, arc, polygon, shade, sphere, ornament) |
| An old heart share link opens a heart outline ornament on its stand | `shapes.spec.ts`: "an old heart share link opens a heart outline ornament on its stand" |
| Picking a shape by card switches the model and the URL hash; the cards are a radio group whose arrow keys move the selection | `shapes.spec.ts`: "picking a shape by card switches the model and the URL hash" |
| The size chips keep the preset behaviour: "Custom" is checked as soon as one setting differs, and a preset chip applies its size again | `shapes.spec.ts`: "the Custom chip shows up as soon as one setting differs, and a preset chip restores its size" |
| The lamp light toggle changes the rendering between lit and unlit | `view.spec.ts`: "the lamp light toggle changes the rendering between lit and unlit" |
| The explode slider moves the parts apart | `view.spec.ts`: "the explode slider moves the parts apart" |
| Changing the language switches the UI text, `html lang` and the URL; the `/de/` page loads in German; the localized shape pages load (`/de/lithophanie-box/`) and a language switch on any shape page keeps the shape and moves to its page in the new language | `language.spec.ts`: "changing the language switches the UI text, html lang and the URL", "the /de/ page loads in German", "the /de/lithophanie-box/ page loads the box in German", "switching the language on a shape page keeps the shape and moves to its page", "switching the language on an English shape page moves to the localized page" |
| Bambu 3MF, plain 3MF and STL exports download non-empty files, and the size setting is measurable inside the geometry | `export.spec.ts`: "the Bambu 3MF button downloads a non-empty slicer file", "the plain 3MF button downloads a file that reflects the size setting", "the STL button downloads a zip of non-empty STLs that reflect the size setting" |
| A print too large for the bed puts a "!" on the download arrow and a warning in its menu; the default box says it fits; the support-fins text is a note in the formats menu, not a warning | `export.spec.ts`: "a print that does not fit the bed warns instead of claiming it fits", "the default box still says it fits a 256 mm bed", "support fins are a note in the formats menu, not a warning on the download button" |
| Settings restore from a share link (`#s=...&p=...`) and after a reload (local storage) | `restore.spec.ts`: "a share link with #s and #p restores the shape and settings", "settings come back after a reload without the link" |
| Scrolling to the content and back leaves the split phone preview unchanged; the phone splitter still resizes the preview | `scroll.spec.ts`: "scrolling to the content and back leaves the split phone preview height unchanged", "the phone splitter still resizes the preview in the scrolling page" |
| Content links (on a phone, "How it works" in the header menu) keep the share hash and focus the content; an off-screen viewport resize is caught up when the app returns | `scroll.spec.ts`: "scrolling to the content and back leaves the split phone preview height unchanged", "an off-screen viewport resize is caught up when the app becomes visible" |
| Browser-height changes while scrolling do not rewrite the split phone preview | `scroll.spec.ts`: "browser-height changes during a scroll leave the split phone preview unchanged" |
| A viewport resize while the app is partly scrolled is applied at the top, keeping the download bar reachable | `scroll.spec.ts`: "a viewport resize while partly scrolled is applied at the top" |
| Transient zero viewport-unit and window-height measurements during mobile tab restoration do not collapse the phone app | `scroll.spec.ts`: "a transient zero viewport-unit measurement does not collapse the phone app" |
| A saved project file round-trips the settings and the pictures | `project.spec.ts`: "a saved project reopens with its settings and pictures" |
| The no-WebGL fallback still shows its message, settings and downloads | `view.spec.ts`: "the no-WebGL fallback still shows its message" |
| The Feedback button opens the dialog; the form sends message, screenshots and optional email | `feedback.spec.ts`: "the Feedback button opens the dialog and the form sends message, screenshots and email" |
| The Rate tab on the preview's right edge opens the rating panel at tablet and desktop widths; stars and message work | `feedback.spec.ts`: "the Rate tab on the preview edge opens the rating panel, stars and message work" |
| On a phone the rating appears as a strip above the download bar after a download | `feedback.spec.ts`: "on a phone the rating appears as a strip above the download bar after a download" |
| Deleting a photo or clearing a side shows an undo toast that restores the photo, its crop and its placements; "Remove all" keeps its confirm and drops a pending undo | `pictures.spec.ts`: "deleting a photo shows an undo toast that restores the photo and its placements", "clearing a side shows an undo toast that restores its photo", "Remove all drops the pending undo toast" |
| A placed photo moves to another side without drag and drop, through "Move to...", and the menu closes when its side is emptied | `pictures.spec.ts`: "a placed photo moves to another side through Move to...", "the Move to... menu closes when its side is emptied" |
| On touch the photo step leads with "Choose photos" and reaches its touch sizes (72 px library cells, 64 px chooser items); the undo toast sits above the download bar | `touch.spec.ts`: "on touch the empty library says Choose photos and the photo step reaches its touch sizes", "the undo toast sits above the download bar and covers no button of it" |

The feedback tests mock the feedback server (`page.route`), so the suite never
posts to the real one, and every test blocks requests to `api.lithobox.app` and
`feedback.lithobox.app`.

## Running against an external Chrome (no bundled Chromium)

Some containers cannot launch Playwright's Chromium because system libraries are
missing. The suite can instead drive any Chrome that has DevTools open, for example
Chrome on the Android emulator:

```sh
adb forward tcp:9222 localabstract:chrome_devtools_remote
adb reverse tcp:4173 tcp:4173   # the app must be reachable on the device
npm run preview -- --port 4173 --strictPort &
E2E_CDP_ENDPOINT=http://localhost:9222 npx playwright test -c test/e2e/playwright.config.ts --project=chromium --workers=1
```

In this CDP mode the external Chrome has one shared profile, so the suite clears
the app's local storage and IndexedDB before every test and must run with a single
worker. Each page gets the locale and the 1280x900 desktop viewport of the normal
config pinned through CDP emulation, so the layout matches CI (the external Chrome
keeps its own size otherwise); a test that needs the phone layout calls
`emulatePhone()`. `E2E_CDP_APP` points the tests at another URL, for example when
several worktrees share one emulator and each serves the app on its own port.
Downloads are verified by capturing the blob the app hands to the browser. CI and
developer machines do not need any of this.

## Full run on a graphics card

Without a graphics card (GitHub, `npm run test:e2e`) the 3D preview is drawn in software.
Smoothing its edges there is so slow that unrelated checks time out, so those runs draw
without it. Tests the preview has no part in (undo, autosave) open `light(path)`, which adds
`?no3d`. Every test where the preview matters draws it, on GitHub too.

```sh
sh scripts/test-gpu.sh
```

This runs every test, the light ones included, with smooth edges on the graphics card. It needs Linux,
Node, Docker and an NVIDIA (with Docker's NVIDIA runtime) or `/dev/dri` card, and passes on
Playwright options. Where Playwright's Chromium is installed, `npm run test:e2e:gpu` does the
same after a build. The run fails if the browser fell back to drawing in software.

Run it before publishing changes to the preview or to how photos are handled.

## CI

`.github/workflows/pages.yml` runs the unit tests and the build in one job and the browser
tests in three more at the same time: two halves of `npm run test:e2e` (Playwright's
`--shard`) and `npm run test:e2e:smoke` on Firefox and WebKit. Any failing part blocks the
deployment. Engine-specific rendering pixels are not compared.

GitHub Actions runs Chromium with two workers so software rendering leaves CPU
time for the page to respond. Local Chromium runs still use four workers.
If a browser test fails, download `playwright-traces-<part>-<attempt>` from the workflow
run within seven days. Extract the artifact and open the failing test's trace
with `npx playwright show-trace path/to/trace.zip`.
