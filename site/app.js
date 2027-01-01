import { Drive } from "./drive.js";
import {
  APPS, MIN_FIRMWARE, appFile, atLeast, countBooks, inspect, install, kuiwiOn, modelName, sharesWifi, problems, uninstall, unreadable, writeCheck,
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
const STEPS = ["Start", "Connect", "Check", "Choose", "Install", "First start"];
const $ = (selector) => document.querySelector(selector);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let drive = null;
let kindle = null;
const choice = {
  app: "kuiwi", strip: "full", network: "app", bluetooth: true, every: true,
  custom: { name: "", folder: "", command: "" },
};

/** Shows a screen. `buttons` are [label, action, style]; an action that throws has its message shown. */
function show(step, html, buttons = []) {
  $("#position").textContent = `${demo ? "Practice · " : ""}${brand} · ${step + 1} of ${STEPS.length}`;
  $("#steps").innerHTML = STEPS.map((name, i) =>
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
    : e.name === "NotAllowedError" ? `The browser was not given permission to change the ${brand}'s drive. Please try again and allow it.`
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

/** Which kind of e-reader, on the first page of each. */
const brandOption = () => !offerKobo ? "" : `
  <fieldset class="choices side"><legend>Your e-reader</legend>
    ${["Kindle", "Kobo"].map((name) => `<label><input type="radio" name="brand" value="${name}"${name === brand ? " checked" : ""}><span>${name}</span></label>`).join("")}
  </fieldset>`;

function onBrand() {
  document.querySelectorAll("[name=brand]").forEach((option) => (option.onchange = () => {
    brand = option.value;
    start();
    $("[name=brand]:checked").focus();
  }));
}

/** What an update to Kuiwi changes, in words. `now` is nothing for versions that did not say. */
function versions(file, now) {
  const next = newest[file];
  if (!next) return "";
  if (now === next) return `<p>You have the newest Kuiwi, <strong>${esc(next)}</strong>.</p>`;
  return `<p>Kuiwi ${esc(now || "(an earlier version)")} → <strong>${esc(next)}</strong></p>`;
}

function start() {
  if (brand === "Kobo") return koboStart();
  const supported = demo || "showDirectoryPicker" in window;
  show(0, `
    <h1>Set up your Kindle</h1>
    ${brandOption()}
    <p>Kuiwi replaces Amazon’s home screen with your library. During startup, Unkindle stops Amazon’s reading app and many of the programs it runs in the background. The original software stays installed, so you can switch back.</p>
    ${demo ? "" : `<p><a href="?demo">Practise on a virtual Kindle</a> before connecting yours.</p>`}
    ${demo ? `<div class="box"><strong>Demo.</strong> This uses a virtual Kindle in your browser. It doesn’t write to your reader.</div>` : ""}
    <details>
      <summary>How does it work?</summary>
      <ol>
        <li>The Kindle uses its original system to start up.</li>
        <li>During startup, Unkindle stops Amazon’s reading app and many background programs, limits which apps can go online and starts your chosen reading app.</li>
        <li>If the app crashes, Unkindle restarts it. After three crashes in quick succession, it brings back Amazon’s interface.</li>
      </ol>
      <p>Turn on airplane mode before restarting. Amazon’s software can still use Wi-Fi before Unkindle takes over.</p>
    </details>
    <h2>Before connecting</h2>
    <ul>
      <li>A <strong>jailbroken</strong> Kindle. Not jailbroken yet? Follow the
        <a href="${JAILBREAK}" target="_blank" rel="noopener">Kindle Modding guide</a> first, then come back.
        Not sure? This page can check.</li>
      <li>Kindle software version <strong>${MIN_FIRMWARE} or later</strong>. Setup checks this for you.</li>
      <li>A USB cable that carries data, not only power.</li>
      <li>When you plug it in, your Kindle needs to show up on your computer as a drive, like a USB stick.</li>
      <li>The Kindle's <strong>passcode turned off</strong>. Only Amazon's interface can ask for it.</li>
      <li>Back up important files before setup.</li>
    </ul>
    ${supported ? "" : `
      <div class="box">
        <p><strong>This browser cannot write to a drive.</strong> Please open this page in <strong>Chrome</strong> or
          <strong>Edge</strong> on a computer.</p>
        <p>Or do it by hand: unzip one of these, and copy what is inside to the top of the Kindle's drive.
          <a href="files/by-hand-kuiwi.zip">With Kuiwi</a></p>
      </div>`}
    <p>Setup has been tested on the Kindle Oasis 3 and Voyage. If your Kindle doesn’t start normally, see <a href="guide.html#recovery" target="_blank" rel="noopener">how to switch back</a>.</p>
    <label class="check"><input type="checkbox" id="agree"><span>I understand that setup is experimental and changes how my Kindle starts.</span></label>`,
  supported ? [["Set up a Kindle", () => connect(), "main"], ["Uninstall Unkindle", () => connect(true)]] : []);
  onBrand();
  const button = $(".buttons button");
  if (!button) return;
  button.disabled = true;
  $("#agree").onchange = (e) => (button.disabled = !e.target.checked);
}

async function pick() {
  const root = demo ? await demoKindle() : await window.showDirectoryPicker({ id: "kindle", mode: "readwrite" });
  const picked = new Drive(root);
  const found = await inspect(picked);
  if (!found) {
    throw new Error(`"${root.name}" does not look like a Kindle. Choose the drive itself, usually called "Kindle", not a folder inside it.`);
  }
  drive = picked;
  kindle = found;
  await route();
}

/** `back`: to uninstall or change Unkindle, not to set it up. */
function connect(back = false) {
  show(1, `
    <h1>${back ? "Uninstall Unkindle" : "Connect your Kindle"}</h1>
    ${back ? `<p>First, connect the Kindle. Nothing is removed until you confirm on the next screen, where you can also change settings instead.</p>` : ""}
    <ol>
      ${back ? `<li><strong>Leave Kuiwi open</strong> for now.</li>` : ""}
      <li>Wake the Kindle and plug it into this computer.</li>
      ${back ? `<li><strong>Connect to the computer from your reading app.</strong> In Kuiwi, ${APPS.kuiwi.close}. In Verso, tap <strong>Exit to connect to computer</strong> when it asks, or ${APPS.verso.close}. In KOReader,
        ${APPS.koreader.close}.</li>` : ""}
      <li>Wait until it appears as a drive called <strong>Kindle</strong>.</li>
      <li>Click the button, choose that drive, and allow this page to change it.</li>
    </ol>
    <details>
      <summary>It does not appear as a drive</summary>
      <ul>
        <li>Try another cable. Many only charge.</li>
        <li>Some Kindles show up in Calibre but not as a drive. If you can’t select the Kindle drive here, this page can’t install or remove Unkindle. Don’t select a folder copied to your computer.</li>
      </ul>
      <p><a href="guide.html#usb" target="_blank" rel="noopener">More help connecting your reader</a></p>
    </details>`,
  [["Choose the Kindle", async () => {
    await pick();
    if (back && !kindle.installed) notInstalled();
  }, "main"], ["Back", start]]);
}

function notInstalled() {
  show(1, `
    <h1>Unkindle is not on this Kindle</h1>
    <p>There is nothing to uninstall. If Amazon's home screen still does not appear, restart it by holding the power button for about 40 seconds.</p>`,
  [["Set up this Kindle", route, "main"], ["Choose another Kindle", () => connect(true)]]);
}

/** Goes to wherever this Kindle has got to. */
async function route() {
  if (kindle.check) return results();
  if (kindle.installed) return manage();
  if (kindle.firmware && !atLeast(kindle.firmware, MIN_FIRMWARE)) {
    return show(2, `
      <h1>This Kindle's software is too old</h1>
      <p>Your Kindle is running version ${esc(kindle.firmware)}. Unkindle needs ${MIN_FIRMWARE} or later. Nothing was changed.</p>
      <p>Take care: updating can remove a jailbreak. Read the <a href="${JAILBREAK}" target="_blank" rel="noopener">jailbreak guide</a> first.</p>`,
    [["Choose another Kindle", () => connect()]]);
  }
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
    await pick();
    if (!kindle.check) notJailbroken();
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
  const tested = model === "Kindle Oasis 3";
  if (found.length) {
    return show(2, `
      <h1>Unkindle will not work on this Kindle</h1>
      <ul>${found.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <p>The jailbreak itself is fine, and nothing was changed. A report helps me decide which Kindles to work on next.</p>`,
    [["Send a report", () => report(false)], ["Remove the test note", async () => {
      await uninstall(drive, { apps: false });
      start();
    }]]);
  }
  show(2, `
    <h1>Your Kindle is ready</h1>
    <ul class="results">
      <li><span>✓</span><span>${esc(model || "Unknown model")}, software version ${esc(check.firmware)}</span></li>
      <li><span>✓</span><span>The jailbreak works</span></li>
      <li><span>✓</span><span>Amazon's software can be stopped and blocked</span></li>
    </ul>
    ${tested ? "" : `<div class="box"><p>This Kindle passed the checks, but installation hasn’t been verified on this model yet.</p></div>`}
    ${check.passcode === "yes" ? `<div class="box warn"><p><strong>Turn off the passcode before you restart.</strong> On the Kindle, go to
      Settings, then Device Options, then Device Passcode. Unkindle does not start while one is set.</p></div>` : ""}`,
  [["Continue", choose, "main"]]);
}

function manage() {
  const app = APPS[kindle.settings.app]?.name || kindle.settings.app || "an app";
  const on = kindle.startup === "unkindle";
  show(3, `
    <h1>Unkindle is on this Kindle</h1>
    <p>It is set up with <strong>${esc(app)}</strong>, and ${on ? "starts with the Kindle" : "does <strong>not</strong> start with the Kindle"}.</p>
    ${kindle.settings.app === "kuiwi" ? versions("kuiwi", kindle.kuiwi) : ""}
    <label class="check"><input type="checkbox" id="apps"><span>When uninstalling, delete Kuiwi, Verso and KOReader too</span>
      <small>With their highlights, notes and reading positions. Your books stay either way.</small></label>`,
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
  [["Start again", start]]);
}

const radio = (name, value, title, note) => `
  <label><input type="radio" name="${name}" value="${value}"${choice[name] === value ? " checked" : ""}><span>${title}</span><small>${note}</small></label>`;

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
      <label class="check"><input type="checkbox" id="bluetooth"${choice.bluetooth ? " checked" : ""}><span>Keep Bluetooth</span>
        <small>For page-turn remotes. Pair them in Amazon's interface first.</small></label>
      <label class="check"><input type="checkbox" id="every"${choice.every ? " checked" : ""}><span>Start every time the Kindle starts</span>
        <small>Untick to try it once, at the next restart only.</small></label>
    </details>
    <p class="soft" id="joining">To join a new Wi-Fi network later, switch back to Amazon's interface for a moment. Those you have already joined keep working.</p>`,
  [["Install", async () => {
    for (const name of ["app", "strip", "network"]) choice[name] = $(`[name=${name}]:checked`).value;
    choice.bluetooth = $("#bluetooth").checked;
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
    $("#about").hidden = app !== "kuiwi";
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
      <h2>Return to Amazon’s home screen</h2>
      <p>While Unkindle is running, press the power button <strong>seven times quickly</strong> and wait a minute or two.
        ${esc(name)} returns at the next restart. If the screen stays frozen, follow the <a href="guide.html#recovery" target="_blank" rel="noopener">recovery steps</a>.</p>
    </div>
    <ul>
      <li><strong>To add books with Calibre or by cable,</strong> plug the Kindle in and ${choice.app === "kuiwi" ? APPS.kuiwi.close : `close ${esc(name)}`}${choice.app === "verso" ? ", or tap <strong>Exit to connect to computer</strong> when it asks" : ""}.
        The drive appears in a few seconds. Eject it to go back to reading.</li>
      ${choice.app !== "custom" ? `<li><strong>Set Calibre to send EPUB,</strong> once. Otherwise it converts them for a Kindle first. With the Kindle connected, click the arrow beside
        <strong>Device</strong>, choose <strong>Configure this device</strong>, tick <strong>EPUB</strong> and move it to the top.${choice.app === "verso" ? "" : " Tick <strong>CBZ</strong> and <strong>CBR</strong> too if you read comics."}
        Calibre asks whether you are sure, as it only knows Amazon's software. Choose <strong>Yes</strong>.</li>` : ""}
      <li><strong>To remove Unkindle completely,</strong> come back here and choose <strong>Uninstall Unkindle</strong>.</li>
    </ul>
    <h2>Did it work?</h2>
    <p>Either answer opens a draft report on GitHub with your model${model ? ` (${esc(model)})` : ""} filled in. You can review it before posting.</p>`,
  [["It worked", () => report(true), "main"], ["It did not work", () => report(false)], ["Finish", start]]);
}

function report(worked) {
  const check = kindle?.check || {};
  const model = modelName(check.model) || `unknown (${check.model || "?"})`;
  const lines = Object.entries(check).map(([k, v]) => `${k}=${v}`).join("\n");
  const body = `- Kindle: ${model}
- Firmware: ${check.firmware || kindle?.firmware || "?"}
- App: ${APPS[choice.app]?.name || "other"}
- Result: ${worked ? "it worked" : "it did not work"}

What happened, and anything odd:


If it did not work, please attach unkindle/unkindle.log and unkindle/autostart.log from the Kindle's drive. Check them for anything private first.

\`\`\`
${lines}
\`\`\``;
  const query = new URLSearchParams({ title: `[Device] ${model}: ${worked ? "works" : "does not work"}`, body, category: "device-reports" });
  window.open(`${REPO}/discussions/new?${query}`, "_blank", "noopener");
}

// ---- Kobo ----

function koboStart() {
  const supported = demo || "showDirectoryPicker" in window;
  show(0, `
    <h1>Set up your Kobo</h1>
    ${brandOption()}
    <p>Kuiwi replaces Kobo’s home screen with your library. During startup, Unkindle stops Kobo’s reading app and the programs it runs in the background. The original software stays installed, so you can switch back. No jailbreak needed.</p>
    ${demo ? "" : `<p><a href="?demo&kobo">Practise on a virtual Kobo</a> before connecting yours.</p>`}
    ${demo ? `<div class="box"><strong>Demo.</strong> This uses a virtual Kobo in your browser. It doesn’t write to your reader.</div>` : ""}
    <h2>Before connecting</h2>
    <ul>
      <li>Setup has been tested on the <strong>Kobo Libra 2</strong>.</li>
      <li>Use a cable that transfers files, not just power. After you tap <strong>Connect</strong>, look for a drive called <strong>KOBOeReader</strong> on your computer.</li>
      <li>Keep the original software on the Sage and first Elipsa. Kuiwi doesn’t work with their screens.</li>
      <li>Back up important files before setup.</li>
    </ul>
    ${supported ? "" : `<div class="box"><p><strong>This browser cannot write to a drive.</strong> Please open this page in
      <strong>Chrome</strong> or <strong>Edge</strong> on a computer.</p></div>`}
    <p>If your Kobo doesn’t start normally, see <a href="guide.html#recovery" target="_blank" rel="noopener">how to switch back</a>.</p>
    <label class="check"><input type="checkbox" id="agree"><span>I understand that setup is experimental and changes how my Kobo starts.</span></label>`,
  supported ? [["Set up my Kobo", koboConnect, "main"], ["Undo it", koboConnect]] : []);
  onBrand();
  if (!supported) return;
  const button = $(".buttons button");
  button.disabled = true;
  $("#agree").onchange = (e) => (button.disabled = !e.target.checked);
}

function koboConnect() {
  show(1, `
    <h1>Connect your Kobo</h1>
    <ol>
      <li>Plug the Kobo into this computer, and tap <strong>Connect</strong> on it.</li>
      <li>Click the button below, and choose <strong>KOBOeReader</strong>.</li>
      <li>Allow this page to change it.</li>
    </ol>`,
  [["Choose the Kobo", koboPick, "main"], ["Back", start]]);
}

async function koboPick() {
  const root = demo ? await demoKobo() : await window.showDirectoryPicker({ id: "kobo", mode: "readwrite" });
  const picked = new Drive(root);
  const found = await kobo.inspect(picked);
  if (!found) {
    throw new Error(`"${root.name}" is not a Kobo. Choose the one called "KOBOeReader".`);
  }
  drive = picked;
  if (found.waiting) {
    return show(2, `
      <h1>Your Kobo has an update to finish</h1>
      <p>Eject it, unplug it, and let it restart. Then come back here.</p>`,
    [["Try again", koboConnect, "main"]]);
  }
  koboReady(found);
}

function koboReady(found) {
  const blocked = found.settings.stock_wifi !== "on";
  const news = found.installed ? versions("kuiwi-kobo", found.version) : "<p>This takes a minute or two.</p>";
  const button = !found.installed ? "Install" : news.includes("newest") ? "Install again" : "Update";
  show(3, `
    <h1>${found.installed ? "Unkindle is on this Kobo" : "Your Kobo is ready"}</h1>
    ${news}
    ${found.model ? `<p>${esc(found.model)}</p>` : ""}
    ${found.unsupportedDisplay ? `<div class="box"><p><strong>Kuiwi doesn’t work with this Kobo’s screen.</strong>
      The screen may not update even if the app starts. Keep using Kobo's software on this model.</p></div>` :
    found.tested ? "" : `<div class="box"><p><strong>The published version is not verified on this model.</strong> If it cannot start three times
      in a row, your Kobo opens its own software again. You can undo everything here.</p></div>`}
    <details>
      <summary>More settings</summary>
      <label class="check"><input type="checkbox" id="wifi"${blocked ? " checked" : ""}><span>Keep Kobo's own software offline</span>
        <small>Untick this if you still want to buy or borrow books from Kobo now and then.</small></label>
      ${found.installed ? `<label class="check"><input type="checkbox" id="apps"><span>When undoing, delete Kuiwi too</span>
        <small>With its highlights, notes and reading positions.</small></label>` : ""}
    </details>`,
  [[button, () => koboCopy({ stock_wifi: $("#wifi").checked ? "off" : "on" }), "main"],
    ...(found.installed ? [["Undo it", async () => {
      await kobo.uninstall(drive, { apps: $("#apps").checked });
      show(5, `
        <h1>Undone</h1>
        <p>Eject the Kobo, unplug it, and restart it. It is then as it was before.</p>`, [["Finish", start]]);
    }]] : [["Back", koboConnect]])]);
}

async function koboCopy(settings) {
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
    koboDone();
  } catch (e) {
    console.error(e);
    show(4, `<h1>It did not finish</h1><p>Your Kobo still works as before.</p>`,
      [["Try again", koboConnect, "main"]]);
    fail(e);
  } finally {
    removeEventListener("beforeunload", stay);
  }
}

function koboDone() {
  show(5, `
    <h1>Eject your Kobo</h1>
    <ol>
      <li><strong>Eject</strong> the Kobo on your computer, and unplug it.</li>
      <li>Wait. It restarts by itself, and then opens Kuiwi.</li>
    </ol>
    <p>To add books later, plug it in and tap Connect, as before.</p>
    <div class="box key">
      <h2>Going back to Kobo's software</h2>
      <p>Press the power button <strong>seven times quickly</strong>. To return to Kuiwi, restart the Kobo.</p>
      <p>On a Kobo with page buttons, you can also hold one while it starts to stay in Kobo's software.</p>
    </div>`,
  [["Finish", start, "main"]]);
}

start();
