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

# For the Kobo part of the page, which only shows with ?kobo so far. KUIWI_KOBO is a zip of a build to try.
if [ -n "${KUIWI_KOBO:-}" ]; then
    ./kobo/build.sh
    (cd dist/kobo && zip -qrX "$out/files/unkindle-kobo.zip" KoboRoot.tgz unkindle)
    cp "$KUIWI_KOBO" "$out/files/kuiwi-kobo.zip"
fi

grep -v '^#' apps.txt | while read -r app folder sum url; do
    file="downloads/${url##*/}"
    [ -f "$file" ] || { curl -fsSL -o "$file.part" "$url" && mv "$file.part" "$file"; }
    [ "$(shasum -a 256 "$file" | cut -d' ' -f1)" = "$sum" ] || { rm -f "$file"; echo "$app does not match its checksum" >&2; exit 1; }
    cp "$file" "dist/site/files/$app.zip"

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
du -sh dist/site
