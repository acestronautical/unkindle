#!/bin/sh
# Both the setup page and SSH deployment use the releases pinned in apps.txt.
set -eu
app=$1 sum=$2 url=$3
shift 3
mkdir -p downloads
file="downloads/${url##*/}"

matches() {
    [ -f "$1" ] && [ "$(shasum -a 256 "$1" | cut -d' ' -f1)" = "$sum" ]
}

# Different releases can have the same filename. Verify a replacement before using it.
if ! matches "$file"; then
    part=$(mktemp "$file.XXXXXX")
    trap 'rm -f "$part"' EXIT
    curl -fL "$@" -o "$part" "$url"
    matches "$part" || { echo "$app does not match its checksum" >&2; exit 1; }
    mv "$part" "$file"
    trap - EXIT
fi
echo "$file"
