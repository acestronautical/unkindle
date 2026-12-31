import assert from "node:assert/strict";
import { test } from "node:test";
import { install as installKindle } from "../site/kindle.js";
import { install as installKobo } from "../site/kobo.js";
import { crc32 } from "../site/zip.js";

function file(path, text) {
  const bytes = new TextEncoder().encode(text);
  return { path, size: bytes.length, crc: crc32(bytes), read: async () => bytes };
}

const app = [file("kuiwi/kuiwi-start", "start"), file("kuiwi/assets/version", "1.9.5\n")];
const devices = [
  {
    name: "Kindle", install: installKindle, root: "", start: "emergency.sh",
    choice: { app: "kuiwi", strip: "full", network: "app", bluetooth: true, every: true },
    unkindle: [file("unkindle/autostart.sh", "boot"), file("unkindle/unkindle.conf", "# Keep\napp =\nstrip =\nnetwork =\nalso_stop =")],
    settings: "# Keep\napp = kuiwi\nstrip = full\nnetwork = app\nalso_stop =",
  },
  {
    name: "Kobo", install: installKobo, root: ".adds/", start: ".adds/unkindle/start.sh",
    choice: { stock_wifi: "off" },
    unkindle: [file("unkindle/start.sh", "boot"), file("KoboRoot.tgz", "update"), file("unkindle/unkindle.conf", "# Keep\nstock_wifi = on")],
    settings: "# Keep\nstock_wifi = off",
  },
];

for (const { name, install, root, start, choice, unkindle, settings } of devices) {
  const launcher = `${root}kuiwi/kuiwi-start`;
  function drive() {
    const files = new Map([[start, "old"], [`${root}kuiwi/data/settings.json`, "saved"]]);
    return {
      read: (path) => files.get(path),
      text: (path) => new TextDecoder().decode(files.get(path)),
      write: (path, data) => files.set(path, typeof data === "string" ? new TextEncoder().encode(data) : data),
      remove: (path) => files.delete(path),
    };
  }

  test(`${name} installs Kuiwi without replacing reader data`, async () => {
    const disk = drive();
    await install(disk, choice, { app, unkindle }, () => {});
    assert.equal(disk.text(launcher), "start");
    assert.equal(disk.text(`${root}kuiwi/assets/version`), "1.9.5\n");
    assert.equal(disk.read(`${root}kuiwi/data/settings.json`), "saved");
    assert.equal(disk.text(`${root}unkindle/unkindle.conf`), settings);
    assert.equal(disk.text(start), "boot");
  });

  test(`${name} leaves startup disabled on a same-size copy error`, async () => {
    const disk = drive();
    const read = disk.read;
    disk.read = (path) => path === launcher ? new Uint8Array(5) : read(path);
    await assert.rejects(install(disk, choice, { app, unkindle }, () => {}), /did not copy correctly/);
    assert.equal(disk.read(start), undefined);
    assert.equal(disk.read(".kobo/KoboRoot.tgz"), undefined);
  });
}
