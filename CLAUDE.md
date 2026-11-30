# Soqa Online 2D – Hinweise für Claude

Die 2D-Fassung von „Soqa Online“ (Ordner `Desktop/MMO Projekt`): gleiches Online-Rollenspiel (Welt, Klassen, Quests, Gegner, Dungeons, Beute, Online mit Lobby-Code), aber **von oben gesehen in Pixel-Art**, alles im Code gezeichnet (keine Bilddateien, kein Three.js).
Der Nutzer vibecodet, spricht Deutsch und ist kein Profi. Kurz und verständlich erklären, Antworten auf Deutsch.
**Eigene Welt, eigene Namen:** nichts aus WoW nachbauen. **Hat nichts mit Soulgrind zu tun**, kein Code aus Soqa Adventure oder Alien Survivors. Code aus dem 3D-Soqa-Online ist ausdrücklich gewollt (Nutzerwunsch: „das gleiche, nur 2D“).

## Starten
- Testen im Browser: `node tools/server.js`, dann http://localhost:8768 (Eintrag „mmo2d“ steht in der `launch.json` von Soqa Adventure, weil das Browser-Pane dort liest).
- Kein Build. `index.html` lädt `lib/peerjs.min.js` und `js/*.js` als **klassische Scripts** (gemeinsame globale Variablen, Reihenfolge beachten). Keine ES-Module (der Soqa Launcher startet per `file://`).

## Technik
- Welt in Welteinheiten wie im 3D-Spiel (x = Osten, z = Süden/unten auf dem Bild, y = Höhe/Sprung). `PPU = 8` Bildpunkte pro Einheit (`sprites.js`). Die Leinwand ist klein (`R.viewH` = 300 Bildpunkte hoch, Mausrad zoomt 180–480) und wird hochskaliert.
- **Boden**: Stücke von 32x32 Einheiten (`terrainChunk` in `world.js`) werden bei Bedarf gemalt (eins pro Bild), Farben aus `terrainRGB` (Gebiete, Wege, Hänge, Strand, Schnee), Meer wo `heightAt < SEA_Y`. Flache Deko (Blumen, Gras, Schilf) wird in den Boden gemalt.
- **Stehende Objekte** (Bäume, Häuser, Zäune, Tore, Dungeon-Wände): `addStatic` in `world.js`, Raster `WORLD.sgrid`, werden mit Figuren nach `z` sortiert gezeichnet. Werden durchsichtig, wenn man dahinter steht. Kollision wie im 3D-Spiel (`addSolid`/`collide`).
- **Figuren** werden als kleine Bilder gemalt und zwischengespeichert (`cached`): `paintHumanoid` (Richtung 0 unten, 1 oben, 2 Seite; Laufen 4 Bilder, Schlag 3 Bilder, Zaubern, Reiten), `paintBeast`, `paintLizard`, `paintSlime`, `paintFrog`, `paintGolem`, `paintSpider`, `paintHorse`; Irrlicht wird direkt gezeichnet. Bosse = gleiche Bilder größer (`size`).
- **Helden-Bilder aus SpriteCook** (vom Nutzer mit der KI SpriteCook erstellt, Rohdateien in `SpriteCook/`, nicht im Repo) in `assets/helden/`. Zuordnung, Bildgröße, Fußhöhe und Größe im Spiel in `HERO_SHEET_FILES` (`sprites.js`). Drei Arten: `eine` = nur eine Ansicht, nach links gespiegelt (Priester); `einzeln` = je Richtung eine Datei `<name>_<vorne|hinten|seite>_<stehen|laufen>.png` (Krieger, 80x80, scale .5); `drei` = alle drei Richtungen in jedem Bild nebeneinander, Datei `<name>_<stehen|laufen|zaubern>.png` (Magierin, 72x72 mit 3 Spalten à 24, scale .6). Seite = Blick nach rechts. `zaubern` läuft beim Zaubern, Angriff ist nur ein Ausfallschritt. Ohne Blatt wird die Figur im Code gezeichnet. Bisher: Krieger (m), Priester (m, eine Ansicht, 84x84, mit angriff/sprung/tod), Jägerin (w, einzeln, 86x86, scale .47), Magierin (w). Rohdateien in `SpriteCook/<held>/`. Rohdateien der Jägerin in `SpriteCook/jaegerin/` (aus der Zip des Nutzers).
- **Gebäude-Bilder** in `assets/gebaeude/` (SpriteCook, schräg von oben): haus, wohnhaus, haendler, burg, schmiede, trankladen, stall, muehle, tempel, magierturm. Zuordnung in `buildCamps` (letzter Parameter von `house()`), Breite über `BUILDING_EXTRA` (`world.js`), werden beim Laden einmal sauber verkleinert. Die neun Gebäude stammen aus einem 1024er Sammelbild mit verschwommenem Hintergrund, zerschnitten mit `node tools/cut-buildings.js <bild> <ordner>` (`tools/png.js` = PNG lesen/schreiben ohne Zusatzpakete). Tempel und haus sind noch keinem Ort zugeordnet.
- Dungeons: Boden als ein großes Bild (`d.floorC`), Wände als Blöcke, Dunkelheit mit Lichtlöchern um Spieler, Fackeln, Portale (`renderWorld` in `render.js`).
- Steuerung 2D: WASD/Pfeile laufen direkt (W = oben), Rechtsklick auf Boden = hinlaufen (`MOUSE.walk`), Rechtsklick auf Gegner = angreifen, Linksklick = Ziel. Figur schaut in Laufrichtung, im Kampf zum Ziel.
- Netz, Host-Logik, Quests, Beute, Spielstand: wie im 3D-Spiel (siehe dort), nur eigener `PEER_PREFIX` (`soqa-online2d-`) und eigener Spielstand `localStorage['soqa-online-2d-save']`. Gegner-`y` ist nur die Schwebehöhe.

| Datei | Inhalt |
|---|---|
| `js/data.js` | **Alle Werte** (wie im 3D-Spiel): Klassen, Fähigkeiten, Gegner, Bosse, Gebiete, Spawns, Dungeons, NPCs, Quests, Gegenstände, Preise |
| `js/core.js` | Mathe, Zufall, Rauschen, Toasts, Chat, Eingabe |
| `js/sound.js` | Töne und Musik |
| `js/sprites.js` | Pixel-Art: Mal-Helfer, Figuren, Gegner, Pferd, Deko, Gebäude, Sammelobjekte |
| `js/world.js` | Gelände, Gebiete, Kollision, Dungeon-Raster, Bodenstücke, Deko verteilen, Lager, Dungeons, Kartenbild |
| `js/sim.js` | Host: Spieler, Fähigkeiten, Gegner-KI, Bosse, Snapshot |
| `js/net.js` | PeerJS |
| `js/render.js` | Kamera, Zeichnen, Partikel, Geschosse, Ringe, Namensschilder, Licht, Klicks (`pickAt`), Menü-Hintergrund |
| `js/game.js` | Meine Figur: Spielstand, Werte, Gegenstände, Quests, Fähigkeiten, Bewegung, Ereignisse |
| `js/ui.js` | HTML-Oberfläche |
| `js/main.js` | Start, Eingabe, Spielschleife |

## Testen
Szenarien per JavaScript, z. B. `newChar('Test','magier','w',0,0); UI.sel=SAVE.chars.length-1; startWorld('solo'); teleport(0,-300)`.
Mehrspieler mit zwei Tabs: Tab 1 `startWorld('host')` (Code in `NET.code`), Tab 2 eigenen Helden anlegen und `startWorld('join','CODE')`.
Nach Tests `localStorage.removeItem('soqa-online-2d-save')`. Der Nutzer testet das Spielgefühl selbst. Balance-Werte in `data.js`.

## Releases (Soqa Launcher)
Repo `lysoqa/soqa-online-2d` (öffentlich), seit Soqa Launcher 0.11.0 im Regal. Der Launcher holt das Spiel aus dem neuesten Release (Eintrag in `C:/Users/lk24/Projekte/Soulgrind/src/games.default.json`).
1. `GAME_VERSION` in `js/data.js` erhöhen (Host und Gäste brauchen dieselbe Version), committen, pushen. Commits mit `339582153+lysoqa@users.noreply.github.com`, nie mit privater E-Mail.
2. Zip: `C:\Windows\System32\tar.exe -a -cf SoqaOnline2D-<version>.zip index.html js lib assets` (assets nicht vergessen!)
3. `gh release create v<version> SoqaOnline2D-<version>.zip --title "Soqa Online 2D <version>" --notes-file notes-<version>.md`. Patch Notes auf Deutsch, für Spieler.
