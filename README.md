# Soundboard – OpenDeck / Stream Deck

MP3-Soundboard-Plugin für OpenDeck unter Linux (insbesondere Bazzite) und kompatible Stream-Deck-Software.

## Funktionen
- Pro Taste eine MP3-Datei per Dropdown auswählen
- Individuelle Lautstärke pro Taste (0–100 %)
- Mehrere Clips parallel abspielen
- Automatische Erstellung des Soundordners
- Neue MP3s über „MP3-Liste aktualisieren“ erkennen

## Voraussetzungen
- OpenDeck mit Stream-Deck-Plugin-Unterstützung
- Node.js 20 oder neuer
- `ffplay` (aus FFmpeg) im `PATH`

Unter Bazzite muss `ffplay` für den OpenDeck-Prozess erreichbar sein. Bei Flatpak müssen Dateisystemberechtigungen für den Soundordner stimmen. Das Plugin installiert keine Systempakete.

## Build
```bash
npm install
npm run build
```
Das erzeugt `com.soundboard.plugin.sdPlugin/bin/plugin.js`.

## Installation
`com.soundboard.plugin.sdPlugin` ist das Plugin-Paket. Installiere es über den Plugin-Installationsweg deiner OpenDeck-Version. Bei manueller Installation verwende den von OpenDeck für lokale Plugins vorgesehenen Ordner; dieser kann je nach RPM-/Flatpak-Installation variieren. Danach OpenDeck neu starten.

## MP3-Ordner
Standardmäßig: `${XDG_DATA_HOME:-~/.local/share}/opendeck/soundboard/sounds/`

Lege MP3-Dateien dort ab. Im Property Inspector der jeweiligen Taste auf **MP3-Liste aktualisieren** klicken und die gewünschte Datei auswählen. Der Ordner liegt außerhalb des Plugin-Pakets und bleibt bei Updates erhalten.

## Taste konfigurieren
1. **Soundboard → Play Sound** auf eine Taste ziehen.
2. Taste anklicken, um den Property Inspector zu öffnen.
3. MP3 im Dropdown auswählen.
4. Lautstärke einstellen.

## Wiedergabe
Beim Tastendruck startet `ffplay` mit der für diese Taste gespeicherten Lautstärke. Ein eigener Prozess pro Tastendruck erlaubt parallele Wiedergabe. Ein erneuter Tastendruck startet einen weiteren Clip; Stoppen bereits laufender Clips ist derzeit nicht implementiert.

## Teststatus
Erster Entwicklungsstand; Plugin-Laden, Property Inspector und Audiowiedergabe müssen mit der konkreten OpenDeck-Version auf dem Zielsystem getestet werden. Flatpak-Berechtigungen und `ffplay`-Verfügbarkeit sind installationsabhängig.

## Lizenz
MIT – siehe `LICENSE`.
