// Everything the setup page does to a Kindle's drive.
import { applySettings, readChoices, saveChoices, writeVerified } from "./drive.js";
import { FIVE_WAY, MODELS, PROVISIONAL } from "./models.js";
import { matchesFile, requireFiles, requireKuiwi } from "./zip.js";

// Its libraries changed type here, so apps that use them need another build before it.
const NEW_LIBRARIES = "5.16.3";
// Someone has read on these with it.
export const KUIWI_WORKS = ["Voyage", "Oasis 3"];
// These are close to them.
const KUIWI_SHOULD = ["Paperwhite 3", "Paperwhite 4", "Oasis 2"];
/** How sure it is that Kuiwi works on this model: "works", "should" or "may". */
export function kuiwiOn(check) {
  const model = modelName(check?.model)?.replace("Kindle ", "");
  return KUIWI_WORKS.includes(model) ? "works" : KUIWI_SHOULD.includes(model) ? "should" : "may";
}
export const APPS = {
  kuiwi: {
    name: "Kuiwi", folder: "kuiwi", close: "tap Connect when it asks", reads: ["epub", "mobi", "azw", "azw3", "prc", "fb2", "md", "pdf", "cbz", "cbr", "cbt"],
  },
  verso: { name: "Verso", folder: "verso", close: "tap the arrow icon at the top right of its home screen", reads: ["epub", "fb2", "pdf", "cbz", "cbt", "md"] },
  koreader: {
    name: "KOReader", folder: "koreader", close: "tap near the top of the screen for the menu, open its last tab, then choose Exit",
    reads: ["epub", "fb2", "pdf", "cbz", "cbt", "md", "mobi", "azw", "azw3", "prc", "djvu", "docx", "rtf"],
  },
};
const CHECK_FILE = "unkindle-check.txt";

export function atLeast(version, minimum) {
  const [a, b] = [version, minimum].map((v) => v.split(".").map(Number));
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return true;
}

/** The model for the three characters check.sh reports, such as 0WL. */
export function modelName(code) {
  if (!/^(?:[0-9A-F]{2}|[0-9A-HJ-NP-X]{3})$/.test(code)) return null;
  const tentative = Object.entries(PROVISIONAL).find(([, codes]) => codes.includes(code));
  if (tentative) return `Kindle ${tentative[0]} (provisional: ${code})`;
  const legacy = Object.entries(FIVE_WAY).find(([, codes]) => codes.includes(code));
  if (legacy) return `Kindle ${legacy[0]}`;
  const digits = "0123456789ABCDEFGHJKLMNPQRSTUVWX";
  let id = 0;
  for (const c of code || "") {
    if (!digits.includes(c)) return null;
    id = id * (code.length === 2 ? 16 : 32) + digits.indexOf(c);
  }
  const found = Object.entries(MODELS).find(([, ids]) => ids.includes(id));
  return found ? `Kindle ${found[0]}` : null;
}

function parsePairs(text) {
  return Object.fromEntries(
    (text || "").split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => {
      const at = l.indexOf("=");
      return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
    }),
  );
}

export async function isKindle(drive) {
  return await drive.hasFolder("documents") && await drive.hasFolder("system");
}

export async function identity(drive) {
  const version = (await drive.text("system/version.txt"))?.match(/\bKindle (\d+(?:\.\d+)+)\b/)?.[1];
  const note = parsePairs(await drive.text(CHECK_FILE));
  const check = note.unkindle_check === "1" && note.done === "yes" ? note : null;
  const installed = await drive.exists("unkindle/unkindle.sh");
  return {
    firmware: version || check?.firmware || null,
    check, installed,
    uncertain: !version && !check && !installed && !(await drive.text("emergency.sh"))?.includes("Checks a Kindle for Unkindle"),
  };
}

/** What is on the drive, or null when it is not a Kindle's. */
export async function inspect(drive) {
  if (!(await isKindle(drive))) return null;
  const startup = await drive.text("emergency.sh");
  return {
    ...await identity(drive),
    startup: !startup ? "none"
      : startup.includes("Starts Unkindle") ? "unkindle"
      : startup.includes("Checks a Kindle for Unkindle") ? "check"
      : "other",
    kuiwi: (await drive.text("kuiwi/assets/version"))?.trim() || null,
    settings: parsePairs(await drive.text("unkindle/unkindle.conf")),
    ...await readChoices(drive, APPS.kuiwi.folder),
  };
}

const BOOKS = new Set([...APPS.koreader.reads, "kfx", "azw8", "kpf"]);

/** How many books of each format are on the Kindle, such as { mobi: 5 }. */
export async function countBooks(drive) {
  const counts = {};
  const walk = async (dir) => {
    for await (const [name, entry] of dir.entries()) {
      if (name.startsWith(".")) continue;
      if (entry.kind === "directory") {
        // .sdr folders hold reading data, and dictionaries are not for reading.
        if (!name.endsWith(".sdr") && name !== "dictionaries") await walk(entry);
        continue;
      }
      const format = name.split(".").pop().toLowerCase();
      if (BOOKS.has(format)) counts[format] = (counts[format] || 0) + 1;
    }
  };
  await walk(await drive.folder(["documents"]));
  return counts;
}

/** The books in `counts` that `app` cannot open: { total, unread, formats }. */
export function unreadable(counts, app) {
  const reads = APPS[app]?.reads;
  const entries = Object.entries(counts);
  const missed = reads ? entries.filter(([format]) => !reads.includes(format)) : [];
  const sum = (list) => list.reduce((n, [, count]) => n + count, 0);
  return { total: sum(entries), unread: sum(missed), formats: missed.map(([format]) => format.toUpperCase()) };
}

/** Reasons this Kindle cannot run Unkindle, in words for its owner. */
export function problems(check) {
  const found = [];
  if (Object.values(FIVE_WAY).some((codes) => codes.includes(check.model))) {
    found.push("Five-way navigation is in development. This installer doesn’t support startup or recovery on this Kindle.");
  }
  if (check.mtp === "yes") found.push("This Kindle connects as a portable device instead of a USB drive. Setup needs a drive to install Unkindle or switch back.");
  if (check.neon === "no") found.push("This Kindle’s processor is missing a feature needed to run this version of Unkindle.");
  if (check.chpst !== "yes" || check.interface_job !== "yes") found.push("This Kindle's system is laid out differently from the ones Unkindle knows.");
  return found;
}

/** Whether its firewall cannot tell programs apart, so that Wi-Fi opens only once Amazon's software is closed. */
export const sharesWifi = (check) => check?.firewall === "no";

/** The download with `app` for this firmware. */
export function appFile(app, firmware) {
  return app === "koreader" && firmware && !atLeast(firmware, NEW_LIBRARIES) ? "koreader-older" : app;
}

const find = (files, path) => files.find((f) => f.path === path) || Promise.reject(new Error(`${path} is missing from the download`));

export async function writeCheck(drive, unkindle) {
  await drive.remove(CHECK_FILE);
  await drive.write("emergency.sh", await (await find(unkindle, "unkindle/check.sh")).read());
}

const quote = (s) => `'${s.replaceAll("'", `'\\''`)}'`;

export function customApp({ name, folder, command }) {
  const process = command.split("/").pop();
  return `# Written by the setup page.
APP_NAME=${quote(name)}
APP_DIR="$US"/${quote(folder)}
APP_CMD=${quote(`./${command}`)}
APP_PROCESS=${quote(process)}
APP_LOG="$APP_DIR/unkindle-app.log"
APP_RESTART_CODES=""
`;
}

/**
 * Copies Unkindle and the app, reads everything back, and only then sets it to start.
 * `choice`: { app, strip, network, bluetooth, updates, clock, every, custom }. `files`: { unkindle, app } from readZip.
 */
export async function install(drive, choice, files, progress) {
  requireFiles(files.unkindle, ["unkindle/autostart.sh", "unkindle/unkindle.conf", "unkindle/unkindle.sh"]);
  if (choice.app === "kuiwi") requireKuiwi(files.app || []);
  const folder = APPS[choice.app]?.folder;
  const jobs = [
    ...files.unkindle.filter((f) => f.path !== "unkindle/unkindle.conf"),
    // Only the app's own folder: its library icons and menus are for the stock interface.
    ...(files.app || []).filter((f) => f.path.startsWith(`${folder}/`)),
  ];
  // Nothing may start while files are half copied.
  await drive.remove("emergency.sh");
  let done = 0;
  const step = (what) => progress(what, ++done / (jobs.length * 2));
  for (const job of jobs) {
    await drive.write(job.path, await job.read());
    step("Copying");
  }
  for (const job of jobs) {
    const bytes = await drive.read(job.path);
    if (!matchesFile(job, bytes)) {
      throw new Error(`${job.path} did not copy correctly. Nothing was set to start. Please try again.`);
    }
    step("Checking");
  }
  const template = new TextDecoder().decode(await (await find(files.unkindle, "unkindle/unkindle.conf")).read());
  await writeVerified(drive, "unkindle/unkindle.conf", applySettings(template, {
    app: choice.app,
    strip: choice.strip,
    network: choice.network,
    also_stop: choice.bluetooth ? "" : "btfd",
  }));
  if (choice.app === "kuiwi") await saveChoices(drive, folder, choice);
  if (choice.app === "custom") await writeVerified(drive, "unkindle/apps/custom.sh", customApp(choice.custom));
  await drive.remove("unkindle/failed-starts");
  await drive.remove("unkindle/start-once");
  if (!choice.every) await drive.write("unkindle/start-once", "");
  await writeVerified(drive, "emergency.sh", await (await find(files.unkindle, "unkindle/autostart.sh")).read());
  await drive.remove(CHECK_FILE);
}

/** Takes Unkindle off again. Books are never touched; the apps hold reading data, so they go only if asked. */
export async function uninstall(drive, { apps }) {
  const { startup } = await inspect(drive);
  const paths = ["unkindle", CHECK_FILE, "WIFI_NO_NET_PROBE", "UNKINDLE_OFF"];
  if (startup === "unkindle" || startup === "check") paths.unshift("emergency.sh");
  if (apps) paths.push(...Object.values(APPS).map((app) => app.folder));
  // Macs put a ._ file beside everything a browser copies to the drive.
  for (const path of paths) for (const name of [path, `._${path}`]) await drive.remove(name);
}
