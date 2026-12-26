// "What's new" on the page: changes that affect what people print or see, newest first.
// Each item in every language of src/i18n/locales; a missing one falls back to English.

/** Last commit when the page was built (short hash, YYYY-MM-DD), set by vite.config.ts. */
declare const __APP_VERSION__: { commit: string; date: string };
export const VERSION = __APP_VERSION__;

export interface ChangeDay {
  date: string;
  /** One line for the "New since your last visit" card; without it the card shows the first item's first sentence. */
  headline?: { en: string } & Record<string, string>;
  items: ({ en: string } & Record<string, string>)[];
}

export const CHANGES: ChangeDay[] = [
  {
    date: '2026-12-26',
    items: [
      {
        en: 'Coming back after an update works again: if a tab from an earlier visit is too old to show the preview, the page now loads the new version by itself. Your settings and photos stay.',
        de: 'Zurückkommen nach einem Update klappt wieder: Ist ein Tab von einem früheren Besuch zu alt für die Vorschau, lädt die Seite jetzt von selbst die neue Version. Deine Einstellungen und Fotos bleiben erhalten.',
        fr: 'Revenir après une mise à jour fonctionne de nouveau : si un onglet d’une visite précédente est trop ancien pour afficher l’aperçu, la page charge maintenant elle-même la nouvelle version. Vos réglages et vos photos sont conservés.',
        es: 'Volver después de una actualización funciona de nuevo: si una pestaña de una visita anterior es demasiado antigua para mostrar la vista previa, la página ahora carga sola la nueva versión. Tus ajustes y fotos se conservan.',
        it: 'Tornare dopo un aggiornamento funziona di nuovo: se una scheda di una visita precedente è troppo vecchia per mostrare l’anteprima, la pagina ora carica da sola la nuova versione. Le tue impostazioni e le tue foto restano.',
      },
    ],
  },
  {
    date: '2026-12-25',
    items: [
      {
        en: 'Cleaner top borders on pictures that print standing up: the border above the picture now gets thicker gradually instead of sticking out all at once, so it should no longer leave hanging strings. Above bright parts of the picture, the lower part of the border lets a little light through.',
        de: 'Sauberere obere Ränder bei Bildern, die stehend gedruckt werden: Der Rand über dem Bild wird jetzt nach und nach dicker, statt auf einmal vorzustehen. So sollten dort keine Fäden mehr herunterhängen. Über hellen Bildstellen lässt der untere Teil des Randes etwas Licht durch.',
        fr: 'Des bords supérieurs plus propres sur les images imprimées debout : le bord au-dessus de l’image s’épaissit maintenant peu à peu au lieu de dépasser d’un coup. Il ne devrait donc plus y avoir de fils qui pendent. Au-dessus des zones claires de l’image, le bas du bord laisse passer un peu de lumière.',
        es: 'Bordes superiores más limpios en las imágenes que se imprimen de pie: el borde sobre la imagen ahora se engrosa poco a poco en lugar de sobresalir de golpe. Así no deberían quedar hilos colgando. Sobre las zonas claras de la imagen, la parte baja del borde deja pasar un poco de luz.',
        it: 'Bordi superiori più puliti nelle immagini che si stampano in piedi: il bordo sopra l’immagine ora diventa più spesso poco a poco invece di sporgere di colpo. Così non dovrebbero più restare fili penzolanti. Sopra le zone chiare dell’immagine, la parte bassa del bordo lascia passare un po’ di luce.',
      },
    ],
  },
  {
    date: '2026-12-23',
    items: [
      {
        en: 'Adjust one picture and use the same settings on all sides: the picture editor has a new "Use on all sides" button. Brightness, contrast and the other tone settings go to every side with a picture. Zoom, position and rotation go to the sides with the same photo.',
        de: 'Passe ein Bild an und übernimm die Einstellungen für alle Seiten: Im Bildeditor gibt es den neuen Knopf „Für alle Seiten übernehmen“. Helligkeit, Kontrast und die anderen Tonwerte gehen auf jede Seite mit Bild. Zoom, Position und Drehung gehen auf die Seiten mit demselben Foto.',
        fr: 'Réglez une image et reprenez les mêmes réglages sur tous les côtés : l’éditeur d’image a un nouveau bouton « Appliquer à tous les côtés ». La luminosité, le contraste et les autres réglages de tonalité vont sur chaque côté qui a une image. Le zoom, la position et la rotation vont sur les côtés avec la même photo.',
        es: 'Ajusta una imagen y usa los mismos ajustes en todos los lados: el editor de imagen tiene el nuevo botón “Usar en todos los lados”. El brillo, el contraste y los demás ajustes de tono pasan a cada lado con imagen. El zoom, la posición y la rotación pasan a los lados con la misma foto.',
        it: 'Regola un’immagine e usa le stesse impostazioni su tutti i lati: l’editor delle immagini ha il nuovo pulsante “Usa su tutti i lati”. Luminosità, contrasto e le altre regolazioni di tonalità passano a ogni lato con un’immagine. Zoom, posizione e rotazione passano ai lati con la stessa foto.',
      },
    ],
  },
  {
    date: '2026-12-22',
    items: [
      {
        en: 'The Polygon lid is now closed on top when it holds no top picture, like the box lid. Before, it had a large opening in the middle.',
        de: 'Der Deckel beim Vieleck ist jetzt oben geschlossen, wenn kein Bild im Deckel sitzt, wie bei der Box. Vorher hatte er eine große Öffnung in der Mitte.',
        fr: 'Le couvercle du Polygone est maintenant fermé sur le dessus quand il ne porte pas d’image, comme celui de la boîte. Avant, il avait une grande ouverture au milieu.',
        es: 'La tapa del Polígono ahora queda cerrada por arriba cuando no lleva imagen, como la de la caja. Antes tenía una gran abertura en el centro.',
        it: 'Il coperchio del Poligono ora è chiuso sopra quando non contiene un’immagine, come quello della scatola. Prima aveva una grande apertura al centro.',
      },
      {
        en: 'The Cylinder has a new Closed top option: without a top picture, the ring on top can now close the whole top.',
        de: 'Der Zylinder hat die neue Option „Oben geschlossen“: Ohne Bild oben kann der Ring jetzt die ganze Oberseite schließen.',
        fr: 'Le Cylindre a une nouvelle option « Dessus fermé » : sans image sur le dessus, l’anneau peut maintenant fermer tout le haut.',
        es: 'El Cilindro tiene la nueva opción “Parte superior cerrada”: sin imagen arriba, el anillo ahora puede cerrar toda la parte superior.',
        it: 'Il Cilindro ha la nuova opzione “Chiuso sopra”: senza immagine in alto, l’anello ora può chiudere tutta la parte superiore.',
      },
    ],
  },
  {
    date: '2026-12-21',
    items: [
      {
        en: 'For many shapes, the 3D preview updates a little faster when you change a setting.',
        de: 'Bei vielen Formen aktualisiert sich die 3D-Vorschau etwas schneller, wenn du eine Einstellung änderst.',
        fr: 'Pour de nombreuses formes, l’aperçu 3D se met à jour un peu plus vite quand tu modifies un réglage.',
        es: 'En muchas formas, la vista previa 3D se actualiza un poco más rápido cuando cambias un ajuste.',
        it: 'Per molte forme, l’anteprima 3D si aggiorna un po’ più in fretta quando cambi un’impostazione.',
      },
      {
        en: 'The page loads faster, most of all on phones: the About pictures and the shape cards now come in smaller sizes.',
        de: 'Die Seite lädt schneller, vor allem auf dem Handy: Die Bilder im Bereich „Über“ und die Formkarten gibt es jetzt in kleineren Größen.',
        fr: 'La page se charge plus vite, surtout sur téléphone : les images de la section « À propos » et les cartes de formes existent maintenant en tailles plus petites.',
        es: 'La página carga más rápido, sobre todo en el móvil: las imágenes de “Acerca de” y las tarjetas de formas ahora vienen en tamaños más pequeños.',
        it: 'La pagina si carica più in fretta, soprattutto sul telefono: le immagini della sezione “Info” e le schede delle forme ora hanno dimensioni più piccole.',
      },
      {
        en: 'Support fins now break off cleanly from STL and Plain 3MF files too: there they stand a little further off the lithophane. Set XY contour compensation to 0 for the lithophanes in your slicer.',
        de: 'Die Stützen brechen jetzt auch bei STL und einfachem 3MF sauber ab: Dort stehen sie etwas weiter von der Lithophanie ab. Stell im Slicer die XY-Konturkompensation der Lithophanien auf 0.',
        fr: 'Les supports se détachent maintenant proprement aussi des fichiers STL et 3MF simple : ils s’y tiennent un peu plus loin de la lithophanie. Règle la compensation de contour XY des lithophanies sur 0 dans ton slicer.',
        es: 'Los soportes ahora también se desprenden limpiamente en STL y 3MF sencillo: ahí quedan un poco más separados de la litofanía. Pon a 0 la compensación de contorno XY de las litofanías en tu laminador.',
        it: 'Ora i supporti si staccano in modo pulito anche dai file STL e 3MF semplice: lì stanno un po’ più lontani dalla litofania. Imposta a 0 la compensazione del contorno XY delle litofanie nello slicer.',
      },
      {
        en: 'In the 3MF for Bambu Studio and OrcaSlicer, lithophanes now print with XY contour compensation 0, so the support fins break off cleanly and the picture keeps its exact thickness.',
        de: 'Im 3MF für Bambu Studio und OrcaSlicer werden Lithophanien jetzt mit XY-Konturkompensation 0 gedruckt, damit die Stützen sauber abbrechen und das Bild genau seine Dicke behält.',
        fr: 'Dans le 3MF pour Bambu Studio et OrcaSlicer, les lithophanies s’impriment maintenant avec une compensation de contour XY à 0 : les supports se détachent proprement et l’image garde son épaisseur exacte.',
        es: 'En el 3MF para Bambu Studio y OrcaSlicer, las litofanías se imprimen ahora con compensación de contorno XY 0, así los soportes se desprenden limpiamente y la imagen conserva su grosor exacto.',
        it: 'Nel 3MF per Bambu Studio e OrcaSlicer, le litofanie ora si stampano con compensazione del contorno XY a 0: i supporti si staccano in modo pulito e l’immagine mantiene il suo spessore esatto.',
      },
      {
        en: 'In some browsers, going back to the page no longer turns on the print preview or moves the parts apart by itself.',
        de: 'In manchen Browsern schaltet sich beim Zurückgehen auf die Seite nicht mehr von selbst die Druckvorschau ein, und die Teile rücken nicht mehr von allein auseinander.',
        fr: 'Dans certains navigateurs, revenir à la page n’active plus tout seul l’aperçu avant impression et n’écarte plus les pièces.',
        es: 'En algunos navegadores, al volver a la página ya no se activa sola la vista previa de impresión ni se separan las piezas.',
        it: 'In alcuni browser, tornando alla pagina non si attiva più da sola l’anteprima di stampa e i pezzi non si separano più.',
      },
      {
        en: 'If you change the crop of a saved photo and reload the page right away, the crop now stays in place in more browsers.',
        de: 'Wenn du den Ausschnitt eines gespeicherten Fotos änderst und die Seite sofort neu lädst, bleibt er jetzt in mehr Browsern erhalten.',
        fr: 'Si tu modifies le cadrage d’une photo enregistrée et recharges la page aussitôt, il est maintenant conservé dans davantage de navigateurs.',
        es: 'Si cambias el recorte de una foto guardada y vuelves a cargar la página enseguida, ahora se conserva en más navegadores.',
        it: 'Se modifichi il ritaglio di una foto salvata e ricarichi subito la pagina, ora il ritaglio resta al suo posto in più browser.',
      },
      {
        en: 'If you change a setting or type a text and leave the page right away, the change is still there on your next visit.',
        de: 'Wenn du eine Einstellung änderst oder einen Text eintippst und die Seite sofort verlässt, ist die Änderung beim nächsten Besuch noch da.',
        fr: 'Quand on modifie un réglage ou saisit un texte et qu’on quitte la page aussitôt, la modification est toujours là à la visite suivante.',
        es: 'Si cambias un ajuste o escribes un texto y sales de la página enseguida, el cambio sigue ahí en tu próxima visita.',
        it: 'Se cambi un’impostazione o scrivi un testo e lasci subito la pagina, la modifica è ancora lì alla visita successiva.',
      },
      {
        en: 'If you click “Try sample pictures” while the first preview is still building, the sample pictures now appear as soon as it finishes. Before, that click did nothing. Your own photos are never replaced.',
        de: 'Wenn du auf „Probier die Beispielbilder“ klickst, während die erste Vorschau noch berechnet wird, erscheinen die Beispielbilder jetzt, sobald sie fertig ist. Vorher passierte bei diesem Klick nichts. Deine eigenen Fotos werden nie ersetzt.',
        fr: 'Si tu cliques sur « Essayez des exemples d’images » pendant que le premier aperçu se construit encore, les exemples d’images apparaissent maintenant dès qu’il est terminé. Avant, ce clic ne faisait rien. Tes propres photos ne sont jamais remplacées.',
        es: 'Si haces clic en «Prueba con imágenes de muestra» mientras la primera vista previa aún se está creando, las imágenes de muestra aparecen ahora en cuanto termina. Antes, ese clic no hacía nada. Tus propias fotos nunca se sustituyen.',
        it: 'Se fai clic su «Prova le immagini d’esempio» mentre la prima anteprima è ancora in costruzione, le immagini di esempio ora compaiono appena è pronta. Prima quel clic non faceva nulla. Le tue foto non vengono mai sostituite.',
      },
      {
        en: 'If you remove a photo and then change which sides are available, the Undo button disappears. This prevents Undo from putting a photo on a missing side or losing its crop.',
        de: 'Wenn du ein Foto entfernst und danach änderst, welche Seiten es gibt, verschwindet der Knopf „Rückgängig“. So kann „Rückgängig“ kein Foto mehr auf eine fehlende Seite legen oder seinen Ausschnitt verlieren.',
        fr: 'Si tu retires une photo puis changes les côtés disponibles, le bouton « Annuler » disparaît. Ainsi, « Annuler » ne peut plus placer une photo sur un côté absent ni perdre son cadrage.',
        es: 'Si quitas una foto y luego cambias los lados disponibles, el botón «Deshacer» desaparece. Así, «Deshacer» ya no puede poner una foto en un lado que falta ni perder su recorte.',
        it: 'Se rimuovi una foto e poi cambi i lati disponibili, il pulsante «Annulla» scompare. Così «Annulla» non può più mettere una foto su un lato mancante né perderne il ritaglio.',
      },
    ],
  },
  {
    date: '2026-12-18',
    items: [
      {
        en: 'The little house’s roof now holds on the walls like a lid. It comes with four roof pins: press them into the holes under the roof, and their lower ends go into the corners of the box, with the magnets at their tips.',
        de: 'Das Dach des kleinen Hauses hält jetzt wie ein Deckel auf den Wänden. Dazu gibt es vier Dachstifte: Drück sie in die Löcher unter dem Dach, ihre unteren Enden stecken dann in den Ecken der Box, mit den Magneten an der Spitze.',
        fr: 'Le toit de la petite maison tient maintenant sur les murs comme un couvercle. Il est livré avec quatre goupilles : enfonce-les dans les trous sous le toit, leurs extrémités inférieures entrent dans les coins de la boîte, avec les aimants au bout.',
        es: 'El tejado de la casita ahora se sujeta sobre las paredes como una tapa. Incluye cuatro pasadores: presiónalos en los agujeros bajo el tejado y sus extremos inferiores entran en las esquinas de la caja, con los imanes en la punta.',
        it: 'Il tetto della casetta ora si fissa sulle pareti come un coperchio. Ha quattro perni: premili nei fori sotto il tetto e le loro estremità inferiori entrano negli angoli della scatola, con i magneti in punta.',
      },
      {
        en: 'In German, the Christmas shape cards all have the same width again, and long setting names no longer run into the reset button.',
        de: 'Auf Deutsch sind die Weihnachtskarten der Formauswahl wieder alle gleich breit, und lange Namen von Einstellungen laufen nicht mehr in den Zurücksetzen-Knopf.',
        fr: 'En allemand, les cartes de formes de Noël ont de nouveau toutes la même largeur, et les noms de réglages longs ne débordent plus sur le bouton de réinitialisation.',
        es: 'En alemán, las tarjetas de formas navideñas vuelven a tener todas el mismo ancho, y los nombres largos de los ajustes ya no se montan sobre el botón de restablecer.',
        it: 'In tedesco, le schede delle forme natalizie hanno di nuovo tutte la stessa larghezza, e i nomi lunghi delle impostazioni non finiscono più sul pulsante di ripristino.',
      },
    ],
  },
  {
    date: '2026-12-17',
    items: [
      {
        en: 'In the Christmas season, the shape choices no longer jump down while the page loads.',
        de: 'In der Weihnachtszeit springt die Formauswahl beim Laden der Seite nicht mehr nach unten.',
        fr: 'Pendant la période de Noël, le choix des formes ne saute plus vers le bas pendant le chargement de la page.',
        es: 'En la temporada navideña, la elección de formas ya no salta hacia abajo mientras se carga la página.',
        it: 'Nel periodo natalizio, la scelta delle forme non salta più in basso durante il caricamento della pagina.',
      },
      {
        en: 'The shape pictures appear faster when the page loads.',
        de: 'Die Bilder der Formen erscheinen beim Laden der Seite schneller.',
        fr: 'Les images des formes s’affichent plus vite au chargement de la page.',
        es: 'Las imágenes de las formas aparecen más rápido al cargar la página.',
        it: 'Le immagini delle forme compaiono più velocemente quando si carica la pagina.',
      },
    ],
  },
  {
    date: '2026-12-16',
    items: [
      {
        en: 'In the 3MF for Bambu Studio and OrcaSlicer, only the lithophanes print at 100 % infill now. The lids of the box and the polygon lamp use your slicer’s normal infill, which saves filament and time.',
        de: 'In der 3MF für Bambu Studio und OrcaSlicer werden jetzt nur noch die Lithophanien mit 100 % Infill gedruckt. Die Deckel der Box und der Vieleck-Lampe nutzen das normale Infill deines Slicers, das spart Filament und Zeit.',
        fr: 'Dans le 3MF pour Bambu Studio et OrcaSlicer, seules les lithophanies sont maintenant imprimées avec un remplissage à 100 %. Les couvercles de la boîte et de la lampe polygonale utilisent le remplissage habituel de votre slicer, ce qui économise du filament et du temps.',
        es: 'En el 3MF para Bambu Studio y OrcaSlicer, ahora solo las litofanías se imprimen con relleno al 100 %. Las tapas de la caja y de la lámpara poligonal usan el relleno normal de tu laminador, lo que ahorra filamento y tiempo.',
        it: 'Nel 3MF per Bambu Studio e OrcaSlicer ora solo le litofanie vengono stampate con riempimento al 100 %. I coperchi della scatola e della lampada poligonale usano il riempimento normale del tuo slicer, così risparmi filamento e tempo.',
      },
    ],
  },
  {
    date: '2026-12-13',
    items: [
      {
        en: 'Your crop now stays in place if you reload the page right after editing a photo.',
        de: 'Wenn du die Seite direkt nach dem Zuschneiden neu lädst, bleibt der Bildausschnitt erhalten.',
        fr: 'Vous pouvez recharger la page juste après avoir recadré une photo sans perdre le cadrage.',
        es: 'Puedes volver a cargar la página justo después de recortar una foto sin perder el recorte.',
        it: 'Puoi ricaricare la pagina subito dopo aver ritagliato una foto senza perdere il ritaglio.',
      },
      {
        en: 'If you work in two tabs, the last tab to save now keeps its photos and crops together.',
        de: 'Wenn du in zwei Tabs arbeitest, bleiben die Fotos und Bildausschnitte aus dem Tab erhalten, der zuletzt speichert.',
        fr: 'Si vous travaillez dans deux onglets, les photos et les cadrages du dernier onglet à enregistrer restent ensemble.',
        es: 'Si trabajas en dos pestañas, se conservan las fotos y los recortes de la última pestaña que guarde los cambios.',
        it: 'Se lavori in due schede, si conservano le foto e i ritagli della scheda che salva per ultima.',
      },
      {
        en: 'Empty parts no longer appear in the parts list or in your STL and 3MF downloads.',
        de: 'Leere Teile erscheinen nicht mehr in der Teileliste oder in deinen STL- und 3MF-Dateien.',
        fr: 'Les pièces vides ne figurent plus dans la liste des pièces ni dans vos fichiers STL et 3MF.',
        es: 'Las piezas vacías ya no aparecen en la lista de piezas ni en tus archivos STL y 3MF.',
        it: 'I pezzi vuoti non compaiono più nell’elenco dei pezzi né nei file STL e 3MF.',
      },
      {
        en: 'Older heart links now open even if their settings are unreadable.',
        de: 'Ältere Herz-Links funktionieren jetzt auch dann, wenn die Einstellungen darin nicht lesbar sind.',
        fr: 'Les anciens liens vers des cœurs s’ouvrent même si leurs réglages sont illisibles.',
        es: 'Los enlaces antiguos a corazones ahora se abren aunque no se puedan leer sus ajustes.',
        it: 'Ora i vecchi link ai cuori si aprono anche se le impostazioni sono illeggibili.',
      },
    ],
  },
  {
    date: '2026-12-12',
    headline: {
      en: 'Downloads now use your latest measurements.',
      de: 'Deine Downloads haben jetzt immer die zuletzt eingestellten Maße.',
      fr: 'Vos téléchargements reprennent les dernières dimensions choisies.',
      es: 'Tus descargas ya incluyen las últimas medidas que elegiste.',
      it: 'I modelli scaricati ora hanno le ultime misure che hai scelto.',
    },
    items: [
      {
        en: 'If you change a size and download straight away, the file uses the new size.',
        de: 'Wenn du ein Maß änderst und die Datei sofort herunterlädst, hat das Modell schon das neue Maß.',
        fr: 'Si vous modifiez une dimension et téléchargez le modèle aussitôt, il a bien la nouvelle dimension.',
        es: 'Si cambias una medida y descargas el modelo enseguida, ya tiene la nueva medida.',
        it: 'Se cambi una misura e scarichi subito il modello, il file contiene già la nuova misura.',
      },
      {
        en: 'The app now checks that every part fits on your print bed, even if the bed is rectangular.',
        de: 'Die App prüft jetzt für jedes Teil, ob es auf dein Druckbett passt, auch bei rechteckigen Druckbetten.',
        fr: 'L’application vérifie désormais que chaque pièce tient sur votre plateau d’impression, même s’il est rectangulaire.',
        es: 'La aplicación ahora comprueba que cada pieza cabe en tu cama de impresión, aunque sea rectangular.',
        it: 'Ora l’app controlla che ogni pezzo stia sul tuo piano di stampa, anche se è rettangolare.',
      },
      {
        en: 'Switching shapes now uses less memory, especially with large photos.',
        de: 'Beim Wechsel der Form braucht die App jetzt weniger Speicher, besonders bei großen Fotos.',
        fr: 'Changer de forme demande moins de mémoire, surtout avec de grandes photos.',
        es: 'Cambiar de forma ahora requiere menos memoria, sobre todo con fotos grandes.',
        it: 'Ora cambiare forma richiede meno memoria, soprattutto con foto di grandi dimensioni.',
      },
      {
        en: 'If your browser can’t save changes to your photos, you’ll see a warning. Save a project file before closing the page to keep the photos you placed on your design. Only those photos go into the file.',
        de: 'Du siehst eine Warnung, wenn dein Browser Änderungen an den Fotos nicht speichern kann. Speichere dann vor dem Schließen der Seite eine Projektdatei. Sie enthält nur die Fotos, die du auf deinem Entwurf platziert hast.',
        fr: 'Un message vous prévient si votre navigateur ne peut pas enregistrer les changements apportés à vos photos. Enregistrez alors le projet avant de fermer la page. Le fichier contient uniquement les photos placées sur votre modèle.',
        es: 'Verás un aviso si tu navegador no puede guardar los cambios en tus fotos. En ese caso, guarda el proyecto antes de cerrar la página. El archivo solo incluye las fotos que has colocado en el diseño.',
        it: 'Se il browser non riesce a salvare le modifiche alle foto, vedrai un avviso. In questo caso, salva il progetto prima di chiudere la pagina. Il file contiene solo le foto che hai posizionato sul modello.',
      },
      {
        en: 'When you share a link with the default settings, the person who opens it now sees those settings even if they saved different ones.',
        de: 'Wenn du einen Link mit den Standardeinstellungen teilst, gelten diese auch für alle, die zuvor andere Einstellungen gespeichert haben.',
        fr: 'Si vous partagez un lien avec les réglages par défaut, la personne qui l’ouvre retrouve ces réglages même si elle en avait enregistré d’autres.',
        es: 'Si compartes un enlace con los ajustes predeterminados, quien lo abra verá esos ajustes aunque haya guardado otros.',
        it: 'Se condividi un link con le impostazioni predefinite, chi lo apre vedrà quelle impostazioni anche se ne aveva salvate altre.',
      },
      {
        en: 'If a project is too large to open or its photo list is damaged, you’ll see a warning. Your current design stays open.',
        de: 'Wenn eine Projektdatei zu groß oder ihre Fotoliste beschädigt ist, siehst du eine Warnung. Dein aktuelles Design bleibt geöffnet.',
        fr: 'Si un projet est trop volumineux ou si sa liste de photos est endommagée, un message vous prévient. Votre modèle actuel reste ouvert.',
        es: 'Si un proyecto es demasiado grande o su lista de fotos está dañada, verás un aviso. Tu diseño actual seguirá abierto.',
        it: 'Se un progetto è troppo grande o l’elenco delle foto è danneggiato, vedrai un avviso. Il modello attuale resterà aperto.',
      },
      {
        en: 'If the preview stops responding, the app tries once more to show your latest design. If a download stops, you can start it again.',
        de: 'Wenn die Vorschau hängen bleibt, versucht die App noch einmal, deinen aktuellen Entwurf anzuzeigen. Einen abgebrochenen Download kannst du neu starten.',
        fr: 'Si l’aperçu se bloque, l’application essaie à nouveau d’afficher votre modèle avec les dernières modifications. Si un téléchargement s’arrête, vous pouvez le relancer.',
        es: 'Si la vista previa se bloquea, la aplicación vuelve a intentar mostrar tu diseño con los últimos cambios. Si una descarga se interrumpe, puedes volver a iniciarla.',
        it: 'Se l’anteprima si blocca, l’app riprova a mostrare il modello con le ultime modifiche. Se un download si interrompe, puoi riavviarlo.',
      },
      {
        en: 'If a download or a project file can’t be saved, a message now tells you what to try next. Your design stays as it is, and you can try again right away.',
        de: 'Wenn ein Download oder eine Projektdatei nicht gespeichert werden kann, sagt dir jetzt eine Meldung, was du tun kannst. Dein Design bleibt, wie es ist, und du kannst es sofort noch einmal versuchen.',
        fr: 'Si un téléchargement ou un fichier de projet ne peut pas être enregistré, un message vous indique désormais quoi faire. Votre modèle reste tel quel et vous pouvez réessayer tout de suite.',
        es: 'Si una descarga o un archivo de proyecto no se puede guardar, ahora un mensaje te dice qué puedes hacer. Tu diseño se queda como está y puedes volver a intentarlo enseguida.',
        it: 'Se un download o un file di progetto non si può salvare, ora un messaggio ti dice cosa fare. Il modello resta com’è e puoi riprovare subito.',
      },
      {
        en: 'Accents and emoji now come through correctly when you send feedback.',
        de: 'Umlaute, Akzente und Emojis kommen in deinem Feedback jetzt richtig an.',
        fr: 'Les accents et les émojis de vos commentaires nous parviennent désormais correctement.',
        es: 'Las tildes y los emojis de tus comentarios ahora nos llegan correctamente.',
        it: 'Ora le lettere accentate e le emoji nei tuoi messaggi di feedback ci arrivano correttamente.',
      },
      {
        en: 'You now have more time to send feedback with screenshots on a slow connection.',
        de: 'Bei langsamer Verbindung hast du jetzt mehr Zeit, Feedback mit Screenshots zu senden.',
        fr: 'Si votre connexion est lente, vous avez désormais plus de temps pour envoyer un avis avec des captures d’écran.',
        es: 'Si tu conexión es lenta, ahora tienes más tiempo para enviar comentarios con capturas de pantalla.',
        it: 'Se la connessione è lenta, ora hai più tempo per inviare un commento con schermate allegate.',
      },
    ],
  },
  {
    date: '2026-12-11',
    items: [
      {
        en: 'A saved project keeps its .lithobox name on phones and Safari, instead of getting .zip added. A project that was already saved as .lithobox.zip still opens.',
        de: 'Ein gespeichertes Projekt behält auf Handys und in Safari seine Endung .lithobox, statt ein .zip angehängt zu bekommen. Ein Projekt, das schon als .lithobox.zip gespeichert wurde, lässt sich trotzdem öffnen.',
        fr: 'Un projet enregistré garde son nom en .lithobox sur téléphone et dans Safari, au lieu de recevoir un .zip en plus. Un projet déjà enregistré en .lithobox.zip s\'ouvre toujours.',
        es: 'Un proyecto guardado conserva su nombre .lithobox en móviles y en Safari, en lugar de recibir un .zip añadido. Un proyecto ya guardado como .lithobox.zip se sigue abriendo.',
        it: 'Un progetto salvato mantiene il suo nome .lithobox su telefoni e in Safari, invece di ricevere un .zip in più. Un progetto già salvato come .lithobox.zip si apre comunque.',
      },
    ],
  },
  {
    date: '2026-12-08',
    headline: {
      en: 'Ornaments hold firmly in their foot, the puck light can tilt too, and photos move freely.',
      de: 'Anhänger sitzen fest in ihrem Fuß, auch die Puck-Lampe lässt sich neigen, und Fotos lassen sich frei verschieben.',
      fr: 'Les décorations tiennent fermement dans leur socle, la lampe palet peut aussi pencher, et les photos se déplacent librement.',
      es: 'Los adornos quedan firmes en su pie, la luz puck también se puede inclinar y las fotos se mueven libremente.',
      it: 'Le decorazioni stanno salde nel loro piede, anche la luce puck si può inclinare e le foto si spostano liberamente.',
    },
    items: [
      {
        en: 'The foot\'s grooves have a solid wall in front, so an ornament no longer rocks back and forth. Every ornament stands on its legs in the foot, and no base has a hole through it for the light any more.',
        de: 'Die Nuten des Fußes haben vorne eine feste Wand, so kippelt ein Anhänger nicht mehr vor und zurück. Jeder Anhänger steht mit seinen Beinen im Fuß, und kein Sockel hat mehr ein durchgehendes Loch für das Licht.',
        fr: 'Les rainures du socle ont une paroi pleine à l\'avant : une décoration ne bascule plus d\'avant en arrière. Chaque décoration tient sur ses pieds dans le socle, et aucun socle n\'a plus de trou traversant pour la lumière.',
        es: 'Las ranuras del pie tienen una pared sólida delante, así que un adorno ya no se balancea adelante y atrás. Cada adorno se sostiene con sus patas en el pie, y ninguna base tiene ya un agujero pasante para la luz.',
        it: 'Le scanalature del piede hanno una parete piena davanti, così una decorazione non dondola più avanti e indietro. Ogni decorazione sta con le sue gambe nel piede, e nessuna base ha più un foro passante per la luce.',
      },
      {
        en: 'A puck light can lean towards the ornament in a cup, like the tea light. You can set the tea light\'s diameter on every shape, and on the ornament\'s foot how deep the light sits in its cup.',
        de: 'Eine Puck-Lampe kann sich wie das Teelicht in einer Schale zum Anhänger neigen. Den Durchmesser des Teelichts kannst du bei jeder Form einstellen, und am Fuß des Anhängers, wie tief das Licht in seiner Schale sitzt.',
        fr: 'Une lampe palet peut pencher vers la décoration dans une coupelle, comme la bougie. Vous pouvez régler le diamètre de la bougie sur chaque forme, et sur le socle de la décoration la profondeur de la lumière dans sa coupelle.',
        es: 'Una luz puck puede inclinarse hacia el adorno en una cubeta, como la vela. Puedes ajustar el diámetro de la vela en todas las formas, y en el pie del adorno la profundidad a la que se asienta la luz en su cubeta.',
        it: 'Una luce puck può inclinarsi verso la decorazione in una coppa, come il lumino. Puoi impostare il diametro del lumino su ogni forma, e sul piede della decorazione quanto in profondità la luce sta nella sua coppa.',
      },
      {
        en: 'Photos can be zoomed out below their full size, then moved anywhere in the picture, up and down as well as sideways.',
        de: 'Fotos lassen sich unter ihre volle Größe verkleinern und dann überall im Bild verschieben, nach oben und unten wie zur Seite.',
        fr: 'Les photos peuvent être réduites sous leur pleine taille, puis déplacées n\'importe où dans l\'image, vers le haut et le bas comme sur les côtés.',
        es: 'Las fotos se pueden reducir por debajo de su tamaño completo y luego mover a cualquier parte de la imagen, arriba y abajo además de a los lados.',
        it: 'Le foto si possono rimpicciolire sotto la loro piena grandezza e poi spostare ovunque nell\'immagine, in alto e in basso oltre che di lato.',
      },
    ],
  },
  {
    date: '2026-12-07',
    headline: {
      en: 'Christmas: baubles, ornaments, a little house and a 3D tree, with our own designs.',
      de: 'Weihnachten: Christbaumkugeln, Anhänger, ein kleines Haus und ein 3D-Baum, mit eigenen Motiven.',
      fr: 'Noël : boules, décorations, une petite maison et un sapin 3D, avec nos propres motifs.',
      es: 'Navidad: bolas, adornos, una casita y un árbol 3D, con nuestros propios diseños.',
      it: 'Natale: palline, decorazioni, una casetta e un albero 3D, con i nostri motivi.',
    },
    items: [
      {
        en: 'A Christmas row above the shapes: a bauble, ornaments, a little house and a 3D tree, each ready with one of our designs. Pick one and download, or add your own photo.',
        de: 'Eine Weihnachtsreihe über den Formen: eine Kugel, Anhänger, ein kleines Haus und ein 3D-Baum, jeweils fertig mit einem unserer Motive. Auswählen und herunterladen, oder ein eigenes Foto nehmen.',
        fr: 'Une rangée Noël au-dessus des formes : une boule, des décorations, une petite maison et un sapin 3D, chacun prêt avec un de nos motifs. Choisissez et téléchargez, ou ajoutez votre propre photo.',
        es: 'Una fila de Navidad sobre las formas: una bola, adornos, una casita y un árbol 3D, cada uno listo con uno de nuestros diseños. Elige y descarga, o añade tu propia foto.',
        it: 'Una fila di Natale sopra le forme: una pallina, decorazioni, una casetta e un albero 3D, ognuno pronto con uno dei nostri motivi. Scegli e scarica, o aggiungi una tua foto.',
      },
      {
        en: 'The ball lamp becomes a Christmas bauble: a screw cap clamps it onto a fairy light, or a cap with a loop holds a small battery light string inside. It can be oval, carry up to four photos that fade into each other, and every loop can be an open hook.',
        de: 'Die Kugellampe wird zur Christbaumkugel: Eine Schraubkappe klemmt sie an eine Lichterkette, oder eine Kappe mit Öse hält eine kleine Batterie-Lichterkette im Inneren. Sie kann oval sein, bis zu vier ineinander übergehende Fotos tragen, und jede Öse kann ein offener Haken sein.',
        fr: 'La lampe boule devient une boule de Noël : un bouchon à vis la serre sur une guirlande lumineuse, ou un bouchon à boucle tient une petite guirlande à piles à l\'intérieur. Elle peut être ovale, porter jusqu\'à quatre photos fondues l\'une dans l\'autre, et chaque boucle peut être un crochet ouvert.',
        es: 'La lámpara de bola se convierte en una bola de Navidad: un tapón de rosca la sujeta a una guirnalda de luces, o un tapón con anilla sostiene dentro una pequeña guirnalda de pilas. Puede ser ovalada, llevar hasta cuatro fotos fundidas entre sí, y cada anilla puede ser un gancho abierto.',
        it: 'La lampada a sfera diventa una pallina di Natale: un tappo a vite la fissa a una catena di luci, oppure un tappo con anello tiene dentro una piccola catena di luci a batteria. Può essere ovale, portare fino a quattro foto sfumate l\'una nell\'altra, e ogni anello può essere un gancio aperto.',
      },
      {
        en: 'New ornament shapes: a Christmas tree, a bell, three snowflakes and a gingerbread man, with your photo as his face if you like.',
        de: 'Neue Anhängerformen: ein Weihnachtsbaum, eine Glocke, drei Schneeflocken und ein Lebkuchenmann, auf Wunsch mit deinem Foto als Gesicht.',
        fr: 'Nouvelles formes de décorations : un sapin, une cloche, trois flocons et un bonhomme en pain d\'épices, avec votre photo comme visage si vous voulez.',
        es: 'Nuevas formas de adornos: un árbol de Navidad, una campana, tres copos de nieve y un hombre de jengibre, con tu foto como cara si quieres.',
        it: 'Nuove forme di decorazioni: un albero di Natale, una campana, tre fiocchi di neve e un omino di pan di zenzero, con la tua foto come viso se vuoi.',
      },
      {
        en: 'Ornaments now stand on one universal foot with an LED tea light, and print standing for a sharper picture.',
        de: 'Anhänger stehen jetzt auf einem Universalfuß mit LED-Teelicht und werden stehend gedruckt, für ein schärferes Bild.',
        fr: 'Les décorations tiennent maintenant sur un pied universel avec une bougie LED, et s\'impriment debout pour une image plus nette.',
        es: 'Los adornos ahora se sostienen en un pie universal con una vela LED, y se imprimen de pie para una imagen más nítida.',
        it: 'Le decorazioni ora stanno su un piede universale con un lumino LED, e si stampano in piedi per un\'immagine più nitida.',
      },
      {
        en: 'The heart is now one of the ornaments. Every ornament stands with its legs in the three grooves of the foot, with an LED tea light or a puck light in a pocket behind it, or just hangs. The foot\'s size and the distance to the light can be set, the grooves hold the legs firmly, and hanging ornaments print standing too.',
        de: 'Das Herz ist jetzt einer der Anhänger. Jeder Anhänger steht mit seinen Beinen in den drei Nuten des Fußes, mit einem LED-Teelicht oder einer Puck-Lampe in einer Mulde dahinter, oder hängt einfach. Größe des Fußes und Abstand zum Licht sind einstellbar, die Nuten halten die Beine fest, und hängende Anhänger werden ebenfalls stehend gedruckt.',
        fr: 'Le cœur est maintenant une des décorations. Chaque décoration tient par ses pieds dans les trois rainures du socle, avec une bougie LED ou une lampe palet dans un creux derrière, ou se suspend simplement. La taille du socle et la distance à la lumière se règlent, les rainures tiennent fermement les pieds, et les décorations à suspendre s\'impriment aussi debout.',
        es: 'El corazón es ahora uno de los adornos. Cada adorno se sostiene con sus patas en las tres ranuras del pie, con una vela LED o una luz puck en un hueco detrás, o simplemente cuelga. El tamaño del pie y la distancia a la luz se pueden ajustar, las ranuras sujetan firmemente las patas, y los adornos para colgar también se imprimen de pie.',
        it: 'Il cuore è ora una delle decorazioni. Ogni decorazione sta con le sue gambe nelle tre scanalature del piede, con un lumino LED o una luce puck in un incavo dietro, oppure si appende e basta. La misura del piede e la distanza dalla luce si possono regolare, le scanalature tengono salde le gambe, e anche le decorazioni da appendere si stampano in piedi.',
      },
    ],
  },
  {
    date: '2026-12-05',
    headline: {
      en: 'A new, simpler design, photos by touch on phones and four new guides.',
      de: 'Ein neues, einfacheres Design, Fotos per Touch auf dem Handy und vier neue Anleitungen.',
      fr: 'Un nouveau design plus simple, les photos au toucher sur téléphone et quatre nouveaux guides.',
      es: 'Un diseño nuevo y más sencillo, fotos con el dedo en el móvil y cuatro guías nuevas.',
      it: 'Un design nuovo e più semplice, foto al tocco sul telefono e quattro nuove guide.',
    },
    items: [
      {
        en: 'A new, simpler design: three steps (Shape, Photos, Print), a picture of every shape and quick size choices. If you prefer the old layout, "Classic design" in the menu switches back for now.',
        de: 'Ein neues, einfacheres Design: drei Schritte (Form, Fotos, Drucken), ein Bild jeder Form und schnelle Größenwahl. Wenn dir das alte Layout lieber ist, wechselt „Klassisches Design“ im Menü vorerst zurück.',
        fr: "Un nouveau design, plus simple : trois étapes (Forme, Photos, Imprimer), une image de chaque forme et un choix rapide de la taille. Si vous préférez l'ancienne mise en page, « Design classique » dans le menu y revient pour le moment.",
        es: 'Un diseño nuevo y más sencillo: tres pasos (Forma, Fotos, Imprimir), una imagen de cada forma y tamaños para elegir con un toque. Si prefieres el diseño anterior, «Diseño clásico» en el menú vuelve a él por ahora.',
        it: 'Un design nuovo e più semplice: tre passaggi (Forma, Foto, Stampa), un\'immagine di ogni forma e la scelta rapida della misura. Se preferisci il layout precedente, «Design classico» nel menu lo riporta per ora.',
      },
      {
        en: 'On phones and tablets the photo step works by touch: move a photo to another side, delete it and undo. Buttons are larger and the page loads much faster.',
        de: 'Auf Handy und Tablet funktioniert der Foto-Schritt per Touch: Fotos auf eine andere Seite verschieben, löschen und rückgängig machen. Die Knöpfe sind größer, und die Seite lädt viel schneller.',
        fr: "Sur téléphone et tablette, l'étape des photos se fait au toucher : déplacer une photo sur un autre côté, la supprimer et annuler. Les boutons sont plus grands et la page se charge bien plus vite.",
        es: 'En móviles y tabletas el paso de las fotos funciona con el dedo: mueve una foto a otro lado, bórrala y deshazlo. Los botones son más grandes y la página carga mucho más rápido.',
        it: 'Su telefono e tablet il passaggio delle foto funziona al tocco: sposta una foto su un altro lato, eliminala e annulla. I pulsanti sono più grandi e la pagina si carica molto più in fretta.',
      },
      {
        en: 'Step 3 has your printer and slicer profile settings, one download button for your slicer with the other formats in its menu, and a check that every part fits your print bed.',
        de: 'Schritt 3 enthält die Einstellungen für Drucker und Slicer-Profil, einen Download-Knopf für deinen Slicer mit den anderen Formaten in seinem Menü und eine Prüfung, ob jedes Teil auf dein Druckbett passt.',
        fr: "L'étape 3 regroupe les réglages de l'imprimante et du profil de slicer, un bouton de téléchargement pour votre slicer avec les autres formats dans son menu, et une vérification que chaque pièce tient sur votre plateau.",
        es: 'El paso 3 reúne los ajustes de la impresora y del perfil del laminador, un botón de descarga para tu laminador con los demás formatos en su menú y una comprobación de que cada pieza cabe en tu cama.',
        it: 'Il passaggio 3 raccoglie le impostazioni della stampante e del profilo slicer, un pulsante di download per il tuo slicer con gli altri formati nel suo menu e un controllo che ogni parte entri nel tuo piatto di stampa.',
      },
      {
        en: 'Four new guides in five languages: printing a lithophane, choosing the filament, fixing a blurry lithophane and choosing the light.',
        de: 'Vier neue Anleitungen in fünf Sprachen: eine Lithophanie drucken, das Filament wählen, eine unscharfe Lithophanie verbessern und das Licht wählen.',
        fr: 'Quatre nouveaux guides en cinq langues : imprimer une lithophanie, choisir le filament, corriger une lithophanie floue et choisir la lumière.',
        es: 'Cuatro guías nuevas en cinco idiomas: imprimir una litofanía, elegir el filamento, arreglar una litofanía borrosa y elegir la luz.',
        it: 'Quattro nuove guide in cinque lingue: stampare una litofania, scegliere il filamento, correggere una litofania sfocata e scegliere la luce.',
      },
      {
        en: 'The 3D preview only redraws when something changes, so an open page no longer keeps your computer or phone busy.',
        de: 'Die 3D-Vorschau zeichnet nur noch neu, wenn sich etwas ändert, und hält deinen Computer oder dein Handy nicht mehr beschäftigt.',
        fr: "L'aperçu 3D ne se redessine plus que lorsque quelque chose change : une page ouverte n'occupe plus votre ordinateur ou votre téléphone.",
        es: 'La vista previa 3D solo se vuelve a dibujar cuando algo cambia, así que una página abierta ya no mantiene ocupado tu ordenador o tu móvil.',
        it: "L'anteprima 3D si ridisegna solo quando cambia qualcosa, così una pagina aperta non tiene più occupato il computer o il telefono.",
      },
    ],
  },
  {
    date: '2026-11-18',
    items: [
      {
        en: 'After a download you can rate Lithobox Creator with a few stars, and feedback can now include screenshots.',
        de: 'Nach einem Download kannst du Lithobox Creator mit ein paar Sternen bewerten, und Feedback kann jetzt Screenshots enthalten.',
        fr: 'Après un téléchargement, vous pouvez noter Lithobox Creator avec quelques étoiles, et vos avis peuvent maintenant contenir des captures d\'écran.',
        es: 'Después de una descarga puedes valorar Lithobox Creator con unas estrellas, y los comentarios ahora pueden incluir capturas de pantalla.',
        it: 'Dopo un download puoi valutare Lithobox Creator con qualche stella, e il feedback ora può includere degli screenshot.',
      },
    ],
  },
  {
    date: '2026-11-08',
    items: [
      {
        en: 'The view has separate "Show lithophanes" and "Show lamp" toggles. Hiding the lithophanes now also hides the ones with a photo, not only the plain stand-ins.',
        de: 'Die Ansicht hat getrennte Schalter „Lithophanien anzeigen“ und „Lampe anzeigen“. Beim Ausblenden der Lithophanien verschwinden jetzt auch die mit Foto, nicht nur die einfachen Platzhalter.',
        es: 'La vista tiene interruptores separados para "Mostrar litofanías" y "Mostrar lámpara". Al ocultar las litofanías ahora también se ocultan las que tienen foto, no solo las piezas de muestra lisas.',
        fr: "La vue a des cases séparées « Afficher les lithophanes » et « Afficher la lampe ». Masquer les lithophanes masque maintenant aussi celles avec une photo, pas seulement les plaques de remplacement unies.",
        it: 'La vista ha interruttori separati "Mostra litofanie" e "Mostra lampada". Nascondere le litofanie ora nasconde anche quelle con una foto, non solo i segnaposto semplici.',
      },
      {
        en: 'Lamp cable has a new "No cable" choice for battery lamps: the base gets no cable hole and no channel underneath.',
        de: 'Beim Lampenkabel gibt es die neue Wahl „Kein Kabel“ für Batterielampen: Der Sockel bekommt kein Kabelloch und keinen Kanal darunter.',
        es: 'El cable de la lámpara tiene una nueva opción "Sin cable" para lámparas de pilas: la base no lleva agujero para el cable ni canal debajo.',
        fr: "Le câble de la lampe propose un nouveau choix « Pas de câble » pour les lampes à piles : le socle n'a ni trou pour le câble ni rainure dessous.",
        it: 'Il cavo della lampada ha una nuova scelta "Nessun cavo" per le lampade a batterie: la base non ha il foro per il cavo né il canale sotto.',
      },
      {
        en: 'The steel disc recess also fits the sticky pad of lamps that stick on: its settings now say "disc or pad".',
        de: 'Die Vertiefung für die Stahlscheibe passt auch für das Klebepad von Lampen zum Aufkleben: Ihre Einstellungen heißen jetzt „Scheibe oder Pad“.',
        es: 'El hueco del disco de acero sirve también para la almohadilla adhesiva de las lámparas que se pegan: sus ajustes ahora dicen "disco o almohadilla".',
        fr: "Le logement du disque en acier convient aussi à la pastille adhésive des lampes à coller : ses réglages disent maintenant « disque ou pastille ».",
        it: 'L\'incavo del disco in acciaio va bene anche per il pad adesivo delle lampade da attaccare: le sue impostazioni ora dicono "disco o pad".',
      },
    ],
  },
  {
    date: '2026-11-07',
    items: [
      {
        en: 'You can now send a bug report or an idea right from the page with the new Feedback button, no account needed. Your photos and your design are never sent.',
        de: 'Du kannst jetzt direkt auf der Seite einen Fehler melden oder eine Idee schicken: mit dem neuen Feedback-Knopf, ganz ohne Konto. Deine Fotos und dein Design werden nie gesendet.',
        es: 'Ahora puedes enviar un error o una idea desde la propia página con el nuevo botón Comentarios, sin necesidad de cuenta. Tus fotos y tu diseño nunca se envían.',
        fr: "Vous pouvez maintenant signaler un problème ou proposer une idée directement depuis la page avec le nouveau bouton Retour, sans compte. Vos photos et votre design ne sont jamais envoyés.",
        it: "Ora puoi inviare una segnalazione o un'idea direttamente dalla pagina con il nuovo pulsante Feedback, senza account. Le tue foto e il tuo progetto non vengono mai inviati.",
      },
    ],
  },
  {
    date: '2026-11-05',
    items: [
      {
        en: "Lids now hold their top lithophane (box, polygon and cylinder lamps): it snaps in from below behind a rim on the visible face, and two tabs at its front and back edges keep it from falling out.",
        de: 'Deckel halten jetzt ihre obere Lithophanie (Box-, Vieleck- und Zylinderlampe): Sie wird von unten hinter einen Rand auf der Sichtseite eingerastet, und zwei Nasen an ihrer vorderen und hinteren Kante verhindern, dass sie herausfällt.',
        es: 'Las tapas ahora sujetan su litofanía superior (lámparas de caja, polígono y cilindro): encaja desde abajo tras un reborde en la cara visible, y dos topes en sus bordes delantero y trasero evitan que se caiga.',
        fr: "Les couvercles tiennent maintenant leur lithophanie du dessus (lampes boîte, polygone et cylindre) : elle se clipse par-dessous derrière un rebord sur la face visible, et deux ergots sur ses bords avant et arrière l'empêchent de tomber.",
        it: 'I coperchi ora trattengono la loro litofania superiore (lampade a scatola, poligono e cilindro): si aggancia dal basso dietro un bordo sulla faccia visibile, e due dentini sui lati anteriore e posteriore le impediscono di cadere.',
      },
      {
        en: 'Settings now make room for the parts inside them: a post never gets too thin for its magnet, a lid or base never too thin for its groove, and the lamp grows around a large lamp or power bank, instead of a part quietly disappearing. Battery base magnets stay small enough for its pillars.',
        de: 'Einstellungen machen jetzt Platz für die Teile darin: Ein Pfosten wird nie zu dünn für seinen Magneten, Deckel oder Boden nie zu dünn für ihre Nut, und die Lampe wächst um eine große Lampe oder Powerbank mit, statt dass ein Teil still verschwindet. Die Magnete der Akkubasis bleiben klein genug für ihre Säulen.',
        es: 'Los ajustes ahora dejan sitio para las piezas que llevan dentro: un poste nunca queda demasiado fino para su imán, una tapa o base nunca demasiado fina para su ranura, y la lámpara crece alrededor de una bombilla o batería grande, en lugar de que una pieza desaparezca sin avisar. Los imanes de la base de batería se mantienen lo bastante pequeños para sus pilares.',
        fr: "Les réglages laissent maintenant la place aux pièces qu'ils contiennent : un pilier n'est jamais trop fin pour son aimant, un couvercle ou un socle jamais trop fin pour sa rainure, et la lampe grandit autour d'une grande ampoule ou batterie, au lieu qu'une pièce disparaisse sans prévenir. Les aimants du socle à batterie restent assez petits pour ses piliers.",
        it: 'Le impostazioni ora lasciano spazio alle parti che contengono: un pilastrino non diventa mai troppo sottile per il suo magnete, un coperchio o una base mai troppo sottili per la loro scanalatura, e la lampada cresce attorno a una lampadina o power bank grande, invece di far sparire un pezzo senza avviso. I magneti della base a batteria restano abbastanza piccoli per i suoi pilastri.',
      },
    ],
  },
  {
    date: '2026-11-01',
    items: [
      {
        en: 'Cylinder lamp and lampshade: up to four photos side by side all the way round, set with "Pictures around". It still prints as one piece.',
        de: 'Zylinderlampe und Lampenschirm: bis zu vier Fotos nebeneinander rundherum, einstellbar mit „Bilder rundum“. Gedruckt wird weiterhin ein Teil.',
        es: 'Lámpara cilíndrica y pantalla de lámpara: hasta cuatro fotos una junto a otra alrededor, con «Imágenes alrededor». Se sigue imprimiendo en una sola pieza.',
        fr: "Lampe cylindrique et abat-jour : jusqu'à quatre photos côte à côte tout autour, avec « Images autour ». L'impression reste en une seule pièce.",
        it: 'Lampada cilindrica e paralume: fino a quattro foto affiancate tutto intorno, con «Immagini intorno». Si stampa sempre in un unico pezzo.',
      },
    ],
  },
  {
    date: '2026-10-28',
    items: [
      {
        en: 'The page now counts anonymous usage (visits, chosen shapes, presets and download formats) on its own server, without cookies. Photos and settings are never sent.',
        de: 'Die Seite zählt jetzt anonym die Nutzung (Besuche, gewählte Formen, Vorlagen und Download-Formate) auf eigenem Server, ohne Cookies. Fotos und Einstellungen werden nie gesendet.',
        es: 'La página ahora cuenta el uso de forma anónima (visitas, formas elegidas, ajustes y formatos de descarga) en su propio servidor, sin cookies. Las fotos y los ajustes nunca se envían.',
        fr: "La page compte désormais l'utilisation de façon anonyme (visites, formes choisies, préréglages et formats de téléchargement) sur son propre serveur, sans cookies. Les photos et les réglages ne sont jamais envoyés.",
        it: "La pagina ora conta l'utilizzo in forma anonima (visite, forme scelte, preset e formati di download) sul proprio server, senza cookie. Foto e impostazioni non vengono mai inviate.",
      },
    ],
  },
  {
    date: '2026-10-27',
    items: [
      {
        en: 'Ball lamp: the E27 socket can stand inside the ball on a low plate (on an M10x1 threaded tube) instead of hanging in a tall base; the 20 cm globe preset now uses it.',
        de: 'Kugellampe: Die E27-Fassung kann auf einer flachen Platte in der Kugel stehen (auf einem Gewinderöhrchen M10x1), statt in einem hohen Sockel zu hängen; die Vorlage mit der 20-cm-Kugel nutzt das jetzt.',
        es: 'Lámpara de bola: el casquillo E27 puede ir de pie dentro de la bola sobre una placa baja (en un tubo roscado M10x1) en vez de colgar en una base alta; el ajuste del globo de 20 cm ya lo usa.',
        fr: "Lampe boule : la douille E27 peut se tenir dans la boule sur une plaque basse (sur un tube fileté M10x1) au lieu de pendre dans un socle haut ; le préréglage du globe de 20 cm l'utilise désormais.",
        it: 'Lampada a sfera: il portalampada E27 può stare dentro la sfera su una piastra bassa (su un tubo filettato M10x1) invece di pendere in una base alta; il preset del globo da 20 cm ora lo usa.',
      },
      {
        en: "Ball lamp: the back foot no longer sits in the cable's notch, where it printed loose from the base.",
        de: 'Kugellampe: Der hintere Fuß sitzt nicht mehr in der Kabelaussparung, wo er lose vom Sockel gedruckt wurde.',
        es: 'Lámpara de bola: la pata trasera ya no queda en la muesca del cable, donde se imprimía suelta de la base.',
        fr: "Lampe boule : le pied arrière n'est plus dans l'encoche du câble, où il s'imprimait détaché du socle.",
        it: "Lampada a sfera: il piedino posteriore non sta più nell'incavo del cavo, dove veniva stampato staccato dalla base.",
      },
      {
        en: 'Large lithophanes (such as a 25 cm ball) no longer vanish from the 3D view and the print view once their detail has loaded, and the page stalls less while a big one loads.',
        de: 'Große Lithophanien (etwa eine 25-cm-Kugel) verschwinden nicht mehr aus der 3D-Ansicht und der Druckansicht, sobald ihre Details geladen sind, und die Seite hakt beim Laden großer Lithophanien weniger.',
        es: 'Las litofanías grandes (como una bola de 25 cm) ya no desaparecen de la vista 3D ni de la vista de impresión cuando se carga su detalle, y la página se traba menos mientras carga una grande.',
        fr: "Les grandes lithophanies (comme une boule de 25 cm) ne disparaissent plus de la vue 3D ni de la vue d'impression une fois leurs détails chargés, et la page se fige moins pendant le chargement d'une grande.",
        it: "Le litofanie grandi (come una sfera da 25 cm) non scompaiono più dalla vista 3D e dalla vista di stampa quando il dettaglio è caricato, e la pagina si blocca meno mentre ne carica una grande.",
      },
      {
        en: 'Ball lamp: the globe presets with a puck light no longer keep the socket and feet of the preset picked before, and the preview shows a flat puck light and round bulbs (ball lamp and table shade).',
        de: 'Kugellampe: Die Globus-Vorlagen mit Puck-Lampe behalten nicht mehr Fassung und Füße der zuvor gewählten Vorlage, und die Vorschau zeigt eine flache Puck-Lampe und runde Glühbirnen (Kugellampe und Lampenschirm).',
        es: 'Lámpara de bola: los ajustes de globo con lámpara de disco ya no conservan el casquillo y las patas del ajuste elegido antes, y la vista previa muestra una lámpara de disco plana y bombillas redondas (lámpara de bola y pantalla).',
        fr: "Lampe boule : les préréglages de globe avec lampe palet ne gardent plus la douille et les pieds du préréglage choisi avant, et l'aperçu montre une lampe palet plate et des ampoules rondes (lampe boule et abat-jour).",
        it: "Lampada a sfera: i preset del globo con lampada a disco non mantengono più il portalampada e i piedini del preset scelto prima, e l'anteprima mostra una lampada a disco piatta e lampadine rotonde (lampada a sfera e paralume).",
      },
    ],
  },
  {
    date: '2026-10-26',
    items: [
      {
        en: 'Support fins on standing lithophanes now break off cleanly. This works only in the 3MF for Bambu Studio / Orca: in STL and Plain 3MF they stay fused to the picture.',
        de: 'Die Stützen stehender Lithophanien brechen jetzt sauber ab. Das klappt nur beim 3MF für Bambu Studio / Orca: In STL und einfachem 3MF bleiben sie mit dem Bild verschmolzen.',
        es: 'Los soportes de las litofanías de pie ahora se desprenden limpiamente. Solo funciona con el 3MF para Bambu Studio / Orca: en STL y 3MF sencillo siguen fundidos con la imagen.',
        fr: "Les supports des lithophanies debout se détachent désormais proprement. Cela ne marche qu'avec le 3MF pour Bambu Studio / Orca : en STL et en 3MF simple, ils restent soudés à l'image.",
        it: "I supporti delle litofanie in piedi ora si staccano in modo pulito. Funziona solo con il 3MF per Bambu Studio / Orca: in STL e 3MF semplice restano fusi con l'immagine.",
      },
      {
        en: 'Ball lamp: three small feet under the base, and a preset with an E27 socket on feet (Ø 20 cm).',
        de: 'Kugellampe: drei kleine Füße unter dem Sockel und eine Vorlage mit E27-Fassung auf Füßen (Ø 20 cm).',
        es: 'Lámpara de bola: tres patas pequeñas bajo la base y un ajuste con casquillo E27 sobre patas (Ø 20 cm).',
        fr: 'Lampe boule : trois petits pieds sous le socle et un préréglage avec douille E27 sur pieds (Ø 20 cm).',
        it: 'Lampada a sfera: tre piccoli piedini sotto la base e un preset con portalampada E27 su piedini (Ø 20 cm).',
      },
      {
        en: "The steel disc recess fits the measured disc, and the ball lamp's cable hole is round.",
        de: 'Die Vertiefung für die Stahlscheibe passt zur nachgemessenen Scheibe, und das Kabelloch der Kugellampe ist rund.',
        es: 'El hueco del disco de acero se ajusta al disco medido y el orificio del cable de la lámpara de bola es redondo.',
        fr: "Le logement du disque en acier correspond au disque mesuré, et le trou de câble de la lampe boule est rond.",
        it: "L'incavo del disco d'acciaio corrisponde al disco misurato e il foro del cavo della lampada a sfera è rotondo.",
      },
    ],
  },
  {
    date: '2026-10-25',
    items: [
      {
        en: 'A lamp foot mount for the lampshade, a puck base for the heart and a stand for the arc.',
        de: 'Eine Lampenfuß-Halterung für den Lampenschirm, ein runder Sockel für das Herz und ein Ständer für den Bogen.',
        es: 'Un soporte de pie de lámpara para la pantalla, una base redonda para el corazón y un soporte para el arco.',
        fr: "Une fixation sur pied de lampe pour l'abat-jour, un socle rond pour le cœur et un support pour l'arc.",
        it: "Un attacco per piede di lampada per il paralume, una base rotonda per il cuore e un supporto per l'arco.",
      },
      {
        en: 'New "Clearances" settings on every shape, to loosen or tighten parts that fit into each other.',
        de: 'Neue Einstellungen „Spiel und Passungen“ bei jeder Form, um ineinandergesteckte Teile lockerer oder fester zu machen.',
        es: 'Nuevos ajustes de "Holguras" en todas las formas, para aflojar o apretar las piezas que encajan entre sí.',
        fr: 'Nouveaux réglages « Jeux » sur chaque forme, pour desserrer ou resserrer les pièces qui s\'emboîtent.',
        it: 'Nuove impostazioni "Giochi" su ogni forma, per allentare o stringere le parti che si incastrano.',
      },
      {
        en: 'Help texts on settings that need them (also on touch screens), picture formats that keep width and height in step, and a reset for single settings.',
        de: 'Hilfetexte bei Einstellungen, die sie brauchen (auch auf Touchscreens), Bildformate, die Breite und Höhe gemeinsam ändern, und ein Zurücksetzen einzelner Einstellungen.',
        es: 'Textos de ayuda en los ajustes que los necesitan (también en pantallas táctiles), formatos de imagen que mantienen ancho y alto a la par, y restablecer ajustes sueltos.',
        fr: "Des textes d'aide sur les réglages qui en ont besoin (aussi sur écran tactile), des formats d'image qui lient largeur et hauteur, et la réinitialisation d'un seul réglage.",
        it: "Testi di aiuto sulle impostazioni che ne hanno bisogno (anche su touch screen), formati immagine che legano larghezza e altezza e il ripristino di singole impostazioni.",
      },
      {
        en: 'On phones the page fits the screen, with a handle to drag between preview and settings. The view toggles are kept across reloads.',
        de: 'Auf dem Handy passt die Seite auf den Bildschirm, mit einem Griff zum Verschieben zwischen Vorschau und Einstellungen. Die Ansichtsschalter bleiben beim Neuladen erhalten.',
        es: 'En el móvil la página cabe en la pantalla, con un tirador entre la vista previa y los ajustes. Los interruptores de vista se mantienen al recargar.',
        fr: "Sur téléphone, la page tient à l'écran, avec une poignée entre l'aperçu et les réglages. Les options d'affichage sont conservées au rechargement.",
        it: "Sul telefono la pagina sta nello schermo, con una maniglia tra anteprima e impostazioni. Le opzioni di visualizzazione restano dopo il ricaricamento.",
      },
    ],
  },
];
