import { Drive } from "./drive.js";
import { detect } from "./reader.js";
import { searchModels } from "./compatibility.js";
import {
  APPS, appFile, atLeast, countBooks, inspect, install, kuiwiOn, modelName, sharesWifi, problems, uninstall, unreadable, writeCheck,
} from "./kindle.js";
import * as kobo from "./kobo.js";
import { readZip } from "./zip.js";
import { demoKindle, demoKobo, demoRestart } from "./demo.js";

const demo = new URLSearchParams(location.search).has("demo");
// Which versions there are. Kobos are only offered once there is a Kuiwi for them.
const newest = await fetch("files/versions.json").then((reply) => (reply.ok ? reply.json() : {})).catch(() => ({}));
const offerKobo = "kuiwi-kobo" in newest;
let brand = offerKobo && new URLSearchParams(location.search).has("kobo") ? "Kobo" : "Kindle";
const REPO = "https://github.com/acestronautical/unkindle";
const JAILBREAK = "https://kindlemodding.org/jailbreaking/";
const STEPS = [demo ? "Start" : "Connect", demo ? "Connect" : "Review", "Check", "Choose", "Install", "First start"];
const TOLINO_STEPS = ["Connect", "Check"];
const $ = (selector) => document.querySelector(selector);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let drive = null;
let kindle = null;
const choice = {
  app: "kuiwi", strip: "full", network: "app", bluetooth: true, updates: false, clock: false, every: true,
  custom: { name: "", folder: "", command: "" },
};

/** Shows a screen. `buttons` are [label, action, style]; an action that throws has its message shown. */
function show(step, html, buttons = [], steps = STEPS) {
  $("#position").textContent = `${demo ? "Practice · " : ""}${steps === TOLINO_STEPS ? "Tolino" : brand} · ${step + 1} of ${steps.length}`;
  $("#steps").innerHTML = steps.map((name, i) =>
    `<li class="${i < step ? "done" : ""}"${i === step ? ' aria-current="step"' : ""}><span>${i + 1}</span>${name}</li>`).join("");
  $("#screen").innerHTML = `${html}<p class="error" role="alert" hidden></p><div class="buttons"></div>`;
  for (const [label, action, style] of buttons) {
    const button = document.createElement("button");
    button.textContent = label;
    if (style) button.className = style;
    button.onclick = async () => {
      const all = [...document.querySelectorAll(".buttons button")];
      const before = all.map((b) => b.disabled);
      all.forEach((b) => (b.disabled = true));
      $(".error").hidden = true;
      try {
        await action();
      } catch (e) {
        console.error(e);
        if (e.name !== "AbortError") fail(e);
      }
      if (button.isConnected) all.forEach((b, i) => (b.disabled = before[i]));
    };
    $(".buttons").append(button);
  }
  window.scrollTo(0, 0);
  $("#screen").focus({ preventScroll: true });
}

function fail(e) {
  const gone = ["NotFoundError", "InvalidStateError", "NotReadableError"].includes(e.name);
  $(".error").textContent = gone
    ? `The ${brand}'s drive is not there. Plug it in, wait for the drive to appear, and try again.`
    : e.name === "NotAllowedError" ? `The browser was not given access to the ${brand}'s drive. Please try again and allow it.`
    : e.name === "QuotaExceededError" ? `There is not enough free space on the ${brand}. Remove a few books and try again.`
    : e.message;
  $(".error").hidden = false;
}

const downloads = {};
async function download(name) {
  downloads[name] ??= (async () => {
    const reply = await fetch(`files/${name}.zip`);
    if (!reply.ok) throw new Error(`Could not download ${name}. Check your connection and try again.`);
    return readZip(await reply.arrayBuffer());
  })();
  try {
    return await downloads[name];
  } catch (e) {
    delete downloads[name];
    throw e;
  }
}

/** What an update to Kuiwi changes, in words. `now` is nothing for versions that did not say. */
function versions(file, now) {
  const next = newest[file];
  if (!next) return "";
  if (now === next) return `<p>You have the newest Kuiwi, <strong>${esc(next)}</strong>.</p>`;
  return `<p>Kuiwi ${esc(now || "(an earlier version)")} → <strong>${esc(next)}</strong></p>`;
}

function start() {
  drive = kindle = null;
  if (demo) return review();
  brand = "reader";
  const supported = "showDirectoryPicker" in window;
  show(0, `
    <h1>Connect your reader</h1>
    <p>Unkindle opens Kuiwi’s library instead of the usual home screen. The original software stays installed.</p>
    <p>Plug in your reader with a USB data cable. On Kobo, tap <strong>Connect</strong>.</p>
    <p>Choose the <strong>Kindle</strong> or <strong>KOBOeReader</strong> drive itself, not a folder inside it.
      Unkindle will recognize your reader without changing anything.</p>
    ${supported ? "" : `<div class="box">Open this page in Chrome or Edge on a computer to choose a drive.
      <a href="files/by-hand-kuiwi.zip">Download Unkindle with Kuiwi for manual Kindle setup</a>.</div>`}
    <details>
      <summary>Check compatibility before connecting</summary>
      <label for="models">Search by model, generation, short model code or codename</label>
      <input type="search" id="models" placeholder="Try Paperwhite 5, 0WL, Libra 2 or cadmus" autocomplete="off">
      <p class="soft">Don’t enter a serial number. Search stays in this browser and doesn’t select a drive.</p>
      <p id="matches" role="status"></p>
      <ul id="readers" tabindex="0" aria-label="Matching readers"></ul>
      <p>Setup needs a writable USB drive. Kindles also need a <a href="${JAILBREAK}" target="_blank" rel="noopener">jailbreak</a>.
        <a href="guide.html" target="_blank" rel="noopener">Requirements and recovery</a></p>
    </details>
    <details><summary>Updating or uninstalling?</summary>
      <p>Choose the drive first, then select setup or removal. In Kuiwi, ${APPS.kuiwi.close}. In Verso, ${APPS.verso.close}. In KOReader, ${APPS.koreader.close}.</p>
    </details>
    <p><a href="guide.html#usb" target="_blank" rel="noopener">Can’t find the drive?</a></p>
    <p>Practise with a <a href="?demo">virtual Kindle</a>${offerKobo ? ` or <a href="?demo&amp;kobo">virtual Kobo</a>` : ""}, or
      <a href="https://acestronautical.github.io/kuiwi/demo/" target="_blank" rel="noopener">try reading in Kuiwi</a>.</p>`,
  supported ? [["Choose your reader", async () => {
    const picked = new Drive(await window.showDirectoryPicker({ id: "reader", mode: "read" }));
    const detected = await detect(picked);
    if (detected.brand === "Tolino") return koboPick(false, true, picked);
    if (detected.brand === "Kobo" && !offerKobo) throw new Error("Kobo setup is unavailable in this build. Nothing was changed.");
    brand = detected.brand;
    review(picked, detected);
  }, "main"]] : []);
  const search = $("#models");
  function updateMatches() {
    const results = searchModels(search.value, newest);
    $("#matches").textContent = results.length ? `${results.length} matching ${results.length === 1 ? "reader" : "readers"}` :
      "No match. Unlisted touchscreen Kindles and Kobos are welcome. Choose your drive to run the checks.";
    $("#readers").innerHTML = results.map(({ name, status }) => `<li><strong>${esc(name)}</strong> — ${esc(status)}</li>`).join("");
    $("#readers").hidden = !results.length;
    $("#readers").scrollTop = 0;
  }
  search.oninput = updateMatches;
  updateMatches();
}

function review(picked, detected) {
  const isKobo = brand === "Kobo";
  async function proceed(back = false) {
    if (demo) return connect(back);
    if (await picked.root.requestPermission({ mode: "readwrite" }) !== "granted") {
      throw new Error("Allow write access to continue. Nothing was changed.");
    }
    const current = await detect(picked);
    if (current.brand !== brand || current.id !== detected.id || current.model !== detected.model || current.uncertain !== detected.uncertain) {
      throw new Error("The reader changed. Go back and choose its drive again.");
    }
    if (isKobo) return koboPick(back, false, picked);
    await pick(picked);
    if (back && !kindle.installed) notInstalled();
  }
  show(demo ? 0 : 1, `
    <h1>Set up your ${brand}</h1>
    ${demo ? "" : detected.uncertain ? `<div class="box warn">This drive has documents and system folders, but no Kindle version or completed check was found.
      <label class="check"><input type="checkbox" id="confirm-drive"><span>I’ve checked that this is my Kindle’s USB drive, not a backup or another folder.</span></label></div>` :
      `<div class="box">Detected: <strong>${esc(detected.model || (isKobo ? `Kobo (model ${detected.id})` : "Kindle"))}</strong>${detected.firmware ? ` · Software ${esc(detected.firmware)}` : ""}.
        ${!isKobo && !detected.model ? "The jailbreak check can identify the exact model." : "Check that this matches your reader."}</div>`}
    <p>When you turn on your ${brand}, Unkindle opens Kuiwi’s library instead of ${isKobo ? "Kobo’s" : "Amazon’s"} home screen.
      The original software stays installed. <a href="guide.html#switch-back" target="_blank" rel="noopener">How to switch back</a></p>
    ${demo ? `<div class="box"><strong>Practice setup.</strong> This virtual ${brand} stays in your browser. Nothing is written to your reader.</div>`
      : `<p>Allow write access to continue. Nothing is installed or removed until you confirm.</p>`}
    <details>
      <summary>How does it work?</summary>
      <p>Your ${brand} starts its original operating system. Unkindle stops the built-in reading software and related background programs.
        If the replacement crashes three times in quick succession, Unkindle brings back the original home screen.</p>
      ${isKobo ? `<p>Under <strong>More settings</strong>, you can choose whether Kobo’s own software can use Wi-Fi.</p>`
        : `<p>Kuiwi is the default. You can choose KOReader or Verso under <strong>More settings</strong>.</p>
           <p>Unkindle limits which apps can go online. Amazon’s software can use Wi-Fi before Unkindle starts. To stay offline during startup, turn on airplane mode before restarting.</p>`}
    </details>
    <h2>Before setup</h2>
    <ul>
      <li>Setup has been tested on ${isKobo ? "Kobo Libra 2 and Kobo Forma" : "Kindle Oasis 3 (2019) and Kindle Voyage"}. Other touchscreen models are welcome. Please report what worked or where you got stuck.</li>
      ${isKobo ? `<li>No jailbreak needed. Finish any pending Kobo update first.</li>
        <li>${newest.sunxi === "experimental" ? "Screen support for the Sage and original Elipsa is experimental." : "Keep the original software on the Sage and original Elipsa. This build doesn’t support their screens."}</li>`
        : `<li>You need a <a href="${JAILBREAK}" target="_blank" rel="noopener">jailbroken Kindle</a>. You can run the checks even if your model isn’t listed.</li>
        <li>Turn off the <strong>passcode</strong>. Only Amazon’s interface can ask for it.</li>`}
      <li>Back up important files. Use a USB data cable so your ${brand} appears as a writable drive.</li>
    </ul>
    <label class="check"><input type="checkbox" id="agree"><span>I understand that setup is experimental and changes how my ${brand} starts.</span></label>`,
  [[`Set up my ${brand}`, () => proceed(), "main"], ["Uninstall Unkindle", () => proceed(true)],
    ...(demo ? [] : [["Choose another reader", start]])]);
  const confirm = $("#confirm-drive");
  const [setup, remove] = document.querySelectorAll(".buttons button");
  function updateButtons() {
    remove.disabled = !!confirm && !confirm.checked;
    setup.disabled = remove.disabled || !$("#agree").checked;
  }
  $("#agree").onchange = updateButtons;
  if (confirm) confirm.onchange = updateButtons;
  updateButtons();
}

async function pick(picked) {
  if (!picked) {
    picked = new Drive(demo ? await demoKindle() : await window.showDirectoryPicker({ id: "kindle", mode: "readwrite" }));
    const reader = await detect(picked);
    if (reader.brand !== "Kindle") throw new Error("Choose the Kindle’s drive to continue.");
    if (reader.uncertain) {
      review(picked, reader);
      return false;
    }
  }
  const found = await inspect(picked);
  if (!found) {
    throw new Error(`"${picked.root.name}" does not look like a Kindle. Choose the drive itself, usually called "Kindle", not a folder inside it.`);
  }
  drive = picked;
  kindle = found;
  // An update leaves these as they are, unless someone changes them.
  ({ updates: choice.updates, clock: choice.clock } = found);
  await route();
  return true;
}

/** `back`: to uninstall or change Unkindle, not to set it up. */
function connect(back = false) {
  if (!demo) return start();
  const isKobo = brand === "Kobo";
  const disk = isKobo ? "KOBOeReader" : "Kindle";
  show(1, `
    <h1>${back ? "Uninstall Unkindle" : `Connect your ${brand}`}</h1>
    ${back ? `<p>Connect your ${brand} first. Nothing is removed until you confirm on the next screen.</p>` : ""}
    <ol>
      <li>Wake your ${brand} and plug it into this computer.${isKobo ? " Tap <strong>Connect</strong> on the Kobo." : ""}</li>
      ${back && !isKobo ? `<li><strong>Connect from your reading app.</strong> In Kuiwi, ${APPS.kuiwi.close}. In Verso, tap <strong>Exit to connect to computer</strong> when it asks, or ${APPS.verso.close}. In KOReader,
        ${APPS.koreader.close}.</li>` : ""}
      <li>Wait for the <strong>${disk}</strong> drive to appear.</li>
      <li>Click <strong>Choose the ${brand}</strong>, select the drive itself and allow this page to write to it.</li>
    </ol>
    <details>
      <summary>It does not appear as a drive</summary>
      <ul>
        <li>Try another cable. Many only charge.</li>
        <li>Setup needs the actual drive, not a folder copied to your computer.</li>
      </ul>
      <p><a href="guide.html#usb" target="_blank" rel="noopener">More help connecting your reader</a></p>
    </details>`,
  [[`Choose the ${brand}`, async () => {
    if (isKobo) return koboPick(back);
    await pick();
    if (back && !kindle.installed) notInstalled();
  }, "main"], ["Back", start]]);
}

function notInstalled() {
  show(1, `
    <h1>Unkindle is not on this ${brand}</h1>
    <p>There is nothing to uninstall. Eject the drive before unplugging your ${brand}.</p>
    <p>If the original home screen doesn’t appear, see the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a>.</p>`,
  [[`Choose another ${brand}`, () => connect(true), "main"], ["Back", start]]);
}

/** Goes to wherever this Kindle has got to. */
async function route() {
  if (kindle.check) return results();
  if (kindle.installed) return manage();
  return kindle.startup === "check" ? waitForCheck() : beforeCheck();
}

function beforeCheck() {
  if (kindle.startup === "other") {
    return show(2, `
      <h1>Something else starts with this Kindle</h1>
      <p>There is already a file called <code>emergency.sh</code> on the drive, and Unkindle did not put it there. It may belong
        to another tool, so this page will not replace it.</p>
      <p>If you know you do not need it, move it off the Kindle and try again.</p>`,
    [["Try again", pick, "main"]]);
  }
  show(2, `
    <h1>Check the jailbreak</h1>
    <p>Found a Kindle${kindle.firmware ? ` running software version <strong>${esc(kindle.firmware)}</strong>` : ""}.</p>
    <p>Next, this page puts one small test file on it. When the Kindle restarts, a working jailbreak runs that file. It notes
      which model you have and whether Unkindle can work on it, then deletes itself.</p>
    <p class="soft">The note stays on your Kindle and does not include its serial number.</p>`,
  [["Add the test file", async () => {
    await writeCheck(drive, await download("unkindle"));
    waitForCheck();
  }, "main"]]);
}

const PLUGGED_IN = " With it plugged in, Unkindle cannot start.";
const restartSteps = `
  <li><strong>Eject</strong> the Kindle's drive on your computer, then <strong>unplug the cable</strong>.${PLUGGED_IN}</li>
  <li>Hold the power button for about <strong>40 seconds</strong>, until the Kindle restarts. If a menu appears, keep holding.</li>`;

function waitForCheck() {
  show(2, `
    <h1>Restart the Kindle</h1>
    <ol>
      ${restartSteps}
      <li>Wait until the home screen has been up for <strong>30 seconds</strong>.</li>
      <li>Plug it back in, wait for the drive, then click the button and choose it again.</li>
    </ol>
    ${demo ? `<p class="soft">In the demo, the button restarts the pretend Kindle for you.</p>` : ""}`,
  [["I have done that", async () => {
    if (demo) await demoRestart();
    if (await pick() && !kindle.check) notJailbroken();
  }, "main"]]);
}

function notJailbroken() {
  show(2, `
    <h1>The test file did not run</h1>
    <p>Either the Kindle was not fully restarted, or it is not jailbroken in a way Unkindle can use.</p>
    <ul>
      <li>If the screen never went blank or showed the startup picture, hold the power button for longer and try again.</li>
      <li>If it did restart, wait a full minute on the home screen before plugging in.</li>
      <li>If it still does not work, follow a <a href="${JAILBREAK}" target="_blank" rel="noopener">jailbreak guide</a>, including
        its hotfix step, then come back.</li>
    </ul>`,
  [["Try the restart again", waitForCheck, "main"], ["Remove the test file", async () => {
    await uninstall(drive, { apps: false });
    start();
  }]]);
}

function results() {
  const { check } = kindle;
  const found = problems(check);
  const model = modelName(check.model);
  const tested = kuiwiOn(check) === "works" && check.firmware && atLeast(check.firmware, "5.12.2.2");
  if (found.length) {
    return show(2, `
      <h1>Unkindle will not work on this Kindle</h1>
      <ul>${found.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <p>The jailbreak itself is fine, and nothing was changed. A report helps me decide which Kindles to work on next.</p>`,
    [...(demo ? [] : [["Review a report", () => report(false)]]), ["Remove the test note", async () => {
      await uninstall(drive, { apps: false });
      start();
    }]]);
  }
  show(2, `
    <h1>Your Kindle passed the checks</h1>
    <ul class="results">
      <li><span>✓</span><span>${esc(model || "Unknown model")}, software version ${esc(check.firmware || "unknown")}</span></li>
      <li><span>✓</span><span>The jailbreak works</span></li>
      <li><span>✓</span><span>Amazon's software can be stopped and blocked</span></li>
    </ul>
    ${tested ? "" : `<div class="box"><p>This model or software version is unverified. Kuiwi needs a touchscreen and may not start. Read the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a> before continuing. Please tell me how it goes, even if it works.</p></div>`}
    ${check.passcode === "yes" ? `<div class="box warn"><p><strong>Turn off the passcode before you restart.</strong> On the Kindle, go to
      Settings, then Device Options, then Device Passcode. Unkindle does not start while one is set.</p></div>` : ""}`,
  [["Continue", choose, "main"]]);
}

function manage() {
  const app = APPS[kindle.settings.app]?.name || kindle.settings.app || "an app";
  const on = kindle.startup === "unkindle";
  show(3, `
    <h1>Unkindle is on this Kindle</h1>
    <p>Selected app: <strong>${esc(app)}</strong>. Automatic startup is <strong>${on ? "on" : "off"}</strong>.</p>
    ${kindle.settings.app === "kuiwi" ? versions("kuiwi", kindle.kuiwi) : ""}
    <label class="check"><input type="checkbox" id="apps"><span>When uninstalling, delete Kuiwi, Verso and KOReader too</span>
      <small>This also deletes your highlights, notes and reading positions. Your books stay either way.</small></label>`,
  [["Change or update", () => {
    const s = kindle.settings;
    if (APPS[s.app]) choice.app = s.app;
    if (["light", "standard", "full"].includes(s.strip)) choice.strip = s.strip;
    if (["app", "off"].includes(s.network)) choice.network = s.network;
    choice.bluetooth = !(s.also_stop || "").split(/\s+/).includes("btfd");
    choose();
  }, "main"], ["Uninstall Unkindle", async () => {
    await uninstall(drive, { apps: $("#apps").checked });
    removed();
  }]]);
}

function removed() {
  show(5, `
    <h1>Unkindle is uninstalled</h1>
    <p>Restart the Kindle to finish.</p>
    <ol>${restartSteps.replace(PLUGGED_IN, "")}<li>The Kindle starts with Amazon's software, as it did before Unkindle.</li></ol>`,
  [["Finish", start, "main"]]);
}

const radio = (name, value, title, note) => `
  <label><input type="radio" name="${name}" value="${value}"${choice[name] === value ? " checked" : ""}><span>${title}</span><small>${note}</small></label>`;

const onlineBoxes = ({ updates, clock }) => `
  <div id="for-kuiwi">
    <label class="check"><input type="checkbox" id="updates"${updates ? " checked" : ""}><span>Let Kuiwi check for updates</span>
      <small>Off unless you turn it on. Checks once a day on Wi-Fi and asks before installing.</small></label>
    <label class="check"><input type="checkbox" id="clock"${clock ? " checked" : ""}><span>Let Kuiwi set the clock</span>
      <small>Off unless you turn it on. Asks a public time server once a day on Wi-Fi.</small></label>
  </div>`;

async function choose() {
  const books = await countBooks(drive);
  const shares = sharesWifi(kindle.check);
  const tried = {
    works: "",
    should: "Not tested on this model yet, but it should work.",
    may: "<strong>Not tested on this model yet.</strong> It may well work. If it cannot start, Amazon's software comes back by itself.",
  }[kuiwiOn(kindle.check)];
  show(3, `
    <h1 id="title"></h1>
    <div id="about">
      <p>Kuiwi opens your library instead of Amazon’s home screen. It reads EPUB, MOBI, AZW3, PDF and comics.
        You can <a href="https://acestronautical.github.io/kuiwi/demo/" target="_blank" rel="noopener">try it in your browser</a> first.</p>
      ${tried ? `<p>${tried}</p>` : ""}
    </div>
    <div id="books" class="box" role="status" hidden></div>
    <details${choice.app === "kuiwi" ? "" : " open"}>
      <summary>More settings</summary>
      <fieldset class="choices"><legend>Software</legend>
        ${radio("app", "kuiwi", "Kuiwi", "Recommended.")}
        ${radio("app", "koreader", "KOReader", "Detailed settings for page layout and navigation.")}
        ${radio("app", "verso", "Verso", "Simple. Reads EPUB, PDF and comics, not MOBI or AZW3.")}
        ${radio("app", "custom", "Something else", "Another program you have already put on the Kindle.")}
      </fieldset>
      <div id="custom" class="box" hidden>
        <label class="field">Name<input type="text" id="name" value="${esc(choice.custom.name)}" placeholder="My reader"></label>
        <label class="field">Its folder on the Kindle's drive<input type="text" id="folder" value="${esc(choice.custom.folder)}" placeholder="myapp"></label>
        <label class="field">The program to run, inside that folder<input type="text" id="command" value="${esc(choice.custom.command)}" placeholder="myapp"></label>
        <p class="soft">It has to draw the whole screen and read touches itself, without Amazon's interface.</p>
      </div>
      <fieldset class="choices"><legend>How much to stop</legend>
        ${radio("strip", "full", "Everything that is not needed", "Recommended.")}
        ${radio("strip", "standard", "Amazon's interface and background jobs", "Try this if something does not work with the first.")}
        ${radio("strip", "light", "Only the interface", "The home screen, store and ads.")}
      </fieldset>
      <fieldset class="choices"><legend>Internet</legend>
        ${radio("network", "app", "Only for your new software", shares ? "It opens once Amazon's software is closed. Not with “Only the interface” above." : "For its own downloads and syncing. Amazon's is blocked.")}
        ${radio("network", "off", "Off for everything", "Wi-Fi stays off.")}
      </fieldset>
      ${onlineBoxes(choice)}
      <label class="check"><input type="checkbox" id="bluetooth"${choice.bluetooth ? " checked" : ""}><span>Keep Bluetooth</span>
        <small>For page-turn remotes. Pair them in Amazon's interface first.</small></label>
      <label class="check"><input type="checkbox" id="every"${choice.every ? " checked" : ""}><span>Start every time the Kindle starts</span>
        <small>Untick to try it once, at the next restart only.</small></label>
    </details>
    <p class="soft" id="joining">To join a new Wi-Fi network later, switch back to Amazon's interface for a moment. Those you have already joined keep working.</p>`,
  [["Install", async () => {
    for (const name of ["app", "strip", "network"]) choice[name] = $(`[name=${name}]:checked`).value;
    choice.bluetooth = $("#bluetooth").checked;
    choice.updates = $("#updates").checked;
    choice.clock = $("#clock").checked;
    choice.every = $("#every").checked;
    if (choice.app === "custom") {
      for (const field of ["name", "folder", "command"]) choice.custom[field] = $(`#${field}`).value.trim();
      const { name, folder, command } = choice.custom;
      const safe = (p) => /^[\w. -]+(\/[\w. -]+)*$/.test(p) && !p.split("/").includes("..");
      if (!name || /[\r\n]/.test(name) || !safe(folder) || !safe(command)) {
        throw new Error("Fill in all three. The folder and program can use letters, numbers, spaces, dots, dashes and slashes.");
      }
      if (!(await drive.exists(`${folder}/${command}`))) {
        throw new Error(`There is no "${command}" in "${folder}" on the Kindle. Copy it there first.`);
      }
    }
    await copy();
  }, "main"]]);
  const update = () => {
    const app = $("[name=app]:checked").value;
    $("#custom").hidden = app !== "custom";
    $("#about").hidden = $("#for-kuiwi").hidden = app !== "kuiwi";
    $("#title").textContent = `Install ${APPS[app]?.name ?? "something else"}`;
    // Kuiwi joins networks itself.
    if ($("#joining")) $("#joining").hidden = app === "kuiwi";
    const { total, unread, formats } = unreadable(books, app);
    $("#books").hidden = !unread;
    if (!unread) return;
    $("#books").classList.toggle("warn", unread === total);
    $("#books").innerHTML = `<p><strong>${APPS[app].name} cannot open ${unread === total ? "any" : unread} of the ${total} books on this Kindle.</strong>
      They are ${formats.join(" and ")}.
      You can also convert them to EPUB with Calibre. Books bought from Amazon are usually locked to its own software.</p>`;
  };
  document.querySelectorAll("[name=app]").forEach((r) => (r.onchange = update));
  update();
}

async function copy() {
  show(4, `
    <h1>Copying to your Kindle</h1>
    <p id="what">Downloading…</p>
    <progress id="bar" max="1"></progress>
    <p class="soft">Keep the cable in and this page open.${choice.app === "koreader" ? " KOReader has about a thousand small files, so it can take a few minutes." : ""}</p>`);
  const stay = (e) => e.preventDefault();
  addEventListener("beforeunload", stay);
  try {
    const files = { unkindle: await download("unkindle"), app: APPS[choice.app] && (await download(appFile(choice.app, kindle.check?.firmware || kindle.firmware))) };
    await install(drive, choice, files, (what, part) => {
      $("#what").textContent = `${what}… ${Math.round(part * 100)}%`;
      $("#bar").value = part;
    });
    done();
  } catch (e) {
    console.error(e);
    show(4, `<h1>It did not finish</h1><p>Unkindle will not start on its own, so your Kindle works as before.</p>`,
      [["Try again", pick, "main"]]);
    fail(e);
  } finally {
    removeEventListener("beforeunload", stay);
  }
}

function done() {
  const name = APPS[choice.app]?.name || choice.custom.name;
  const model = kindle.check && modelName(kindle.check.model);
  show(5, `
    <h1>Restart your Kindle</h1>
    <ol>
      ${restartSteps}
      <li>Wait about two minutes for <strong>${esc(name)}</strong> to open. You may see Amazon’s home screen briefly.</li>
    </ol>
    <p>Amazon’s software can use Wi-Fi before Unkindle starts. To stay offline during startup, turn on airplane mode before restarting.</p>
    <div class="box key">
      <h2>${choice.every ? "Switch back to Amazon’s software temporarily" : "You chose to try this once"}</h2>
      <p>To switch to Amazon’s software, press the power button <strong>seven times quickly</strong> and wait a minute or two.</p>
      <p>${choice.every ? `Restart your Kindle to open ${esc(name)} again.` : `The next time you restart, Amazon’s software will open. To use ${esc(name)} again, return to setup and choose <strong>Change or update</strong>.`}</p>
    </div>
    <p>If the screen stays frozen, follow the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a>.</p>
    <ul>
      <li><strong>To add books with Calibre or by cable,</strong> plug the Kindle in and ${choice.app === "kuiwi" ? APPS.kuiwi.close : `close ${esc(name)}`}${choice.app === "verso" ? ", or tap <strong>Exit to connect to computer</strong> when it asks" : ""}.
        The drive appears in a few seconds. Eject it to go back to reading.</li>
      ${choice.app !== "custom" ? `<li><strong>Set Calibre to send EPUB,</strong> once. Otherwise it converts them for a Kindle first. With the Kindle connected, click the arrow beside
        <strong>Device</strong>, choose <strong>Configure this device</strong>, tick <strong>EPUB</strong> and move it to the top.${choice.app === "verso" ? "" : " Tick <strong>CBZ</strong> and <strong>CBR</strong> too if you read comics."}
        Calibre asks whether you are sure, as it only knows Amazon's software. Choose <strong>Yes</strong>.</li>` : ""}
      <li><strong>To remove Unkindle completely,</strong> come back here and choose <strong>Uninstall Unkindle</strong>.</li>
    </ul>
    ${feedback(model)}`,
  reportButtons(report));
}

function feedback(model) {
  if (demo) return "<p>This practice run can’t test the screen or touch controls. Choose Finish to return to setup.</p>";
  const rotation = model === "Kindle Oasis" || model?.startsWith("Kindle Scribe") || model?.startsWith("Kobo Elipsa");
  return `<h2>How did it go${model ? ` on your ${esc(model)}` : ""}?</h2>
    <p>Try opening a book, turning a page and waking the reader from sleep. Even a successful test helps other owners.</p>
    ${["Kobo Aura H2O", "Kobo Glo HD", "Kobo Nia"].includes(model) ? "<p>After several sleep cycles, does the first tap still work?</p>" : ""}
    ${model?.startsWith("Kobo Aura One") ? "<p>If Auto is available, turn it on and try a darker room. Does brightness adjust without flickering?</p>" : ""}
    ${["Kobo Sage", "Kobo Clara 2E", "Kobo Elipsa 2E", "Kobo Libra Colour", "Kobo Clara Colour", "Kobo Clara BW", "Kobo Clara BW (TPV)"].includes(model) ? "<p>Does the light go completely off during sleep and return to its previous level when you wake the reader?</p>" : ""}
    ${rotation ? "<p>Turn the reader upside down and hold it still for a second. Let me know if the text flips and taps still land in the right place.</p>" : ""}
    <p>Either answer opens a draft on GitHub with your model and software version. You need an account there. Review it before posting, and leave out your serial number.</p>`;
}

function reportButtons(send) {
  if (demo) return [["Finish", start, "main"]];
  return [["It worked", () => send(true), "main"], ["Something didn’t work", () => send(false)], ["Finish", start]];
}

function report(worked) {
  const check = kindle?.check || {};
  const model = modelName(check.model) || `unknown (${check.model || "?"})`;
  const fields = ["hardfloat", "passcode", "page_buttons", "chpst", "neon", "mtp", "firewall", "interface_job", "ssh"];
  const lines = fields.filter((key) => key in check).map((key) => `${key}=${check[key]}`).join("\n");
  const body = `- Kindle: ${model}
- Firmware: ${check.firmware || kindle?.firmware || "?"}
- App: ${APPS[choice.app]?.name || "other"}${choice.app === "kuiwi" && newest.kuiwi ? ` ${newest.kuiwi}` : ""}
- Result: ${worked ? "it worked" : "it did not work"}

What worked, what failed and where setup stopped (if applicable):


If it did not work, please attach unkindle/unkindle.log and unkindle/autostart.log from the Kindle's drive. Check them for anything private first.

\`\`\`
${lines}
\`\`\``;
  openReport(model, worked, body, { firmware: check.firmware || kindle?.firmware, details: lines });
}

/** What worked goes among the discussions, and what did not becomes an issue, with a form of its own. */
function openReport(model, worked, body, { firmware, details = "" } = {}) {
  const result = worked === null ? "identification only" : worked ? "works" : "does not work";
  const title = `[Device] ${model}: ${result}`;
  const to = worked === false
    ? `issues/new?${new URLSearchParams({ template: "bug.yml", title, reader: model, firmware: firmware || "", log: details })}`
    : `discussions/new?${new URLSearchParams({ category: "show-and-tell", title, body })}`;
  window.open(`${REPO}/${to}`, "_blank", "noopener");
}

// ---- Kobo ----

function tolinoCheck() {
  show(0, `<h1>Check your Tolino</h1>
    <p>Select your Tolino’s USB drive. This checks for a model and software version without installing anything. On older readers, setup may only recognize a Tolino library. Portable devices using MTP aren’t accessible here.</p>`,
  [["Choose the Tolino", () => koboPick(false, true), "main"], ["Back", start]], TOLINO_STEPS);
}

async function koboPick(back, readOnly = false, picked) {
  picked ??= new Drive(demo ? await demoKobo() : await window.showDirectoryPicker({ id: "kobo", mode: readOnly ? "read" : "readwrite" }));
  const found = readOnly ? await kobo.identify(picked) : await kobo.inspect(picked, newest.sunxi);
  if (found?.familyOnly) {
    return show(1, `<h1>Possible Tolino</h1>
      <p>This looks like a Tolino drive, but setup can’t confirm the exact model. Nothing was changed. Don’t install a Kobo package.</p>
      <label for="tolino-model">If you know your model, include it in a device report</label>
      <select id="tolino-model"><option value="">Other or unknown</option>
        ${Object.keys(kobo.OLDER_TOLINO).map((model) => `<option>${esc(model)}</option>`).join("")}</select>
      <p>Review the draft before posting. Leave out your serial number.</p>`,
    [["Review a device report", () => {
      const model = $("#tolino-model").value || "Possible Tolino";
      openReport(model, null, `- Reader (owner supplied, not detected): ${model}\n- Family check only. No installation attempted.`);
    }], ["Finish", start]], TOLINO_STEPS);
  }
  if (found?.tolino) {
    return show(1, `<h1>${esc(found.model)}</h1>
      <p>Software version: ${esc(found.firmware || "unknown")}</p>
      <p>This Tolino shares hardware with a Kobo but needs a different startup package. Nothing was changed. Don’t install the Kobo package manually.</p>
      <p>You can open a draft on GitHub with the model and software version. Review it before posting. Leave out your serial number.</p>`,
    [["Review a device report", () => openReport(found.model, null, `- Reader: ${found.model}\n- Firmware: ${found.firmware || "?"}\n- Identification only. No installation attempted.`)], ["Finish", start]], TOLINO_STEPS);
  }
  if (readOnly) throw new Error("Couldn’t identify a supported Tolino model. Select the reader’s drive, not a folder inside it.");
  if (!found) {
    throw new Error(`"${picked.root.name}" is not a Kobo. Choose the one called "KOBOeReader".`);
  }
  drive = picked;
  if (found.waiting) {
    return show(2, `
      <h1>Your Kobo has an update to finish</h1>
      <p>Eject it, unplug it, and let it restart. Then come back here.</p>`,
    [["Try again", () => connect(back), "main"]]);
  }
  if (back && !found.installed) return notInstalled();
  koboReady(found);
}

function koboReady(found) {
  const unsupported = found.display === "unsupported";
  const blocked = found.settings.stock_wifi !== "on";
  const news = found.installed ? versions("kuiwi-kobo", found.version) : "<p>This takes a minute or two.</p>";
  const button = !found.installed ? "Install" : newest["kuiwi-kobo"] && found.version === newest["kuiwi-kobo"] ? "Install again" : "Update";
  show(3, `
    <h1>${unsupported ? "This version of Kuiwi doesn’t support your screen" : found.installed ? "Unkindle is on this Kobo" : "Your Kobo is ready"}</h1>
    ${unsupported ? "" : news}
    ${found.model ? `<p>${esc(found.model)}</p>` : ""}
    ${unsupported ? `<p>Kuiwi could start but leave the screen frozen. Setup hasn’t changed anything.
      ${found.installed ? "You can keep your current installation or uninstall Unkindle below." : "Keep using Kobo’s software until setup offers experimental screen support for this model."}</p>` :
    found.display === "experimental" ? `<div class="box warn"><p><strong>Screen support is experimental.</strong> The screen may stay frozen even if Kuiwi starts.
      Read the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a> before installing. While Unkindle is running, press the power button seven times quickly to restart in Kobo’s original software for one session.</p></div>` :
    found.tested ? "" : `<div class="box"><p><strong>This model hasn’t been verified with this build.</strong> You’re welcome to try it.
      Back up your books and read the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a> first. Please tell me how it goes, even if it works.</p></div>`}
    ${unsupported ? "" : `<details>
      <summary>More settings</summary>
      <label class="check"><input type="checkbox" id="wifi"${blocked ? " checked" : ""}><span>Keep Kobo's own software offline</span>
        <small>Untick this if you still want to buy or borrow books from Kobo now and then.</small></label>
      ${onlineBoxes(found)}
    </details>`}
    ${found.installed ? `<label class="check"><input type="checkbox" id="apps"><span>When uninstalling, delete Kuiwi too</span>
      <small>This also deletes your highlights, notes and reading positions.</small></label>` : ""}`,
  [unsupported ? ["Back", start] : [button, () => koboCopy({ stock_wifi: $("#wifi").checked ? "off" : "on", updates: $("#updates").checked, clock: $("#clock").checked }, found), "main"],
    ...(found.installed ? [["Uninstall Unkindle", async () => {
      await kobo.uninstall(drive, { apps: $("#apps").checked });
      show(5, `
        <h1>Unkindle is uninstalled</h1>
        <p>Eject the drive, unplug your Kobo and restart it to use Kobo’s original software.</p>`, [["Finish", start]]);
    }]] : unsupported ? [] : [["Back", () => connect()]])]);
}

async function koboCopy(settings, found) {
  show(4, `
    <h1>Copying to your Kobo</h1>
    <p id="what">Downloading…</p>
    <progress id="bar" max="1"></progress>
    <p class="soft">Keep the cable in and this page open.</p>`);
  const stay = (e) => e.preventDefault();
  addEventListener("beforeunload", stay);
  try {
    const files = { unkindle: await download("unkindle-kobo"), app: await download("kuiwi-kobo") };
    await kobo.install(drive, settings, files, (what, part) => {
      $("#what").textContent = `${what}… ${Math.round(part * 100)}%`;
      $("#bar").value = part;
    });
    koboDone(found);
  } catch (e) {
    console.error(e);
    show(4, `<h1>It did not finish</h1><p>Keep your Kobo connected and try again. If the problem continues, see the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a>.</p>`,
      [["Try again", () => connect(), "main"], ...(demo ? [] : [["Review a report", () => koboReport(found, false, true)]])]);
    fail(e);
  } finally {
    removeEventListener("beforeunload", stay);
  }
}

function koboDone(found) {
  show(5, `
    <h1>Eject your Kobo</h1>
    <ol>
      <li><strong>Eject</strong> the Kobo on your computer, and unplug it.</li>
      <li>Wait for your Kobo to restart automatically. You should see your library in Kuiwi.</li>
    </ol>
    <div class="box key">
      <h2>Switch back to Kobo’s software temporarily</h2>
      <p>Press the power button <strong>seven times quickly</strong>. Your Kobo will restart in its original software. Allow a minute or two. Restart again to open Kuiwi.</p>
      <p>On a Kobo with page buttons, you can also hold one during startup to skip Kuiwi once.</p>
    </div>
    <p>If the screen stays frozen, follow the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a>.</p>
    <p>To <a href="https://acestronautical.github.io/kuiwi/guide/#books" target="_blank" rel="noopener">add books</a>, plug in your Kobo and tap <strong>Connect</strong>. To remove Unkindle, come back here and choose <strong>Uninstall Unkindle</strong>.</p>
    ${feedback(found.model)}`,
  reportButtons((worked) => koboReport(found, worked)));
}

function koboReport(found, worked, stopped = false) {
  const model = found.model || `Kobo (unknown model${found.id ? ` ${found.id}` : ""})`;
  const checkEdges = !stopped && [340, 360, 370].includes(found.id);
  openReport(model, worked, `- Kobo: ${model}
- Firmware: ${found.firmware || "?"}
- Kuiwi: ${newest["kuiwi-kobo"] || "?"}
- Result: ${stopped ? "setup stopped before installation finished" : worked ? "it worked" : "something didn’t work"}

${stopped ? "Where did setup stop? What message did you see?" : "Did the library appear? Did taps open the right book and pages refresh?"}
${checkEdges ? "\nWas the page number visible? Did taps near all four corners land correctly in portrait and landscape?\n" : ""}

What else did you try (sleep and wake, page buttons, Wi-Fi or USB)? What happened?`, { firmware: found.firmware });
}

if (offerKobo && !demo && brand === "Kobo" && new URLSearchParams(location.search).has("tolino") && "showDirectoryPicker" in window) {
  tolinoCheck();
} else {
  start();
}
