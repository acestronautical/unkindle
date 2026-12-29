#!/bin/sh
# Starts Unkindle after the Kindle has started. "deploy.sh autostart" puts this file at /mnt/us/emergency.sh,
# which the jailbreak's startup job runs. No system files are changed.
#
# To stay in the stock interface: hold a page button while the Kindle starts, or put an empty file called
# UNKINDLE_OFF on the Kindle's drive. With that file there, holding a page button starts Unkindle instead. To turn this off
# for good, delete emergency.sh.

# UNKINDLE_US and UNKINDLE_RUN are for tests.
US="${UNKINDLE_US:-/mnt/us}"
RUN="${UNKINDLE_RUN:-/var/tmp/unkindle}"
HOME_DIR="$US/unkindle"
FAILS="$HOME_DIR/failed-starts"
LOG="$HOME_DIR/autostart.log"

# The startup job waits for this file, so hand over at once.
if [ "$1" != run ]; then
    mkdir -p "$RUN"
    cp -f "$0" "$RUN/autostart.sh"
    setsid /bin/sh "$RUN/autostart.sh" run </dev/null >/dev/null 2>&1 &
    exit 0
fi

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >>"$LOG"; }
tail -n 50 "$LOG" >"$RUN/autostart.log" 2>/dev/null && cat "$RUN/autostart.log" >"$LOG"

# The startup job runs again whenever the stock interface comes back, such as after closing the app. Starting then
# would make it impossible to leave. This folder is in memory, so a restart clears the mark.
if [ -e "$RUN/started-once" ]; then
    log "already started since the Kindle was turned on; staying in the stock interface"
    exit 0
fi
: >"$RUN/started-once"

# From memory, as this storage may not allow running programs.
cp -f "$HOME_DIR/page-key-held" "$RUN/page-key-held" 2>/dev/null && chmod 755 "$RUN/page-key-held"
held=""
"$RUN/page-key-held" 2>/dev/null && held=yes
if [ -e "$US/UNKINDLE_OFF" ]; then
    # Kuiwi looks for these words, to know that this works.
    [ -n "$held" ] || { log "UNKINDLE_OFF is there; staying in the stock interface"; exit 0; }
    log "a page button is held; starting although UNKINDLE_OFF is there"
elif [ -n "$held" ]; then
    log "a page button is held; staying in the stock interface"
    exit 0
fi

# Chosen in the setup page: start this time only.
if [ -e "$HOME_DIR/start-once" ]; then
    rm -f "$HOME_DIR/start-once" "$US/emergency.sh"
    log "starting this once"
fi

fails=$(cat "$FAILS" 2>/dev/null)
case "$fails" in '' | *[!0-9]*) fails=0 ;; esac
if [ "$fails" -ge 3 ]; then
    # Only this time, so nothing has to be repaired by hand. From here every other restart tries again, until one works,
    # which clears the count.
    echo 2 >"$FAILS"
    sync
    log "the last starts failed; staying in the stock interface until the next restart, which tries again"
    exit 0
fi
# Counted before trying, so a freeze or restart counts too.
echo $((fails + 1)) >"$FAILS"
sync

log "starting Unkindle"
/bin/sh "$HOME_DIR/unkindle.sh" >>"$LOG" 2>&1 &
pid=$!
waited=0
while [ "$waited" -lt 90 ]; do
    if ! kill -0 "$pid" 2>/dev/null; then
        wait "$pid"
        rc=$?
        log "Unkindle ended with $rc after $waited seconds"
        # Closed on purpose, not a failed start.
        [ "$rc" -eq 0 ] && rm -f "$FAILS"
        exit "$rc"
    fi
    sleep 1
    waited=$((waited + 1))
done
# A computer may have the drive just now.
while [ ! -d "$HOME_DIR" ] && kill -0 "$pid" 2>/dev/null; do sleep 1; done
rm -f "$FAILS"
log "Unkindle is up"
