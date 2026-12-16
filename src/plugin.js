import streamDeck, { action, SingletonAction } from "@elgato/streamdeck";
import { spawn } from "node:child_process";
import { mkdir, readdir, access, stat, readFile, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

function readUserDir(key, fallback) {
  try {
    const config = readFileSync(path.join(os.homedir(), ".config", "user-dirs.dirs"), "utf8");
    const match = config.match(new RegExp("^" + key + '="(.*)"$', "m"));
    if (match?.[1]) return path.resolve(match[1].replace(/\$HOME/g, os.homedir()));
  } catch {}
  return path.join(os.homedir(), fallback);
}
async function resolveSoundsDir() {
  const documents = readUserDir("XDG_DOCUMENTS_DIR", "Dokumente");
  const candidates = [
    path.join(documents, "Soudboard"),
    path.join(documents, "Soundboard"),
    path.join(os.homedir(), "Documents", "Soudboard"),
    path.join(os.homedir(), "Documents", "Soundboard"),
    readUserDir("XDG_MUSIC_DIR", "Musik")
  ];
  for (const candidate of candidates) {
    try { if ((await stat(candidate)).isDirectory()) return candidate; } catch {}
  }
  return candidates[0];
}
const SOUNDS_DIR = await resolveSoundsDir();
const SETTINGS_FILE = path.join(os.homedir(), ".var", "app", "me.amankhanna.opendeck", "data", "opendeck", "plugins", "com.soundboard.plugin.sdPlugin", "settings.json");
let settingsStore = {};
async function loadSettingsStore() {
  try {
    const parsed = JSON.parse(await readFile(SETTINGS_FILE, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) settingsStore = parsed;
  } catch {}
}
async function persistSettings(context, settings) {
  if (typeof context !== "string" || !context || !settings || typeof settings !== "object") return;
  await loadSettingsStore();
  settingsStore[context] = {
    file: typeof settings.file === "string" ? settings.file : "",
    volume: Number.isFinite(Number(settings.volume)) ? Math.max(0, Math.min(100, Number(settings.volume))) : 100,
    output: typeof settings.output === "string" ? settings.output : ""
  };
  await mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
  await writeFile(SETTINGS_FILE, JSON.stringify(settingsStore, null, 2), "utf8");
}
async function storedSettings(context) {
  await loadSettingsStore();
  return settingsStore[context] || {};
}
async function ensureSoundsDir() { await mkdir(SOUNDS_DIR, { recursive: true }); }
async function collectMp3s(directory = SOUNDS_DIR, relative = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const rel = relative ? path.posix.join(relative, entry.name) : entry.name;
    if (entry.isDirectory()) files.push(...await collectMp3s(path.join(directory, entry.name), rel));
    else if (entry.isFile() && /\.mp3$/i.test(entry.name)) files.push(rel);
  }
  return files;
}
async function listMp3s() {
  await ensureSoundsDir();
  return (await collectMp3s()).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
function safeMp3(name) {
  if (typeof name !== "string" || !/^[^\\]+(?:\/[^\\]+)*\.mp3$/i.test(name)) return null;
  const parts = name.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) return null;
  return name;
}
function runCapture(command, args) {
  return new Promise((resolve) => {
    let output = "";
    let child;
    try { child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] }); }
    catch { resolve(null); return; }
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.once("error", () => resolve(null));
    child.once("close", (code) => resolve(code === 0 ? output : null));
  });
}
function pactlCommandCandidates(args) {
  const host = ["flatpak-spawn", ["--host", "pactl", ...args]];
  const sandbox = ["pactl", args];
  // Inside Flatpak, always address the host PipeWire/PulseAudio server first.
  // A sandbox-local pactl may succeed while talking to a different server.
  return process.env.FLATPAK_ID ? [host, sandbox] : [sandbox, host];
}
async function runPactl(args) {
  for (const [command, commandArgs] of pactlCommandCandidates(args)) {
    const result = await runCapture(command, commandArgs);
    if (result !== null) return result;
  }
  return null;
}
async function runPactlCommand(args) {
  for (const [command, commandArgs] of pactlCommandCandidates(args)) {
    const ok = await new Promise((resolve) => {
      let child;
      try { child = spawn(command, commandArgs, { stdio: "ignore" }); }
      catch { resolve(false); return; }
      child.once("error", () => resolve(false));
      child.once("close", (code) => resolve(code === 0));
    });
    if (ok) return true;
  }
  return false;
}
async function listSinkNames() {
  const output = await runPactl(["list", "short", "sinks"]);
  if (!output) return null;
  return output.split(/\r?\n/).filter(Boolean).map((line) => line.trim().split(/\s+/)[1]).filter(Boolean);
}
// Serialize initialization: the property inspector can request outputs more than once.
let virtualInputsPromise;

async function removeDuplicateSoundboardModules() {
  const output = await runPactl(["list", "short", "modules"]);
  if (!output) {
    streamDeck.logger.warn("Cannot inspect PipeWire/PulseAudio modules; duplicate cleanup skipped.");
    return;
  }

  for (const line of output.split(/\r?\n/).filter(Boolean)) {
    const match = line.trim().match(/^(\d+)\s+(\S+)\s+(.*)$/);
    if (!match) continue;
    const [, id, moduleName, args] = match;
    const sinkMatch = args.match(/(?:^|\s)sink_name=([^\s]+)/);
    const sinkName = sinkMatch?.[1];
    if (sinkName === "soundboard_both" && moduleName === "module-combine-sink") {
      const unloaded = await runPactlCommand(["unload-module", id]);
      if (unloaded) streamDeck.logger.info("Recreating combined Soundboard sink to include GoXLR headphones (module " + id + ").");
      else streamDeck.logger.warn("Could not recreate combined Soundboard sink (module " + id + ").");
      continue;
    }
    if (moduleName !== "module-null-sink") continue;
    if (sinkName !== "soundboard_discord" && sinkName !== "soundboard_fluxer") continue;
    // Keep the first virtual input and remove any duplicate instances.
    if (!globalThis.__soundboardSeenNullSinks) globalThis.__soundboardSeenNullSinks = new Set();
    const seen = globalThis.__soundboardSeenNullSinks;
    if (seen.has(sinkName)) {
      const unloaded = await runPactlCommand(["unload-module", id]);
      if (unloaded) streamDeck.logger.info("Removed duplicate Soundboard module " + id + " (" + sinkName + ").");
      else streamDeck.logger.warn("Could not remove duplicate Soundboard module " + id + " (" + sinkName + ").");
    } else {
      seen.add(sinkName);
    }
  }
  if (globalThis.__soundboardSeenNullSinks) globalThis.__soundboardSeenNullSinks.clear();
}

async function ensureFluxerMicrophone() {
  const sourcesOutput = await runPactl(["list", "short", "sources"]);
  if (!sourcesOutput) {
    streamDeck.logger.warn("Cannot inspect audio sources; Fluxer virtual microphone was not created.");
    return;
  }
  const sources = sourcesOutput.split(/\r?\n/).filter(Boolean).map((line) => line.trim().split(/\s+/)[1]).filter(Boolean);
  const microphoneSource = sources.find((name) =>
    name.includes("GoXLRMini") && name.includes("Headset") && !name.endsWith(".monitor")
  );
  if (!microphoneSource) {
    streamDeck.logger.warn("GoXLR headset microphone source not found; Fluxer microphone loopback was not created.");
    return;
  }

  let modulesOutput = await runPactl(["list", "short", "modules"]);
  if (!modulesOutput) {
    streamDeck.logger.warn("Cannot inspect audio modules; Fluxer microphone setup was skipped.");
    return;
  }
  const loopbackExists = modulesOutput.split(/\r?\n/).some((line) => {
    const trimmed = line.trim();
    return trimmed.includes("module-loopback") &&
      trimmed.includes("source=" + microphoneSource) &&
      trimmed.includes("sink=soundboard_fluxer");
  });
  if (!loopbackExists) {
    const loaded = await runPactlCommand([
      "load-module", "module-loopback",
      "source=" + microphoneSource,
      "sink=soundboard_fluxer",
      "latency_msec=20"
    ]);
    if (loaded) streamDeck.logger.info("Connected GoXLR microphone to Soundboard Fluxer.");
    else streamDeck.logger.warn("Could not connect GoXLR microphone to Soundboard Fluxer.");
  }

  modulesOutput = await runPactl(["list", "short", "modules"]);
  const remapExists = Boolean(modulesOutput) && modulesOutput.split(/\r?\n/).some((line) =>
    line.includes("module-remap-source") && line.includes("source_name=soundboard_fluxer_mic")
  );
  if (!remapExists) {
    const loaded = await runPactlCommand([
      "load-module", "module-remap-source",
      "master=soundboard_fluxer.monitor",
      "source_name=soundboard_fluxer_mic",
      "source_properties=device.description=Soundboard\\ Fluxer\\ Mikrofon"
    ]);
    if (loaded) streamDeck.logger.info("Created virtual Fluxer microphone source soundboard_fluxer_mic.");
    else streamDeck.logger.warn("Could not create virtual Fluxer microphone source.");
  }
}

async function ensureVirtualInputs() {
  if (virtualInputsPromise) return virtualInputsPromise;
  virtualInputsPromise = (async () => {
    await removeDuplicateSoundboardModules();
    let sinks = await listSinkNames();
    if (!sinks) {
      streamDeck.logger.warn("Cannot inspect PipeWire/PulseAudio sinks; virtual voice-chat inputs were not created.");
      return;
    }
    for (const [name, description] of [["soundboard_discord", "Soundboard Discord"], ["soundboard_fluxer", "Soundboard Fluxer"]]) {
      if (!sinks.includes(name)) {
        const loaded = await runPactlCommand(["load-module", "module-null-sink", "sink_name=" + name, "sink_properties=device.description=" + description.replace(/ /g, "\\ ")]);
        if (!loaded) streamDeck.logger.warn("Could not create virtual audio sink: " + name);
      }
    }
    sinks = await listSinkNames() || sinks;
    if (sinks.includes("soundboard_fluxer")) await ensureFluxerMicrophone();
    const headphoneSink = sinks.find((name) => name.includes("GoXLRMini") && name.includes("Headphones"));
    if (!sinks.includes("soundboard_both")) {
      const slaves = ["soundboard_discord", "soundboard_fluxer"];
      if (headphoneSink) slaves.push(headphoneSink);
      else streamDeck.logger.warn("GoXLR headphone sink not found; combined Soundboard sink will only include Discord and Fluxer.");
      const loaded = await runPactlCommand([
        "load-module", "module-combine-sink",
        "sink_name=soundboard_both",
        "slaves=" + slaves.join(","),
        "sink_properties=device.description=Soundboard\\ Discord\\ +\\ Fluxer\\ +\\ Kopfhörer"
      ]);
      if (!loaded) streamDeck.logger.warn("Could not create combined Discord + Fluxer + GoXLR headphones audio sink.");
      else streamDeck.logger.info("Created combined Soundboard sink with outputs: " + slaves.join(", "));
    }
  })();
  try {
    await virtualInputsPromise;
  } finally {
    virtualInputsPromise = null;
  }
}
async function listAudioOutputs() {
  await ensureVirtualInputs();
  const output = await runPactl(["list", "short", "sinks"]);
  if (!output) return [];
  const friendlyNames = {
    soundboard_discord: "Discord (virtuelles Mikrofon)",
    soundboard_fluxer: "Fluxer (virtuelles Mikrofon)",
    soundboard_both: "Discord + Fluxer + GoXLR-Kopfhörer"
  };
  const unique = new Map();
  for (const line of output.split(/\r?\n/).filter(Boolean)) {
    const name = line.trim().split(/\s+/)[1];
    if (typeof name !== "string" || !name || unique.has(name)) continue;
    unique.set(name, { name, description: friendlyNames[name] || name });
  }
  return [...unique.values()];
}
async function sendFiles(context) {
  const files = await listMp3s();
  streamDeck.logger.info("Sending MP3 list to property inspector (" + files.length + " files).");
  await streamDeck.ui.sendToPropertyInspector({ type: "fileList", files, folder: SOUNDS_DIR });
}
async function sendOutputs(context) {
  const outputs = await listAudioOutputs();
  streamDeck.logger.info("Sending audio outputs to property inspector (" + outputs.length + " outputs).");
  await streamDeck.ui.sendToPropertyInspector({ type: "audioOutputs", outputs });
}
function launchPlayer(command, args, env) {
  return new Promise((resolve) => {
    let child;
    let stderr = "";
    try { child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"], env }); }
    catch (error) {
      streamDeck.logger.error("Could not start audio process: " + error);
      resolve(false);
      return;
    }
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.once("error", (error) => {
      streamDeck.logger.error("Audio process spawn error: " + error);
      resolve(false);
    });
    child.once("close", (code, signal) => {
      if (code === 0) {
        streamDeck.logger.info("Audio playback process finished successfully.");
        resolve(true);
      } else {
        streamDeck.logger.error("Audio playback process failed (code=" + code + ", signal=" + signal + "): " + (stderr.trim() || "<no stderr output>"));
        resolve(false);
      }
    });
  });
}
class SoundboardAction extends SingletonAction {
  async onKeyDown(ev) {
    const hostSettings = ev.payload?.settings;
    const settings = hostSettings && Object.keys(hostSettings).length ? hostSettings : await storedSettings(ev.context);
    streamDeck.logger.info("Soundboard keyDown context=" + ev.context + " file=" + String(settings.file || "<none>") + " output=" + String(settings.output || "<default>") + " volume=" + String(settings.volume ?? 100));
    const file = safeMp3(settings.file);
    if (!file) {
      streamDeck.logger.warn("No valid MP3 configured for action context " + ev.context);
      streamDeck.logger.warn("Playback skipped because no valid MP3 is configured.");
      return;
    }
    const fullPath = path.resolve(SOUNDS_DIR, ...file.split("/"));
    if (!fullPath.startsWith(SOUNDS_DIR + path.sep)) {
      streamDeck.logger.warn("Playback blocked because the MP3 path is outside the sound folder.");
      return;
    }
    try {
      await access(fullPath);
      const volume = Math.max(0, Math.min(100, Number(settings.volume ?? 100)));
      const output = typeof settings.output === "string" ? settings.output : "";
      // Decode MP3 to WAV on stdout, then send it directly to the selected
      // PipeWire/PulseAudio sink. paplay reliably targets virtual sinks;
      // ffplay's PULSE_SINK routing was inconsistent on the host.
      const script = [
        "set -o pipefail",
        'ffmpeg -nostdin -hide_banner -loglevel error -i "$1" -af "volume=' + (volume / 100).toFixed(2) + '" -f wav pipe:1 |',
        output ? 'paplay --device="$2"' : 'paplay'
      ].join("\n");
      const commandArgs = ["-c", script, "soundboard", fullPath];
      if (output) commandArgs.push(output);
      streamDeck.logger.info("Starting playback: " + (process.env.FLATPAK_ID ? "host " : "") + "bash; file=" + fullPath + "; sink=" + (output || "<default>"));
      const played = process.env.FLATPAK_ID
        ? await launchPlayer("flatpak-spawn", ["--host", "bash", ...commandArgs], process.env)
        : await launchPlayer("bash", commandArgs, process.env);
      if (!played) streamDeck.logger.warn("Playback failed; see the audio process error above.");
    } catch (error) {
      streamDeck.logger.error("Soundboard playback failed for " + file + ": " + error);
    }
  }
  async onPropertyInspectorDidAppear(ev) {
    await Promise.all([sendFiles(ev.context), sendOutputs(ev.context)]);
  }
  async onSendToPlugin(ev) {
    if (ev.payload?.type === "persistSettings") {
      try {
        // OpenDeck's SDK event wrapper may omit ev.context; the PI therefore
        // includes the original action context in its custom payload.
        const actionContext = ev.payload.actionContext || ev.context;
        await persistSettings(actionContext, ev.payload.settings || {});
        streamDeck.logger.info("Persisted settings for " + String(actionContext) + ": " + String(ev.payload.settings?.file || "<none>"));
      } catch (error) {
        streamDeck.logger.error("Could not persist settings: " + error);
        // Keep recoverable inspector errors in the plugin log; showAlert creates a persistent yellow warning badge on the Stream Deck key.
      }
    }
    if (ev.payload?.type === "loadPersistedSettings") {
      const actionContext = ev.payload.actionContext || ev.context;
      const settings = await storedSettings(actionContext);
      await streamDeck.ui.sendToPropertyInspector({ type: "persistedSettings", settings });
    }
    if (ev.payload?.type === "refreshFiles") await sendFiles(ev.context);
    if (ev.payload?.type === "refreshOutputs") await sendOutputs(ev.context);
    if (ev.payload?.type === "openFolder") {
      try {
        await ensureSoundsDir();
        const openWith = (command, args) => new Promise((resolve) => {
          let child;
          try { child = spawn(command, args, { stdio: "ignore" }); }
          catch { resolve(false); return; }
          child.once("error", () => resolve(false));
          child.once("close", (code) => resolve(code === 0));
        });
        const opened = await openWith("xdg-open", [SOUNDS_DIR]) || await openWith("gio", ["open", SOUNDS_DIR]);
        if (!opened) throw new Error("Neither xdg-open nor gio could open the sound folder");
        streamDeck.logger.info("Opened sound folder: " + SOUNDS_DIR);
      } catch (error) {
        streamDeck.logger.error("Cannot open sound folder: " + error);
        // Keep folder-opening errors in the plugin log; do not mark the Stream Deck key with a persistent warning badge.
      }
    }
  }
}
// Register the manifest UUID through the official SDK action decorator.
// A plain manifestId class field is not recognized by @elgato/streamdeck v2.
action({ UUID: "com.soundboard.plugin.play" })(SoundboardAction);
streamDeck.actions.registerAction(new SoundboardAction());
streamDeck.connect();
ensureSoundsDir().catch((error) => streamDeck.logger.error("Cannot create sound folder: " + error));
