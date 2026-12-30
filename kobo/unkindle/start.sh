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
    : >"$RUN/empty"
    for driver in "${UNKINDLE_DRIVERS:-/drivers}"/*/wifi/*.ko "${UNKINDLE_DRIVERS:-/drivers}"/*/mt66xx/*.ko; do
        [ -e "$driver" ] && mount --bind "$RUN/empty" "$driver"
    done
    log "Kobo's software has no Wi-Fi until the next restart"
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
