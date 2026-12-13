import streamDeck, { SingletonAction } from "@elgato/streamdeck";
import { spawn } from "node:child_process";
import { mkdir, readdir, access } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

function resolveMusicDir() {
  try {
    const config = readFileSync(path.join(os.homedir(), ".config", "user-dirs.dirs"), "utf8");
    const match = config.match(/^XDG_MUSIC_DIR="(.*)"$/m);
    if (match?.[1]) return path.resolve(match[1].replace(/\$HOME/g, os.homedir()));
  } catch {
    // Fall back to the conventional German music directory.
  }
  return path.join(os.homedir(), "Musik");
}
const SOUNDS_DIR = resolveMusicDir();

async function ensureSoundsDir() {
  await mkdir(SOUNDS_DIR, { recursive: true });
}
async function listMp3s() {
  await ensureSoundsDir();
  return (await readdir(SOUNDS_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && /\.mp3$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
function safeMp3(name) {
  if (typeof name !== "string" || !/^[^/\\]+\.mp3$/i.test(name) || name === "." || name === "..") return null;
  return name;
}
function runCapture(command, args) {
  return new Promise((resolve) => {
    let output = "";
    let child;
    try {
      child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      resolve(null);
      return;
    }
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.once("error", () => resolve(null));
    child.once("close", (code) => resolve(code === 0 ? output : null));
  });
}
async function runPactl(args) {
  let result = await runCapture("pactl", args);
  if (result === null) result = await runCapture("flatpak-spawn", ["--host", "pactl", ...args]);
  return result;
}
async function runPactlCommand(args) {
  for (const [command, commandArgs] of [["pactl", args], ["flatpak-spawn", ["--host", "pactl", ...args]]]) {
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
async function ensureVirtualInputs() {
  const current = await runPactl(["-f", "json", "list", "sinks"]);
  if (!current) { streamDeck.logger.warn("Cannot inspect PipeWire/PulseAudio sinks; virtual voice-chat inputs were not created."); return; }
  let sinks;
  try { sinks = JSON.parse(current).map((sink) => sink.name); } catch { return; }
  const virtualSinks = [["soundboard_discord", "Soundboard Discord"], ["soundboard_fluxer", "Soundboard Fluxer"]];
  for (const [name, description] of virtualSinks) {
    if (!sinks.includes(name)) {
      const loaded = await runPactlCommand(["load-module", "module-null-sink", "sink_name=" + name, "sink_properties=device.description=" + description.replace(/ /g, "\\ ")]);
      if (!loaded) streamDeck.logger.warn("Could not create virtual audio sink: " + name);
    }
  }
  if (!sinks.includes("soundboard_both")) {
    const loaded = await runPactlCommand(["load-module", "module-combine-sink", "sink_name=soundboard_both", "slaves=soundboard_discord,soundboard_fluxer", "sink_properties=device.description=Soundboard\\ Discord\\ +\\ Fluxer"]);
    if (!loaded) streamDeck.logger.warn("Could not create combined Discord + Fluxer audio sink.");
  }
}
async function listAudioOutputs() {
  await ensureVirtualInputs();
  const output = await runPactl(["-f", "json", "list", "sinks"]);
  if (!output) return [];
  try {
    const friendlyNames = { soundboard_discord: "Discord (virtuelles Mikrofon)", soundboard_fluxer: "Fluxer (virtuelles Mikrofon)", soundboard_both: "Discord + Fluxer (beide Mikrofone)" };
    return JSON.parse(output).map((sink) => ({ name: sink.name, description: friendlyNames[sink.name] || sink.description || sink.name }))
      .filter((sink) => typeof sink.name === "string" && sink.name.length > 0);
  } catch (error) { streamDeck.logger.warn("Could not parse audio output list: " + error); return []; }
}
async function sendFiles(context) {
  await streamDeck.ui.sendToPropertyInspector(context, {
    type: "fileList",
    files: await listMp3s(),
    folder: SOUNDS_DIR
  });
}
async function sendOutputs(context) {
  await streamDeck.ui.sendToPropertyInspector(context, {
    type: "audioOutputs",
    outputs: await listAudioOutputs()
  });
}

class SoundboardAction extends SingletonAction {
  async onKeyDown(ev) {
    const settings = ev.payload.settings || {};
    const file = safeMp3(settings.file);
    if (!file) { await ev.action.showAlert(); return; }
    const fullPath = path.join(SOUNDS_DIR, file);
    try {
      await access(fullPath);
      const volume = Math.max(0, Math.min(100, Number(settings.volume ?? 100)));
      const env = { ...process.env };
      if (typeof settings.output === "string" && settings.output) {
        env.PULSE_SINK = settings.output;
      } else {
        delete env.PULSE_SINK;
      }
      const child = spawn("ffplay", ["-nodisp", "-autoexit", "-loglevel", "error", "-volume", String(volume), fullPath], {
        stdio: "ignore",
        detached: true,
        env
      });
      child.on("error", () => ev.action.showAlert().catch(() => {}));
      child.unref();
    } catch { await ev.action.showAlert(); }
  }
  async onPropertyInspectorDidAppear(ev) {
    await Promise.all([sendFiles(ev.context), sendOutputs(ev.context)]);
  }
  async onSendToPlugin(ev) {
    if (ev.payload?.type === "refreshFiles") await sendFiles(ev.context);
    if (ev.payload?.type === "refreshOutputs") await sendOutputs(ev.context);
    if (ev.payload?.type === "openFolder") {
      try {
        await ensureSoundsDir();
        const openWith = (command, args) => new Promise((resolve) => {
          let settled = false;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            resolve(ok);
          };
          let child;
          try {
            child = spawn(command, args, { stdio: "ignore" });
          } catch {
            finish(false);
            return;
          }
          child.once("error", () => finish(false));
          child.once("close", (code) => finish(code === 0));
        });
        const opened =
          await openWith("xdg-open", [SOUNDS_DIR]) ||
          await openWith("gio", ["open", SOUNDS_DIR]);
        if (!opened) throw new Error("Neither xdg-open nor gio could open the sound folder");
        streamDeck.logger.info(`Opened sound folder: ${SOUNDS_DIR}`);
      } catch (error) {
        streamDeck.logger.error(`Cannot open sound folder ${SOUNDS_DIR}: ${error}`);
        await ev.action?.showAlert?.().catch(() => {});
      }
    }
  }
}

streamDeck.actions.registerAction(new SoundboardAction());
streamDeck.connect();
ensureSoundsDir().catch((error) => streamDeck.logger.error(`Cannot create sound folder: ${error}`));
