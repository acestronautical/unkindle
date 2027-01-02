// Everything the setup page does to a Kobo's drive. A Kobo needs no jailbreak: it unpacks .kobo/KoboRoot.tgz when it starts.
import { applySettings, readChoices, saveChoices, writeVerified } from "./drive.js";
import { matchesFile, requireFiles, requireKuiwi } from "./zip.js";

// The end of .kobo/version, from FBInk's fbink.h. Recognition does not imply support.
export const MODELS = {
  300: "Touch A", 310: "Touch A/B", 320: "Touch C", 330: "Glo", 340: "Mini",
  350: "Aura HD", 360: "Aura", 370: "Aura H2O", 371: "Glo HD", 372: "Touch 2.0",
  373: "Aura One", 374: "Aura H2O Edition 2", 375: "Aura Edition 2", 376: "Clara HD",
  377: "Forma", 378: "Aura H2O Edition 2 (rev. 2)", 379: "Aura Edition 2 (rev. 2)",
  380: "Forma 32GB", 381: "Aura One Limited Edition", 382: "Nia", 383: "Sage",
  384: "Libra H2O", 386: "Clara 2E", 387: "Elipsa", 388: "Libra 2", 389: "Elipsa 2E",
  390: "Libra Colour", 391: "Clara BW", 393: "Clara Colour", 395: "Clara BW (TPV)",
};
export const TOLINO = { 690: "Tolino Vision Color", 691: "Tolino Shine 5", 693: "Tolino Shine Color" };
export const OLDER_TOLINO = {
  "Tolino Shine 2HD": "shine2", "Tolino Vision": "vision", "Tolino Shine 3": "loki",
  "Tolino Epos 2": "freya", "Tolino Epos 3": "rigel", "Tolino Vision 5": "arya",
};
const HOME = ".adds/unkindle";
const APP = ".adds/kuiwi";
const UPDATE = ".kobo/KoboRoot.tgz";
const SETTINGS = `${HOME}/unkindle.conf`;
// Without this one, whatever starts with the Kobo leaves it to Kobo's software.
const START = `${HOME}/start.sh`;

const parse = (text) => Object.fromEntries([...(text || "").matchAll(/^\s*(\w+)\s*=\s*(.*?)\s*$/gm)].map(([, key, value]) => [key, value]));

export async function identify(drive) {
  const version = await drive.text(".kobo/version");
  if (version == null) {
    // Android Tolinos can expose their library but not a model UUID.
    if (await drive.hasFolder(".tolino")) return { tolino: true, model: "Possible Tolino", familyOnly: true };
    return null;
  }
  // The first part is the serial number, which stays here.
  const parts = version.trim().split(",");
  if (!/^\d+(?:\.\d+)+$/.test(parts[2]) || !/^00000000-0000-0000-0000-000000000\d{3}$/.test(parts[5])) {
    throw new Error("The Kobo version file is incomplete or invalid. Reconnect the reader and choose its drive again.");
  }
  const id = Number(parts[5].slice(-3));
  if (!(id in TOLINO) && (await drive.hasFolder(".tolino") || [671, 675, 676, 677, 683, 684].includes(id))) {
    return { tolino: true, model: "Possible Tolino", familyOnly: true };
  }
  return {
    model: TOLINO[id] || (MODELS[id] ? `Kobo ${MODELS[id]}` : null),
    tolino: id in TOLINO,
    id,
    firmware: parts[2] || null,
  };
}

export function support(id, sunxi) {
  return {
    tested: id === 388,
    display: id === 383 || id === 387 ? (sunxi === "experimental" ? "experimental" : "unsupported") : "standard",
  };
}

/** What is on the drive, or null when it is not a Kobo's. */
export async function inspect(drive, sunxi) {
  const reader = await identify(drive);
  if (!reader || reader.tolino) return reader;
  return {
    ...reader,
    ...support(reader.id, sunxi),
    installed: await drive.exists(START),
    version: (await drive.text(`${APP}/assets/version`))?.trim() || null,
    settings: parse(await drive.text(SETTINGS)),
    ...await readChoices(drive, APP),
    waiting: await drive.exists(UPDATE),
  };
}

/** What goes where. `files`: { unkindle, app } from readZip. */
export function plan(files) {
  requireFiles(files.unkindle, ["KoboRoot.tgz", "unkindle/start.sh", "unkindle/unkindle.conf", "unkindle/unkindle.sh"]);
  requireKuiwi(files.app || []);
  const one = (file, path) => ({ path, size: file.size, crc: file.crc, read: file.read });
  const jobs = [];
  let start, update;
  for (const file of files.unkindle) {
    if (file.path === "KoboRoot.tgz") update = one(file, UPDATE);
    else if (file.path === "unkindle/start.sh") start = one(file, START);
    else if (file.path.startsWith("unkindle/")) jobs.push(one(file, `.adds/${file.path}`));
  }
  for (const file of files.app) if (file.path.startsWith("kuiwi/")) jobs.push(one(file, `.adds/${file.path}`));
  // In this order, so that nothing starts before all of it is there.
  return { jobs, start, update };
}

/** Copies everything, reads it back, and only then has the Kobo start it. `choice`: { stock_wifi, updates, clock }. */
export async function install(drive, choice, files, progress) {
  const { jobs, start, update } = plan(files);
  // The downloaded archive may differ from the version advertised when setup opened.
  const marker = files.app.find((file) => file.path === "kuiwi/assets/sunxi");
  const found = await inspect(drive, marker && new TextDecoder().decode(await marker.read()).trim());
  if (!found) throw new Error("Could not identify the Kobo. Reconnect it and choose the KOBOeReader drive.");
  if (found.tolino) throw new Error(`${found.model} needs a different startup package. Nothing was changed.`);
  if (found.display === "unsupported") throw new Error(`This download doesn’t support the ${found.model} screen. Nothing was changed.`);
  if (found.waiting) throw new Error("A Kobo update is already waiting. Restart your Kobo before trying again.");
  await drive.remove(START);
  let done = 0;
  const all = jobs.length + 2;
  const copy = async (job) => {
    await drive.write(job.path, await job.read());
    progress("Copying", ++done / (all * 2));
  };
  const check = async (job) => {
    const bytes = await drive.read(job.path);
    if (!matchesFile(job, bytes)) {
      await drive.remove(job.path);
      console.error(`${job.path} did not copy correctly`);
      throw new Error("Something did not copy correctly. Please try again.");
    }
    progress("Checking", ++done / (all * 2));
  };
  for (const job of jobs) await copy(job);
  for (const job of jobs) await check(job);
  await writeVerified(drive, SETTINGS, applySettings(await drive.text(SETTINGS), { stock_wifi: choice.stock_wifi }));
  await saveChoices(drive, APP, choice);
  await drive.remove(`${HOME}/failed-starts`);
  await drive.remove(`${HOME}/stock-once`);
  try {
    for (const job of [start, update]) {
      await copy(job);
      await check(job);
    }
  } catch (error) {
    await drive.remove(START);
    await drive.remove(UPDATE);
    throw error;
  }
}

/** Takes Unkindle off again. What it put on the Kobo itself goes at the next start, as that no longer finds this folder. */
export async function uninstall(drive, { apps }) {
  await drive.remove(START);
  await drive.remove(HOME);
  if (apps) await drive.remove(APP);
}
