// Shared drive access for the setup page and demo. `root` is a FileSystemDirectoryHandle.

const isMissing = (e) => e.name === "NotFoundError" || e.name === "TypeMismatchError";

export class Drive {
  constructor(root) {
    this.root = root;
  }

  async folder(parts, create = false) {
    let dir = this.root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
    return dir;
  }

  async hasFolder(name) {
    try {
      await this.folder([name]);
      return true;
    } catch (e) {
      if (isMissing(e)) return false;
      throw e;
    }
  }

  async read(path) {
    const parts = path.split("/");
    const name = parts.pop();
    try {
      const file = await (await (await this.folder(parts)).getFileHandle(name)).getFile();
      return new Uint8Array(await file.arrayBuffer());
    } catch (e) {
      if (isMissing(e)) return null;
      throw e;
    }
  }

  async text(path) {
    const bytes = await this.read(path);
    return bytes && new TextDecoder().decode(bytes);
  }

  async exists(path) {
    const parts = path.split("/");
    const name = parts.pop();
    try {
      const dir = await this.folder(parts);
      for await (const entry of dir.keys()) if (entry === name) return true;
      return false;
    } catch (e) {
      if (isMissing(e)) return false;
      throw e;
    }
  }

  async write(path, data) {
    const parts = path.split("/");
    const name = parts.pop();
    const handle = await (await this.folder(parts, true)).getFileHandle(name, { create: true });
    const out = await handle.createWritable();
    await out.write(data);
    await out.close();
  }

  async remove(path) {
    const parts = path.split("/");
    const name = parts.pop();
    try {
      await (await this.folder(parts)).removeEntry(name, { recursive: true });
    } catch (e) {
      if (!isMissing(e)) throw e;
    }
  }
}

/** Read back small generated files and startup switches before reporting success. */
export async function writeVerified(drive, path, data) {
  const expected = typeof data === "string" ? new TextEncoder().encode(data) : data;
  try {
    await drive.write(path, expected);
    const actual = await drive.read(path);
    if (actual?.length !== expected.length || !expected.every((byte, i) => byte === actual[i])) {
      throw new Error(`${path} did not copy correctly. Please try again.`);
    }
  } catch (error) {
    await drive.remove(path);
    throw error;
  }
}

const json = async (drive, path) => {
  try {
    return JSON.parse(await drive.text(path));
  } catch (e) {
    if (e instanceof SyntaxError) return null;
    throw e;
  }
};

/** What the Kuiwi in this folder does online by itself, or will once it starts. */
export async function readChoices(drive, folder) {
  const waiting = await json(drive, `${folder}/setup.json`);
  const settings = await json(drive, `${folder}/data/settings.json`);
  return {
    updates: (waiting?.check_updates ?? settings?.updates?.check) === true,
    clock: (waiting?.auto_time ?? settings?.auto_time) === true,
  };
}

/** Leaves what changed for Kuiwi to take in when it starts, as its settings are its own. */
export async function saveChoices(drive, folder, { updates, clock }) {
  const now = await readChoices(drive, folder);
  const changed = {
    ...(updates !== now.updates && { check_updates: updates }),
    ...(clock !== now.clock && { auto_time: clock }),
  };
  if (!Object.keys(changed).length) return;
  const waiting = await json(drive, `${folder}/setup.json`);
  await writeVerified(drive, `${folder}/setup.json`, JSON.stringify({ ...waiting, ...changed }));
}

/** Changes `key = value` lines in the settings file, keeping its comments. */
export function applySettings(text, settings) {
  for (const [key, value] of Object.entries(settings)) {
    const line = new RegExp(`^${key}[ \\t]*=.*$`, "m");
    if (!line.test(text)) throw new Error(`The settings file has no "${key}"`);
    text = text.replace(line, () => `${key} = ${value}`.trimEnd());
  }
  return text;
}
