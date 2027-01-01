#!/bin/sh
# Builds dist/kobo: KoboRoot.tgz, which goes in .kobo on the drive and which the Kobo unpacks when it next starts, and the
# folder for .adds. Run ./build.sh first.
set -eu
cd "$(dirname "$0")/.."
[ -f dist/unkindle/power-presses ] || { echo "Run ./build.sh first" >&2; exit 1; }
rm -rf dist/kobo
mkdir -p dist/kobo
cp -R kobo/unkindle dist/kobo/unkindle
cp -R dist/unkindle/mtp dist/kobo/unkindle/
for name in page-key-held power-presses show-picture; do cp "dist/unkindle/$name" dist/kobo/unkindle/; done
# The same bytes each time, owned by root, and nothing that is only about this computer. It has to name the folders too, but
# must not change what they allow.
python3 - <<'P'
import gzip, io, os, tarfile
out = io.BytesIO()
with tarfile.open(fileobj=out, mode="w", format=tarfile.USTAR_FORMAT) as tar:
    for name in ("etc/udev/rules.d/99-unkindle.rules", "usr/local/unkindle", "usr/local/unkindle/start"):
        path = os.path.join("kobo/root", name)
        entry = tarfile.TarInfo("./" + name)
        if os.path.isdir(path):
            entry.type, entry.mode = tarfile.DIRTYPE, 0o755
            tar.addfile(entry)
        else:
            entry.size, entry.mode = os.path.getsize(path), 0o755 if name.endswith("start") else 0o644
            with open(path, "rb") as file:
                tar.addfile(entry, file)
with open("dist/kobo/KoboRoot.tgz", "wb") as file:
    file.write(gzip.compress(out.getvalue(), mtime=0))
P
echo "Built dist/kobo"
