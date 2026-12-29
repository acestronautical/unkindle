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
# For tests.
PROC="${UNKINDLE_PROC:-/proc}"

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
    # Counted by themselves, as most of what is stopped is software looking up addresses. The next rule stops these too.
    "$ipt" -A $CHAIN -p udp --dport 53 -j REJECT 2>/dev/null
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

# Most Kindles with IPv6 have nothing to filter it with. It stays off until the next restart.
ipv6_off() {
    for which in default all; do
        switch="$PROC/sys/net/ipv6/conf/$which/disable_ipv6"
        echo 1 >"$switch" 2>/dev/null
        [ "$(cat "$switch" 2>/dev/null)" = 1 ] || { echo "IPv6 could not be turned off"; return 1; }
    done
}

has_ipv6() { [ -e "$PROC/net/if_inet6" ]; }
has_filter6() { command -v ip6tables >/dev/null 2>&1; }

on() {
    if has_ipv6; then
        if has_filter6; then block ip6tables; else ipv6_off; fi || return 1
    fi
    block iptables && echo "only the app can use the network"
}

off() {
    if has_ipv6 && has_filter6; then unblock ip6tables; fi
    unblock iptables
}

case "${1:-}" in
    on) on ;;
    off) off ;;
    status) iptables -L OUTPUT -n -v && iptables -L $CHAIN -n -v ;;
    *) sed -n '4,6s/^# *//p' "$0" >&2; exit 2 ;;
esac
