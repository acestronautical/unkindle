// Everything the setup page does to a Kobo's drive. A Kobo needs no jailbreak: it unpacks .kobo/KoboRoot.tgz when it starts.
import { applySettings } from "./kindle.js";
import { crc32 } from "./zip.js";

// By the end of .kobo/version, from FBInk's fbink_device_id.c. Only those that somebody has tried.
const MODELS = { 388: "Kobo Libra 2" };
const HOME = ".adds/unkindle";
const APP = ".adds/kuiwi";
const UPDATE = ".kobo/KoboRoot.tgz";
const SETTINGS = `${HOME}/unkindle.conf`;
// Without this one, whatever starts with the Kobo leaves it to Kobo's software.
const START = `${HOME}/start.sh`;

const parse = (text) => Object.fromEntries([...(text || "").matchAll(/^\s*(\w+)\s*=\s*(.*?)\s*$/gm)].map(([, key, value]) => [key, value]));

/** What is on the drive, or null when it is not a Kobo's. */
export async function inspect(drive) {
  const version = await drive.text(".kobo/version");
  if (!version) return null;
  // The first part is the serial number, which stays here.
  const parts = version.trim().split(",");
  const id = Number((parts[5] || "").slice(-3));
  return {
    model: MODELS[id] || null,
    id,
    firmware: parts[2] || null,
    installed: await drive.exists(START),
    version: (await drive.text(`${APP}/assets/version`))?.trim() || null,
    settings: parse(await drive.text(SETTINGS)),
    waiting: await drive.exists(UPDATE),
  };
}

/** What goes where. `files`: { unkindle, app } from readZip. */
export function plan(files) {
  const one = (file, path) => ({ path, size: file.size, crc: file.crc, read: file.read });
  const jobs = [];
  let start, update;
  for (const file of files.unkindle) {
    if (file.path === "KoboRoot.tgz") update = one(file, UPDATE);
    else if (file.path === "unkindle/start.sh") start = one(file, START);
    else if (file.path.startsWith("unkindle/")) jobs.push(one(file, `.adds/${file.path}`));
  }
  for (const file of files.app) if (file.path.startsWith("kuiwi/")) jobs.push(one(file, `.adds/${file.path}`));
  if (!start || !update || !jobs.some((job) => job.path === `${APP}/kuiwi-start`)) throw new Error("The download is not complete.");
  // In this order, so that nothing starts before all of it is there.
  return { jobs, start, update };
}

/** Copies everything, reads it back, and only then has the Kobo start it. `choice`: { stock_wifi }. */
export async function install(drive, choice, files, progress) {
  const { jobs, start, update } = plan(files);
  await drive.remove(START);
  let done = 0;
  const all = jobs.length + 2;
  const copy = async (job) => {
    await drive.write(job.path, await job.read());
    progress("Copying", ++done / (all * 2));
  };
  const check = async (job) => {
    const bytes = await drive.read(job.path);
    if (!bytes || bytes.length !== job.size || crc32(bytes) !== job.crc) {
      await drive.remove(job.path);
      console.error(`${job.path} did not copy correctly`);
      throw new Error("Something did not copy correctly. Please try again.");
    }
    progress("Checking", ++done / (all * 2));
  };
  for (const job of jobs) await copy(job);
  for (const job of jobs) await check(job);
  await drive.write(SETTINGS, applySettings(await drive.text(SETTINGS), { stock_wifi: choice.stock_wifi }));
  await drive.remove(`${HOME}/failed-starts`);
  await drive.remove(`${HOME}/stock-once`);
  for (const job of [start, update]) {
    await copy(job);
    await check(job);
  }
}

/** Takes Unkindle off again. What it put on the Kobo itself goes at the next start, as that no longer finds this folder. */
export async function uninstall(drive, { apps }) {
  await drive.remove(START);
  await drive.remove(HOME);
  if (apps) await drive.remove(APP);
}
