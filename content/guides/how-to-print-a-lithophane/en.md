---
title: How to print a lithophane
description: The slicer settings, orientation, infill and layer height a lithophane needs, and what Lithobox Creator already sets for you before the file reaches your printer.
slug: how-to-print-a-lithophane
image: lithophane-box
imageAlt: A 3D printed lithophane light box with a sun and hills photo glowing on its sides from the light inside
updated: 2026-12-03
---

A lithophane is a picture printed as a thin relief: light shines through the
thin parts and is held back by the thick parts, so the photo appears when you
light the print from behind. Printing one is different from printing a normal
part: the print is almost all surface, the surface is the picture, and the
slicer settings decide how much of the photo survives.

Lithobox Creator makes the model and the file for the slicer, so much of the
work is done before the download. This guide goes through what the app sets
for you and what is left to set by hand.

![A finished lithophane light box, glowing with a sun and hills photo lit from inside](/img/lithophane-box-gallery.jpg)

## Pick the right download

The app offers three downloads, and they differ in what they carry besides the
shapes:

- **3MF for Bambu Studio and OrcaSlicer.** One slicer object per part, each
  with its own print settings for the lithophane parts (below). This is the one
  to use if your slicer is one of the two.
- **Plain 3MF** and **STL**: geometry only, for any slicer. You set everything
  by hand.

You can also give the app your own slicer profile: in the first step (Shape),
open "Slicer profile (optional)" and pick any 3MF project you saved in
OrcaSlicer or Bambu Studio. The download then opens as a ready project with
your printer and settings and one plate per part. The profile stays in your
browser.

## Filament

Natural or white PLA works best: it lets the most light through and shows the
relief cleanly. Avoid dark or translucent colours, because they block the light
or blur the picture.

## The settings that matter

- **Infill: 100 %.** A lithophane has to be solid: below 100 % the infill
  pattern shows as shadows in the picture once it is lit. The app's 3MF for
  Bambu Studio and OrcaSlicer already sets 100 % sparse infill on every
  lithophane part. With the STL or the plain 3MF, set it by hand.
- **Layer height: thin.** A standing lithophane builds its picture layer by
  layer, so the layer height sets how fine the relief's steps come out. The
  printer maker QIDI recommends
  [0.1 or 0.12 mm](https://qidi3d.com/blogs/print-lab/3d-printed-lithophanes-technical-guide)
  for a panel printed standing. The app leaves the layer height of plain
  lithophane parts to you; colour lithophane parts get 0.1 mm in the 3MF.
- **Slow down.** The outer surface is the picture, and a fast nozzle smears the
  highlights. QIDI suggests
  [30 to 45 mm/s](https://qidi3d.com/blogs/print-lab/3d-printed-lithophanes-technical-guide);
  your filament and printer may want a little more or less. The app's 3MF sets
  no speeds.
- **No brim on the standing parts.** The support fins (below) stand on their
  own feet, so the lithophane needs no brim, and the app's 3MF switches the
  brim off on lithophane parts. Colour parts are the one exception: they print
  lying flat with a 5 mm outer brim, which the 3MF also sets.

## Orientation: leave it as it comes

The app places every part the way it should print, in the 3MF and in the STL,
so there is nothing to rotate:

- **Flat lithophanes print standing** on their bottom margin, with the picture
  upright and nothing touching its face. That is why the layer height matters
  so much: the picture is built from the layers.
- **Cylinders, balls and lampshades** stand on their own in one piece, without
  support fins.
- **Ornaments and hearts** print lying flat, picture side up.
- **Colour lithophanes** print lying flat, picture side down.

![The light box's parts in the app's print preview, each on its own plate in the position it prints in, with the lithophanes standing upright on their support feet](/img/lithophane-box-print.jpg)

To check before you download, switch on "Print preview" in the preview's View
menu: the app shows every part on its own plate in its print position, at full
detail.

## Support fins

A tall, thin panel standing on its edge needs help to stay upright. The app
adds thin breakaway fins at the side edges of each standing lithophane, on
both faces, each on a flat foot that works like a brim. They are on by
default, and the size of the feet (small, standard or large) is a setting:
larger feet hold tall pictures better, smaller ones save a little material.

The fins break off cleanly only from the 3MF for Bambu Studio and OrcaSlicer.
In the STL and the plain 3MF they are joined to the lithophane, and the slicer
fuses them to it. The app repeats this in its warnings whenever a design has
fins.

## Thickness and detail

The thickness of the relief decides how dark the darkest parts of the picture
get. The app's default lithophane thickness is 3.2 mm, adjustable from 1 to
8 mm. The brightest parts keep 1 mm of plastic by default (the "Thinnest
point" setting, among the advanced ones).

The detail of the relief is a setting too: Draft, Normal and Fine place a
height point every 0.5, 0.3 and 0.2 mm. On a 0.4 mm nozzle Normal is enough
for most pictures; Fine only helps with very small text or fine lines, makes
larger files, and needs a photo with enough pixels.

## Will it fit the bed?

The app checks every part against your print bed: 256 mm by default, set with
"Print bed size" in the Printer settings. A part that does not fit is flagged
under the preview and in the Print step before you download. The light box's ready sizes run from 50 mm
lithophanes up to 190 mm, and the largest still fits a 256 mm bed. With a
slicer profile loaded, the app uses your printer's real bed instead.

## Make one

The quickest way to see all of this is to design one: pick a photo, choose a
shape, and download the 3MF. The settings above are already in the file.

[Make a lithophane light box](https://lithobox.app/lithophane-box/)
