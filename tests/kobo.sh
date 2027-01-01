#!/bin/sh
# Runs the Kobo's scripts against stand-ins for its commands. Needs no Kobo and no root.
#
# Nothing here deletes anything: every case has a new folder below one temporary folder, which the system clears away. On a Mac
# the system also keeps all of it from writing anywhere else.
set -eu

here=$(cd "$(dirname "$0")" && pwd)

if [ "${1:-}" != fenced ]; then
    top=$(mktemp -d)
    top=$(cd "$top" && pwd -P)
    [ -n "$top" ] && [ "$top" != / ]
    if command -v sandbox-exec >/dev/null 2>&1; then
        exec sandbox-exec -p "(version 1)(allow default)(deny file-write*)(allow file-write* (subpath \"$top\") (literal \"/dev/null\") (literal \"/dev/tty\"))" \
            /bin/sh "$here/kobo.sh" fenced "$top"
    fi
    exec /bin/sh "$here/kobo.sh" fenced "$top"
fi

top=${2:?}
case "$top" in /*/*) ;; *) echo "not a temporary folder: $top" >&2; exit 1 ;; esac
bin="$top/bin"
mkdir "$bin" "$top/tmp"
export TMPDIR="$top/tmp"

# Stand-ins that only note that they were called.
for name in killall mount umount rmmod dosfsck fuser sync reboot; do
    printf '#!/bin/sh\necho "%s $*" >>"$CALLS"\n' "$name" >"$bin/$name"
done
printf '#!/bin/sh\ngrep -q "^killall -TERM.* nickel" "$CALLS" && exit 1\necho 77\n' >"$bin/pidof"
printf '#!/bin/sh\nexec /bin/sleep 0.02\n' >"$bin/sleep"
printf '#!/bin/sh\nexec /bin/sleep 0.02\n' >"$bin/usleep"
# Eject after the supervisor has seen the backing file, not on a wall-clock timer.
printf '%s\n' '#!/bin/sh' 'if [ "$1" = "$UNKINDLE_DEVICES/gadget/lun0/file" ]; then' \
    '    /bin/cat "$1" && : >"$1"' 'else' '    exec /bin/cat "$@"' 'fi' >"$bin/cat"
printf '%s\n' '#!/bin/sh' 'echo "insmod $*" >>"$CALLS"' '[ -z "${FAIL_STORAGE:-}" ] || exit 1' '[ -n "${COMPUTER:-}" ] || exit 0' \
    'case "$1" in */arcotg_udc.ko) exit 0 ;; esac' \
    '[ ! -d "$UNKINDLE_UDC" ] || echo configured >"$UNKINDLE_UDC/one/state"' 'echo /dev/mmcblk0p3 >"$UNKINDLE_DEVICES/gadget/lun0/file"' >"$bin/insmod"
chmod +x "$bin"/*
PATH="$bin:$PATH"
export PATH
# Never the real ones.
for name in killall mount umount insmod rmmod dosfsck fuser sync reboot pidof sleep usleep; do
    [ "$(command -v "$name")" = "$bin/$name" ] || { echo "no stand-in for $name" >&2; exit 1; }
done

failed=0
check() {
    if eval "$2"; then
        echo "ok   $1"
    else
        echo "FAIL $1"
        sed 's/^/     /' "$CALLS"
        [ ! -e "$UNKINDLE_RUN/unkindle.log" ] || sed 's/^/     log: /' "$UNKINDLE_RUN/unkindle.log"
        failed=1
    fi
}
line() { grep -n -- "$1" "$CALLS" | head -n 1 | cut -d: -f1; }
count() { grep -c -- "$1" "$CALLS" || :; }
# A Kobo says 2 where others say 1.
cable() { echo "$1" >"$UNKINDLE_SUPPLY/ac/online"; }

cases=0
# fresh WHAT: a new Kobo, whose app does this.
fresh() {
    cases=$((cases + 1))
    case="$top/$cases"
    mkdir "$case"
    export UNKINDLE_US="$case/us" UNKINDLE_ROOT="$case/root" UNKINDLE_DRIVERS="$case/drivers" UNKINDLE_SUPPLY="$case/supply"
    export UNKINDLE_UDC="$case/udc" UNKINDLE_PROC="$case/proc" UNKINDLE_DEVICES="$case/devices"
    home="$UNKINDLE_US/.adds/unkindle"
    app="$UNKINDLE_US/.adds/kuiwi"
    mkdir -p "$app" "$UNKINDLE_ROOT" "$UNKINDLE_SUPPLY/ac" "$UNKINDLE_UDC/one" "$UNKINDLE_PROC/77" "$UNKINDLE_DEVICES/gadget/lun0"
    mkdir -p "$UNKINDLE_DRIVERS/mx/wifi" "$UNKINDLE_DRIVERS/mx/usb/gadget"
    echo Mains >"$UNKINDLE_SUPPLY/ac/type"
    cable 0
    printf 'PRODUCT=io\0PLATFORM=mx\0WIFI_MODULE=8723ds\0SECRET=a b\0' >"$UNKINDLE_PROC/77/environ"
    echo "/dev/mmcblk0p3 $UNKINDLE_US vfat rw 0 0" >"$UNKINDLE_PROC/mounts"
    : >"$UNKINDLE_PROC/modules"
    : >"$UNKINDLE_DRIVERS/mx/wifi/8723ds.ko"
    echo module >"$UNKINDLE_DRIVERS/mx/usb/gadget/g_file_storage.ko"
    cp -R "$here/../kobo/unkindle" "$home"
    for name in page-key-held power-presses show-picture; do
        printf '#!/bin/sh\nexit 1\n' >"$home/$name"
    done
    printf '#!/bin/sh\necho "app ${WIFI_MODULE:-}" >>"$CALLS"\n%s\n' "$1" >"$app/kuiwi-start"
    chmod +x "$app/kuiwi-start"
    starts=0
}

# As after a restart, which empties what is in memory.
start() {
    starts=$((starts + 1))
    export UNKINDLE_RUN="$case/run$starts" CALLS="$case/calls$starts"
    mkdir "$UNKINDLE_RUN"
    : >"$CALLS"
    [ ! -d "$UNKINDLE_UDC" ] || echo "not attached" >"$UNKINDLE_UDC/one/state"
    sh "$home/start.sh" >/dev/null 2>&1 || :
}

fresh 'exit 3'
start
check "Kobo's software is closed before the app starts" '[ "$(line "^killall -TERM hindenburg nickel")" -lt "$(line "^app")" ]'
check 'the app knows the Wi-Fi chip' 'grep -qx "app 8723ds" "$CALLS"'
check 'only plain words are taken over from it' '! grep -q SECRET "$UNKINDLE_RUN/hardware"'
check "three crashes in a row restart into Kobo's software" '[ "$(count "^app")" -eq 3 ] && [ "$(count "^reboot")" -eq 1 ] && [ -e "$UNKINDLE_ROOT/stock-once" ]'
start
check 'which then has no Wi-Fi, and Unkindle stays away' 'grep -q "^mount --bind .*/empty .*/8723ds.ko" "$CALLS" && ! grep -qE "^(killall|app)" "$CALLS"'
start
check 'the restart after that starts the app again' 'grep -q "^app" "$CALLS"'

fresh 'exit 3'
echo 'stock_wifi = on' >>"$home/unkindle.conf"
: >"$home/stock-once"
start
check 'stock_wifi = on leaves Wi-Fi to it' '! grep -qE "^(mount|app)" "$CALLS" && [ ! -e "$home/stock-once" ]'

fresh 'exit 3'
printf '#!/bin/sh\nexit 0\n' >"$home/page-key-held"
mkdir "$UNKINDLE_DRIVERS/mx/mt66xx"
: >"$UNKINDLE_DRIVERS/mx/mt66xx/wlan_drv_gen4m.ko"
: >"$UNKINDLE_DRIVERS/mx/8821cs.ko"
: >"$UNKINDLE_DRIVERS/mx/g_mass_storage.ko"
start
if grep -q '/mt66xx/wlan_drv_gen4m.ko$' "$CALLS" && grep -q '/mx/8821cs.ko$' "$CALLS" && ! grep -q 'g_mass_storage' "$CALLS"; then
    echo "ok   recovery hides nested and flat Wi-Fi drivers but not storage"
else
    echo "FAIL recovery driver selection"
    failed=1
fi
check "holding a page button stays in Kobo's software, without Wi-Fi" 'grep -q "^mount --bind" "$CALLS" && ! grep -q "^app" "$CALLS"'
: >"$UNKINDLE_US/UNKINDLE_OFF"
start
check 'UNKINDLE_OFF changes nothing at all' '[ ! -s "$CALLS" ]'

fresh 'exit 3'
echo 3 >"$home/failed-starts"
start
check 'after three failed starts it stays away once' '! grep -q "^app" "$CALLS" && [ "$(cat "$home/failed-starts")" = 2 ]'

fresh 'exit 3'
mv "$app/kuiwi-start" "$app/something-else"
start
check "without the app, Kobo's software is left alone" '! grep -qE "^(killall|reboot)" "$CALLS"'

once='[ ! -e ran ] || exit 3; : >ran; exit 0'
fresh '[ -e ran ] && exit 3; : >ran; : >"$UNKINDLE_RUN/drawn"; exit 0'
start
check 'a quick Connect after unplug leaves all three crash retries available' \
    '[ "$(count "^app")" -eq 4 ] && [ "$(count "^reboot")" -eq 1 ]'

fresh "$once"
cable 2
COMPUTER=yes
export COMPUTER
start
unset COMPUTER
check 'a computer gets the drive once nothing uses it' \
    '[ "$(line "^umount")" -lt "$(line "^insmod.*g_file_storage.ko file=/dev/mmcblk0p3.*idProduct=0x4234")" ]'
check 'ejecting it checks it, and opens the app again' '[ "$(line "^dosfsck")" -lt "$(line "^mount -t vfat")" ] && [ "$(count "^app")" -gt 1 ]'

fresh "$once"
printf 'PRODUCT=pixie\0PLATFORM=mx\0' >"$UNKINDLE_PROC/77/environ"
cable 2
COMPUTER=yes
export COMPUTER
start
unset COMPUTER
check 'Calibre sees a Mini rather than a Libra 2' 'grep -q "^insmod.*idVendor=0x2237 idProduct=0x4183 " "$CALLS"'

fresh "$once"
printf 'PRODUCT=pixie\0PLATFORM=mx\0' >"$UNKINDLE_PROC/77/environ"
printf 'module\0parmtype=vendor_id:charp\0depends=arcotg_udc\0' >"$UNKINDLE_DRIVERS/mx/usb/gadget/g_file_storage.ko"
echo module >"$UNKINDLE_DRIVERS/mx/usb/gadget/arcotg_udc.ko"
UNKINDLE_UDC="$case/no-udc"
cable 1
export COMPUTER=yes
start
unset COMPUTER
check 'old Kobo storage loads the controller before using legacy descriptors' \
    '[ "$(line "^insmod.*arcotg_udc.ko")" -lt "$(line "^insmod.*g_file_storage.ko.*vendor=0x2237 product=0x4183 vendor_id=Kobo product_id=eReader-.* SN=")" ]'
check 'without a UDC class the Mini waits for actual eject' \
    'grep -q "computer has ejected" "$home/unkindle.log" && [ "$(count "^mount -t vfat")" -eq 1 ]'

fresh "$once"
rm "$UNKINDLE_DRIVERS/mx/usb/gadget/g_file_storage.ko"
cable 1
start
check 'a missing storage driver never unmounts the drive' \
    'grep -q "no USB storage driver" "$home/unkindle.log" && ! grep -qE "^(umount|insmod)" "$CALLS"'

fresh "$once"
cable 1
export FAIL_STORAGE=yes
start
unset FAIL_STORAGE
check 'a failed storage module returns the drive without reporting a connection' \
    'grep -q "could not start the USB storage driver" "$home/unkindle.log" &&
        ! grep -q "USB storage is available" "$UNKINDLE_RUN/unkindle.log" && [ "$(count "^mount -t vfat")" -eq 1 ]'

fresh "$once"
cable 2
mkdir "$UNKINDLE_US/.kobo"
: >"$UNKINDLE_US/.kobo/KoboRoot.tgz"
COMPUTER=yes
export COMPUTER
start
unset COMPUTER
check 'an update from a computer has the Kobo restart, and into the app again' \
    '[ "$(count "^reboot")" -eq 1 ] && [ "$(count "^app")" -eq 1 ] && [ ! -e "$UNKINDLE_ROOT/stock-once" ]'

fresh "$once"
cable 2
start
check 'with a charger the app comes back too' '[ "$(count "^mount -t vfat")" -eq 1 ] && [ "$(count "^app")" -gt 1 ]'

fresh 'n=0; while [ $n -lt 60 ]; do /bin/sleep 0.1; n=$((n + 1)); done'
printf '#!/bin/sh\nexec /bin/sleep 1\n' >"$home/power-presses"
start
check 'seven presses of the power button get away from a frozen app' '[ "$(count "^reboot")" -eq 1 ] && [ -e "$UNKINDLE_ROOT/stock-once" ]'

exit $failed
