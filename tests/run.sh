#!/bin/sh
# Runs the device scripts against stand-ins for the Kindle's commands. Needs no Kindle and no root.
set -u
# A delete below stops the script if the name it is given is empty, instead of reaching for the whole disk.

here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "${tmp:?}"' EXIT
export CALLS="$tmp/calls" FAIL_ON="" UNKINDLE_US="$tmp/us" UNKINDLE_RUN="$tmp/run"
export UNKINDLE_WARIO="$tmp/wario" UNKINDLE_PASSCODE="$tmp/passcode" UNKINDLE_SUPPLY="$tmp/supply" UNKINDLE_PROC="$tmp/proc" UNKINDLE_BIN="$tmp/usr-bin" UNKINDLE_LOADER="$tmp/loader"
: >"$UNKINDLE_LOADER"
mkdir -p "$UNKINDLE_BIN" && : >"$UNKINDLE_BIN/AdmDaemonLauncher.sh"
mkdir -p "$UNKINDLE_SUPPLY/charger" "$UNKINDLE_SUPPLY/battery"
echo Battery >"$UNKINDLE_SUPPLY/battery/type"
echo 1 >"$UNKINDLE_SUPPLY/battery/online"
echo Mains >"$UNKINDLE_SUPPLY/charger/type"
cable() { echo "$1" >"$UNKINDLE_SUPPLY/charger/online"; }
cable 0
bin="$tmp/bin"
mkdir -p "$bin"
PATH="$bin:$PATH"

for name in iptables ip6tables mount umount stop start killall lipc-set-prop lipc-send-event eips reboot; do
    cat >"$bin/$name" <<'E'
#!/bin/sh
echo "${0##*/} $*" >>"$CALLS"
[ -n "$FAIL_ON" ] || exit 0
case "${0##*/} $*" in *"$FAIL_ON"*) exit 1 ;; esac
E
done
cat >"$bin/lipc-get-prop" <<'E'
#!/bin/sh
case "$*" in
    *battLevel*) echo "${BATTERY:-80}" ;;
    *blanket*) echo "splash screensaver usb" ;;
    # DRIVE: what a computer does with the drive. "taken" has it for a moment, after volumd was let go.
    # "stuck" is a cable that is pulled out without volumd noticing.
    *driveModeState*)
        if [ "$DRIVE" = stuck ]; then
            grep -q "killall -CONT volumd" "$CALLS" || { echo 0; exit; }
            echo 0 >"$UNKINDLE_SUPPLY/charger/online"
            grep -q usbUnconfigured "$CALLS" && echo 0 || echo 1
            exit
        fi
        [ "$DRIVE" = taken ] && grep -q "killall -CONT volumd" "$CALLS" || { echo 0; exit; }
        echo x >>"$CALLS.drive"
        [ "$(wc -l <"$CALLS.drive")" -le 4 ] && echo 1 || echo 0
        ;;
    *) echo 1 ;;
esac
E
# Like the real one, prints its help for a list with spaces. Presses come once the app is up.
cat >"$bin/lipc-wait-event" <<'E'
#!/bin/sh
[ $# -eq 3 ] || { i=0; while [ $i -lt 19 ]; do echo "Usage:"; i=$((i + 1)); done; exit 1; }
/bin/sleep 1
i=0
while [ $i -lt "${PRESSES:-0}" ]; do echo "goingToScreenSaver 2 "; i=$((i + 1)); done
exec /bin/sleep 20
E
cat >"$bin/status" <<'E'
#!/bin/sh
grep -qx "stop $1" "$CALLS" && echo "$1 stop/waiting" || echo "$1 start/running, process 1"
E
printf '#!/bin/sh\nexit 1\n' >"$bin/pidof"
printf '#!/bin/sh\nexec /bin/sleep 0.05\n' >"$bin/sleep"
printf '#!/bin/sh\necho "chpst $*" >>"$CALLS"\nshift 2\nexec "$@"\n' >"$bin/chpst"
chmod +x "$bin"/*

failed=0
check() {
    if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; sed 's/^/     /' "$CALLS"; failed=1; fi
}
line() { grep -n -- "$1" "$CALLS" | head -n 1 | cut -d: -f1; }

fresh() {
    rm -rf "${UNKINDLE_US:?}" "${UNKINDLE_RUN:?}"
    mkdir -p "$UNKINDLE_US/verso"
    cp -R "$here/../device" "$UNKINDLE_US/unkindle"
    sed 's/^app = .*/app = verso/' "$here/../device/unkindle.conf" >"$UNKINDLE_US/unkindle/unkindle.conf"
    printf '#!/bin/sh\necho kaf-stub >>"$CALLS"\n' >"$UNKINDLE_US/unkindle/kaf-stub"
    printf '#!/bin/sh\necho kaf-stub-soft >>"$CALLS"\n' >"$UNKINDLE_US/unkindle/kaf-stub-soft"
    # No power button to listen to, as on a Kindle where it cannot be read.
    printf '#!/bin/sh\nexit 1\n' >"$UNKINDLE_US/unkindle/power-presses"
    printf '#!/bin/sh\n%s\n' "${1:-exit 0}" >"$UNKINDLE_US/verso/verso"
    chmod +x "$UNKINDLE_US/verso/verso"
}
launch() {
    : >"$CALLS"
    code=0
    sh "$UNKINDLE_US/unkindle/unkindle.sh" "$@" >/dev/null 2>&1 || code=$?
}

: >"$CALLS"
sh "$here/../device/firewall.sh" on >/dev/null
check 'the firewall blocks before it allows anything' '[ "$(head -n 1 "$CALLS")" = "iptables -P OUTPUT DROP" ]'
check 'only the app group is let out' 'grep -q -- "--gid-owner 7331 -j ACCEPT" "$CALLS"'
check 'everything else is rejected last' \
    '[ "$(grep "^iptables -A UNKINDLE_OUT" "$CALLS" | tail -n 1)" = "iptables -A UNKINDLE_OUT -j REJECT" ]'

check 'where the app can be told apart, nothing else gets out' '! grep -q "wlan0" "$CALLS"'
: >"$CALLS"
FAIL_ON="-m owner" sh "$here/../device/firewall.sh" on >/dev/null
check 'where it cannot, everything is still blocked at first' '! grep -q "wlan0" "$CALLS" &&
    [ "$(grep "^iptables -A UNKINDLE_OUT" "$CALLS" | tail -n 1)" = "iptables -A UNKINDLE_OUT -j REJECT" ]'
check 'IPv6 is not touched when the Kindle has none' '! grep -q ip6tables "$CALLS"'

switches="$UNKINDLE_PROC/sys/net/ipv6/conf"
mkdir -p "$UNKINDLE_PROC/net" "$switches/all" "$switches/default"
: >"$UNKINDLE_PROC/net/if_inet6"
: >"$CALLS"
sh "$here/../device/firewall.sh" on >/dev/null
check 'IPv6 is filtered where the Kindle can' 'grep -q "^ip6tables -P OUTPUT DROP" "$CALLS"'
mv "$bin/ip6tables" "$tmp/ip6tables"
# The computer running this may have a real one in sbin.
full_path=$PATH
PATH="$bin:/usr/bin:/bin"
echo 0 >"$switches/all/disable_ipv6"
sh "$here/../device/firewall.sh" on >/dev/null
check 'IPv6 is turned off where it cannot be filtered' '[ "$(cat "$switches/all/disable_ipv6")" = 1 ]'
rm -rf "${switches:?}"
fresh
launch
check 'nothing is stopped when IPv6 can be neither filtered nor turned off' '[ $code -ne 0 ] && ! grep -q "^stop" "$CALLS"'
rm -rf "${UNKINDLE_PROC:?}"
mv "$tmp/ip6tables" "$bin/ip6tables"
PATH=$full_path

fresh
export FAIL_ON="-m owner"
launch
check 'where the app cannot be told apart, Wi-Fi opens once the rest is closed' \
    '[ "$(line "stop dynconfig")" -lt "$(line "iptables -I UNKINDLE_OUT 1 -o wlan0")" ] &&
        [ "$(line "mount --bind .*AdmDaemonLauncher")" -lt "$(line "iptables -I UNKINDLE_OUT 1 -o wlan0")" ] &&
        [ "$(line "iptables -I UNKINDLE_OUT 1 -o wlan0")" -lt "$(line "chpst")" ]'
check 'and closes again before the interface comes back' \
    '[ "$(grep -n "iptables -P OUTPUT DROP" "$CALLS" | tail -n 1 | cut -d: -f1)" -gt "$(line "chpst")" ] &&
        [ "$(grep -n "iptables -P OUTPUT DROP" "$CALLS" | tail -n 1 | cut -d: -f1)" -lt "$(line "umount")" ] &&
        [ "$(line "umount")" -lt "$(line "start dynconfig")" ] && [ "$(line "start dynconfig")" -lt "$(line "start lab126_gui")" ]'
fresh
echo 'keep = otaupd' >>"$UNKINDLE_US/unkindle/unkindle.conf"
launch
check 'Wi-Fi stays closed while something of the stock software runs' '! grep -q "wlan0" "$CALLS" && grep -q chpst "$CALLS"'
fresh
echo 'strip = light' >>"$UNKINDLE_US/unkindle/unkindle.conf"
launch
check 'and where it was asked to leave that running' '! grep -q "wlan0" "$CALLS" && grep -q chpst "$CALLS"'
export FAIL_ON=""

rm "$UNKINDLE_LOADER"
fresh
launch
check 'older firmware gets the helper built for it' 'grep -qx kaf-stub-soft "$CALLS" && ! grep -qx kaf-stub "$CALLS"'
: >"$UNKINDLE_LOADER"

fresh '[ -e ../WIFI_NO_NET_PROBE ] && echo probe-off'
launch
check 'the interface stops only after the firewall is up' \
    '[ "$(line "iptables -I OUTPUT 1")" -lt "$(line "stop lab126_gui")" ]'
check 'the app runs in the network group' 'grep -q "chpst -u 0:7331 ./verso" "$CALLS"'
check 'an app that keeps closing brings the interface back' '[ $code -eq 0 ] && [ "$(tail -n 2 "$CALLS" | tr "\n" ";")" = "start lab126_gui;killall -CONT volumd;" ]'
check 'what the interface needs is running before it starts' \
    'grep -q "^stop appmgrd$" "$CALLS" && [ "$(line "^start appmgrd")" -lt "$(line "^start lab126_gui")" ]'
check 'the Wi-Fi check is skipped only while the app runs' \
    'grep -q probe-off "$UNKINDLE_US/verso/verso.log" && [ ! -e "$UNKINDLE_US/WIFI_NO_NET_PROBE" ]'
check 'the Wi-Fi service restarts after the firewall is up' \
    '[ "$(line "iptables -I OUTPUT 1")" -lt "$(line "start wifid")" ]'
check 'auto brightness goes back on' 'grep -q "flAuto 1" "$CALLS"'
check 'the log is saved' '[ -s "$UNKINDLE_US/unkindle/unkindle.log" ]'
check 'Verso starts already set up' 'grep -q "\"setup_done\": true" "$UNKINDLE_US/verso/data/settings.json"'

echo mine >"$UNKINDLE_US/verso/data/settings.json"
touch "$UNKINDLE_US/._unkindle" "$UNKINDLE_US/._Books" "$UNKINDLE_US/verso/._verso" "$UNKINDLE_US/unkindle/apps/._verso.sh"
launch
check 'only its own ._ files are cleaned up' \
    '[ -e "$UNKINDLE_US/._Books" ] && [ -z "$(find "$UNKINDLE_US/verso" "$UNKINDLE_US/unkindle" "$UNKINDLE_US/._unkindle" -name "._*" 2>/dev/null)" ]'
check 'existing Verso settings are kept' '[ "$(cat "$UNKINDLE_US/verso/data/settings.json")" = mine ]'

fresh 'exit 3'
launch
check 'three crashes in a row bring the interface back' \
    '[ $code -eq 3 ] && [ "$(grep -c "^chpst" "$CALLS")" -eq 3 ] && grep -q "^start lab126_gui" "$CALLS"'

fresh '[ -e crashed ] && exit 0; : >crashed; exit 139'
launch
check 'an app that crashes once is started again' '[ $code -eq 0 ] && [ "$(grep -c "^chpst" "$CALLS")" -ge 2 ]'
check 'the screen says what is happening before the interface loads' \
    '[ "$(line "^eips.*a minute or two")" -lt "$(line "^start lab126_gui")" ]'

cable 0
fresh '[ -e closed ] && exit 5; : >closed; exec /bin/sleep 11'
launch
check 'closing the app without a cable starts it again' '[ "$(grep -c "^chpst" "$CALLS")" -eq 4 ]'
fresh
launch
check 'an app that keeps closing at once is given up on' '[ "$(grep -c "^chpst" "$CALLS")" -eq 3 ]'
cable 1
fresh
launch
check 'with a charger the app is not left waiting for a computer' \
    '[ "$(grep -c "^chpst" "$CALLS")" -eq 3 ] && grep -q "no computer took the drive" "$UNKINDLE_US/unkindle/unkindle.log"'

fresh '[ -e "$CALLS.drive" ] && exit 5; : >"$UNKINDLE_RUN/drawn"; echo picture >"$UNKINDLE_RUN/connected"; exit 0'
printf '#!/bin/sh\n[ "$(cat "$1")" = picture ] && echo show-picture >>"$CALLS"\n' >"$UNKINDLE_US/unkindle/show-picture"
rm -f "$CALLS.drive"
DRIVE=taken launch
check 'an app can draw what is shown while a computer has the drive' \
    'grep -q "^show-picture" "$CALLS" && ! grep -q "^eips.*your computer" "$CALLS"'

export UNKINDLE_UDC="$tmp/udc"
mkdir -p "$UNKINDLE_UDC/usb"
for state in 'powered' 'configured' '1 UNKNOWN' '1 high-speed' '1'; do
    fresh '[ -e "$CALLS.drive" ] && exit 5; : >"$UNKINDLE_RUN/drawn"; echo picture >"$UNKINDLE_RUN/connected"; exit 0'
    printf '#!/bin/sh\necho show-picture >>"$CALLS"\n' >"$UNKINDLE_US/unkindle/show-picture"
    rm -f "$CALLS.drive"
    echo "${state%% *}" >"$UNKINDLE_UDC/usb/state"
    case "$state" in *" "*) echo "${state#* }" >"$UNKINDLE_UDC/usb/current_speed" ;; *) rm -f "$UNKINDLE_UDC/usb/current_speed" ;; esac
    DRIVE=taken launch
    case "$state" in powered | *UNKNOWN) wanted=0 ;; *) wanted=1 ;; esac
    check "with USB $state, it says connected $wanted times" '[ "$(grep -c "^show-picture" "$CALLS")" = "$wanted" ]'
done
rm -rf "${UNKINDLE_UDC:?}"

fresh '[ -e "$CALLS.drive" ] && exit 5; exit 0'
export DRIVE=taken
rm -f "$CALLS.drive"
launch
check 'the page Amazon has for this is away only for as long' \
    '[ "$(line "blanket unload usb")" -lt "$(line "^killall -CONT volumd")" ] && [ "$(line "blanket load usb")" -gt "$(line "^killall -CONT volumd")" ] &&
        [ "$(grep -c "blanket load usb" "$CALLS")" = "$(grep -c "blanket unload usb" "$CALLS")" ]'
check 'a message says so when the app draws nothing' 'grep -q "^eips.*Connected to your computer" "$CALLS"'
check 'a computer gets the drive without the stock interface' \
    'grep -q "the computer has the drive" "$UNKINDLE_US/unkindle/unkindle.log" && [ "$(line "^killall -CONT volumd")" -lt "$(line "^start lab126_gui")" ]'
check 'ejecting it opens the app again' \
    '[ "$(grep -c "^chpst" "$CALLS")" -eq 4 ] && grep -q "Connected to your computer" "$CALLS"'

fresh 'grep -q usbUnconfigured "$CALLS" && exit 5; exit 0'
DRIVE=stuck launch
check 'pulling the cable out brings the app back, even when volumd does not notice' \
    'grep -q "^chpst" "$CALLS" && [ "$(grep -c "^chpst" "$CALLS")" -gt 1 ] && ! grep -q "^reboot" "$CALLS"'
cable 1

echo 0 >"$UNKINDLE_WARIO"
fresh 'exit 0'
launch
check 'a Voyage says where the cable really is, when the others still say it is in' '! grep -q usbConfigured "$CALLS"'
rm -f "$UNKINDLE_WARIO"

fresh 'rm -f verso; exit 0'
rm -f "$CALLS.drive"
launch
check 'removing the app from the computer goes back to the stock interface' \
    '[ "$(grep -c "^chpst" "$CALLS")" -eq 1 ] && grep -q "^start lab126_gui" "$CALLS"'
unset DRIVE
cable 0

fresh 'exit 87'
launch
check 'an app that keeps restarting is given up on' \
    '[ "$(grep -c "^chpst" "$CALLS")" -eq 8 ] && grep -q "^start lab126_gui" "$CALLS"'

# As when someone tries out new versions of it. Only those that end at once are trouble.
fresh 'n=$(($(cat runs 2>/dev/null || echo 0) + 1)); echo $n >runs; [ $n -ne 8 ] || /bin/sleep 11; exit 87'
launch
check 'restarts that were asked for do not add up' '[ "$(grep -c "^chpst" "$CALLS")" -eq 16 ]'

fresh
FAIL_ON="iptables -I OUTPUT"
launch
FAIL_ON=""
check 'without a firewall nothing is stopped or started' '[ $code -ne 0 ] && ! grep -qE "^(stop|start|chpst)" "$CALLS"'

fresh
launch missing
check 'an unknown app changes nothing' '[ $code -ne 0 ] && [ ! -s "$CALLS" ]'
launch koreader
check 'an app that is not installed changes nothing' '[ $code -ne 0 ] && [ ! -s "$CALLS" ]'

fresh
printf 'app = verso \r\nnetwork = off\r\nkeep = tmd rcm\r\nalso_stop = btfd x volumd\r\n' >"$UNKINDLE_US/unkindle/unkindle.conf"
launch
check 'network = off blocks the app and turns Wi-Fi off' \
    'grep -q "chpst -u 0:0 ./verso" "$CALLS" && grep -q "wirelessEnable 0" "$CALLS"'
check 'jobs listed in keep are left running' \
    '! grep -qE "^stop (tmd|rcm)$" "$CALLS" && grep -q "^stop archive$" "$CALLS"'
check 'jobs listed in also_stop are stopped' 'grep -q "^stop btfd$" "$CALLS"'
check 'what the power button and SSH need is never stopped' '! grep -qE "^stop (x|volumd)$" "$CALLS"'

printf 'app = verso\nstrip = light\n' >"$UNKINDLE_US/unkindle/unkindle.conf"
launch
check 'strip = light stops only the interface' '[ "$(grep "^stop" "$CALLS" | tr "\n" " ")" = "stop lab126_gui stop wifid " ]'

touch "$UNKINDLE_PASSCODE"
launch
check 'a Kindle with a passcode is left alone' '[ $code -ne 0 ] && [ ! -s "$CALLS" ]'

rm -f "$UNKINDLE_PASSCODE"
export BATTERY=9
launch
check 'a low battery is refused' '[ $code -ne 0 ] && [ ! -s "$CALLS" ]'
unset BATTERY

fresh 'trap "" TERM; i=0; while [ $i -lt 100 ]; do /bin/sleep 0.1; i=$((i + 1)); done'
export PRESSES=7
launch
check 'seven quick power presses rescue a frozen app' \
    'grep -q "^start lab126_gui" "$CALLS" && grep -q "seven quick" "$UNKINDLE_US/unkindle/unkindle.log"'

fresh 'trap "" TERM; i=0; while [ $i -lt 100 ]; do /bin/sleep 0.1; i=$((i + 1)); done'
printf '#!/bin/sh\nexec /bin/sleep 1\n' >"$UNKINDLE_US/unkindle/power-presses"
export PRESSES=0
launch
check 'the button itself rescues a frozen app' \
    'grep -q "^start lab126_gui" "$CALLS" && grep -q "seven presses" "$UNKINDLE_US/unkindle/unkindle.log"'

fresh '/bin/sleep 2'
export PRESSES=6
launch
check 'six presses do not' '[ $code -eq 0 ] && ! grep -q "seven quick" "$UNKINDLE_US/unkindle/unkindle.log"'

unset PRESSES
# As after a restart, which empties the folder in memory.
auto() {
    : >"$CALLS"
    rm -rf "${UNKINDLE_RUN:?}"
    mkdir -p "$UNKINDLE_RUN"
    sh "$UNKINDLE_US/unkindle/autostart.sh" run >/dev/null 2>&1
}
held() { printf '#!/bin/sh\nexit %s\n' "$1" >"$UNKINDLE_US/unkindle/page-key-held"; }
fails="unkindle/failed-starts"

fresh 'exit 3'
held 1
auto
auto
auto
check 'three failed starts are tried and counted' '[ -s "$CALLS" ] && [ "$(cat "$UNKINDLE_US/$fails")" = 3 ]'
auto
check 'after three failed starts it stays in the stock interface' '[ ! -s "$CALLS" ]'
auto
check 'the restart after that tries again' '[ -s "$CALLS" ] && [ "$(cat "$UNKINDLE_US/$fails")" = 3 ]'
auto
check 'if that fails too it stays in the stock interface again' '[ ! -s "$CALLS" ]'

fresh
held 1
auto
check 'closing the app soon after it starts is not a failed start' '[ ! -e "$UNKINDLE_US/$fails" ]'

fresh 'exec /bin/sleep 12'
held 0
auto
check 'holding a page button skips it' '[ ! -s "$CALLS" ]'
held 1
: >"$UNKINDLE_US/UNKINDLE_OFF"
auto
check 'UNKINDLE_OFF skips it' '[ ! -s "$CALLS" ]'
rm "$UNKINDLE_US/UNKINDLE_OFF"
echo 1 >"$UNKINDLE_US/$fails"
auto
check 'a good start clears the count' 'grep -q "^chpst" "$CALLS" && [ ! -e "$UNKINDLE_US/$fails" ]'

fresh
held 1
auto
: >"$CALLS"
sh "$UNKINDLE_US/unkindle/autostart.sh" run >/dev/null 2>&1
check 'closing the app does not start it again' '[ ! -s "$CALLS" ]'

fresh
held 1
: >"$UNKINDLE_US/unkindle/start-once"
: >"$UNKINDLE_US/emergency.sh"
auto
check 'start-once removes the startup file' 'grep -q "^chpst" "$CALLS" && [ ! -e "$UNKINDLE_US/emergency.sh" ]'

exit $failed
