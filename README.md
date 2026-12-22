# DartsCount

Darts-Zähler als Web-App fürs iPhone. Die Handykamera erkennt geworfene Darts und zählt sie automatisch, alternativ gibt man die Würfe über ein Ziffernfeld ein.

**Live:** https://jonasaltschaeffel-hue.github.io/DartsCount/ (in Safari öffnen, dann „Zum Home-Bildschirm“)

## Funktionen

- **Spieler und Bots:** beliebig viele Spieler, dazu Computer-Gegner in vier Stärken (Anfänger bis Profi)
- **Spielmodi:**
  - X01: 101 bis 1001, Straight oder Double In, Double, Master oder Straight Out
  - Cricket und Cut Throat Cricket
  - Around the Clock
  - Shanghai (7 Runden)
  - High Score (10 Aufnahmen)
  - Bob's 27
  - Halve It
  - Killer (ab 2 Spielern)
- **Kamera-Erkennung:** findet die Scheibe automatisch (ohne Kalibrieren), zoomt auf sie und erkennt jeden neuen Dart
- **Caller:** sagt jeden geworfenen Dart an („Triple 20“, „Doppel 16“, „Bullseye“), auch die der Bots; mit 🔊/🔇 oben im Spiel an- und ausschalten
- **Zählen:** Bust-Regeln, Durchschnitt pro 3 Darts, Rückgängig, Revanche mit wechselndem Anwurf
- **Speichern:** Spieler, laufendes Spiel und Verlauf bleiben im Browser gespeichert (localStorage)

## Aufs iPhone bringen

Die App ist eine statische Seite ohne Build-Schritt. Für die Kamera braucht sie HTTPS, z. B. über GitHub Pages:

1. Im Repo: Settings → Pages → Source „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
2. Die Seite unter `https://<benutzername>.github.io/DartsCount/` in Safari öffnen.
3. Teilen → „Zum Home-Bildschirm“. Danach startet sie wie eine App.

## Kamera einrichten

1. Handy fest montieren (Stativ), etwa 30–45° seitlich oder schräg von unten auf die Scheibe. Von genau vorne verdeckt der Flight die Spitze.
2. Für gleichmäßiges Licht sorgen, harte Schatten stören die Erkennung.
3. „Kamera an“ tippen. Die App sucht die Scheibe selbst; die ganze Scheibe muss im Bild sein, die 20 oben.
4. Sobald das grüne Netz auf der Scheibe liegt und die gelbe „20“ über der echten 20 steht, ist sie erkannt. Passt es nicht (oder wurde das Handy bewegt): „Scheibe neu suchen“.

Findet die App die Scheibe nicht, färbt sie im Kamerabild alles ein, was sie als Rot oder Grün erkennt, und schreibt darunter, woran es hängt:

| Hinweis | Was hilft |
| --- | --- |
| Kaum Rot/Grün im Bild | mehr Licht, näher heran; die Ringe müssen eingefärbt erscheinen |
| Rot/Grün gesehen, aber keine Ringe erkannt | ganze Scheibe ins Bild, Handy ruhig halten, nichts Rotes/Grünes direkt neben der Scheibe |
| Ringe gefunden, aber das Muster passt nicht | die 20 muss oben sein; Handy nicht quer gedreht im Bild |
5. Nach jeder Aufnahme die Darts ziehen und „Darts gezogen“ tippen (die Reihenfolge ist egal: das erste ruhige Bild danach gilt als leere Scheibe).

### Entfernung

Die App zoomt automatisch auf die Scheibe: Sie wertet nur den Ausschnitt mit der Scheibe in voller Kameraauflösung (1920 × 1080) aus, und die Vorschau zoomt mit. Wo der Browser echten Kamera-Zoom anbietet, nutzt sie den zusätzlich (Safari auf dem iPhone bietet ihn meist nicht an).

Gerechnet für die Hauptkamera (1×), Handy quer; nicht mit einem echten iPhone gemessen:

| Abstand Handy–Scheibe | Scheibe im Bild | Ergebnis |
| --- | --- | --- |
| bis ca. 1,5 m | groß | sehr genau, aber das Handy steht nah an der Wurflinie |
| 1,5–2,5 m | 10–20 % der Bildbreite | **empfohlen**: Scheibe wird gefunden, ca. 1,5–2 mm pro Pixel |
| 2,5–3 m | 7–10 % | wird meist noch gefunden, Doppel und Triple werden ungenauer |
| über 3 m | unter 7 % | Scheibe wird nicht mehr gefunden |

Falsch erkannte Darts mit „Rückgängig“ entfernen und über das Ziffernfeld eintragen.

## So funktioniert die Erkennung

Zuerst sucht die App die roten und grünen Ringe (nach Farbton, daher auch bei schwachem oder farbigem Licht). An den äußeren Rand des Doppelrings passt sie robust eine Ellipse an (RANSAC: Rahmen, Holz oder Bildrauschen werden ignoriert). Das rote Bull in der Mitte liefert die Perspektive, das Rot-Grün-Muster der Segmente (die 20 hat ein rotes Doppel) die Drehung. Daraus entsteht die Umrechnung vom Kamerabild auf die Scheibe.

Danach vergleicht die App jedes ruhige Kamerabild mit dem Bild vor dem Wurf, in Farbe (ein grauer Barrel auf dem roten Doppel ist in Graustufen fast unsichtbar):

- **Wackeln und Belichtung:** Vorher wird das alte Bild auf Bruchteile eines Pixels an das neue angeglichen und in der Helligkeit angepasst. Ein Pixel gilt nur als neu, wenn er sich von seiner ganzen alten Umgebung unterscheidet. So erzeugen Stativwackeln, Video-Stabilisierung und Belichtungsautomatik keine Phantom-Würfe. Ein schleichendes Absacken des Handys wird mitgerechnet.
- **Der Dart:** ein zusammenhängender Fleck von mindestens 2 cm² und höchstens etwa einem Dart Fläche (mehr ist eine Person, Licht oder gezogene Darts). Barrel und Flight dürfen getrennt erscheinen.
- **Die Spitze:** das Ende, an dem eine dünne Linie aus dem Fleck ragt. Die App folgt der Stahlspitze (1–2 Pixel) über den Barrel hinaus, auch über blasse Stellen, bis zum Ende; gewertet wird, wo die Spitze in der Scheibe steckt.
- **Bestätigung:** Ein Wurf zählt erst, wenn zwei ruhige Bilder nacheinander dieselbe Spitze zeigen. Ein Flackern oder ein vorbeiziehender Schatten zählt nicht.

Geprüft mit einer 3D-Simulation (echte Dartform, vier Blickwinkel, Rauschen, Wackeln: meist unter 2 mm) und einem Browser-Härtetest mit Belichtungssprüngen, Wackeln und Arm im Bild (keine Phantome, keine verpassten Würfe; Fehler nur direkt am Draht). Grenze ist die Kameraauflösung: Bei 2 m Abstand ist ein Pixel etwa 1,4 mm, daher ist näher (1,5 m) genauer.

Mit nur einer Kamera ist das ungenauer als Systeme mit mehreren Kameras: Rechne mit gelegentlichen Korrekturen.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `index.html` | Oberfläche, Kamera |
| `game.js` | Spielregeln, Bots, Scheibenerkennung, Geometrie (ohne DOM) |
| `test.mjs` | Selbsttest der Logik: `node test.mjs` |
| `dart3d.mjs` | 3D-Simulation eines Darts in der Scheibe für den Test; `node dart3d.mjs run` misst die Spitzen-Genauigkeit aus 4 Blickwinkeln |

## Lokal starten

ES-Module laden nicht über `file://`, daher einen kleinen Server nutzen, z. B.:

```
npx serve .
```
