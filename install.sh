#!/usr/bin/env bash
set -Eeuo pipefail

REPO_URL="https://github.com/HerrV3g1/Soundboard.git"
PLUGIN_ID="com.soundboard.plugin.sdPlugin"
APP_ID="me.amankhanna.opendeck"

say() { printf '\n[Soundboard] %s\n' "$*"; }
die() { printf '\n[Fehler] %s\n' "$*" >&2; exit 1; }

for cmd in git node npm ffplay; do
  command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' wurde nicht gefunden. Bitte installiere/aktiviere es zuerst. Auf Bazzite Node.js/npm und FFmpeg (ffplay) bereitstellen."
done

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
(( NODE_MAJOR >= 20 )) || die "Node.js 20 oder neuer wird benötigt (gefunden: $(node --version))."

# OpenDeck als Flatpak oder native Installation erkennen.
if command -v flatpak >/dev/null 2>&1 && flatpak info "$APP_ID" >/dev/null 2>&1; then
  APP_CONFIG="${HOME}/.var/app/${APP_ID}/config"
  APP_DATA="${HOME}/.var/app/${APP_ID}/data"
  DEFAULT_PLUGIN_DIR="${APP_CONFIG}/opendeck/plugins"
  SOUND_DIR="${APP_DATA}/opendeck/soundboard/sounds"
  say "OpenDeck-Flatpak erkannt."
else
  XDG_DATA_HOME="${XDG_DATA_HOME:-${HOME}/.local/share}"
  APP_CONFIG="${XDG_CONFIG_HOME:-${HOME}/.config}"
  APP_DATA="$XDG_DATA_HOME"
  DEFAULT_PLUGIN_DIR="${APP_CONFIG}/opendeck/plugins"
  SOUND_DIR="${XDG_DATA_HOME}/opendeck/soundboard/sounds"
  say "Native OpenDeck-Installation angenommen."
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
printf '\nPlugin:       %s\nMP3-Ordner:   %s\n' "$DEST" "$SOUND_DIR"
printf '\nLege deine MP3-Dateien in den MP3-Ordner und starte OpenDeck neu.\n'
printf 'Falls OpenDeck einen anderen Plugin-Ordner verwendet, erneut ausführen mit:\n'
printf 'OPENDECK_PLUGIN_DIR="/dein/plugin/ordner" bash install.sh\n'
printf '\nHinweis: Bei einer Flatpak-Installation müssen ffplay und der MP3-Ordner innerhalb der Sandbox erreichbar sein.\n'
