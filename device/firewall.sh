#!/bin/sh
# Blocks all outgoing traffic except from the app Unkindle runs.
#
#   firewall.sh on       block everything else until the next restart
#   firewall.sh status   show the rules and how much each has matched
#   firewall.sh off      go back to the stock rules
#
# Amazon's software and the app both run as root, so the rules match a group only the app is in.

GID="${NET_GID:-7331}"
CHAIN=UNKINDLE_OUT

block() {
    ipt=$1
    # The policy goes first: if a later step fails, traffic stays blocked.
    "$ipt" -P OUTPUT DROP || return 1
    "$ipt" -N $CHAIN 2>/dev/null || "$ipt" -F $CHAIN || return 1
    "$ipt" -A $CHAIN -o lo -j ACCEPT || return 1
    "$ipt" -A $CHAIN -o usb0 -j ACCEPT || return 1
    if [ "$ipt" = iptables ]; then
        "$ipt" -A $CHAIN -p udp --sport 68 --dport 67 -j ACCEPT || return 1
    fi
    "$ipt" -A $CHAIN -m owner --gid-owner "$GID" -j ACCEPT ||
        echo "this Kindle cannot match by group; the app will be offline too"
    # Rejecting makes blocked programs fail at once instead of retrying into silence.
    "$ipt" -A $CHAIN -j REJECT || "$ipt" -A $CHAIN -j DROP || return 1
    "$ipt" -C OUTPUT -j $CHAIN 2>/dev/null && "$ipt" -D OUTPUT -j $CHAIN
    "$ipt" -I OUTPUT 1 -j $CHAIN
}

unblock() {
    "$1" -D OUTPUT -j $CHAIN 2>/dev/null
    "$1" -F $CHAIN 2>/dev/null
    "$1" -X $CHAIN 2>/dev/null
    "$1" -P OUTPUT ACCEPT
}

each() {
    "$1" iptables || return 1
    if [ -e /proc/net/if_inet6 ] && command -v ip6tables >/dev/null 2>&1; then
        "$1" ip6tables || return 1
    fi
}

case "${1:-}" in
    on) each block && echo "only the app can use the network" ;;
    off) each unblock ;;
    status) iptables -L OUTPUT -n -v && iptables -L $CHAIN -n -v ;;
    *) sed -n '4,6s/^# *//p' "$0" >&2; exit 2 ;;
esac
