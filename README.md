# Soundboard – OpenDeck / Stream Deck

MP3-Soundboard-Plugin für OpenDeck unter Linux (insbesondere Bazzite) und kompatible Stream-Deck-Software.

## Funktionen
- Pro Taste eine MP3-Datei per Dropdown auswählen
- MP3-Dateien auch in Unterordnern erkennen
- Automatische Erkennung des vorhandenen Soundboard-Ordners
- Individuelle Lautstärke und Audio-Ausgabe pro Taste
- Virtuelle Mikrofon-Ausgänge für Discord, Fluxer oder beide gleichzeitig
- Mehrere Clips parallel abspielen
- MP3-Liste und Audio-Ausgänge getrennt aktualisieren
- Sound-Ordner direkt aus dem Inspector öffnen

## Voraussetzungen
- OpenDeck mit Stream-Deck-Plugin-Unterstützung
- Node.js 20 oder neuer, npm und Git
- ffmpeg (aus FFmpeg) und paplay (z. B. aus pulseaudio-utils) auf dem Host

Bei OpenDeck als Flatpak startet das Plugin ffmpeg und paplay auf dem Host über flatpak-spawn, damit die Wiedergabe denselben PipeWire-/PulseAudio-Server wie die virtuellen Ausgänge verwendet. Dafür ist die Berechtigung org.freedesktop.Flatpak=talk erforderlich. ffmpeg dekodiert die MP3-Datei in einen WAV-Datenstrom; paplay gibt diesen am ausgewählten Ausgang aus.

## Installation
Im Terminal ausführen:

    git clone https://github.com/HerrV3g1/Soundboard.git
    cd Soundboard
    bash install.sh

Der Installer baut das Plugin und kopiert es in den OpenDeck-Plugin-Ordner. Bei einer Flatpak-Installation werden Dokumente (Lesen), Musik (Lesen), PulseAudio/PipeWire und flatpak-spawn freigegeben. OpenDeck nach der Installation vollständig beenden und neu starten.

Berechtigungen prüfen:

    flatpak info --show-permissions me.amankhanna.opendeck

Falls OpenDeck einen anderen Plugin-Ordner verwendet:

    OPENDECK_PLUGIN_DIR=/pfad/zum/opendeck/plugins bash install.sh

## MP3-Ordner
Das Plugin sucht in dieser Reihenfolge nach einem vorhandenen Ordner:
1. Soudboard im XDG-Dokumente-Ordner
2. Soundboard im XDG-Dokumente-Ordner
3. ~/Documents/Soudboard
4. ~/Documents/Soundboard
5. XDG-Musik-Ordner

Auf einem typischen deutschen Bazzite-System ist das beispielsweise ~/Dokumente/Soudboard. Der Installer erstellt diesen Ordner, falls er noch nicht existiert. Vorhandene MP3-Dateien werden erkannt; auch Unterordner werden rekursiv durchsucht. In der Auswahlliste wird der relative Pfad angezeigt.

Im Property Inspector einer Taste auf MP3-Liste aktualisieren klicken. Über Ordner öffnen lässt sich der erkannte Ordner direkt öffnen. Der Ordner liegt außerhalb des Plugin-Pakets und bleibt bei Updates erhalten.

## Audio-Ausgänge und virtuelle Mikrofone
Unter Audio-Ausgabekanal kann ein erkannter PipeWire-/PulseAudio-Ausgang gewählt werden. Zusätzlich versucht das Plugin, die virtuellen Ausgänge Discord, Fluxer und Discord + Fluxer anzulegen.

In Discord wählst du als Eingabegerät die Monitor-Quelle des virtuellen Ausgangs Soundboard Discord. In Fluxer entsprechend Soundboard Fluxer. Die genaue Bezeichnung hängt von der Desktop-Oberfläche ab.

Die Geräte werden beim Öffnen bzw. Aktualisieren der Ausgabeliste geprüft und bei Bedarf angelegt. Falls sie nicht erscheinen, prüfe die verfügbaren Geräte mit:

    pactl list short sinks
    pactl list short sources

Die Auswahl wird pro Taste gespeichert. Systemstandard verwendet den aktuell in Linux eingestellten Standardausgang. Ein eigener ffmpeg-/paplay-Prozess pro Tastendruck erlaubt parallele Wiedergabe. Die Lautstärkeregelung wird beim Dekodieren angewendet. Stoppen bereits laufender Clips ist derzeit nicht implementiert.

## Manuelle Installation
    npm install
    npm run build

Das erzeugt com.soundboard.plugin.sdPlugin/bin/plugin.js. Das Bundle bleibt ein ES-Modul (für Top-Level-Await) und erhält über Node.js createRequire eine CommonJS-kompatible require-Funktion für Abhängigkeiten, die Node-Built-ins wie events dynamisch laden. Kopiere anschließend den vollständigen Plugin-Ordner in den von OpenDeck verwendeten Plugin-Ordner und starte OpenDeck neu.

## Lizenz
MIT – siehe LICENSE.
