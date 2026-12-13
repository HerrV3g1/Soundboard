import streamDeck, { SingletonAction } from "@elgato/streamdeck";
import { spawn } from "node:child_process";
import { mkdir, readdir, access } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const DATA_ROOT = path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "opendeck", "soundboard");
const SOUNDS_DIR = path.join(DATA_ROOT, "sounds");

async function ensureSoundsDir() {
  await mkdir(SOUNDS_DIR, { recursive: true });
}
async function listMp3s() {
  await ensureSoundsDir();
  return (await readdir(SOUNDS_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && /\\.mp3$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
function safeMp3(name) {
  if (typeof name !== "string" || !/^[^/\\\\]+\\.mp3$/i.test(name) || name === "." || name === "..") return null;
  return name;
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
      const child = spawn("ffplay", ["-nodisp", "-autoexit", "-loglevel", "error", "-volume", String(volume), fullPath], { stdio: "ignore", detached: true });
      child.on("error", () => ev.action.showAlert().catch(() => {}));
      child.unref();
    } catch { await ev.action.showAlert(); }
  }
  async onPropertyInspectorDidAppear(ev) {
    await streamDeck.ui.sendToPropertyInspector(ev.context, { type: "fileList", files: await listMp3s(), folder: SOUNDS_DIR });
  }
  async onSendToPlugin(ev) {
    if (ev.payload?.type === "refreshFiles") {
      await streamDeck.ui.sendToPropertyInspector(ev.context, { type: "fileList", files: await listMp3s(), folder: SOUNDS_DIR });
    }
    if (ev.payload?.type === "openFolder") {
      try {
        await ensureSoundsDir();
        // Wait for the opener to report success. A spawn "error" event alone
        // does not catch commands such as xdg-open exiting with a non-zero code.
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
        if (!opened) {
          throw new Error("Neither xdg-open nor gio could open the sound folder");
        }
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
