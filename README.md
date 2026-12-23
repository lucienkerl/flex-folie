# Flex-Folie

Ergänzt den Loxone Flex Configurator um einen Export von Icons und Beschriftungen als PDF (A4, 1:1), SVG oder PNG (600 dpi). Alles läuft lokal im Browser. Inoffiziell, nicht von Loxone. [Datenschutzerklärung](datenschutz.md)

## Installieren (Chrome)

1. `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
2. **Entpackte Erweiterung laden** wählen und diesen Ordner auswählen. Er muss danach an seinem Platz bleiben.
3. Den Configurator neu laden.

Alternative: den Inhalt von `flex-folie.user.js` als neues Skript in Tampermonkey einfügen.

## Benutzen

1. Layout im Configurator öffnen. Unten rechts erscheint **Folie exportieren**.
2. Optionen einstellen und **PDF** klicken. Speichern oder Bestellen ist dafür nicht nötig.
3. Mehrere Taster: jedes Layout öffnen, **Hinzufügen**, am Ende **Bogen als PDF**.

| Option | Bedeutung |
|---|---|
| Spiegeln | Für Druck auf die Rückseite nicht klebender Folie; die Farbe liegt dann geschützt zwischen Folie und Taster. Bei Klebefolie auslassen, dort wird die Vorderseite bedruckt |
| Auf/Ab-Pfeile | Nur nötig, wenn sie auf dem Taster fehlen |
| Folie pro Seite kleiner | Rückt die Schnittmarken nach innen, die Icons bleiben an ihrem Platz |
| Schnittlinie im SVG | Rote Außenkontur als eigene Ebene für Laser oder Plotter |
| Eckenradius | Rundet die Ecken der Schnittlinie |
| Druckerkorrektur | 100 / gemessene Linienlänge in mm x 100, z. B. 99,5 mm gemessen: 100,5 |

LOXONE-Logo, Display und Status-LEDs werden nicht gedruckt.

## Drucken

1. Skalierung **100 % / Tatsächliche Größe**, nicht "An Seite anpassen".
2. Erst auf Papier drucken, die Kontrolllinie nachmessen (100 mm) und das Blatt auf den Taster halten.
3. Dann auf Folie drucken, die zum Drucker passt (Laser oder Tinte), und an den Schnittmarken schneiden.

## Drucken und mit xTool schneiden

1. Layout mit **Hinzufügen** in den Sammelbogen legen, auch wenn es nur eines ist.
2. **Bogen als PDF** auf die Folie drucken.
3. **Bogen als SVG** in die xTool-Software importieren. Prüfen, dass eine Schnittkontur 90 x 90 mm misst (abzüglich "Folie pro Seite kleiner").
4. Rote Kontur: **Schneiden**. Schwarze Icons: nicht bearbeiten (Ausgabe aus). Sie dienen nur zum Ausrichten auf dem gedruckten Bogen. Zum Ausrichten Kontur und Icons immer gemeinsam verschieben.
5. Erst auf bedrucktem Papier testen, dann auf Folie.

**Material:** Niemals PVC/Vinyl lasern, dabei entsteht giftiges, ätzendes Chlorwasserstoffgas. Nur Folie verwenden, die der Hersteller als lasergeeignet angibt (z. B. PET/Polyester). Blaue Diodenlaser gehen durch klare Folie meist hindurch; dafür eignet sich ein CO2-Laser oder ein Schneidmesser.

## xTool M2 mit Farbdruckmodul

1. Einzelnes **SVG** und **PNG** exportieren (nicht den Bogen).
2. Beide in xTool Studio importieren. Das PNG muss 90 x 90 mm groß sein, sonst Größe von Hand setzen.
3. Im SVG die schwarzen Icons löschen, nur die rote Kontur behalten. PNG und Kontur markieren und mittig aufeinander ausrichten, dann gruppieren.
4. Modus **Print Then Cut**: PNG dem Drucker zuweisen, rote Kontur dem Laser (Schneiden). Keine automatische Kontur erzeugen, sie würde den Icons folgen.
5. Folie flach festkleben, Kamerabild aktualisieren, Motiv auf die Folie schieben, drucken, trocknen lassen, Modul wechseln, schneiden.
6. Zuerst mit Papier testen.

**Tinte:** Sie ist laut Praxisberichten wasserlöslich. Den Druck deshalb schützen: entweder klares Laminat über die bedruckte Klebefolie, oder nicht klebende Folie gespiegelt auf der Rückseite bedrucken und mit klarem Transferkleber aufkleben. Die Folie braucht eine Beschichtung für Tintenstrahldruck.

**Schneiden:** Der blaue Laser schneidet klare Folie schlecht oder gar nicht. Dann nur drucken und mit Cutter und Lineal schneiden. Für eine Schnitthilfe die PDF auf Papier drucken und unterlegen.

## Lizenz

[MIT](LICENSE). Die Lizenz gilt für den Code dieser Erweiterung, nicht für Icons, Schriften und Marken von Loxone in den exportierten Dateien.
