import { identity, isKindle, modelName } from "./kindle.js";
import { identify } from "./kobo.js";

export async function detect(drive) {
  const reader = await identify(drive);
  if (reader?.tolino) return { brand: "Tolino", ...reader };
  if (await isKindle(drive)) {
    if (reader) throw new Error("This drive contains both Kindle and Kobo files. Choose the reader’s own USB drive.");
    const { firmware, check, uncertain } = await identity(drive);
    return { brand: "Kindle", model: modelName(check?.model), firmware, uncertain };
  }
  if (reader) return { brand: "Kobo", ...reader };
  throw new Error("Couldn’t recognize this reader. Choose the Kindle or KOBOeReader drive itself, not a folder inside it.");
}
