#!/usr/bin/env bash
set -Eeuo pipefail

REPO_URL="https://github.com/HerrV3g1/Soundboard.git"
PLUGIN_ID="com.soundboard.plugin.sdPlugin"
APP_ID="me.amankhanna.opendeck"

say() { printf '\\n[Soundboard] %s\\n' "$*"; }
die() { printf '\\n[Fehler] %s\\n' "$*" >&2; exit 1; }

for cmd in git node npm ffplay; do
  command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' wurde nicht gefunden. Bitte installiere/aktiviere es zuerst."
done
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
(( NODE_MAJOR >= 20 )) || die "Node.js 20 oder neuer wird benötigt (gefunden: $(node --version))."

if command -v xdg-user-dir >/dev/null 2>&1; then
  DOCUMENTS_DIR="$(xdg-user-dir DOCUMENTS)"
elif [[ -d "${HOME}/Dokumente" ]]; then
  DOCUMENTS_DIR="${HOME}/Dokumente"
else
  DOCUMENTS_DIR="${HOME}/Documents"
fi
SOUND_DIR="${DOCUMENTS_DIR}/Soudboard"

if command -v flatpak >/dev/null 2>&1 && flatpak info "$APP_ID" >/dev/null 2>&1; then
  DEFAULT_PLUGIN_DIR="${HOME}/.var/app/${APP_ID}/config/opendeck/plugins"
  say "OpenDeck-Flatpak erkannt."
  flatpak override --user --filesystem=xdg-documents:ro --filesystem=xdg-music:ro --socket=pulseaudio --talk-name=org.freedesktop.Flatpak "$APP_ID" ||
    die "Flatpak-Berechtigungen konnten nicht gesetzt werden."
else
  DEFAULT_PLUGIN_DIR="${XDG_CONFIG_HOME:-${HOME}/.config}/opendeck/plugins"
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
[[ -f "$PLUGIN_ID/bin/plugin.cjs" ]] || die "Build fehlgeschlagen: CommonJS-Plugin-Bundle wurde nicht erzeugt."
[[ -f "$PLUGIN_ID/manifest.json" ]] || die "Plugin-Manifest fehlt."

DEST="$PLUGIN_DIR/$PLUGIN_ID"
rm -rf "$DEST"
cp -a "$PLUGIN_ID" "$DEST"

say "Installation abgeschlossen."
printf '\\nPlugin:       %s\\nMP3-Ordner:   %s\\n' "$DEST" "$SOUND_DIR"
printf '\\nLege MP3-Dateien in diesen Ordner oder in Unterordner.\\n'
printf 'OpenDeck vollständig beenden und neu starten.\\n'
if command -v flatpak >/dev/null 2>&1 && flatpak info "$APP_ID" >/dev/null 2>&1; then
  printf 'Flatpak: Dokumente (Lesen), Musik (Lesen), PulseAudio und flatpak-spawn freigegeben.\\n'
fi
printf 'ffplay wird zuerst in der Sandbox und danach bei Bedarf auf dem Host gestartet.\\n'
