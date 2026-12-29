#!/bin/sh
# Puts Unkindle on a jailbroken Kindle over SSH and controls it.
#
#   deploy.sh copy   root@192.168.15.244         install or update Unkindle
#   deploy.sh app    root@192.168.15.244 kuiwi   download an app from apps.txt, install it and make it the default
#   deploy.sh start  root@192.168.15.244 [app]   start, or switch to another app
#   deploy.sh stop   root@192.168.15.244         close the app and bring the stock interface back
#   deploy.sh autostart root@192.168.15.244      start Unkindle whenever the Kindle starts
#   deploy.sh no-autostart root@192.168.15.244   stop doing that
#   deploy.sh ssh-on root@192.168.15.244         start SSH with the Kindle, for testing
#   deploy.sh ssh-off root@192.168.15.244        stop doing that, so a cable connects as a drive
#   deploy.sh status root@192.168.15.244         show the log, firewall and memory
#
# SSH_OPTS adds SSH options, for example a shared connection: SSH_OPTS="-S $HOME/.ssh/kindle.sock"
set -eu
cd "$(dirname "$0")"

usage() { sed -n '4,12s/^# *//p' "$0" >&2; exit 2; }
[ $# -ge 2 ] || usage
action=$1 dest=$2 app=${3:-}
case "$app" in *[!A-Za-z0-9_-]*) usage ;; esac

# shellcheck disable=SC2086
remote() { ssh ${SSH_OPTS:-} "$dest" "$@"; }

stop_running='
    pid=$(cat /var/tmp/unkindle/pid 2>/dev/null) && kill -TERM "$pid" 2>/dev/null
    i=0
    while [ -n "$pid" ] && [ -d "/proc/$pid" ] && [ $i -lt 30 ]; do sleep 1; i=$((i + 1)); done'

case "$action" in
    copy)
        [ -f dist/unkindle/kaf-stub ] || { echo "Run ./build.sh first" >&2; exit 1; }
        # COPYFILE_DISABLE keeps macOS from adding ._* files. Your settings file is kept.
        COPYFILE_DISABLE=1 tar -cf - -C dist unkindle | remote '
            set -e
            cd /mnt/us
            [ ! -f unkindle/unkindle.conf ] || cp unkindle/unkindle.conf /var/tmp/unkindle.conf.keep
            tar -xf -
            [ ! -f /var/tmp/unkindle.conf.keep ] || cat /var/tmp/unkindle.conf.keep >unkindle/unkindle.conf
            rm -f /var/tmp/unkindle.conf.keep
            sync'
        ;;
    app)
        entry=$(grep "^$app " apps.txt) || { echo "apps.txt has no app called '$app'" >&2; exit 1; }
        # shellcheck disable=SC2086
        set -- $entry
        folder=$2 sum=$3 url=$4
        mkdir -p downloads
        file="downloads/${url##*/}"
        [ -f "$file" ] || { curl -fL --progress-bar -o "$file.part" "$url" && mv "$file.part" "$file"; }
        if [ "$(shasum -a 256 "$file" | cut -d' ' -f1)" != "$sum" ]; then
            rm -f "$file"
            echo "the download does not match its checksum, so it was deleted" >&2
            exit 1
        fi
        rm -rf downloads/unpacked
        # Only the app's own folder: Unkindle starts it, so its library icons and menus are not needed.
        unzip -q "$file" "$folder/*" -d downloads/unpacked
        COPYFILE_DISABLE=1 tar -cf - -C downloads/unpacked "$folder" | remote "
            [ -f /mnt/us/unkindle/unkindle.conf ] || { echo 'run deploy.sh copy first' >&2; exit 1; }
            ! pidof kuiwi verso reader.lua >/dev/null || { echo 'close the running app first' >&2; exit 1; }
            tar -xf - -C /mnt/us && sed 's/^app *=.*/app = $app/' /mnt/us/unkindle/unkindle.conf >/var/tmp/unkindle.conf &&
                cat /var/tmp/unkindle.conf >/mnt/us/unkindle/unkindle.conf && rm /var/tmp/unkindle.conf && sync"
        rm -rf downloads/unpacked
        echo "$app is installed and is now the default"
        ;;
    start)
        remote "$stop_running
            [ -n \"\$pid\" ] && sleep 5
            setsid /bin/sh /mnt/us/unkindle/unkindle.sh $app </dev/null >/dev/null 2>&1 &"
        ;;
    stop) remote "$stop_running" ;;
    autostart)
        remote '
            grep -q "/mnt/us/emergency.sh" /etc/upstart/*.conf || { echo "this jailbreak has no startup hook" >&2; exit 1; }
            if [ -f /mnt/us/emergency.sh ] && ! grep -q "Starts Unkindle" /mnt/us/emergency.sh; then
                echo "there is already another emergency.sh on the Kindle" >&2
                exit 1
            fi
            rm -f /mnt/us/unkindle/failed-starts
            cp /mnt/us/unkindle/autostart.sh /mnt/us/emergency.sh && sync'
        echo "Unkindle now starts with the Kindle. Hold a page button while it starts to skip it."
        ;;
    ssh-on)
        remote '[ -d /mnt/us/usbnetlite ] || { echo "USBNetLite is not installed" >&2; exit 1; }
            touch /mnt/us/usbnetlite/auto && sync'
        echo "SSH now starts with the Kindle. A USB cable will connect as a network, not as a drive."
        ;;
    ssh-off)
        remote 'rm -f /mnt/us/usbnetlite/auto && sync'
        echo "From the next restart, SSH stays off and a USB cable connects as a drive."
        ;;
    no-autostart) remote 'grep -q "Starts Unkindle" /mnt/us/emergency.sh 2>/dev/null && rm /mnt/us/emergency.sh; sync' ;;
    status) remote 'cat /var/tmp/unkindle/unkindle.log; /bin/sh /mnt/us/unkindle/firewall.sh status; free' ;;
    *) usage ;;
esac
