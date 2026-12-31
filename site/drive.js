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

/** Changes `key = value` lines in the settings file, keeping its comments. */
export function applySettings(text, settings) {
  for (const [key, value] of Object.entries(settings)) {
    const line = new RegExp(`^${key}[ \\t]*=.*$`, "m");
    if (!line.test(text)) throw new Error(`The settings file has no "${key}"`);
    text = text.replace(line, () => `${key} = ${value}`.trimEnd());
  }
  return text;
}
