#!/bin/sh
# Checks a Kindle for Unkindle. The setup page puts this at /mnt/us/emergency.sh. When the Kindle starts, the
# jailbreak runs it, which proves the jailbreak works. It writes unkindle-check.txt and deletes itself.
# It changes nothing else, and does not record the serial number.

US="${UNKINDLE_US:-/mnt/us}"
OUT="$US/unkindle-check.txt"

has() { command -v "$1" >/dev/null 2>&1 && echo yes || echo no; }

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

cpu_features() {
    features=$(sed -n 's/^Features[[:space:]]*:[[:space:]]*//p' "$1" 2>/dev/null | head -n 1)
    case " $features " in
        *" neon "*|*" asimd "*) echo yes ;;
        *" vfp "*|*" thumb "*) echo no ;;
        *) echo unknown ;;
    esac
}

# Whether the firewall can tell the app from Amazon's software. Uses a chain nothing else reads.
firewall() {
    iptables -N UNKINDLE_TEST 2>/dev/null
    iptables -A UNKINDLE_TEST -m owner --gid-owner 7331 -j ACCEPT 2>/dev/null && echo yes || echo no
    iptables -F UNKINDLE_TEST 2>/dev/null
    iptables -X UNKINDLE_TEST 2>/dev/null
}

{
    echo "unkindle_check=1"
    # Only the characters that name the model. Until 2015 there were two, one place earlier.
    case "$(cut -c1 /proc/usid 2>/dev/null)" in
        B | 9) echo "model=$(cut -c3-4 /proc/usid)" ;;
        *) echo "model=$(cut -c4-6 /proc/usid 2>/dev/null)" ;;
    esac
    echo "firmware=$(sed -n 's/^Kindle \([0-9.]*\).*/\1/p' /etc/prettyversion.txt 2>/dev/null | head -n 1)"
    [ -e /lib/ld-linux-armhf.so.3 ] && echo "hardfloat=yes" || echo "hardfloat=no"
    [ -e /var/local/system/userpasswdenabled ] && echo "passcode=yes" || echo "passcode=no"
    grep -qE 'Name="(gpio-keys|fsr_keypad)"' /proc/bus/input/devices 2>/dev/null &&
        echo "page_buttons=yes" || echo "page_buttons=no"
    echo "chpst=$(has chpst)"
    echo "neon=$(cpu_features /proc/cpuinfo)"
    uses_mtp && echo "mtp=yes"
    echo "firewall=$(firewall)"
    [ -e /etc/upstart/lab126_gui.conf ] && echo "interface_job=yes" || echo "interface_job=no"
    [ -d "$US/usbnetlite" ] && echo "ssh=yes" || echo "ssh=no"
    echo "done=yes"
} >"$OUT"
rm -f "$US/emergency.sh"
sync
