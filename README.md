# Lithobox Creator

**Turn your photos into 3D printable lithophane lamps, light boxes and ornaments, right in the browser.**

**[Open Lithobox Creator at lithobox.app](https://lithobox.app)**

![A 3D printed lithophane light box with a sun and hills photo glowing on its sides.](public/img/lithophane-box-gallery.jpg)

![A 3D printed cylinder lithophane lamp glowing with a photo wrapped around it.](public/img/lithophane-cylinder-lamp-gallery.jpg)

![A 3D printed lithophane ball lamp glowing with a photo wrapped around it.](public/img/lithophane-ball-lamp-gallery.jpg)

Pick one of eight shapes, from a light box with five pictures to a cylinder lamp, ball
lamp, lampshade or ornament, add your photos, set the sizes and closures, and
download print ready STL or 3MF files. Any size works, from a small ornament to a
21 cm box. Free, open source, and your design is built on your own device: the photos
you add to it are not uploaded.

## How it works

1. **Pick a shape and size.** Eight shapes from a 6 cm ornament to a 21 cm light box,
   with preset sizes for common print beds.
2. **Add your photos.** Crop, tone and place each photo. The preview lights them from
   inside, so you see the result before printing.
3. **Download and print.** 3MF with print settings for Bambu Studio and OrcaSlicer, or
   STL for any slicer. White PLA, 100 % infill.

## Shapes

Every shape has its own page on the site, with its own pictures and settings. Open one
to start with that shape already chosen.

- **[Box](https://lithobox.app/lithophane-box/)**: up to five pictures (four sides plus one on top), five lid closures,
  lamp seat, cable options, optional battery tray and base text.
- **[Flat picture](https://lithobox.app/lithophane-frame/)**: light box, open stand, plain picture with a hanging loop,
  or a slim frame with a groove for an LED strip.
- **[Cylinder lamp](https://lithobox.app/lithophane-lamp/)**: one to four pictures wrapped around a tube, optional top ring.
- **[Arc](https://lithobox.app/lithophane-arc/)**: one picture bent in a shallow curve.
- **[Polygon lamp](https://lithobox.app/lithophane-polygon-lamp/)**: 3, 5, 6 or 8 sides, same lid closures as the box.
- **[Lampshade](https://lithobox.app/lithophane-lampshade/)**: cone or cylinder, hanging or standing, with one to four pictures around it.
- **[Ball lamp](https://lithobox.app/lithophane-ball-lamp/)**: a photo band around a ball, with an optional second photo on
  the back.
- **[Ornament](https://lithobox.app/lithophane-ornament/)**: small flat picture cut to a circle, star, hexagon or heart,
  printing lying flat. It can stand on a foot with a tea light or puck, or on a stand with an upright puck holder.

## Features

- Photo library with crop, tone, exposure and flips per side.
- Lamp preview lights every picture from inside.
- Brightness curve: the relief thickness follows the photo brightness, so mid
  tones and highlights keep more steps.
- Colour lithophanes: cyan, magenta and yellow layers behind a white relief.
  Flat pictures only, and it needs a printer with four filaments.
- Battery tray options for power banks, cable exits and base text.
- 3MF for Bambu Studio and OrcaSlicer with per object settings, plain 3MF and
  STL (one file per part, zipped).
- Project files (`.lithobox`) save photos and settings, and share links carry
  all settings in the URL.
- Five languages: English, German, French, Spanish, Italian.

Models are built in the browser, and the photos in a design are never uploaded.
The live site counts anonymous usage with a self-hosted Umami: visits, chosen
shapes, presets and Christmas cards, how many pictures were added (and the file
type of one that could not be opened), downloads and their format, star ratings
with the quick reasons, and which design is used. It also records page speed and
problems, such as a failed preview or download, with the error message. No
cookies, no photos or file names, no settings and nothing typed.

Feedback is the exception to staying local, and only when the person sends it.
The Feedback form sends the kind (bug or idea), the message, an email address if
one is given and up to three screenshots if any are added, plus the app version,
shape, browser and language. A screenshot can show anything that was on screen,
photos included. A comment written after a star rating goes the same way, with
the stars and the same four details. The server files each one as an issue in a
private GitHub repository and stores screenshots as files in that repository
(see `server/feedback/README.md`).

## Development

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # builds every test variant and checks the solids are watertight
npm run build    # static site in dist/
```

`EXPORT_DIR=/some/dir npm test` also writes the test variants as STL files.

## How it is put together

| Path | What it does |
|---|---|
| `src/core/` | Shared types, the parameter schema and the `ShapeDefinition` interface |
| `src/geometry/` | manifold-3d kernel (memory scopes, primitives) and the Web Worker that builds models |
| `src/shapes/` | One folder per shape. Register new shapes in `shapes/index.ts` |
| `src/shapes/common/` | Shared lid closures, lamp base, battery tray and outlines |
| `src/litho/` | Relief mesh, brightness curve, colour separation and image sampling |
| `src/export/` | STL, 3MF and zip writers, and the `.lithobox` project file |
| `src/ui/` | Settings panel (generated from the schema), picture library and the three.js viewer |
| `src/i18n/` | Translations. Add a language by dropping `xx.json` next to `locales/en.json`, and follow the word and style rules in `src/i18n/TRANSLATING.md` |

### Adding a shape

Write a module that exports a `ShapeDefinition` (`id`, parameter `groups`,
`build()`), add it to `src/shapes/index.ts` and add its texts under
`shape.<id>.*` in the locale files. `build()` returns the printable parts plus
`slots`, the places where picture panels go: the lithophane builder fills each
slot so the panels fit exactly. A slot with `pictures` takes that many photos
side by side and joins them into one picture, so the part still prints as one
piece.

## Deployment

`.github/workflows/pages.yml` builds and publishes to GitHub Pages on every push to `main`
(enable Pages with "GitHub Actions" as the source in the repository settings).

## Licence

The code is licensed under the GNU Affero General Public License v3.0 or later
(see `LICENSE`). The fonts bundled in `src/assets/fonts/` keep their own SIL
Open Font License: each licence file sits next to its font.
