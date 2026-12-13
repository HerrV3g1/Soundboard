# Soundboard – OpenDeck / Stream Deck

MP3-Soundboard-Plugin für OpenDeck unter Linux (insbesondere Bazzite) und kompatible Stream-Deck-Software.

## Funktionen
- Pro Taste eine MP3-Datei per Dropdown auswählen
- Individuelle Lautstärke pro Taste (0–100 %)\n- Ausgabekanal pro Taste auswählbar (PipeWire/PulseAudio), einschließlich virtueller Mikrofone für Discord, Fluxer oder beide gleichzeitig
- Mehrere Clips parallel abspielen
- Automatische Erstellung des MP3-Ordners
- Neue MP3s über „MP3-Liste aktualisieren“ erkennen
- Schaltfläche „Ordner öffnen“ zum Öffnen des Musik-Ordners

## Voraussetzungen
- OpenDeck mit Stream-Deck-Plugin-Unterstützung
- Node.js 20 oder neuer
- npm
- `ffplay` (aus FFmpeg) im `PATH`
- Git

Unter Bazzite muss `ffplay` für den Plugin-Prozess erreichbar sein. Bei einer Flatpak-Installation läuft OpenDeck in einer Sandbox. Der Installer erteilt dieser gezielt Lese- und Schreibzugriff auf den Musik-Ordner. Eine auf dem Bazzite-Host installierte Version von `ffplay` ist dadurch allerdings nicht automatisch innerhalb der Flatpak-Sandbox verfügbar.

## Installation über das Terminal (empfohlen)

Öffne ein Terminal und führe diese Befehle nacheinander aus:

```bash
git clone https://github.com/HerrV3g1/Soundboard.git
cd Soundboard
bash install.sh
```

Das Installationsskript prüft die benötigten Programme und die Node.js-Version, erkennt eine Flatpak- oder native OpenDeck-Installation, lädt das Repository in ein temporäres Verzeichnis, installiert die Abhängigkeiten und erstellt das Plugin. Anschließend wird das Plugin automatisch in den Plugin-Ordner kopiert.

Bei OpenDeck als Flatpak setzt der Installer zusätzlich folgende Berechtigung:

```bash
flatpak override --user --filesystem=xdg-music:rw --socket=pulseaudio --talk-name=org.freedesktop.Flatpak me.amankhanna.opendeck
```

Damit erhält OpenDeck Lese- und Schreibzugriff auf den Musik-Ordner, Zugriff auf den PulseAudio-kompatiblen Audio-Socket von PipeWire sowie die Möglichkeit, über `flatpak-spawn` die Audio-Ausgänge des Hosts abzufragen. Es wird kein vollständiger Zugriff auf das gesamte Home-Verzeichnis erteilt. Die Berechtigungen bleiben bestehen, bis sie manuell zurückgesetzt werden.

Berechtigung prüfen:

```bash
flatpak info --show-permissions me.amankhanna.opendeck
```

Alle benötigten Berechtigungen bei Bedarf manuell erneut setzen:

```bash
flatpak override --user --filesystem=xdg-music:rw me.amankhanna.opendeck
```

Die Musikordner-Berechtigung separat zurücknehmen (Audio-Berechtigung bleibt davon unberührt):

```bash
flatpak override --user --nofilesystem=xdg-music me.amankhanna.opendeck
```

Nach dem Setzen der Berechtigung OpenDeck vollständig beenden und neu starten.

**Wichtig zu FFmpeg:** Der Dateisystemzugriff auf Musik löst nicht automatisch die Verfügbarkeit von `ffplay`. Das Programm muss auch innerhalb der Umgebung erreichbar sein, in der OpenDeck das Plugin ausführt. Bei Flatpak kann eine auf dem Host installierte Binärdatei für die Sandbox unsichtbar sein.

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

Das erzeugt `com.soundboard.plugin.sdPlugin/bin/plugin.js`. Kopiere anschließend den vollständigen Ordner `com.soundboard.plugin.sdPlugin` in den von deiner OpenDeck-Version verwendeten Plugin-Ordner und starte OpenDeck neu. Bei Flatpak muss die oben beschriebene Musikordner-Berechtigung separat gesetzt sein.

## MP3-Ordner

Der MP3-Ordner ist:

```
~/Musik
```

Lege deine MP3-Dateien direkt dort ab. Im Property Inspector der jeweiligen Taste auf **MP3-Liste aktualisieren** klicken und die gewünschte Datei auswählen. Über **Ordner öffnen** kannst du den Ordner direkt aus dem Inspector öffnen. Der Ordner liegt außerhalb des Plugin-Pakets und bleibt bei Updates erhalten.

Bei einer Flatpak-Installation muss OpenDeck die Berechtigung `xdg-music:rw` besitzen, damit das Plugin den Ordner lesen kann.

## Taste konfigurieren
1. **Soundboard → Play Sound** auf eine Taste ziehen.
2. Taste anklicken, um den Property Inspector zu öffnen.
3. MP3 im Dropdown auswählen.
4. Lautstärke einstellen.

## Wiedergabe

Im Property Inspector kann unter **Audio-Ausgabekanal** ein erkannter PipeWire-/PulseAudio-Ausgang gewählt werden. Das Plugin erstellt zusätzlich drei virtuelle Ausgänge: **Discord (virtuelles Mikrofon)**, **Fluxer (virtuelles Mikrofon)** und **Discord + Fluxer (beide Mikrofone)**. Die ersten beiden erscheinen als Monitor-Quellen, die in den jeweiligen Sprachchat-Programmen als Mikrofon ausgewählt werden müssen. In Discord wählst du unter Sprache & Video als Eingabegerät die Quelle „Monitor of Soundboard Discord“; in Fluxer entsprechend „Monitor of Soundboard Fluxer“. Die genaue Anzeige kann je nach Desktop-Oberfläche leicht abweichen. Für die gleichzeitige Übertragung wählst du auf der Taste „Discord + Fluxer“ und stellst in beiden Programmen die jeweilige Monitor-Quelle als Mikrofon ein. Die Auswahl wird pro Taste gespeichert. „Systemstandard“ verwendet den aktuell in Linux eingestellten Standardausgang. Die Liste lässt sich über **Ausgabekanäle aktualisieren** neu einlesen. Beim Tastendruck startet `ffplay` mit dem gewählten Ausgang und der für diese Taste gespeicherten Lautstärke. Ein eigener Prozess pro Tastendruck erlaubt parallele Wiedergabe. Ein erneuter Tastendruck startet einen weiteren Clip; Stoppen bereits laufender Clips ist derzeit nicht implementiert.

## Teststatus

Erster Entwicklungsstand; Plugin-Laden, Property Inspector und Audiowiedergabe müssen mit der konkreten OpenDeck-Version auf dem Zielsystem getestet werden. Der Installer setzt die Flatpak-Dateisystem- und Audioberechtigungen. Die Geräteerkennung erfolgt über `pactl` (bei Flatpak optional über `flatpak-spawn --host pactl`). Die Verfügbarkeit von `ffplay` innerhalb der Sandbox ist installationsabhängig.

## Lizenz

MIT – siehe `LICENSE`.
