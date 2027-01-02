import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { install as installKindle, kuiwiOn, modelName, problems } from "../site/kindle.js";
import { inspect as inspectKobo, install as installKobo } from "../site/kobo.js";
import { crc32 } from "../site/zip.js";
import { detect } from "../site/reader.js";
import { Drive } from "../site/drive.js";
import { searchModels } from "../site/compatibility.js";

test("compatibility search distinguishes generations, model codes and package support", () => {
  const versions = { "kuiwi-kobo": "1" };
  const names = (q) => searchModels(q, versions).map(({ name }) => name);
  assert.deepEqual(names("paperwhite 5"), ["Kindle Paperwhite 5"]);
  assert.deepEqual(names("11th generation"), ["Kindle Paperwhite 5", "Kindle Basic 4"]);
  assert.deepEqual(names("0wl"), ["Kindle Oasis 3"]);
  assert.deepEqual(names("Clara Color"), ["Kobo Clara Colour (393)"]);
  assert.equal(searchModels("cadmus", versions)[0].status, "Not supported by this build");
  assert.match(searchModels("383", { ...versions, sunxi: "experimental" })[0].status, /Experimental/);
  assert.equal(searchModels("monzaTolino", versions)[0].status, "Identification only");
  assert.deepEqual(names("nonexistent"), []);
});

test("drive detection is read-only and rejects incomplete or conflicting markers", async () => {
  function disk(folders, suffix, files = {}) {
    return new Drive({
      getFileHandle(name) {
        if (name in files) return { getFile: () => new Blob([files[name]]) };
        throw new DOMException("Missing file", "NotFoundError");
      },
      async getDirectoryHandle(name, { create }) {
        assert.equal(create, false);
        if (name === ".kobo" && suffix) return {
          getFileHandle(file) {
            assert.equal(file, "version");
            return { getFile: () => new Blob([`dummy,,4.38,,,00000000-0000-0000-0000-000000000${suffix}`]) };
          },
        };
        if (folders.includes(name)) return { getFileHandle: (file) => this.getFileHandle(`${name}/${file}`) };
        throw new DOMException("Missing directory", "NotFoundError");
      },
    });
  }
  const kindle = ["documents", "system"];
  assert.equal((await detect(disk(kindle))).uncertain, true);
  const version = await detect(disk(kindle, null, { "system/version.txt": "Kindle 5.18.2 (build)" }));
  assert.equal(version.brand, "Kindle");
  assert.equal(version.uncertain, false);
  assert.equal(version.firmware, "5.18.2");
  const checked = await detect(disk(kindle, null, { "unkindle-check.txt": "unkindle_check=1\nmodel=0WL\ndone=yes" }));
  assert.equal(checked.model, "Kindle Oasis 3");
  assert.equal((await detect(disk([], 388))).model, "Kobo Libra 2");
  assert.equal((await detect(disk([], 399))).brand, "Kobo");
  assert.equal((await detect(disk(kindle, 690))).brand, "Tolino");
  assert.equal((await detect(disk([".tolino"]))).familyOnly, true);
  assert.equal((await detect(disk([".tolino"], 388))).familyOnly, true);
  await assert.rejects(detect(disk(["Books", "Android"])), /recognize/);
  await assert.rejects(detect(disk([], "bad388")), /invalid/);
  await assert.rejects(detect({ text: () => "not a version" }), /invalid/);
  await assert.rejects(detect(disk(["documents"])), /recognize/);
  await assert.rejects(detect(disk(kindle, 388)), /both Kindle and Kobo/);
});

test("preflight and both standalone supervisors agree on USB function detection", (t) => {
  const root = mkdtempSync(join(tmpdir(), "reader-usb-"));
  const functions = join(root, "functions");
  const gadget = join(root, "mtpgadget");
  t.after(() => {
    unlinkSync(functions);
    rmdirSync(gadget);
    rmdirSync(root);
  });
  const probes = ["device/check.sh", "device/unkindle.sh", "kobo/unkindle/unkindle.sh"].map((path) => {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    return source.match(/^uses_mtp\(\) \{[^]*?^\}/m)[0];
  });
  const check = (list, expected) => {
    writeFileSync(functions, `${list}\n`);
    for (const probe of probes) {
      const answer = execFileSync("/bin/sh", ["-c", `${probe}\nif uses_mtp; then echo yes; else echo no; fi`], {
        encoding: "utf8", env: { PATH: "/usr/bin:/bin", UNKINDLE_GADGETS: root, UNKINDLE_FUNCTIONS: functions },
      });
      assert.equal(answer.trim(), expected);
    }
  };
  check("mass_storage,adb", "no");
  check("mtp_test", "no");
  check("adb,mtp,mass_storage", "yes");
  mkdirSync(gadget);
  check("mass_storage", "yes");
});

test("CPU checks distinguish unavailable NEON from missing kernel information", (t) => {
  const root = mkdtempSync(join(tmpdir(), "reader-cpu-"));
  const cpu = join(root, "cpuinfo");
  t.after(() => {
    unlinkSync(cpu);
    rmdirSync(root);
  });
  const check = { firmware: "5.16.3", chpst: "yes", interface_job: "yes" };
  for (const path of ["device/check.sh", "kobo/unkindle/start.sh"]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    const probe = source.match(/^cpu_features\(\) \{[^]*?^\}/m)[0];
    for (const [features, expected] of [["thumb vfp neon", "yes"], ["fp asimd", "yes"], ["thumb vfp", "no"], ["", "unknown"]]) {
      writeFileSync(cpu, `Features\t: ${features}\n`);
      const neon = execFileSync("/bin/sh", ["-c", `${probe}\ncpu_features "$1"`, "test", cpu], { encoding: "utf8" }).trim();
      assert.equal(neon, expected);
      assert.equal(problems({ ...check, neon }).length, expected === "no" ? 1 : 0);
    }
  }
});

test("Kobo USB identity uses the product or a recognized model, never a default Libra 2", (t) => {
  const root = mkdtempSync(join(tmpdir(), "reader-product-"));
  const folder = join(root, ".kobo");
  mkdirSync(folder);
  t.after(() => {
    unlinkSync(join(folder, "version"));
    rmdirSync(folder);
    rmdirSync(root);
  });
  const source = readFileSync(new URL("../kobo/unkindle/unkindle.sh", import.meta.url), "utf8");
  const lookup = source.slice(source.indexOf("usb_product()"), source.indexOf("export UNKINDLE_USB_PRODUCT"));
  const identify = (name, model) => {
    writeFileSync(join(folder, "version"), `dummy,,4.38.23429,,,${model}\r\n`);
    return execFileSync("/bin/sh", ["-c", `log() { :; }\n${lookup}\necho "$product"`], {
      encoding: "utf8", env: { PATH: "/bin:/usr/bin", PRODUCT: name, US: root },
    }).trim();
  };
  const uuid = "00000000-0000-0000-0000-000000000";
  assert.equal(identify("frost", uuid + "388"), "0x4229");
  assert.equal(identify("spaKoboBW", ""), "0x4239");
  for (const [name, id, product] of [["monzaTolino", 690, "0x5237"], ["spaTolinoColour", 693, "0x5238"], ["spaTolinoBW", 691, "0x5239"]]) {
    assert.equal(identify(name, ""), product);
    assert.equal(identify("", uuid + id), product);
  }
  assert.equal(identify("", uuid + "380"), "0x4229");
  assert.equal(identify("new", uuid + "390"), "0x4237");
  assert.equal(identify("", "invalid388"), "unknown");
  assert.equal(identify("new", uuid + "999"), "unknown");
});

test("untested Kindles can proceed on older or unknown firmware unless a required capability fails", () => {
  for (const firmware of ["5.6.1.1", "5.3.7.3", ""]) {
    const check = { firmware, chpst: "yes", interface_job: "yes", neon: "yes" };
    assert.deepEqual(problems(check), []);
    for (const missing of ["chpst", "interface_job", "neon"]) {
      assert.equal(problems({ ...check, [missing]: "no" }).length, 1);
    }
  }
});

test("an MTP gadget rules out drive setup, not the firmware version alone", () => {
  const check = { firmware: "5.18.5", chpst: "yes", interface_job: "yes" };
  assert.deepEqual(problems(check), []);
  assert.match(problems({ ...check, mtp: "yes" })[0], /portable device instead of a USB drive/);
});

test("early touchscreen Kindles are named without claiming verified support", () => {
  for (const [model, name] of [["0F", "Kindle Touch"], ["12", "Kindle Touch"], ["1B", "Kindle Paperwhite 1"], ["24", "Kindle Paperwhite 1"]]) {
    assert.equal(modelName(model), name);
    assert.equal(kuiwiOn({ model }), "may");
  }
  assert.equal(modelName("0WL"), "Kindle Oasis 3");
  assert.equal(modelName("0J"), null);
  assert.equal(modelName("F"), null);
});

test("tentative Kindle codes retain their identity without claiming verified support", () => {
  for (const code of ["56T", "6HN", "5R0", "65P", "65Q"]) {
    assert.match(modelName(code), new RegExp(`provisional: ${code}`));
    assert.equal(kuiwiOn({ model: code }), "may");
    assert.match(searchModels(code, {})[0].status, /Provisional/);
  }
  for (const model of ["06", "08", "0A", "0E", "23"]) {
    assert.match(problems({ model, neon: "yes", chpst: "yes", interface_job: "yes" })[0], /Five-way/);
  }
});

test("recognized Kobo revisions keep the warning unless verified with the published app", async () => {
  const inspect = (id, sunxi) => inspectKobo({
    text: (path) => path === ".kobo/version" ? `dummy,,4.38.23429,,,00000000-0000-0000-0000-000000000${id}\n` : null,
    exists: () => false,
    hasFolder: () => false,
  }, sunxi);
  for (const [id, name] of [[340, "Kobo Mini"], [380, "Kobo Forma 32GB"], [395, "Kobo Clara BW (TPV)"], [999, null]]) {
    const found = await inspect(id);
    assert.equal(found.model, name);
    assert.equal(found.tested, false);
  }
  assert.equal((await inspect(388)).tested, true);
  for (const id of [383, 387]) {
    assert.equal((await inspect(id)).display, "unsupported");
    assert.equal((await inspect(id, "experimental")).display, "experimental");
    assert.equal((await inspect(id, "experimental")).tested, false);
  }
  assert.equal((await inspect(389, "experimental")).display, "standard");
});

test("a stale archive is refreshed once and a bad response never replaces it", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "app-cache-"));
  const source = join(cwd, "app.zip");
  t.after(() => {
    unlinkSync(source);
    unlinkSync(join(cwd, "downloads", "app.zip"));
    rmdirSync(join(cwd, "downloads"));
    rmdirSync(cwd);
  });
  const script = fileURLToPath(new URL("../download.sh", import.meta.url));
  const fetch = (version) => {
    const sum = createHash("sha256").update(version).digest("hex");
    return execFileSync("sh", [script, "app", sum, pathToFileURL(source).href, "-sS"], { cwd, encoding: "utf8", stdio: "pipe" }).trim();
  };
  writeFileSync(source, "old");
  const cached = join(cwd, fetch("old"));
  writeFileSync(source, "new");
  fetch("old");
  fetch("new");
  assert.equal(readFileSync(cached, "utf8"), "new");
  assert.throws(() => fetch("next"), /does not match/);
  assert.equal(readFileSync(cached, "utf8"), "new");
  assert.deepEqual(readdirSync(join(cwd, "downloads")), ["app.zip"]);
});

function file(path, text) {
  const bytes = new TextEncoder().encode(text);
  return { path, size: bytes.length, crc: crc32(bytes), read: async () => bytes };
}

const app = [file("kuiwi/kuiwi-start", "start"), file("kuiwi/kuiwi", "reader"), file("kuiwi/assets/version", "1.9.5\n")];
const devices = [
  {
    name: "Kindle", install: installKindle, root: "", start: "emergency.sh",
    choice: { app: "kuiwi", strip: "full", network: "app", bluetooth: true, updates: false, clock: false, every: true },
    unkindle: [file("unkindle/autostart.sh", "boot"), file("unkindle/unkindle.sh", "run"), file("unkindle/unkindle.conf", "# Keep\napp =\nstrip =\nnetwork =\nalso_stop =")],
    settings: "# Keep\napp = kuiwi\nstrip = full\nnetwork = app\nalso_stop =",
  },
  {
    name: "Kobo", install: installKobo, root: ".adds/", start: ".adds/unkindle/start.sh",
    choice: { stock_wifi: "off", updates: false, clock: false },
    unkindle: [file("unkindle/start.sh", "boot"), file("unkindle/unkindle.sh", "run"), file("KoboRoot.tgz", "update"), file("unkindle/unkindle.conf", "# Keep\nstock_wifi = on")],
    settings: "# Keep\nstock_wifi = off",
  },
];

for (const { name, install, root, start, choice, unkindle, settings } of devices) {
  const launcher = `${root}kuiwi/kuiwi-start`;
  function drive() {
    const files = new Map([[start, "old"], [`${root}kuiwi/data/settings.json`, "saved"]]);
    if (name === "Kobo") files.set(".kobo/version", new TextEncoder().encode("dummy,,4.38.23429,,,00000000-0000-0000-0000-000000000388"));
    return {
      exists: (path) => files.has(path),
      hasFolder: (path) => files.has(path),
      read: (path) => files.get(path),
      text: (path) => !files.has(path) ? null : typeof files.get(path) === "string" ? files.get(path) : new TextDecoder().decode(files.get(path)),
      write: (path, data) => files.set(path, typeof data === "string" ? new TextEncoder().encode(data) : data),
      remove: (path) => files.delete(path),
    };
  }

  if (name === "Kobo") test("Sage and original Elipsa require display support in the actual download before any writes", async () => {
    for (const id of [383, 387]) {
      const disk = drive();
      disk.write(".kobo/version", `dummy,,4.38.23429,,,00000000-0000-0000-0000-000000000${id}`);
      for (const archive of [app, [...app, file("kuiwi/assets/sunxi", "unknown")]]) {
        await assert.rejects(install(disk, choice, { app: archive, unkindle }, () => {}), /doesn’t support/);
        assert.equal(disk.read(start), "old");
        assert.equal(disk.exists(launcher), false);
        assert.equal(disk.exists(".kobo/KoboRoot.tgz"), false);
      }
      await install(disk, choice, { app: [...app, file("kuiwi/assets/sunxi", "experimental\n")], unkindle }, () => {});
      assert.equal(disk.text(start), "boot");
    }
  });

  if (name === "Kobo") test("Kobo preserves an already pending firmware update", async () => {
    const disk = drive();
    disk.write(".kobo/KoboRoot.tgz", "pending");
    await assert.rejects(install(disk, choice, { app, unkindle }, () => {}), /already waiting/);
    assert.equal(disk.text(".kobo/KoboRoot.tgz"), "pending");
    assert.equal(disk.read(start), "old");
  });

  if (name === "Kobo") test("Tolino detection never stages a Kobo startup package", async () => {
    const older = drive();
    older.remove(".kobo/version");
    older.write(".tolino", "");
    await assert.rejects(install(older, choice, { app, unkindle }, () => {}), /different startup package/);
    assert.equal(older.read(start), "old");
    for (const [id, model] of [[690, "Tolino Vision Color"], [691, "Tolino Shine 5"], [693, "Tolino Shine Color"]]) {
      const disk = drive();
      disk.write(".kobo/version", `dummy,,5.18.264769,,,00000000-0000-0000-0000-000000000${id}`);
      assert.equal((await inspectKobo(disk)).model, model);
      await assert.rejects(install(disk, choice, { app, unkindle }, () => {}), /different startup package/);
      assert.equal(disk.read(start), "old");
      assert.equal(disk.exists(launcher), false);
      assert.equal(disk.exists(".kobo/KoboRoot.tgz"), false);
    }
  });

  test(`${name} installs Kuiwi without replacing reader data`, async () => {
    const disk = drive();
    await install(disk, choice, { app, unkindle }, () => {});
    assert.equal(disk.text(launcher), "start");
    assert.equal(disk.text(`${root}kuiwi/assets/version`), "1.9.5\n");
    assert.equal(disk.read(`${root}kuiwi/data/settings.json`), "saved");
    assert.equal(disk.text(`${root}unkindle/unkindle.conf`), settings);
    assert.equal(disk.text(start), "boot");
  });

  test(`${name} hands over what Kuiwi may do online only when that changed`, async () => {
    const [setup, saved] = [`${root}kuiwi/setup.json`, `${root}kuiwi/data/settings.json`];
    const on = '{"updates":{"check":true},"auto_time":true,"look":1}';
    for (const [before, waiting, updates, clock, after] of [
      [null, null, false, false, null],
      [null, null, true, false, '{"check_updates":true}'],
      [null, null, false, true, '{"auto_time":true}'],
      [on, null, true, true, null],
      [on, null, false, true, '{"check_updates":false}'],
      [on, '{"check_updates":false}', false, true, '{"check_updates":false}'],
      [on, '{"check_updates":false}', false, false, '{"check_updates":false,"auto_time":false}'],
      [null, '{"check_updates":true}', false, false, '{"check_updates":false}'],
    ]) {
      const disk = drive();
      if (before) disk.write(saved, before);
      else disk.remove(saved);
      if (waiting) disk.write(setup, waiting);
      await install(disk, { ...choice, updates, clock }, { app, unkindle }, () => {});
      assert.equal(disk.text(setup), after);
      assert.equal(disk.text(saved), before);
    }
  });

  test(`${name} leaves startup disabled on a same-size copy error`, async () => {
    const disk = drive();
    const read = disk.read;
    disk.read = (path) => path === launcher ? new Uint8Array(5) : read(path);
    await assert.rejects(install(disk, choice, { app, unkindle }, () => {}), /did not copy correctly/);
    assert.equal(disk.read(start), undefined);
    assert.equal(disk.read(".kobo/KoboRoot.tgz"), undefined);
  });

  test(`${name} rejects missing or empty reader binaries before disabling a working installation`, async () => {
    const disk = drive();
    const partial = app.filter((entry) => entry.path !== "kuiwi/kuiwi");
    for (const archive of [partial, [...partial, file("kuiwi/kuiwi", "")]]) {
      await assert.rejects(install(disk, choice, { app: archive, unkindle }, () => {}), /not complete/);
      assert.equal(disk.read(start), "old");
      assert.equal(disk.read(launcher), undefined);
    }
  });

  test(`${name} refuses to start with damaged settings or startup files`, async () => {
    for (const target of [`${root}unkindle/unkindle.conf`, start, ...(name === "Kobo" ? [".kobo/KoboRoot.tgz"] : [])]) {
      const disk = drive();
      const write = disk.write;
      disk.write = (path, data) => {
        const template = name === "Kobo" && path.endsWith(".conf") && !disk.exists(path);
        return write(path, path === target && !template ? new Uint8Array(data.length) : data);
      };
      await assert.rejects(install(disk, choice, { app, unkindle }, () => {}), /did not copy correctly/);
      assert.equal(disk.read(start), undefined);
      assert.equal(disk.read(".kobo/KoboRoot.tgz"), undefined);
    }
  });
}
