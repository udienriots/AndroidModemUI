#!/system/bin/sh
##########################################################################################
# Universal Android ModemUI - Auto-Boot on Charge Script
# Injected into boot ramdisk by customize.sh / boot_patch.sh
# Boots device automatically when USB charger is connected and battery >= MIN_CAPACITY
##########################################################################################

# Prevent concurrent executions from multiple init triggers
LOCK_DIR="/tmp/autoboot.lock"
mkdir "$LOCK_DIR" 2>/dev/null || exit 0
trap 'rmdir "$LOCK_DIR" 2>/dev/null' EXIT INT TERM

# 1. Mount unencrypted partitions if available to check for disabled flag
for p in cache persist metadata; do
    [ -d "/$p" ] || mkdir -p "/$p" 2>/dev/null
    if [ ! -f "/$p/autoboot_disabled" ]; then
        mount -o ro /dev/block/bootdevice/by-name/$p /$p 2>/dev/null || \
        mount -o ro /dev/block/by-name/$p /$p 2>/dev/null || \
        mount -o ro -t auto /dev/block/mapper/$p /$p 2>/dev/null
    fi
done

# 2. Check if user disabled auto-boot via Web UI or config
if [ -f "/data/adb/modem-ui/autoboot_disabled" ] || \
   [ -f "/cache/autoboot_disabled" ] || \
   [ -f "/persist/autoboot_disabled" ] || \
   [ -f "/metadata/autoboot_disabled" ]; then
    # Auto-boot is turned off by user in Web UI — leave device in normal charging mode
    setprop sys.autoboot.disabled 1 2>/dev/null
    exit 0
fi

# Function to execute clean normal reboot
reboot_device() {
    setprop ro.bootmode "normal" 2>/dev/null
    setprop sys.boot_from_charger_mode 1 2>/dev/null
    setprop sys.autoboot.reboot 1 2>/dev/null
    # Try Samsung/MTK Little Kernel LPM exit first
    setprop sys.powerctl "reboot,lpm" 2>/dev/null
    sleep 1
    # Standard AOSP / Qualcomm reboot
    setprop sys.powerctl "reboot" 2>/dev/null
    sleep 1
    /system/bin/reboot 2>/dev/null
    reboot 2>/dev/null
}

# 3. Check battery capacity
CAPACITY=""
for cap_path in /sys/class/power_supply/battery/capacity \
                /sys/class/power_supply/bms/capacity \
                /sys/class/power_supply/usb/capacity; do
    if [ -f "$cap_path" ]; then
        CAPACITY=$(cat "$cap_path" 2>/dev/null)
        [ -n "$CAPACITY" ] && break
    fi
done

# If no battery sysfs found (e.g. battery-less modem setup / direct 5V DC bypass), boot immediately
if [ -z "$CAPACITY" ]; then
    reboot_device
    exit 0
fi

# Sanitize capacity to integer; do not force-reboot on unreadable/invalid values
case "$CAPACITY" in
    ''|*[!0-9]*) exit 0 ;;
esac

MIN_CAPACITY=5
if [ "$CAPACITY" -ge "$MIN_CAPACITY" ]; then
    sleep 1
    reboot_device
    exit 0
fi

# If battery is below MIN_CAPACITY, wait up to 10 attempts (100s) for it to charge
MAX_ATTEMPTS=10
attempt=0
while [ "$attempt" -lt "$MAX_ATTEMPTS" ]; do
    sleep 10
    CAPACITY=""
    for cap_path in /sys/class/power_supply/battery/capacity \
                    /sys/class/power_supply/bms/capacity \
                    /sys/class/power_supply/usb/capacity; do
        if [ -f "$cap_path" ]; then
            CAPACITY=$(cat "$cap_path" 2>/dev/null)
            [ -n "$CAPACITY" ] && break
        fi
    done
    case "$CAPACITY" in
        ''|*[!0-9]*) attempt=$((attempt + 1)); continue ;;
    esac
    if [ "$CAPACITY" -ge "$MIN_CAPACITY" ]; then
        sleep 1
        reboot_device
        exit 0
    fi
    attempt=$((attempt + 1))
done
exit 0

