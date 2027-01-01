#!/bin/sh
# The bundled responder is dormant. Only the standalone lab gets a test profile.
set -eu
cd "$(dirname "$0")/.."
rev=c79faa212108cce4909ab28dfafe6abca82d2d1c
sum=327a4f943386b716ddb46a8f86c2a669933bc2bbfa766a6dd52c48bb73f2866f
case "${1:-arm}" in
    arm) command -v "${ZIG:-zig}" >/dev/null || { echo "Zig 0.13 is required" >&2; exit 1; } ;;
    test) [ "$(uname -s)" = Linux ] || { echo "Fake FunctionFS requires Linux" >&2; exit 1; } ;;
    *) echo "usage: sh mtp/build.sh [arm|test]" >&2; exit 1 ;;
esac

archive=$(sh download.sh uMTP-Responder "$sum" "https://codeload.github.com/viveris/uMTP-Responder/tar.gz/$rev" -sS)
mkdir -p build
work=$(mktemp -d build/mtp.XXXXXX)
trap 'rm -rf "${work:?}"' EXIT
tar -xzf "$archive" --strip-components 1 -C "$work"
patch -d "$work" -p1 -F 0 <mtp/atomic.patch
cp mtp/inbox.h "$work/inc/"
if [ "${1:-arm}" = test ]; then
    make -s -C "$work" -j4 umtprd obj/fake_ffs.so
    PYTHONPATH="tests:$work/tests" python3 -B -m unittest -v mtp.Inbox test_mtp.Startup test_mtp.Transfers \
        test_mtp.Files.test_transfer_sizes test_mtp.Files.test_folders test_mtp.Files.test_unicode_names \
        test_mtp.Files.test_overwrite_with_a_smaller_file test_mtp.Files.test_rename \
        test_mtp.Files.test_partial_read_and_write
else
    make -s -C "$work" -j4 CC="${ZIG:-zig} cc -target arm-linux-musleabihf -mcpu=cortex_a9 -static"
    mkdir -p build/mtp
    cp "$work/LICENSE" mtp/umtprd.conf build/mtp/
    # Keep the verified archive, local changes and build instructions with the GPL binary.
    COPYFILE_DISABLE=1 tar -czf build/mtp/source.tar.gz "$archive" download.sh mtp/build.sh mtp/atomic.patch mtp/inbox.h mtp/umtprd.conf
    mv "$work/umtprd" build/mtp/
    echo "Built experimental build/mtp/umtprd"
fi
