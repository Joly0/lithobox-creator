# Translation rules

Rules for the app texts (`locales/<lang>.json`), the shape pages
(`shapepages/<lang>.json`) and the guides (`content/guides/<topic>/<lang>.md`).
They come from the owner's proofreading. Follow them when you add a language
or change a text, in every language unless a rule names one.

## All languages

1. **One word per thing, everywhere.** The app, the shape pages and the guides
   use the same word for the same thing. When you change a term, change it in
   all three. A guide that quotes an app label quotes it exactly.
2. **3D printing words: use what the slicers use in that language.** If the
   slicers and the community use the English word, keep it (German: Infill,
   Brim, Slicer, slicen). If they have their own word, use it (French
   remplissage, Spanish relleno, Italian riempimento).
3. **Everyday words over formal or rare ones.** For example German
   „durchscheinend“, not „transluzent“; „Kohlefaser“, not „Carbon“.
4. **Never name a company or website as a source.** Link to it, but write
   something like "often recommended" or "it is just a little darker" around
   the link. Names of tools the reader uses (Bambu Studio, OrcaSlicer, PLA,
   PETG) are fine.
5. **Quote names of steps, menus, groups, settings and buttons** when the
   sentence would otherwise run the name into the text: German „Der Schritt
   „Fotos““, not „Der Schritt Fotos“. Use the language's own quote marks:
   German „…“, French « … » (with spaces), Spanish and Italian «…»,
   English "…". English needs none for "the Photos step".
6. **No em dashes or en dashes.** Use a comma, colon, parentheses or a new
   sentence.
7. **Avoid words that can be read two ways.** "Flat" for a low-contrast
   picture clashes with the flat picture shape, so the blurry guide says
   low contrast (kontrastarm, peu contrastée, con poco contraste, poco
   contrastata).
8. **Guides keep the short step-by-step format.** Fix errors, but do not add
   sentences or make them longer than the English source.
9. **Slugs** are ASCII, lowercase, words joined with hyphens (German ä, ö, ü,
   ß become ae, oe, ue, ss). Changing a slug changes the page address.

## Fixed terms

| English | German | French | Spanish | Italian |
|---|---|---|---|---|
| lithophane | Lithophanie (die), plural Lithophanien | lithophanie (la), plural lithophanies; as an attribute „à lithophanie“ (boîte lumineuse à lithophanie) | litofanía | litofania |
| preset size | Standardgröße | taille prédéfinie | tamaño predefinido | misura predefinita |
| supports (the break-off parts that hold a standing lithophane) | Stützen | supports | soportes | supporti |
| puck light | Puck-Lampe | lampe palet | luz puck | luce puck |
| polygon lamp | Vieleck-Lampe | | | |
| infill | Infill | remplissage | relleno | riempimento |
| print bed | Druckbett | plateau | cama de impresión | piatto di stampa |

Why these puck light words: French „palet“ is the native word for a puck and
does not clash with „disque“ (the steel disc in the lamp seat). Spanish and
Italian would say „disco“, which the same settings already use for the steel
disc and the disc magnets, so they keep the loan word „puck“, as shops there do.

Do not use: German „Lithophan“, „Füllung“, „Stützstege“, „Stützfüße“,
„Pucklampe“, „Puck-Leuchte“, „Puck-Licht“, „fertige Größe“; French, Spanish
and Italian fins or feet (ailettes, aletas, pinne) for the supports; Italian
„piano di stampa“; French „lithophane“, „lampe galet“, „lampe à pile“ and
„palet lumineux“ for the puck light; Spanish „luz de disco“, „lámpara de
disco“ and „luz de pilas“; Italian „luce a disco“, „lampada a disco“ and „luce
a pile“. A lamp without a cable is still „lampe à piles“ / „lámpara de pilas“.

## German

- **Hyphens in compounds** with „Lithophanie“, with a loan word or with a shape
  name, so they are easy to read: „Lithophanie-Leuchtbox“,
  „Lithophanie-Dicke“, „Lithophanie-Relief“, „Puck-Lampe“, „Vieleck-Lampe“.
- **Established everyday words stay one word:** „Zylinderlampe“,
  „Kugellampe“, „Lampenschirm“, „Leuchtbox“, „Druckbett“.
- **No compound with two hyphens.** Say „Generator für Vieleck-Lampen“, not
  „Vieleck-Lampen-Generator“.
- **Downloads are „herunterladen“**, never „laden“: „3MF für Bambu / Orca
  herunterladen“.
- The flat plates under the supports are „Standfüße“ (not „Platten“, which
  is the print plate).
- **Informal „du“** with imperatives („Wähle“, „Nimm“, „Drucke“), like the app.
- The owner proofreads German. Agents may fix German by these rules, but list
  every German change with its old wording so the owner can check it.
