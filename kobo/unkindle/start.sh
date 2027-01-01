#!/bin/sh
# Decides whether Unkindle starts, each time the Kobo does.
#
# To stay in Kobo's own software: hold a page button while the Kobo starts, or put an empty file called UNKINDLE_OFF on its
# drive, which also leaves Wi-Fi to it. To turn this off for good, delete the folder .adds/unkindle.

# The variables starting with UNKINDLE_ are for tests.
US="${UNKINDLE_US:-/mnt/onboard}"
RUN="${UNKINDLE_RUN:-/tmp/unkindle}"
ROOT="${UNKINDLE_ROOT:-/usr/local/unkindle}"
HOME_DIR="$US/.adds/unkindle"
FAILS="$HOME_DIR/failed-starts"
LOG="$HOME_DIR/start.log"

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >>"$LOG"; }
tail -n 50 "$LOG" >"$RUN/start.log" 2>/dev/null && cat "$RUN/start.log" >"$LOG"

# Hides the drivers of the Wi-Fi chip until the next restart, so nothing can turn it on.
no_wifi() {
    [ "$(tr -d '\r' <"$HOME_DIR/unkindle.conf" | sed -n 's/^ *stock_wifi *= *//p' | sed 's/ *$//' | tail -n 1)" = on ] && return
    drivers=${UNKINDLE_DRIVERS:-/drivers}
    hidden=0
    failed=0
    : >"$RUN/empty"
    for driver in "$drivers"/*/wifi/*.ko "$drivers"/*/mt66xx/*.ko "$drivers"/*/*.ko; do
        [ -f "$driver" ] || continue
        # Some platforms put the radio alongside storage and display drivers.
        case "$driver" in
            "$drivers"/*/wifi/*.ko|"$drivers"/*/mt66xx/*.ko) ;;
            */8192es.ko|*/8723ds.ko|*/8821cs.ko|*/dhd.ko|*/moal.ko|*/mlan.ko|*/wlan_drv_gen4m.ko|*/sdio_wifi_pwr.ko) ;;
            *) continue ;;
        esac
        if mount --bind "$RUN/empty" "$driver"; then
            hidden=$((hidden + 1))
        else
            failed=1
            log "could not hide $driver"
        fi
    done
    if [ "$hidden" -eq 0 ] || [ "$failed" -ne 0 ]; then
        log "could not confirm Wi-Fi isolation for Kobo's software"
    else
        log "hid $hidden Wi-Fi driver files until the next restart"
    fi
}

if [ -e "$US/UNKINDLE_OFF" ]; then
    log "UNKINDLE_OFF is there; leaving everything to Kobo's software"
    exit 0
fi
# Asked for in the app, or by the power button.
if [ -e "$HOME_DIR/stock-once" ] || [ -e "$ROOT/stock-once" ]; then
    no_wifi
    rm -f "$HOME_DIR/stock-once" "$ROOT/stock-once"
    log "staying in Kobo's software this once"
    exit 0
fi
# Do not launch ARM helpers on a known incompatible CPU. Missing feature lists are inconclusive.
cpu_features() {
    features=$(sed -n 's/^Features[[:space:]]*:[[:space:]]*//p' "$1" 2>/dev/null | head -n 1)
    case " $features " in
        *" neon "*|*" asimd "*) echo yes ;;
        *" vfp "*|*" thumb "*) echo no ;;
        *) echo unknown ;;
    esac
}
if [ "$(cpu_features "${UNKINDLE_PROC:-/proc}/cpuinfo")" = no ]; then
    no_wifi
    log "ARM NEON not reported; keeping Kobo's software"
    exit 0
fi
cp "$HOME_DIR/page-key-held" "$RUN/" && chmod 755 "$RUN/page-key-held"
if "$RUN/page-key-held" 2>/dev/null; then
    no_wifi
    log "a page button is held; staying in Kobo's software"
    exit 0
fi

fails=$(cat "$FAILS" 2>/dev/null)
case "$fails" in '' | *[!0-9]*) fails=0 ;; esac
if [ "$fails" -ge 3 ]; then
    # Only this time, so nothing has to be repaired by hand. From here every other restart tries again, until one works.
    echo 2 >"$FAILS"
    no_wifi
    log "the last starts failed; staying in Kobo's software until the next restart, which tries again"
    exit 0
fi
# Counted before trying, so a freeze or restart counts too. Cleared once the app has run for a while.
echo $((fails + 1)) >"$FAILS"
sync
log "starting Unkindle"
cp "$HOME_DIR/unkindle.sh" "$RUN/" && exec /bin/sh "$RUN/unkindle.sh"
