import {
  APPS, MIN_FIRMWARE, Drive, appFile, atLeast, canRunKuiwi, countBooks, inspect, install, modelName, offlineOnly, problems, uninstall, unreadable, writeCheck,
} from "./kindle.js";
import * as kobo from "./kobo.js";
import { readZip } from "./zip.js";
import { demoKindle, demoKobo, demoRestart } from "./demo.js";

const demo = new URLSearchParams(location.search).has("demo");
// Kobos are not announced yet: Kuiwi has to be released for them first.
const offerKobo = new URLSearchParams(location.search).has("kobo");
let brand = "Kindle";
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
  $("#steps").innerHTML = STEPS.map((name, i) =>
    `<li class="${i <= step ? "done" : ""}" title="${name}"${i === step ? ' aria-current="step"' : ""}></li>`).join("");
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
  $("#screen").focus();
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
  <fieldset class="choices side"><legend hidden>Your e-reader</legend>
    ${["Kindle", "Kobo"].map((name) => `<label><input type="radio" name="brand" value="${name}"${name === brand ? " checked" : ""}><span>${name}</span></label>`).join("")}
  </fieldset>`;

function onBrand() {
  document.querySelectorAll("[name=brand]").forEach((option) => (option.onchange = () => {
    brand = option.value;
    start();
    $("[name=brand]:checked").focus();
  }));
}

function start() {
  if (brand === "Kobo") return koboStart();
  const supported = demo || "showDirectoryPicker" in window;
  show(0, `
    <h1>Make your Kindle just an e-reader</h1>
    ${brandOption()}
    <p>Unkindle shuts down Amazon's software on a jailbroken Kindle and starts straight into the reading app you choose.
      Amazon's software is cut off from the internet. On some models, including the Oasis 3, your app can still use it.</p>
    <p class="box"><strong>To switch back to Amazon's interface at any time, press the power button seven times quickly.</strong>
      Your app returns at the next restart. To remove Unkindle completely, use <strong>Uninstall Unkindle</strong> below.</p>
    ${demo ? `<div class="box"><strong>Demo.</strong> This uses a pretend Kindle inside your browser. Nothing real is changed.</div>` : ""}
    <div class="box warn">
      <p><strong>This is experimental, and it is your risk.</strong> Changing how a Kindle starts could stop it working.
        Unkindle changes no system files, which keeps that unlikely, but so far it has only been tested on a Kindle Oasis 3.</p>
    </div>
    <details>
      <summary>How does it work?</summary>
      <p><strong>While you read, Amazon's interface is not running.</strong> It is shut down, not hidden.</p>
      <ol>
        <li>The Kindle starts, and Amazon's interface loads as it always does.</li>
        <li>Unkindle shuts it down, blocks Amazon's software from the internet, and opens your app.</li>
        <li>If you close your app or it crashes, it opens again. Amazon's interface stays off.</li>
      </ol>
      <p>Nothing of Amazon's is deleted, so uninstalling Unkindle puts the Kindle back as it was.</p>
    </details>
    <h2>You need</h2>
    <ul>
      <li>A <strong>jailbroken</strong> Kindle. Not jailbroken yet? Follow the
        <a href="${JAILBREAK}" target="_blank" rel="noopener">Kindle Modding guide</a> first, then come back.
        Not sure? This page can check.</li>
      <li>Firmware <strong>${MIN_FIRMWARE} or later</strong>.</li>
      <li>A USB cable that carries data, not only power.</li>
      <li>The Kindle's <strong>passcode turned off</strong>. Only Amazon's interface can ask for it.</li>
      <li>A copy of any books you would hate to lose.</li>
    </ul>
    ${supported ? "" : `
      <div class="box">
        <p><strong>This browser cannot write to a drive.</strong> Please open this page in <strong>Chrome</strong> or
          <strong>Edge</strong> on a computer.</p>
        <p>Or do it by hand: unzip one of these, and copy what is inside to the top of the Kindle's drive.
          <a href="files/by-hand-kuiwi.zip">With Kuiwi</a>, for the Oasis 2 and 3 only ·
          <a href="files/by-hand-verso.zip">With Verso</a> · <a href="files/by-hand-koreader.zip">With KOReader</a> ·
          <a href="files/by-hand-koreader-older.zip">With KOReader, for firmware before 5.16.3</a></p>
      </div>`}
    <label class="check"><input type="checkbox" id="agree"><span>I understand the risk and want to go on</span></label>`,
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
      ${back ? `<li><strong>Leave the reading app open</strong> for now.</li>` : ""}
      <li>Wake the Kindle and plug it into this computer.</li>
      ${back ? `<li><strong>Close the reading app.</strong> In Kuiwi, ${APPS.kuiwi.close}. In Verso, tap <strong>Exit to connect to computer</strong> when it asks, or ${APPS.verso.close}. In KOReader,
        ${APPS.koreader.close}.</li>` : ""}
      <li>Wait until it appears as a drive called <strong>Kindle</strong>.</li>
      <li>Click the button, choose that drive, and allow this page to change it.</li>
    </ol>
    <details>
      <summary>It does not appear as a drive</summary>
      <ul>
        <li>Try another cable. Many only charge.</li>
        <li>If you use SSH over USB, turn it off: type <kbd>;un</kbd> in the Kindle's search bar.</li>
        <li>Newer Kindles, from about 2024, connect in a way browsers cannot use. This page does not support them yet.</li>
      </ul>
    </details>`,
  [["Choose the Kindle", async () => {
    await pick();
    if (back && !kindle.installed) notInstalled();
  }, "main"], ["Back", start]]);
}

function notInstalled() {
  show(1, `
    <h1>Unkindle is not on this Kindle</h1>
    <p>There is nothing to uninstall. If it still starts into a reading app, restart it by holding the power button for about 40 seconds.</p>`,
  [["Set up this Kindle", route, "main"], ["Choose another Kindle", () => connect(true)]]);
}

/** Goes to wherever this Kindle has got to. */
async function route() {
  if (kindle.check) return results();
  if (kindle.installed) return manage();
  if (kindle.firmware && !atLeast(kindle.firmware, MIN_FIRMWARE)) {
    return show(2, `
      <h1>This Kindle's software is too old</h1>
      <p>It has firmware ${esc(kindle.firmware)}. Unkindle needs ${MIN_FIRMWARE} or later. Nothing was changed.</p>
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
    <p>Found a Kindle${kindle.firmware ? ` with firmware <strong>${esc(kindle.firmware)}</strong>` : ""}.</p>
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
      <p>The jailbreak itself is fine, and nothing was changed. A report still helps, so we know which Kindles to work on.</p>`,
    [["Send a report", () => report(false)], ["Remove the test note", async () => {
      await uninstall(drive, { apps: false });
      start();
    }]]);
  }
  show(2, `
    <h1>Your Kindle is ready</h1>
    <ul class="results">
      <li><span>✓</span><span>${esc(model || "Unknown model")}, firmware ${esc(check.firmware)}</span></li>
      <li><span>✓</span><span>The jailbreak works</span></li>
      <li><span>✓</span><span>Amazon's software can be stopped and blocked</span></li>
      ${offlineOnly(check) ? `<li><span>–</span><span>It cannot let just one app online, so your reading app will be offline too. Add books by cable</span></li>` : ""}
      <li><span>${check.page_buttons === "yes" ? "✓" : "–"}</span><span>${check.page_buttons === "yes"
        ? "It has page buttons, so you can hold one to skip Unkindle while it starts"
        : "No page buttons found, so you cannot skip Unkindle while it starts. Pressing the power button seven times still works"}</span></li>
    </ul>
    ${tested ? "" : `<div class="box warn"><p><strong>You would be one of the first to try this model.</strong> The checks passed,
      but nobody has told us it works yet.</p></div>`}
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
    <h2>Uninstall</h2>
    <p>This removes Unkindle completely and brings back Amazon's software. Your books stay. It takes effect at the next restart.</p>
    <label class="check"><input type="checkbox" id="apps"><span>Also delete Kuiwi, Verso and KOReader</span>
      <small>This includes their highlights, notes and reading positions.</small></label>`,
  [["Change or update", () => {
    const s = kindle.settings;
    if (APPS[s.app]) choice.app = s.app;
    if (["light", "standard", "full"].includes(s.strip)) choice.strip = s.strip;
    if (["app", "off"].includes(s.network)) choice.network = s.network;
    choice.bluetooth = !(s.also_stop || "").split(/\s+/).includes("btfd");
    choose();
  }], ["Uninstall Unkindle", async () => {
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
  const offline = offlineOnly(kindle.check);
  if (offline) choice.network = "off";
  const kuiwi = canRunKuiwi(kindle.check);
  if (!kuiwi && choice.app === "kuiwi") choice.app = "verso";
  if (!kindle.installed && !choice.picked && choice.app === "verso" && unreadable(books, "verso").unread > unreadable(books, "verso").total / 2) {
    choice.app = "koreader";
  }
  show(3, `
    <h1>Choose your reading app</h1>
    <fieldset class="choices"><legend hidden>App</legend>
      ${kuiwi ? radio("app", "kuiwi", "Kuiwi", "Calm and quick, and made for Unkindle. Has a web browser. Reads EPUB, MOBI and AZW3, not PDF or comics. New, and only for the Oasis 2 and 3 so far.") : ""}
      ${radio("app", "verso", "Verso", `Clean and quick, and close to a Kindle in feel.${kuiwi ? "" : " A good first choice."} Reads EPUB, PDF and comics, not MOBI or AZW3.`)}
      ${radio("app", "koreader", "KOReader", "Does nearly everything and has a setting for all of it. Reads almost any format.")}
      ${radio("app", "custom", "Something else", "An app you have already put on the Kindle.")}
    </fieldset>
    ${kuiwi ? `<p class="soft">Not sure? <a href="https://acestronautical.github.io/kuiwi/" target="_blank" rel="noopener">Try Kuiwi in your browser</a> first.</p>` : ""}
    <div id="books" class="box" role="status" hidden></div>
    <div id="custom" class="box" hidden>
      <label class="field">Name<input type="text" id="name" value="${esc(choice.custom.name)}" placeholder="My app"></label>
      <label class="field">Its folder on the Kindle's drive<input type="text" id="folder" value="${esc(choice.custom.folder)}" placeholder="myapp"></label>
      <label class="field">The program to run, inside that folder<input type="text" id="command" value="${esc(choice.custom.command)}" placeholder="myapp"></label>
      <p class="soft">It has to draw the whole screen and read touches itself, without Amazon's interface.</p>
    </div>
    <details>
      <summary>More settings</summary>
      <fieldset class="choices"><legend>How much to stop</legend>
        ${radio("strip", "full", "Everything that is not needed", "Recommended.")}
        ${radio("strip", "standard", "Amazon's interface and background jobs", "Try this if something does not work with the first.")}
        ${radio("strip", "light", "Only the interface", "The home screen, store and ads.")}
      </fieldset>
      <fieldset class="choices"><legend>Internet</legend>
        ${offline ? "" : radio("network", "app", "Only for your reading app", "For its own downloads and syncing. Amazon's software is blocked.")}
        ${radio("network", "off", "Off for everything", offline ? "This Kindle cannot let just one app online." : "Wi-Fi stays off.")}
      </fieldset>
      <label class="check"><input type="checkbox" id="bluetooth"${choice.bluetooth ? " checked" : ""}><span>Keep Bluetooth</span>
        <small>For page-turn remotes. Pair them in Amazon's interface first.</small></label>
      <label class="check"><input type="checkbox" id="every"${choice.every ? " checked" : ""}><span>Start every time the Kindle starts</span>
        <small>Untick to try it once, at the next restart only.</small></label>
    </details>
    ${offline ? "" : `<p class="soft">Kuiwi can join Wi-Fi networks itself. With other apps, to join a new Wi-Fi network later, switch back to Amazon's interface for a moment. Networks you have already joined keep working.</p>`}`,
  [["Install", async () => {
    for (const name of ["app", "strip", "network"]) choice[name] = $(`[name=${name}]:checked`).value;
    choice.picked = true;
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
        throw new Error(`There is no "${command}" in "${folder}" on the Kindle. Copy the app there first.`);
      }
    }
    await copy();
  }, "main"]]);
  const update = () => {
    const app = $("[name=app]:checked").value;
    $("#custom").hidden = app !== "custom";
    const { total, unread, formats } = unreadable(books, app);
    $("#books").hidden = !unread;
    if (!unread) return;
    const others = Object.keys(APPS).filter((other) => other !== app && (kuiwi || other !== "kuiwi") && unreadable(books, other).unread < unread);
    $("#books").classList.toggle("warn", unread === total);
    $("#books").innerHTML = `<p><strong>${APPS[app].name} cannot open ${unread === total ? "any" : unread} of the ${total} books on this Kindle.</strong>
      They are ${formats.join(" and ")}.${others.length ? ` ${APPS[others[0]].name} can open ${unreadable(books, others[0]).unread ? "more of them" : "them"}.` : ""}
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
    <h1>Now start it for the first time</h1>
    <ol>
      ${restartSteps}
      <li>Leave it alone for about two minutes. Amazon's startup and maybe its home screen appear, then <strong>${esc(name)}</strong>.</li>
    </ol>
    <p>For complete privacy, turn on airplane mode before you restart. If Wi-Fi is on, Amazon's software can use it until ${esc(name)} appears.</p>
    <div class="box key">
      <h2>Remember this: seven presses</h2>
      <p>To switch back to Amazon's interface, press the power button <strong>seven times, quickly</strong>. It works at any time,
        even if the app is frozen. The home screen takes a minute or two to appear. ${esc(name)} returns at the next restart.</p>
    </div>
    <ul>
      <li><strong>Closing ${esc(name)} opens it again.</strong> Amazon's interface stays off.</li>
      <li><strong>To add books with Calibre or by cable,</strong> plug the Kindle in and ${choice.app === "kuiwi" ? APPS.kuiwi.close : `close ${esc(name)}`}${choice.app === "verso" ? ", or tap <strong>Exit to connect to computer</strong> when it asks" : ""}.
        The drive appears in a few seconds. Eject it to go back to reading.</li>
      ${choice.app === "verso" ? `<li><strong>Set Calibre to send EPUB,</strong> which it does not do for a Kindle by default. With the Kindle connected, click the arrow beside
        <strong>Device</strong>, choose <strong>Configure this device</strong>, tick <strong>EPUB</strong> and move it to the top.</li>` : ""}
      ${kindle.check?.page_buttons === "no" ? "" : `<li><strong>To skip it while the Kindle starts,</strong> hold a page button until the home screen has been up for 15 seconds.</li>`}
      <li><strong>To remove Unkindle completely,</strong> come back here and choose <strong>Uninstall Unkindle</strong>.</li>
    </ul>
    <h2>Did it work?</h2>
    <p>Please tell us either way. It opens a post in our device reports on GitHub, filled in with your model${model ? ` (${esc(model)})` : ""}, for you to read before sending.</p>`,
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
    <h1>Make your Kobo just an e-reader</h1>
    ${brandOption()}
    <p>Your Kobo starts straight into <a href="https://acestronautical.github.io/kuiwi/" target="_blank" rel="noopener">Kuiwi</a>, an
      open-source reading app. While it does, none of Kobo's software runs, not even in the background. Only Kuiwi can use Wi-Fi.</p>
    <p class="box"><strong>To go back to Kobo's own software at any time, press the power button seven times quickly.</strong>
      Kuiwi returns at the next restart. To remove Unkindle completely, come back to this page.</p>
    ${demo ? `<div class="box"><strong>Demo.</strong> This uses a pretend Kobo inside your browser. Nothing real is changed.</div>` : ""}
    <div class="box warn">
      <p><strong>This is experimental, and it is your risk.</strong> Changing how a Kobo starts could stop it working. Unkindle adds two
        small files to its system and changes none of Kobo's, which keeps that unlikely, but it is new.</p>
    </div>
    <h2>You need</h2>
    <ul>
      <li>A <strong>Kobo Libra 2</strong>, the only one so far. It needs no jailbreak.</li>
      <li>It charged to at least <strong>half</strong>.</li>
      <li>A USB cable that carries data, not only power.</li>
      <li>A <strong>copy of your books</strong> on a computer.</li>
    </ul>
    ${supported ? "" : `<div class="box"><p><strong>This browser cannot write to a drive.</strong> Please open this page in
      <strong>Chrome</strong> or <strong>Edge</strong> on a computer.</p></div>`}
    <label class="check"><input type="checkbox" id="agree"><span>I understand the risk and want to go on</span></label>`,
  supported ? [["Set up a Kobo", koboConnect, "main"], ["Uninstall Unkindle", koboConnect]] : []);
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
      <li>Wake the Kobo and plug it into this computer.</li>
      <li>Tap <strong>Connect</strong> on it. If Kuiwi is open, tap Connect there.</li>
      <li>Wait until it appears as a drive called <strong>KOBOeReader</strong>.</li>
      <li>Click the button, choose that drive, and allow this page to change it.</li>
    </ol>`,
  [["Choose the Kobo", koboPick, "main"], ["Back", start]]);
}

async function koboPick() {
  const root = demo ? await demoKobo() : await window.showDirectoryPicker({ id: "kobo", mode: "readwrite" });
  const picked = new Drive(root);
  const found = await kobo.inspect(picked);
  if (!found) {
    throw new Error(`"${root.name}" does not look like a Kobo. Choose the drive itself, usually called "KOBOeReader", not a folder inside it.`);
  }
  drive = picked;
  if (!found.model) {
    return show(2, `
      <h1>Not this Kobo yet</h1>
      <p>So far this only works on the Libra 2, and yours is another model (${esc(found.id || "unknown")}). Nothing was changed.</p>`,
    [["Choose another", koboConnect, "main"]]);
  }
  if (found.waiting) {
    return show(2, `
      <h1>Another update is waiting</h1>
      <p>There is already a file called <code>KoboRoot.tgz</code> in the folder <code>.kobo</code>, which the Kobo takes in when it next
        starts. This page will not replace it.</p>
      <p>Eject the Kobo and let it finish, then come back.</p>`,
    [["Try again", koboConnect, "main"]]);
  }
  koboReady(found);
}

function koboReady(found) {
  const blocked = found.settings.stock_wifi !== "on";
  show(3, `
    <h1>${found.installed ? "Unkindle is on this Kobo" : "Your Kobo is ready"}</h1>
    <ul class="results"><li><span>✓</span><span>${esc(found.model)}, software ${esc(found.firmware || "unknown")}</span></li></ul>
    <label class="check"><input type="checkbox" id="wifi"${blocked ? " checked" : ""}><span>Block Wi-Fi in Kobo's own interface</span>
      <small>For when you switch back to it. Kuiwi can always use Wi-Fi. Untick this if you want to buy or borrow books there.</small></label>
    ${found.installed ? `
      <h2>Uninstall</h2>
      <p>This removes Unkindle, and Kobo's software is back at the next restart. Your books stay.</p>
      <label class="check"><input type="checkbox" id="apps"><span>Also delete Kuiwi</span>
        <small>This includes its highlights, notes and reading positions.</small></label>` : ""}`,
  [[found.installed ? "Update" : "Install", () => koboCopy({ stock_wifi: $("#wifi").checked ? "off" : "on" }), "main"],
    ...(found.installed ? [["Uninstall Unkindle", async () => {
      await kobo.uninstall(drive, { apps: $("#apps").checked });
      show(5, `
        <h1>Unkindle is uninstalled</h1>
        <p>Eject the drive, unplug the cable, and restart the Kobo to finish.</p>`, [["Start again", start]]);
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
    show(4, `<h1>It did not finish</h1><p>Unkindle will not start on its own, so your Kobo works as before.</p>`,
      [["Try again", koboConnect, "main"]]);
    fail(e);
  } finally {
    removeEventListener("beforeunload", stay);
  }
}

function koboDone() {
  show(5, `
    <h1>Now start it for the first time</h1>
    <ol>
      <li><strong>Eject</strong> the drive on your computer, then <strong>unplug the cable</strong>.</li>
      <li>The Kobo says it is updating, and restarts. If it does not within a minute, restart it yourself.</li>
      <li>Leave it alone until <strong>Kuiwi</strong> appears.</li>
    </ol>
    <div class="box key">
      <h2>Remember this: seven presses</h2>
      <p>To go back to Kobo's own software, press the power button <strong>seven times, quickly</strong>. It works at any time, even if
        Kuiwi is frozen. The Kobo restarts for it, and Kuiwi returns at the restart after that.</p>
    </div>
    <ul>
      <li><strong>To add books with Calibre or by cable,</strong> plug the Kobo in and tap Connect.</li>
      <li><strong>To skip Kuiwi while the Kobo starts,</strong> hold a page button.</li>
      <li><strong>To remove Unkindle,</strong> come back to this page.</li>
    </ul>`,
  [["Finish", start, "main"]]);
}

start();
