// Just enough of a zip reader for the releases we ship: stored and deflated entries, no zip64.

const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function matchesFile(file, bytes) {
  return bytes != null && bytes.length === file.size && crc32(bytes) === file.crc;
}

export function requireFiles(files, paths) {
  for (const path of paths) {
    const entries = files.filter((file) => file.path === path);
    if (entries.length !== 1 || !entries[0].size) throw new Error(`The download is not complete. Check ${path}.`);
  }
}

export function requireKuiwi(files) {
  requireFiles(files, ["kuiwi/kuiwi-start", "kuiwi/kuiwi"]);
}

/** Lists the files in a zip as { path, size, crc, read() }. */
export function readZip(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This download is not a complete zip file.");
  const files = [];
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("This zip file is damaged.");
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (path.endsWith("/")) continue;
    if (path.startsWith("/") || path.split("/").includes("..")) throw new Error(`Unsafe path in zip: ${path}`);
    files.push({
      path,
      size,
      crc,
      async read() {
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = new Uint8Array(buffer, start, packed);
        if (method === 0) return data;
        if (method !== 8) throw new Error(`Unsupported compression in ${path}`);
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      },
    });
  }
  return files;
}
