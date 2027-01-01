#!/bin/sh
# Builds dist/site, the setup page with everything it installs. Run ./build.sh first.
#   python3 -m http.server -d dist/site   then open http://localhost:8000/?demo
set -eu
cd "$(dirname "$0")"
[ -f dist/unkindle/kaf-stub ] || { echo "Run ./build.sh first" >&2; exit 1; }
out="$PWD/dist/site"
rm -rf dist/site dist/by-hand
mkdir -p dist/site/files downloads
cp site/* assets/icon.svg dist/site/
(cd dist && zip -qrX "$out/files/unkindle.zip" unkindle)

# The page offers Kobos when there is a Kuiwi for them: in apps.txt, or KUIWI_KOBO, a zip of a build to try.
[ -z "${KUIWI_KOBO:-}" ] || cp "$KUIWI_KOBO" "$out/files/kuiwi-kobo.zip"
if [ -n "${KUIWI_KOBO:-}" ] || grep -q '^kuiwi-kobo ' apps.txt; then
    ./kobo/build.sh
    (cd dist/kobo && zip -qrX "$out/files/unkindle-kobo.zip" KoboRoot.tgz unkindle)
fi

grep -v '^#' apps.txt | while read -r app folder sum url; do
    if [ "$app" = kuiwi-kobo ] && [ -n "${KUIWI_KOBO:-}" ]; then continue; fi
    file=$(sh ./download.sh "$app" "$sum" "$url" -sS)
    # One of ours comes first.
    [ -f "dist/site/files/$app.zip" ] || cp "$file" "dist/site/files/$app.zip"
    [ "$app" != kuiwi-kobo ] || continue

    # For browsers that cannot write to a drive.
    rm -rf dist/by-hand
    mkdir -p dist/by-hand
    unzip -q "$file" "$folder/*" -d dist/by-hand
    cp -R dist/unkindle dist/by-hand/
    sed -i.bak "s/^app *=.*/app = $folder/" dist/by-hand/unkindle/unkindle.conf && rm dist/by-hand/unkindle/unkindle.conf.bak
    cp dist/unkindle/autostart.sh dist/by-hand/emergency.sh
    (cd dist/by-hand && zip -qrX "$out/files/by-hand-$app.zip" .)
done
rm -rf dist/by-hand
# What the page says an update brings. Kuiwi has it in a file, and its releases before that only in their address.
python3 - "$out/files" apps.txt <<'END'
import json, re, sys, zipfile
from pathlib import Path
folder, apps = Path(sys.argv[1]), Path(sys.argv[2]).read_text()
found = {}
for name in ("kuiwi", "kuiwi-kobo"):
    path = folder / f"{name}.zip"
    if not path.exists():
        continue
    with zipfile.ZipFile(path) as zip:
        if name == "kuiwi-kobo" and "kuiwi/assets/sunxi" in zip.namelist():
            found["sunxi"] = zip.read("kuiwi/assets/sunxi").decode().strip()
        if "kuiwi/assets/version" in zip.namelist():
            found[name] = zip.read("kuiwi/assets/version").decode().strip()
        elif at := re.search(rf"^{name} .*/download/v([^/]+)/", apps, re.M):
            found[name] = at[1]
(folder / "versions.json").write_text(json.dumps(found) + "\n")
END
du -sh dist/site
