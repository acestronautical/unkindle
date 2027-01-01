#!/bin/sh
# Runs one app with Amazon's interface stopped and everything else kept off the network.
#
#   unkindle.sh [app]   run apps/<app>.sh, or the app set in unkindle.conf
#
# Nothing here outlives a restart. When the app closes or crashes, it starts again. Closing it with a computer plugged
# in shares the drive first, and it starts again once the drive is ejected. Seven presses of the power button, or three
# crashes in a row, bring the stock interface back.
# Amazon's software stays blocked from the network until the next restart.

# UNKINDLE_US, UNKINDLE_RUN, UNKINDLE_BIN, UNKINDLE_SERVICES, UNKINDLE_PASSCODE, UNKINDLE_SUPPLY, UNKINDLE_WARIO and UNKINDLE_LOADER are for tests.
US="${UNKINDLE_US:-/mnt/us}"
RUN="${UNKINDLE_RUN:-/var/tmp/unkindle}"
HOME_DIR="$US/unkindle"
CONF="$HOME_DIR/unkindle.conf"
LOG="$RUN/unkindle.log"
BIN="${UNKINDLE_BIN:-/usr/bin}"
PASSCODE="${UNKINDLE_PASSCODE:-/var/local/system/userpasswdenabled}"
SUPPLY="${UNKINDLE_SUPPLY:-/sys/class/power_supply}"
WARIO="${UNKINDLE_WARIO:-/sys/devices/system/wario_charger/wario_charger0/connected}"
LOADER="${UNKINDLE_LOADER:-/lib/ld-linux-armhf.so.3}"
NET_GID=7331
export NET_GID

# Not needed to read. Left alone on purpose: powerd, lipcd, dbus, wifid, cmd, volumd, deviced and btfd
# (used by apps) and dynconfig (used by most of those).
SERVICES="${UNKINDLE_SERVICES:-webreader kfxreader kfxview todo tmd rcm archive scanner fastmetrics minerva_service minervad
playermgr playermgr_limit phd progressivedownloads whisperstore acedropboxd battstressd ttsorchestrator
stackdumpd perfd stored contentpackd kb juno-acs-helper poll_daemons otaupd otav3}"
# Only the stock interface needs these, so they start again before it does. ace_eventmgr takes
# ace_messaging_service with it.
INTERFACE_SERVICES="demd appmgrd dpmd ace_eventmgr"
# Closed as well where the firewall cannot tell the app from Amazon's software. D-Bus starts the programs whenever something
# asks for them, so they are covered up until the interface comes back.
ALONE_SERVICES="dynconfig mcsd"
ALONE_PROGRAMS="AdmDaemonLauncher.sh AdmDaemon certmand wifilocker"
# powerd ignores the power button when blanket, which x runs, does not answer. That would disable the rescue.
# SSH stops when volumd does.
NEVER_STOP="x powerd lipcd dbus lab126 system volumd sshd usbnetd usbnetlite usbnetlite-preinit usbnet-autostart"

# USB can take /mnt/us away, so run from memory.
if [ "$(dirname "$0")" != "$RUN" ]; then
    mkdir -p "$RUN" || exit 1
    cp -f "$HOME_DIR/unkindle.sh" "$HOME_DIR/firewall.sh" "$HOME_DIR/power-presses" "$RUN/" || exit 1
    # It uses the Kindle's own libraries, which changed type in firmware 5.16.3.
    if [ -e "$LOADER" ]; then stub=kaf-stub; else stub=kaf-stub-soft; fi
    cp -f "$HOME_DIR/$stub" "$RUN/kaf-stub" || exit 1
    # Only makes things look better, so it may be missing.
    cp -f "$HOME_DIR/show-picture" "$RUN/" 2>/dev/null && chmod 755 "$RUN/show-picture"
    chmod 755 "$RUN/unkindle.sh" "$RUN/firewall.sh" "$RUN/kaf-stub" "$RUN/power-presses"
    exec "$RUN/unkindle.sh" "$@"
fi

log() { echo "$(date '+%H:%M:%S') $*" >>"$LOG"; }

fail() {
    log "not starting: $*"
    echo "$*" >&2
    exit 1
}

setting() {
    tr -d '\r' <"$CONF" 2>/dev/null | sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" |
        sed 's/[[:space:]]*$//' | tail -n 1
}

if [ -f "$RUN/pid" ] && kill -0 "$(cat "$RUN/pid")" 2>/dev/null; then
    echo "Unkindle is already running" >&2
    exit 1
fi
: >"$LOG"

APP=${1:-$(setting app)}
case "$APP" in
    '' | *[!A-Za-z0-9_-]*) fail "no usable app name in $CONF" ;;
esac
[ -f "$HOME_DIR/apps/$APP.sh" ] || fail "there is no apps/$APP.sh"
APP_RESTART_CODES=""
app_prepare() { :; }
. "$HOME_DIR/apps/$APP.sh"
# Macs put a ._ file beside everything a browser copies to the drive.
if [ -e "$US/._unkindle" ]; then
    find "$HOME_DIR" "$APP_DIR" -name '._*' -type f -exec rm -f {} \;
    rm -f "$US/._unkindle" "$US/._emergency.sh" "$US/._${APP_DIR##*/}"
fi
[ -f "$APP_DIR/$APP_CMD" ] || fail "$APP_NAME is not installed in $APP_DIR"
pidof "$APP_PROCESS" >/dev/null && fail "$APP_NAME is already running; close it first"
# Only Amazon's interface can ask for the passcode, so waking up would be impossible.
[ -e "$PASSCODE" ] && fail "turn off the Kindle's passcode first (Settings, Device Passcode)"
app_prepare || fail "could not prepare $APP_NAME"

battery=$(lipc-get-prop com.lab126.powerd battLevel 2>/dev/null)
case "$battery" in
    '' | *[!0-9]*) ;;
    *) [ "$battery" -ge 15 ] || fail "the battery is at $battery%; charge it to 15% first" ;;
esac

# Before anything stops, so a failure leaves the stock interface running.
/bin/sh "$RUN/firewall.sh" on >>"$LOG" 2>&1 || fail "the firewall could not be set up"
# Then Amazon's software has to be gone before the app gets the network.
ALONE=""
grep -q "cannot match by group" "$LOG" && ALONE=1

# An app may turn Wi-Fi off before it restarts the Kindle, so that Amazon's software cannot use it before this. The file says
# to turn it on again.
if [ -e "$HOME_DIR/wifi-was-on" ]; then
    rm -f "$HOME_DIR/wifi-was-on"
    lipc-set-prop -i com.lab126.cmd wirelessEnable 1 2>/dev/null
fi

echo $$ >"$RUN/pid"
APP_PID=""
RESCUE_PID=""
NO_PROBE_MADE=""
FL_AUTO=""

# Listens to the button itself, so it counts presses that come too fast for powerd to act on.
rescue_by_button() {
    trap - EXIT INT TERM HUP
    "$RUN/power-presses" &
    echo $! >"$RUN/button.pid"
    if wait $!; then
        log "seven presses of the power button: going back to the stock interface"
        kill -TERM $$
    else
        rescue
    fi
}

# Only for a Kindle whose button cannot be read, as opening and closing a cover counts here too. Each press of the power button puts the Kindle to sleep or wakes it, and powerd reports both without the
# app's help. Seven of those within 20 seconds is not something reading does.
rescue() {
    trap - EXIT INT TERM HUP
    rm -f "$RUN/power"
    mkfifo "$RUN/power" || return
    lipc-wait-event -m com.lab126.powerd goingToScreenSaver,outOfScreenSaver >"$RUN/power" 2>/dev/null &
    echo $! >"$RUN/rescue.pid"
    times="" count=0
    while read -r event; do
        # Anything else is an error message, not a press.
        case "$event" in goingToScreenSaver* | outOfScreenSaver*) ;; *) continue ;; esac
        now=$(date +%s)
        recent="" count=1
        for t in $times; do
            [ $((now - t)) -le 20 ] && recent="$recent $t" && count=$((count + 1))
        done
        times="$recent $now"
        if [ "$count" -ge 7 ]; then
            log "seven quick presses of the power button: going back to the stock interface"
            kill -TERM $$
            break
        fi
    done <"$RUN/power"
    [ "$count" -ge 7 ] || log "the power button rescue has stopped working"
}

# A computer cannot be told from a charger on every Kindle, so either counts.
cable_in() {
    # On a Voyage, the others still say 1 after the cable is gone.
    if [ -e "$WARIO" ]; then
        [ "$(cat "$WARIO" 2>/dev/null)" = 1 ]
        return
    fi
    for supply in "$SUPPLY"/*; do
        case "$(cat "$supply/type" 2>/dev/null)" in
            Mains | USB*) [ "$(cat "$supply/online" 2>/dev/null)" = 1 ] && return 0 ;;
        esac
    done
    return 1
}

# Whether the app has just left a picture that says all this better. It makes this file to say so. It can leave another in
# "connected", for once the computer has the drive. See show-picture.c.
drew_it() { [ -e "$RUN/drawn" ]; }

# say LINE LINE: on the screen, for when no app is there to draw.
say() {
    if command -v eips_v2 >/dev/null 2>&1; then
        eips_v2 clear
        eips_v2 text --scale 5 -x 60 -y 400 "$1"
        eips_v2 text --scale 5 -x 60 -y 480 "$2"
    elif command -v eips >/dev/null 2>&1; then
        eips -c
        eips 3 10 "$1"
        eips 3 12 "$2"
    fi >/dev/null 2>&1
}

drive_shared() {
    state=$(lipc-get-prop com.lab126.volumd driveModeState 2>/dev/null)
    [ -n "$state" ] && [ "$state" != 0 ]
}

# What the kernel says about USB: a state and a speed. Nothing where it does not say.
usb_state() { cat "${UNKINDLE_UDC:-/sys/class/udc}"/*/state "${UNKINDLE_UDC:-/sys/class/udc}"/*/current_speed 2>/dev/null | tr '\n' ' '; }

# Whether that means a computer has answered. Some Kindles only have a number for the state, but the speed is agreed on with
# a computer, and "UNKNOWN" without one.
is_answer() {
    case "$1" in
        "" | configured*) return 0 ;;
        *UNKNOWN*) return 1 ;;
        *-speed* | [1-9]*) return 0 ;;
    esac
    return 1
}

# Lets the computer have the drive, and returns once it has given it back. Returns 1 if nothing took it, as with a
# charger. volumd does the work, and needs none of the stock interface.
# Amazon has a full-screen page for a Kindle in a computer, which would cover the app's own. blanket draws it, and is needed
# for other things, so only that part of it goes, and comes back afterwards.
USB_PAGE_OFF=""
usb_page_off() {
    case "$(lipc-get-prop com.lab126.blanket load 2>/dev/null)" in
        *usb*) lipc-set-prop com.lab126.blanket unload usb 2>/dev/null && USB_PAGE_OFF=1 ;;
    esac
}
usb_page_on() {
    [ -n "$USB_PAGE_OFF" ] && lipc-set-prop com.lab126.blanket load usb 2>/dev/null
    USB_PAGE_OFF=""
}

uses_mtp() {
    gadgets=${UNKINDLE_GADGETS:-/sys/kernel/config/usb_gadget}
    for function_dir in "$gadgets/mtpgadget" "$gadgets"/*/functions/ffs.mtp "$gadgets"/*/functions/mtp.*; do
        [ -d "$function_dir" ] && return 0
    done
    functions=${UNKINDLE_FUNCTIONS:-/sys/class/android_usb/android0/functions}
    [ -r "$functions" ] || return 1
    IFS= read -r selected <"$functions" || [ -n "$selected" ] || return 1
    case ",$selected," in *,mtp,*) return 0 ;; *) return 1 ;; esac
}

share_drive() {
    # MTP keeps the user store mounted. Its driveModeState is not an exported disk.
    if uses_mtp; then
        log "MTP configured; not sharing a disk"
        return 1
    fi
    # An app that gets this far has started well. autostart.sh cannot note that while the drive is away.
    rm -f "$HOME_DIR/failed-starts"
    # The drive cannot be let go while anything is using it, this script included.
    cd /
    sync
    drew_it || say "Connecting to your computer." "This takes a few seconds."
    log "sharing the drive"
    usb_page_off
    lipc-set-prop com.lab126.powerd preventScreenSaver 1 2>/dev/null
    killall -CONT volumd 2>/dev/null
    waited=0
    began=$(date +%s)
    while ! drive_shared; do
        if [ "$waited" -ge 40 ] || ! cable_in; then
            log "no computer took the drive within $(($(date +%s) - began)) seconds"
            killall -STOP volumd 2>/dev/null
            usb_page_on
            lipc-set-prop com.lab126.powerd preventScreenSaver 0 2>/dev/null
            return 1
        fi
        # Sent when the cable went in, which it mostly misses while paused. Once more later, in case this was too early.
        case "$waited" in 0 | 8) lipc-send-event com.lab126.hal usbConfigured 2>/dev/null ;; esac
        # It waits for this from the stock interface.
        lipc-set-prop com.lab126.volumd userstoreReadyToUnMount 1 2>/dev/null
        sleep 0.3 2>/dev/null || sleep 1
        waited=$((waited + 1))
    done
    log "volumd shares the drive after $(($(date +%s) - began)) seconds and $waited tries"
    unplugged=0
    answered=""
    usb=none
    while drive_shared; do
        # volumd can say so before a computer has answered, or when none ever does.
        now=$(usb_state)
        [ "$now" = "$usb" ] || log "USB is ${now:-not known}"
        usb=$now
        if [ -z "$answered" ] && is_answer "$usb"; then
            answered=yes
            log "the computer has the drive"
            "$RUN/show-picture" "$RUN/connected" 2>/dev/null || drew_it || say "Connected to your computer." "Eject the Kindle there to go back to reading."
        fi
        # Without an answer, volumd never hears of the end either.
        if cable_in; then unplugged=0; else unplugged=$((unplugged + 1)); fi
        case "$unplugged" in
            5)
                log "the cable is gone, but the drive is not back"
                lipc-send-event com.lab126.hal usbUnconfigured 2>/dev/null
                ;;
            30)
                log "the drive does not come back: restarting the Kindle"
                sync
                reboot
                ;;
        esac
        sleep 1
    done
    waited=0
    while [ ! -d "$APP_DIR" ] && [ "$waited" -lt 60 ]; do
        sleep 1
        waited=$((waited + 1))
    done
    killall -STOP volumd 2>/dev/null
    usb_page_on
    lipc-set-prop com.lab126.powerd preventScreenSaver 0 2>/dev/null
    log "the drive is back after $waited seconds"
    # Where a computer can read it the next time.
    cp -f "$LOG" "$HOME_DIR/unkindle.log" 2>/dev/null
    return 0
}

restore() {
    trap - EXIT
    trap '' INT TERM HUP
    if [ -n "$APP_PID" ] && kill "$APP_PID" 2>/dev/null; then
        # A frozen app may ignore the request.
        (sleep 5; kill -9 "$APP_PID" 2>/dev/null) &
        wait "$APP_PID"
    fi
    [ -n "$RESCUE_PID" ] && kill "$RESCUE_PID" 2>/dev/null
    [ -f "$RUN/rescue.pid" ] && kill "$(cat "$RUN/rescue.pid")" 2>/dev/null
    [ -f "$RUN/button.pid" ] && kill "$(cat "$RUN/button.pid")" 2>/dev/null
    # It takes a minute or more to load, and until then the app's last picture stays on the screen.
    drew_it || say "Opening Amazon's interface." "This takes a minute or two."
    lipc-set-prop com.lab126.powerd preventScreenSaver 0 2>/dev/null
    [ -n "$NO_PROBE_MADE" ] && rm -f "$US/WIFI_NO_NET_PROBE"
    log "starting the stock interface"
    usb_page_on
    killall kaf-stub 2>/dev/null
    [ "$FL_AUTO" = 1 ] && lipc-set-prop com.lab126.powerd flAuto 1 2>/dev/null
    if [ -n "$ALONE" ]; then
        /bin/sh "$RUN/firewall.sh" on >>"$LOG" 2>&1
        for program in $ALONE_PROGRAMS; do umount "$BIN/$program" 2>/dev/null; done
        INTERFACE_SERVICES="$ALONE_SERVICES $INTERFACE_SERVICES"
    fi
    for job in $INTERFACE_SERVICES; do
        status "$job" 2>/dev/null | grep -q 'stop/waiting' && start "$job" >/dev/null 2>&1
    done
    cd / && start lab126_gui >>"$LOG" 2>&1
    rm -f "$RUN/pid"
    cp -f "$LOG" "$HOME_DIR/unkindle.log" 2>/dev/null
    sync
    # Last: with a computer plugged in, it takes /mnt/us away at once.
    killall -CONT volumd 2>/dev/null
}

trap restore EXIT
# Stopping the interface can signal this script when it was started from there.
trap '' TERM
log "stopping the stock interface"
stop lab126_gui >>"$LOG" 2>&1
sleep 2
trap 'exit 1' INT TERM HUP

# Stands in for the interface when powerd asks about it; without it the power button does nothing.
"$RUN/kaf-stub" >>"$LOG" 2>&1 &
STUB_PID=$!
sleep 1
kill -0 "$STUB_PID" 2>/dev/null || log "the stand-in for the interface is not running; the power button may not work"

for module in splash screensaver ad_screensaver; do
    lipc-set-prop -s com.lab126.blanket unload "$module" 2>/dev/null
done
# Apps set the light themselves.
FL_AUTO=$(lipc-get-prop com.lab126.powerd flAuto 2>/dev/null)
lipc-set-prop com.lab126.powerd flAuto 0 2>/dev/null
# Keeps /mnt/us mounted when a computer is plugged in.
killall -STOP volumd 2>/dev/null

case "$(setting strip)" in
    light) SERVICES="" ;;
    standard) ;;
    *) SERVICES="$SERVICES $INTERFACE_SERVICES" ;;
esac
[ -n "$ALONE" ] && [ -n "$SERVICES" ] && SERVICES="$SERVICES $ALONE_SERVICES"

rescue_by_button &
RESCUE_PID=$!

keep=" $NEVER_STOP $(setting keep) "
for job in $SERVICES $(setting also_stop); do
    case "$keep" in *" $job "*) continue ;; esac
    status "$job" 2>/dev/null | grep -q 'start/running' || continue
    stop "$job" >/dev/null 2>&1 && log "stopped $job"
done

is_alone() {
    [ -n "$SERVICES" ] || { log "Amazon's software was left running"; return 1; }
    for job in $SERVICES $INTERFACE_SERVICES; do
        status "$job" 2>/dev/null | grep -q 'start/running' && { log "$job is still running"; return 1; }
    done
    printf '#!/bin/sh\n' >"$RUN/nothing" && chmod 755 "$RUN/nothing" || return 1
    for program in $ALONE_PROGRAMS; do
        [ -e "$BIN/$program" ] || continue
        mount --bind "$RUN/nothing" "$BIN/$program" || { log "could not cover up $program"; return 1; }
        killall "$program" 2>/dev/null
    done
    return 0
}
if [ -n "$ALONE" ]; then
    if is_alone && /bin/sh "$RUN/firewall.sh" open >>"$LOG" 2>&1; then
        log "Amazon's software is closed; $APP_NAME can use Wi-Fi"
    else
        log "$APP_NAME cannot use the network"
    fi
fi

# Amazon's Wi-Fi service leaves any network from which it cannot reach Amazon, unless this file exists.
if [ ! -e "$US/WIFI_NO_NET_PROBE" ]; then
    : >"$US/WIFI_NO_NET_PROBE"
    NO_PROBE_MADE=1
fi
# It only looks when it starts.
stop wifid >/dev/null 2>&1
start wifid >/dev/null 2>&1 || log "could not restart the Wi-Fi service"

gid=$NET_GID
if [ "$(setting network)" = off ]; then
    gid=0
    lipc-set-prop -i com.lab126.cmd wirelessEnable 0 2>/dev/null
fi

cd "$APP_DIR" || exit 1
starts=0
crashes=0
while [ "$starts" -lt 8 ]; do
    starts=$((starts + 1))
    began=$(date +%s)
    log "starting $APP_NAME"
    rm -f "$RUN/drawn" "$RUN/connected"
    chpst -u "0:$gid" "$APP_CMD" >>"$APP_LOG" 2>&1 &
    APP_PID=$!
    wait "$APP_PID"
    rc=$?
    APP_PID=""
    log "$APP_NAME ended with $rc"
    ran=$(($(date +%s) - began))
    # A long run means earlier trouble is not part of a pattern.
    [ "$ran" -gt 600 ] && crashes=0 && starts=0
    case " $APP_RESTART_CODES " in
        *" $rc "*)
            # Asked for, unless it comes at once: a new version, or someone choosing it from a menu.
            [ "$ran" -ge 10 ] && starts=0 && crashes=0
            continue
            ;;
    esac
    if [ "$rc" -eq 0 ]; then
        if cable_in && share_drive; then
            starts=0
            crashes=0
            # The setup page may have removed or changed it.
            [ -f "$APP_DIR/$APP_CMD" ] && [ -f "$HOME_DIR/unkindle.sh" ] && cd "$APP_DIR" && continue
            log "$APP_NAME or Unkindle is no longer there"
            break
        fi
        cd "$APP_DIR" || break
        # Kuiwi drew the transfer screen even if the cable went away or the host declined.
        if [ "$ran" -ge 10 ] || [ -f "$RUN/drawn" ]; then
            starts=0
            crashes=0
            continue
        fi
    fi
    crashes=$((crashes + 1))
    [ "$crashes" -lt 3 ] || { log "$APP_NAME ended $crashes times in a row"; break; }
    sleep 1
done
exit "$rc"
