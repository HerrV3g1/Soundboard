#!/usr/bin/env bash
set -Eeuo pipefail

REPO_URL="https://github.com/HerrV3g1/Soundboard.git"
PLUGIN_ID="com.soundboard.plugin.sdPlugin"
APP_ID="me.amankhanna.opendeck"

say() { printf '\\n[Soundboard] %s\\n' "$*"; }
die() { printf '\\n[Fehler] %s\\n' "$*" >&2; exit 1; }

for cmd in git node npm ffplay; do
  command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' wurde nicht gefunden. Bitte installiere/aktiviere es zuerst. Auf Bazzite Node.js/npm und FFmpeg (ffplay) bereitstellen."
done

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
(( NODE_MAJOR >= 20 )) || die "Node.js 20 oder neuer wird benötigt (gefunden: $(node --version))."

MUSIC_DIR="${HOME}/Musik"

# OpenDeck als Flatpak oder native Installation erkennen.
if command -v flatpak >/dev/null 2>&1 && flatpak info "$APP_ID" >/dev/null 2>&1; then
  DEFAULT_PLUGIN_DIR="${HOME}/.var/app/${APP_ID}/config/opendeck/plugins"
  SOUND_DIR="$MUSIC_DIR"
  say "OpenDeck-Flatpak erkannt."
  say "Erteile OpenDeck Lese- und Schreibzugriff auf den Musik-Ordner …"
  flatpak override --user --filesystem=xdg-music:rw --socket=pulseaudio --talk-name=org.freedesktop.Flatpak "$APP_ID" || die "Flatpak-Berechtigungen konnten nicht gesetzt werden. Prüfe, ob Flatpak installiert ist und der Benutzer die Anwendung überschreiben darf."
else
  DEFAULT_PLUGIN_DIR="${XDG_CONFIG_HOME:-${HOME}/.config}/opendeck/plugins"
  SOUND_DIR="$MUSIC_DIR"
  say "Native OpenDeck-Installation angenommen; keine Flatpak-Sandbox-Berechtigung erforderlich."
fi

PLUGIN_DIR="${OPENDECK_PLUGIN_DIR:-$DEFAULT_PLUGIN_DIR}"
mkdir -p "$SOUND_DIR" "$PLUGIN_DIR"

BUILD_DIR="$(mktemp -d -t opendeck-soundboard.XXXXXX)"
cleanup() { rm -rf "$BUILD_DIR"; }
trap cleanup EXIT

say "Repository herunterladen …"
git clone --depth 1 "$REPO_URL" "$BUILD_DIR/repo"

cd "$BUILD_DIR/repo"
say "Abhängigkeiten installieren und Plugin bauen …"
npm install --no-audit --no-fund
npm run build

[[ -f "$PLUGIN_ID/bin/plugin.js" ]] || die "Build fehlgeschlagen: Plugin-Bundle wurde nicht erzeugt."
[[ -f "$PLUGIN_ID/manifest.json" ]] || die "Plugin-Manifest fehlt."

DEST="$PLUGIN_DIR/$PLUGIN_ID"
rm -rf "$DEST"
cp -a "$PLUGIN_ID" "$DEST"

say "Installation abgeschlossen."
printf '\\nPlugin:       %s\\nMP3-Ordner:   %s\\n' "$DEST" "$SOUND_DIR"
printf '\\nLege deine MP3-Dateien in den MP3-Ordner und starte OpenDeck neu.\\n'
printf 'Falls OpenDeck einen anderen Plugin-Ordner verwendet, erneut ausführen mit:\\n'
printf 'OPENDECK_PLUGIN_DIR="/dein/plugin/ordner" bash install.sh\\n'
if command -v flatpak >/dev/null 2>&1 && flatpak info "$APP_ID" >/dev/null 2>&1; then
  printf '\\nFlatpak-Berechtigungen gesetzt: xdg-music (Lesen/Schreiben), PulseAudio/PipeWire-Audio und Flatpak-Host-Abfrage für die Geräteerkennung. OpenDeck vollständig beenden und neu starten.\\n'
fi
printf '\\nHinweis: ffplay muss für den Plugin-Prozess erreichbar sein. Eine auf dem Host installierte Version ist nicht automatisch innerhalb einer Flatpak-Sandbox verfügbar.\\n'
