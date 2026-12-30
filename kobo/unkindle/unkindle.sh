#!/bin/sh
# Closes Kobo's software and runs one app instead. Started by start.sh, from memory.
#
# None of Kobo's software is needed for anything, so none of it runs, and there is nothing left that could send anything. When
# the app closes or crashes, it starts again. Closing it with a computer plugged in gives that the drive first. Seven presses of
# the power button, or three crashes in a row, restart the Kobo into its own software.

US="${UNKINDLE_US:-/mnt/onboard}"
RUN="${UNKINDLE_RUN:-/tmp/unkindle}"
ROOT="${UNKINDLE_ROOT:-/usr/local/unkindle}"
SUPPLY="${UNKINDLE_SUPPLY:-/sys/class/power_supply}"
UDC="${UNKINDLE_UDC:-/sys/class/udc}"
DRIVERS="${UNKINDLE_DRIVERS:-/drivers}"
PROC="${UNKINDLE_PROC:-/proc}"
HOME_DIR="$US/.adds/unkindle"
LOG="$RUN/unkindle.log"
# All of it that starts by itself, or that nickel starts.
PROGRAMS="hindenburg nickel sickel fickel strickel fontickel adobehost foxitpdf iink bluealsa bluetoothd mtkbtd dhcpcd-dbus dhcpcd
on-animator.sh QtWebEngineProcess"

log() { echo "$(date '+%H:%M:%S') $*" >>"$LOG"; }

# Back to Kobo's own software, by way of a restart, which leaves nothing half done.
stock() {
    log "restarting into Kobo's software: $*"
    # Not on the drive, as a computer may have that.
    : >"$ROOT/stock-once"
    cp "$LOG" "$HOME_DIR/unkindle.log" 2>/dev/null
    sync
    # A picture the app has left, for as long as the restart takes. The app would draw over it.
    [ -z "${app:-}" ] || kill -STOP "$app" 2>/dev/null
    "$RUN/show-picture" "$RUN/leaving" 2>/dev/null
    reboot
    exit 1
}

APP=$(tr -d '\r' <"$HOME_DIR/unkindle.conf" | sed -n 's/^ *app *= *//p' | sed 's/ *$//' | tail -n 1)
case "$APP" in '' | *[!A-Za-z0-9_-]*) log "no usable app name in unkindle.conf"; exit 1 ;; esac
[ -f "$HOME_DIR/apps/$APP.sh" ] || { log "there is no apps/$APP.sh"; exit 1; }
APP_RESTART_CODES=""
. "$HOME_DIR/apps/$APP.sh"
# Macs put a ._ file beside everything a browser copies to the drive.
[ -e "$HOME_DIR/._apps" ] && find "$US/.adds" -name '._*' -type f -exec rm -f {} \;
[ -f "$APP_DIR/$APP_CMD" ] || { log "$APP_NAME is not in $APP_DIR"; exit 1; }
for tool in power-presses show-picture; do
    cp "$HOME_DIR/$tool" "$RUN/" && chmod 755 "$RUN/$tool"
done

# What Kobo's software was told about the hardware when it started. Apps need it for Wi-Fi.
tries=0
while ! nickel=$(pidof nickel) && [ $tries -lt 50 ]; do
    usleep 100000
    tries=$((tries + 1))
done
for one in $nickel; do
    tr '\0' '\n' <"$PROC/$one/environ" | grep -E '^(PRODUCT|PLATFORM|WIFI_MODULE|INTERFACE)=[A-Za-z0-9_-]*$' >"$RUN/hardware"
    break
done
# shellcheck disable=SC2046
[ -s "$RUN/hardware" ] && export $(cat "$RUN/hardware")
log "on $(tr '\n' ' ' <"$RUN/hardware")"

echo $$ >"$RUN/pid"
# hindenburg first, as it looks after nickel.
# shellcheck disable=SC2086
killall -TERM $PROGRAMS 2>/dev/null
tries=0
while pidof nickel >/dev/null && [ $tries -lt 20 ]; do
    usleep 200000
    tries=$((tries + 1))
done
# shellcheck disable=SC2086
killall -KILL $PROGRAMS 2>/dev/null
# udev writes news for nickel in here, and would wait for someone to read it.
rm -f /tmp/nickel-hardware-status
log "Kobo's software is closed"

# Listens to the button itself, so it works whatever the app does. Five are enough, as some of the seven that people are told to
# make get lost while each one puts the Kobo to sleep or wakes it.
( "$RUN/power-presses" 5 && kill -USR1 $$ ) &
trap 'stock "seven presses of the power button"' USR1

# A computer cannot be told from a charger, so either counts.
cable_in() {
    for supply in "$SUPPLY"/*; do
        case "$(cat "$supply/type" 2>/dev/null)" in
            Mains | USB*) [ "$(cat "$supply/online" 2>/dev/null || echo 0)" != 0 ] && return 0 ;;
        esac
    done
    return 1
}

usb_state() { cat "$UDC"/*/state 2>/dev/null | head -n 1; }

# Loads a module, where it is not part of the kernel already.
load() {
    module=$1
    shift
    [ -s "$module" ] && insmod "$module" "$@"
}

unload() { grep -q "^$1 " "$PROC/modules" && rmmod "$1"; }

usb_off() {
    unload g_file_storage
    unload g_mass_storage
    unload usb_f_mass_storage
    unload libcomposite
    unload configfs
    sleep 1
}

mount_drive() {
    dosfsck -a -w "$DRIVE" >>"$LOG" 2>&1 || dosfsck -a -w "$DRIVE" >>"$LOG" 2>&1
    mount -t vfat -o noatime,nodiratime,shortname=mixed,utf8 "$DRIVE" "$US" && return
    log "the drive does not come back: restarting the Kobo"
    sync
    reboot
    exit 1
}

# Lets a computer have the drive, and returns once it has given it back. Returns 1 if none took it, as with a charger. The steps
# are those of Kobo's own script, and of KOReader's.
share_drive() {
    # An app that gets this far has started well.
    rm -f "$HOME_DIR/failed-starts"
    version=$(cat "$US/.kobo/version" 2>/dev/null)
    serial=$(echo "$version" | cut -d, -f1)
    firmware=$(echo "$version" | cut -d, -f3)
    DRIVE=$(sed -n "s|^\([^ ]*\) $US .*|\1|p" "$PROC/mounts")
    gadgets="$DRIVERS/$PLATFORM/usb/gadget"
    cp "$LOG" "$HOME_DIR/unkindle.log" 2>/dev/null
    cd / || return 1
    sync
    if [ -z "$DRIVE" ] || ! umount "$US"; then
        log "something still uses the drive: $(fuser -m "$US" 2>/dev/null)"
        return 1
    fi
    log "sharing the drive"
    storage="$gadgets/g_file_storage.ko"
    [ -e "$DRIVERS/$PLATFORM/g_mass_storage.ko" ] && storage="$DRIVERS/$PLATFORM/g_mass_storage.ko"
    load "$gadgets/configfs.ko"
    load "$gadgets/libcomposite.ko"
    load "$gadgets/usb_f_mass_storage.ko"
    # What each model says it is, by which Calibre knows it.
    case "$PRODUCT" in
        daylight) product=0x4225 ;;
        star) product=0x4226 ;;
        snow) product=0x4227 ;;
        nova) product=0x4228 ;;
        frost) product=0x4229 ;;
        luna) product=0x4230 ;;
        storm) product=0x4232 ;;
        goldfinch) product=0x4235 ;;
        *) product=0x4234 ;;
    esac
    load "$storage" "file=$DRIVE" stall=0 removable=1 idVendor=0x2237 "idProduct=$product" iManufacturer=Kobo \
        "iProduct=eReader-${firmware:-4.38.0}" "iSerialNumber=${serial:-N000000000000}" 2>>"$LOG"
    waited=0
    while [ "$(usb_state)" != configured ]; do
        if [ $waited -ge 20 ] || ! cable_in; then
            log "no computer took the drive within $waited seconds"
            usb_off
            mount_drive
            return 1
        fi
        sleep 1
        waited=$((waited + 1))
    done
    log "the computer has the drive"
    "$RUN/show-picture" "$RUN/connected" 2>/dev/null
    # Ejecting it takes the drive out of here.
    lun=$(find "${UNKINDLE_DEVICES:-/sys/devices}" -name file -path '*lun*' 2>/dev/null | head -n 1)
    away=0
    while [ $away -lt 2 ]; do
        if [ -n "$lun" ] && [ -z "$(cat "$lun" 2>/dev/null)" ]; then
            log "the computer has ejected the drive"
            break
        fi
        # A computer that sleeps also lets go for a while, but then the cable is still in.
        if cable_in; then away=0; else away=$((away + 1)); fi
        sleep 1
    done
    [ $away -ge 2 ] && log "the cable is gone"
    usb_off
    mount_drive
    log "the drive is back"
    return 0
}

# Once the app has run for a while, this start has worked.
( sleep 60; [ -d "$HOME_DIR" ] && rm -f "$HOME_DIR/failed-starts" ) &

starts=0
crashes=0
while [ $starts -lt 8 ]; do
    cd "$APP_DIR" || stock "$APP_NAME is gone"
    starts=$((starts + 1))
    began=$(date +%s)
    log "starting $APP_NAME"
    rm -f "$RUN/drawn" "$RUN/connected"
    "$APP_CMD" >>"$APP_LOG" 2>&1 &
    app=$!
    # The seven presses can come in between.
    wait $app
    rc=$?
    log "$APP_NAME ended with $rc"
    ran=$(($(date +%s) - began))
    # A long run means earlier trouble is not part of a pattern.
    [ $ran -gt 600 ] && crashes=0 && starts=0
    case " $APP_RESTART_CODES " in
        *" $rc "*)
            [ $ran -ge 10 ] && starts=0 && crashes=0
            continue
            ;;
    esac
    if [ $rc -eq 0 ]; then
        if cable_in && share_drive; then
            starts=0
            crashes=0
            # From the setup page, or from Kobo. The Kobo takes it in when it starts.
            if [ -e "$US/.kobo/KoboRoot.tgz" ]; then
                log "restarting for an update"
                cp "$LOG" "$HOME_DIR/unkindle.log" 2>/dev/null
                sync
                reboot
                exit 0
            fi
            # The setup page may have removed or changed it.
            [ -f "$APP_DIR/$APP_CMD" ] && [ -f "$HOME_DIR/unkindle.sh" ] && continue
            stock "$APP_NAME or Unkindle is no longer there"
        fi
        # Closing at once, over and over, is not someone tapping Exit.
        [ $ran -ge 10 ] && starts=0 && crashes=0 && continue
    fi
    crashes=$((crashes + 1))
    [ $crashes -lt 3 ] || break
    sleep 1
done
stock "$APP_NAME ended $crashes times in a row"
