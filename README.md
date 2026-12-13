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
- Git

Unter Bazzite muss `ffplay` für den OpenDeck-Prozess erreichbar sein. Bei Flatpak müssen Dateisystemberechtigungen für den Soundordner stimmen. Das Plugin installiert keine Systempakete.

## Installation über das Terminal (empfohlen)

Die Installation kann vollständig über die Konsole erfolgen. Öffne ein Terminal und führe diese Befehle nacheinander aus:

```bash
git clone https://github.com/HerrV3g1/Soundboard.git
cd Soundboard
bash install.sh
```

Das Installationsskript prüft die benötigten Programme und die Node.js-Version, erkennt eine Flatpak- oder native OpenDeck-Installation, lädt das Repository in ein temporäres Verzeichnis, installiert die Abhängigkeiten und erstellt das Plugin. Anschließend wird das Plugin automatisch in den Plugin-Ordner im OpenDeck-Konfigurationsverzeichnis kopiert (nativ: `~/.config/opendeck/plugins`, Flatpak: `~/.var/app/me.amankhanna.opendeck/config/opendeck/plugins`).

Starte OpenDeck nach erfolgreicher Installation neu. Deine MP3-Dateien kommen in den vom Skript ausgegebenen MP3-Ordner.

**Voraussetzungen vor dem Start:** Git, Node.js (Version 20 oder neuer), npm und `ffplay` müssen bereits installiert und über den `PATH` erreichbar sein. Das Skript installiert diese Systemprogramme nicht.

Falls OpenDeck einen abweichenden Plugin-Ordner verwendet, kann dieser explizit angegeben werden:

```bash
OPENDECK_PLUGIN_DIR="/pfad/zum/opendeck/plugins" bash install.sh
```

## Manuelle Installation

Alternativ kannst du das Plugin selbst bauen:

```bash
npm install
npm run build
```

Das erzeugt `com.soundboard.plugin.sdPlugin/bin/plugin.js`. Kopiere anschließend den vollständigen Ordner `com.soundboard.plugin.sdPlugin` in den von deiner OpenDeck-Version verwendeten Plugin-Ordner und starte OpenDeck neu.

## MP3-Ordner
Standardmäßig: `${XDG_DATA_HOME:-~/.local/share}/opendeck/soundboard/sounds/`

Bei einer Flatpak-Installation verwendet das Installationsskript den OpenDeck-Datenordner unter `~/.var/app/me.amankhanna.opendeck/data/opendeck/soundboard/sounds`.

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
