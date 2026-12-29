#!/bin/sh
# Builds dist/unkindle, the folder that goes on the Kindle. Needs Zig (ZIG=path if it is not on PATH).
set -eu
cd "$(dirname "$0")"
zig=${ZIG:-zig}
command -v "$zig" >/dev/null || { echo "Zig is missing: https://ziglang.org/download/" >&2; exit 1; }

rm -rf dist build
mkdir -p dist build
cp -R device dist/unkindle

# Links against an empty stand-in, so no Amazon library is needed to build.
"$zig" cc -target arm-linux-gnueabihf.2.17 -shared -fPIC -Wl,-soname,liblipc.so.1 src/lipc_stub.c -o build/liblipc.so
# -z lazy: with Zig's default of immediate binding, the Kindle's glibc 2.20 loader crashes.
"$zig" cc -target arm-linux-gnueabihf.2.17 -O2 -s -fno-stack-protector -D_start=main -Wno-main-return-type \
    -Wl,-z,lazy src/kaf-stub.c -Lbuild -llipc -o dist/unkindle/kaf-stub
"$zig" cc -target arm-linux-musleabihf -static -O2 -s src/page-key-held.c -o dist/unkindle/page-key-held
"$zig" cc -target arm-linux-musleabihf -static -O2 -s src/power-presses.c -o dist/unkindle/power-presses
echo "Built dist/unkindle"
