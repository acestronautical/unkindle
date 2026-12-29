// A pretend Kindle in the browser's private storage, for ?demo and for tests.
import { Drive } from "./kindle.js";

export async function demoKindle() {
  const storage = await navigator.storage.getDirectory();
  const root = await storage.getDirectoryHandle("Kindle", { create: true });
  const drive = new Drive(root);
  if (!(await drive.exists("system"))) {
    await drive.write("system/version.txt", "Kindle 5.18.2 (443455 025)\n");
    await drive.write("documents/My book.epub", "not really a book");
  }
  return root;
}

/** What a jailbroken Oasis 3 does with the test file. */
export async function demoRestart() {
  const drive = new Drive(await demoKindle());
  if (!(await drive.text("emergency.sh"))?.includes("Checks a Kindle for Unkindle")) return;
  await drive.write("unkindle-check.txt", `unkindle_check=1
model=0WL
firmware=5.18.2
hardfloat=yes
passcode=no
page_buttons=yes
chpst=yes
firewall=yes
interface_job=yes
ssh=yes
done=yes
`);
  await drive.remove("emergency.sh");
}
