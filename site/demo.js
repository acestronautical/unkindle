// A pretend Kindle in the browser's private storage, for ?demo and for tests.
import { Drive } from "./drive.js";

// ?demo is an Oasis 3, and ?demo=older a Paperwhite 3.
const OLDER = new URLSearchParams(location.search).get("demo") === "older";
const FIRMWARE = OLDER ? "5.16.2.1.1" : "5.18.2";

export async function demoKindle() {
  const storage = await navigator.storage.getDirectory();
  const root = await storage.getDirectoryHandle(OLDER ? "Older Kindle" : "Kindle", { create: true });
  const drive = new Drive(root);
  if (!(await drive.exists("system"))) {
    await drive.write("system/version.txt", `Kindle ${FIRMWARE} (443455 025)\n`);
    await drive.write("documents/My book.epub", "not really a book");
  }
  return root;
}

/** Keep each practice model on its own virtual drive. */
export async function demoKobo() {
  const model = new URLSearchParams(location.search).get("demo");
  const id = model === "sage" ? 383 : model === "elipsa" ? 387 : model === "elipsa2e" ? 389 : 388;
  const name = id === 388 ? "KOBOeReader" : `KOBOeReader-${id}`;
  const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
  const drive = new Drive(root);
  if (!(await drive.exists(".kobo"))) {
    await drive.write(".kobo/version", `N000000000000,4.1.15,4.38.23852,4.1.15,4.1.15,00000000-0000-0000-0000-000000000${id}`);
    await drive.write("My book.epub", "not really a book");
  }
  // A real Kobo consumes the update on restart, before the next USB connection.
  await drive.remove(".kobo/KoboRoot.tgz");
  return root;
}

/** What a jailbroken Kindle does with the test file. */
export async function demoRestart() {
  const drive = new Drive(await demoKindle());
  if (!(await drive.text("emergency.sh"))?.includes("Checks a Kindle for Unkindle")) return;
  await drive.write("unkindle-check.txt", `unkindle_check=1
model=${OLDER ? "0G1" : "0WL"}
firmware=${FIRMWARE}
hardfloat=${OLDER ? "no" : "yes"}
passcode=no
page_buttons=${OLDER ? "no" : "yes"}
chpst=yes
firewall=${OLDER ? "no" : "yes"}
interface_job=yes
ssh=yes
done=yes
`);
  await drive.remove("emergency.sh");
}
