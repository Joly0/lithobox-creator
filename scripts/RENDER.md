# Rendering the shape images (`npm run render:shapes`)

`public/img/` holds the checked-in images of the nine shapes, four per shape:

| Suffix | Size | Use |
| --- | --- | --- |
| `-share.jpg` | 1200 x 630, under 300 KB | link preview (Open Graph) image |
| `-gallery.jpg` | 1600 x 1200 (4:3) | the gallery: the finished lit object, no UI |
| `-gallery-small.jpg` | 800 x 600 (4:3) | the same view, served through `srcset` to phones and the small gallery cards |
| `-card.jpg` | 320 x 320 | the square card in the shape picker |
| `-card-168.jpg` | 168 x 168 | the picker card at 1x to 2x screens (see below) |
| `-gallery-240.jpg`, `-gallery-360.jpg` | 240 and 360 wide (4:3) | the About gallery at 1x, 2x and 3x on small screens |

For the guides, shapes with a `print` or `ui` entry in the `SHAPES` table also get:

| Suffix | Size | Use |
| --- | --- | --- |
| `-print.jpg` | 1600 x 1200 (4:3) | every part on its own plate in the position it prints in (the app's print preview), lamp off, on the app's light stage grey |
| `-ui-shape.jpg` | 340 x 460 | the desktop sidebar on the Shape step: the shape cards |
| `-ui-photos.jpg` | 340 x 444 | the desktop sidebar on the Photos step, the sample pictures loaded |
| `-ui-detail.jpg` | 340 wide | the desktop sidebar's "Lithophane relief" group with the advanced settings on: Detail, Thinnest point, Brightness curve |
| `-ui-download.jpg` | 390 wide | the phone's Print step: size, parts, bed check and the download button |

The `ui` images are screenshots of the app's own interface, the only ones that
show UI and text. The guides read each image's pixel size from the file, so a
new kind needs no size table.

Every image shows the shape with the sample pictures loaded and the lamp light
on, against the app's own neutral lamp-view background, with no UI and no
text. The sample art carries its slot's name as a label by design; the script
drops just the `fillText` calls while the samples load, so the same sky, sun
and hills appear without the word. The lamp socket preview helper stays off,
so the images show the finished lit object. They are real screenshots of the
real app, not mockups, so they stay honest when the app changes.

## Regenerating them

```sh
npm ci
npx playwright install chromium
npm run build
npm run render:shapes
```

The script serves the built app with `vite preview` (the same server the
core-feature suite uses), opens each shape, loads the sample pictures, switches
the lamp on, waits for the build (and the finer rebuild that follows it), then
frames the preview at exactly the target size and captures the canvas. It
reuses the core-feature suite's browser stack: Playwright's Chromium with the
same SwiftShader WebGL flags as `test/e2e/playwright.config.ts`, so it also
works on machines without a GPU. The result of every shot is checked before it
is written: not blank, not flat, not cut by the frame, and with the glow
visible; a bad shot fails the run instead of checking in.

Single shapes: `npm run render:shapes -- cylinder sphere`. The camera angle
per shape (azimuth and elevation in radians, plus an optional zoom-out) is the
`SHAPES` table at the top of `scripts/render-shapes.ts`; tune it there when a
view does not please. A row's `card` entry gives the shape-picker card its own
angle, seen higher or turned, so the shapes stay apart at 52 px; a negative
elevation raises the camera.

## Notes

- The script needs the build in `dist/` first; it refuses to run without it.
- `RENDER_KINDS=print,ui npm run render:shapes -- box` renders only those kinds,
  so adding one view does not re-render (and churn) the checked-in others.
- `RENDER_DEBUG=1 npm run render:shapes` keeps a suspect shot on disk (marked
  `SUSPECT` in the log) instead of failing, which makes tuning angles cheap.
- `RENDER_PORT` (default 4187) picks the preview port.
- Node 26 runs the TypeScript script directly; older Node needs the same
  version the project targets (`mise use node@26`).
- The `-gallery-240`, `-gallery-360` and `-card-168` files are not rendered in 3D: the
  script scales the checked-in `-gallery` and `-card` down on a canvas (the `SCALED` table),
  after the renders of the same run. `RENDER_KINDS=scaled npm run render:shapes` rewrites only
  these, from the images on disk (add a shape or Christmas card name to limit it).
