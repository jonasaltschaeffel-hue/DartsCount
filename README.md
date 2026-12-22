# DartsCount

Darts-Zähler als Web-App fürs iPhone. Die Handykamera erkennt geworfene Darts und zählt sie automatisch, alternativ gibt man die Würfe über ein Ziffernfeld ein.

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
- **Kamera-Erkennung:** Kalibrierung mit 4 Punkten am Doppelring, danach wird jeder neue Dart erkannt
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
3. „Kamera an“ → „Kalibrieren“ → nacheinander den äußeren Rand des Doppelrings bei 20, 6, 3 und 11 antippen.
4. Die gelben Punkte lassen sich verschieben, bis das grüne Netz genau auf der Scheibe liegt.
5. Nach jeder Aufnahme die Darts ziehen und „Darts gezogen“ tippen.

Falsch erkannte Darts mit „Rückgängig“ entfernen und über das Ziffernfeld eintragen.

## So funktioniert die Erkennung

Die App vergleicht jedes ruhige Kamerabild mit dem Bild vor dem Wurf. Die geänderten Pixel bilden den Dart; die Spitze ist das schmale Ende (der Flight ist breit). Eine Homographie aus den 4 Kalibrierpunkten rechnet die Bildposition in Millimeter auf der Scheibe um, daraus ergibt sich das Feld.

Mit nur einer Kamera ist das ungenauer als Systeme mit mehreren Kameras: Rechne mit gelegentlichen Korrekturen.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `index.html` | Oberfläche, Kamera, Kalibrierung |
| `game.js` | Spielregeln, Bots, Geometrie (ohne DOM) |
| `test.mjs` | Selbsttest der Logik: `node test.mjs` |

## Lokal starten

ES-Module laden nicht über `file://`, daher einen kleinen Server nutzen, z. B.:

```
npx serve .
```
