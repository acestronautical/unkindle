#!/bin/sh
# Builds dist/unkindle, the folder that goes on the Kindle. Needs Zig (ZIG=path if it is not on PATH).
set -eu
cd "$(dirname "$0")"
zig=${ZIG:-zig}
command -v "$zig" >/dev/null || { echo "Zig is missing: https://ziglang.org/download/" >&2; exit 1; }

rm -rf dist build
mkdir -p dist build
cp -R device dist/unkindle

# The oldest processor supported. Newer ones can divide in hardware, which crashes on it.
cpu=-mcpu=cortex_a9

# Firmware 5.16.3 changed from soft-float to hard-float libraries. A program that uses them only runs on its own kind.
for kind in hf:kaf-stub :kaf-stub-soft; do
    target=arm-linux-gnueabi${kind%%:*}.2.17
    # Links against an empty stand-in, so no Amazon library is needed to build.
    "$zig" cc -target "$target" $cpu -shared -fPIC -Wl,-soname,liblipc.so.1 src/lipc_stub.c -o build/liblipc.so
    # -z lazy: with Zig's default of immediate binding, the Kindle's glibc 2.20 loader crashes.
    "$zig" cc -target "$target" $cpu -O2 -s -fno-stack-protector -D_start=main -Wno-main-return-type \
        -Wl,-z,lazy src/kaf-stub.c -Lbuild -llipc -o "dist/unkindle/${kind#*:}"
done
# These carry everything they need, so one build runs on both.
for name in page-key-held power-presses show-picture; do
    "$zig" cc -target arm-linux-musleabihf $cpu -static -O2 -s "src/$name.c" -o "dist/unkindle/$name"
done
sh mtp/build.sh
mkdir dist/unkindle/mtp
cp build/mtp/umtprd build/mtp/LICENSE build/mtp/source.tar.gz dist/unkindle/mtp/
echo "Built dist/unkindle"
