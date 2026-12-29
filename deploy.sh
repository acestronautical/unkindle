#!/bin/sh
# Puts Unkindle on a jailbroken Kindle over SSH and controls it.
#
#   deploy.sh copy   root@192.168.15.244         install or update the files
#   deploy.sh start  root@192.168.15.244 [app]   start, or switch to another app
#   deploy.sh stop   root@192.168.15.244         close the app and bring the stock interface back
#   deploy.sh status root@192.168.15.244         show the log, firewall and memory
#
# SSH_OPTS adds SSH options, for example a shared connection: SSH_OPTS="-S $HOME/.ssh/kindle.sock"
set -eu
cd "$(dirname "$0")"

usage() { sed -n '4,7s/^# *//p' "$0" >&2; exit 2; }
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
    start)
        remote "$stop_running
            [ -n \"\$pid\" ] && sleep 5
            setsid /bin/sh /mnt/us/unkindle/unkindle.sh $app </dev/null >/dev/null 2>&1 &"
        ;;
    stop) remote "$stop_running" ;;
    status) remote 'cat /var/tmp/unkindle/unkindle.log; /bin/sh /mnt/us/unkindle/firewall.sh status; free' ;;
    *) usage ;;
esac
