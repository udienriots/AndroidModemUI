#!/system/bin/sh
##########################################################################################
# Universal Android Modem UI - Magisk Module Installer
# Works on any Android device (Android 10+, Magisk rooted)
##########################################################################################

ui_print "==========================================="
ui_print "    Universal Android Modem UI  v1.0     "
ui_print "  Works on any Magisk-rooted Android      "
ui_print "     with SMS, Hotspot, USB Tether        "
ui_print "==========================================="

# Paths
DATA_DIR="/data/adb/modem-ui"
CONFIG_FILE="$DATA_DIR/modem.conf"
LOG_FILE="$DATA_DIR/modem-web.log"
SCRIPTSDIR="$MODPATH/scripts"
BACKUP_DIR="$DATA_DIR/autoboot-backup"

ui_print "- Creating data directory: $DATA_DIR"
mkdir -p "$DATA_DIR" 2>/dev/null
chmod 777 "$DATA_DIR" 2>/dev/null
touch "$LOG_FILE" 2>/dev/null
chmod 666 "$LOG_FILE" 2>/dev/null

# Auto-detect device model for SSID
MODEL=$(getprop ro.product.model 2>/dev/null | sed 's/[^a-zA-Z0-9 _-]//g; s/  */ /g; s/ /-/g' | cut -c1-24)
[ -z "$MODEL" ] && MODEL="Android"
DEFAULT_SSID="${MODEL}-Modem"

ui_print "- Detected device: $(getprop ro.product.model 2>/dev/null)"
ui_print "- Default hotspot SSID: $DEFAULT_SSID"
ui_print "- Android version: $(getprop ro.build.version.release)"
ui_print "- CPU: $(getprop ro.product.cpu.abi)"

# Initialize default configuration
if [ ! -f "$CONFIG_FILE" ]; then
    ui_print "- Writing default config to $CONFIG_FILE..."
    cp -f "$MODPATH/config/modem.conf" "$CONFIG_FILE"
    # Inject auto-detected SSID
    sed -i "s|^HOTSPOT_SSID=.*|HOTSPOT_SSID=$DEFAULT_SSID|" "$CONFIG_FILE"
else
    ui_print "- Config already exists at $CONFIG_FILE — preserving user settings."
    # Add missing keys only
    grep -q "AUTO_START_HOTSPOT=" "$CONFIG_FILE" || echo "AUTO_START_HOTSPOT=1" >> "$CONFIG_FILE"
fi
# Ensure new config keys exist
grep -q "ADB_TCP_ENABLED=" "$CONFIG_FILE" || echo "ADB_TCP_ENABLED=0" >> "$CONFIG_FILE"
chmod 666 "$CONFIG_FILE" 2>/dev/null

# Copy httpd.conf to data dir (for reference; modem-web prefers module bundled copy)
cp -f "$MODPATH/config/httpd.conf" "$DATA_DIR/httpd.conf" 2>/dev/null

# Android tethering compatibility flags (works on Android 10-14)
settings put global tether_offload_disabled 1 2>/dev/null
settings put global tether_dun_required 0 2>/dev/null
echo 1 > /proc/sys/net/ipv4/ip_forward 2>/dev/null

# Clean up legacy hooks from any older versions
rm -f /data/adb/service.d/00_oppo_modem.sh 2>/dev/null
rm -f /data/adb/service.d/00_android_modem.sh 2>/dev/null

# Set executable permissions
ui_print "- Setting file permissions..."
set_perm_recursive "$MODPATH"          0 0 0755 0644
set_perm_recursive "$MODPATH/system/bin" 0 0 0755 0755
set_perm_recursive "$MODPATH/web/cgi-bin" 0 0 0755 0755
[ -d "$SCRIPTSDIR" ] && set_perm_recursive "$SCRIPTSDIR" 0 2000 0644 0755
set_perm "$MODPATH/service.sh"       0 0 0755
set_perm "$MODPATH/customize.sh"     0 0 0755
[ -f "$MODPATH/post-fs-data.sh" ] && set_perm "$MODPATH/post-fs-data.sh" 0 0 0755
[ -f "$MODPATH/uninstall.sh" ]     && set_perm "$MODPATH/uninstall.sh"   0 0 0755

##########################################################################################
# Optional: Auto-Boot on Charge (boot image patch)
# Allows the device to automatically power on when a USB charger is connected.
# This patches the boot image ramdisk — a backup is created before patching.
##########################################################################################

install_autoboot() {
    ui_print "==========================================="
    ui_print " Auto-Boot on Charge: Boot Ramdisk Patch  "
    ui_print "==========================================="

    # 1. Locate magiskboot binary
    local magiskboot_bin=""
    if [ -n "$MAGISKBIN" ] && [ -x "$MAGISKBIN/magiskboot" ]; then
        magiskboot_bin="$MAGISKBIN/magiskboot"
    elif [ -x "/data/adb/magisk/magiskboot" ]; then
        magiskboot_bin="/data/adb/magisk/magiskboot"
    elif [ -n "$MAGISKTMP" ] && [ -x "$MAGISKTMP/magiskboot" ]; then
        magiskboot_bin="$MAGISKTMP/magiskboot"
    elif [ -x "/data/adb/ksu/bin/magiskboot" ]; then
        magiskboot_bin="/data/adb/ksu/bin/magiskboot"
    elif [ -x "/data/adb/ap/bin/magiskboot" ]; then
        magiskboot_bin="/data/adb/ap/bin/magiskboot"
    elif command -v magiskboot >/dev/null 2>&1; then
        magiskboot_bin="magiskboot"
    fi

    if [ -z "$magiskboot_bin" ]; then
        ui_print "! magiskboot binary not found. Skipping auto-boot."
        return 0
    fi
    export magiskboot="$magiskboot_bin"

    # 2. Check Android API version (requires Android 6.0+)
    local api_level=$(getprop ro.build.version.sdk 2>/dev/null)
    if [ -n "$api_level" ] && [ "$api_level" -lt 23 ]; then
        ui_print "! Auto-boot requires Android 6.0+ (API 23+). Skipping."
        return 0
    fi

    # 3. Locate target partition (check init_boot first for Android 13+ GKI, then boot)
    local target_image=""
    local slot=$(getprop ro.boot.slot_suffix 2>/dev/null)
    [ -z "$slot" ] && slot=$(grep -oE "androidboot\.slot_suffix=[^ ]+" /proc/cmdline 2>/dev/null | cut -d= -f2)

    local candidate_names=""
    if [ -n "$slot" ]; then
        candidate_names="init_boot$slot boot$slot init_boot_a boot_a init_boot boot"
    else
        candidate_names="init_boot boot boot_a"
    fi

    for name in $candidate_names; do
        for dir in /dev/block/bootdevice/by-name /dev/block/by-name /dev/block/platform/*/by-name /dev/block/mapper; do
            if [ -b "$dir/$name" ]; then
                target_image=$(readlink -f "$dir/$name" 2>/dev/null || echo "$dir/$name")
                break 2
            fi
        done
    done

    # Fallback search if by-name symlinks didn't match
    if [ -z "$target_image" ]; then
        for name in $candidate_names; do
            local found=$(find /dev/block \( -type b -o -type l \) -name "$name" 2>/dev/null | head -n 1)
            if [ -n "$found" ] && [ -b "$found" ]; then
                target_image=$(readlink -f "$found" 2>/dev/null || echo "$found")
                break
            fi
        done
    fi

    if [ -z "$target_image" ] || [ ! -e "$target_image" ]; then
        ui_print "! Unable to locate boot or init_boot partition."
        ui_print "! Skipping auto-boot patch. Core module continues."
        return 0
    fi

    ui_print "- Target partition: $target_image"

    # 4. Create backup before touching anything
    mkdir -p "$BACKUP_DIR" 2>/dev/null
    ui_print "- Backing up partition..."
    if ! cat "$target_image" > "$BACKUP_DIR/backup_boot.img" 2>/dev/null; then
        ui_print "! Failed to create backup. Aborting patch for safety."
        return 0
    fi
    echo "$target_image" > "$BACKUP_DIR/target_partition" 2>/dev/null
    ui_print "- Backup saved to $BACKUP_DIR/backup_boot.img"

    # 5. Execute boot patching in isolated subshell
    cd "$SCRIPTSDIR" || return 0
    chmod 755 ./boot_patch.sh files/*.sh 2>/dev/null

    ui_print "- Patching ramdisk with auto-boot overlay..."
    local patch_output
    patch_output=$(sh ./boot_patch.sh "$target_image" 2>&1)
    local patch_code=$?

    # If target has no ramdisk (e.g. Android 13 GKI boot without ramdisk), try init_boot
    if [ "$patch_code" -eq 2 ]; then
        ui_print "- Partition has no ramdisk. Searching for alternate init_boot..."
        local init_boot_target=""
        for dir in /dev/block/bootdevice/by-name /dev/block/by-name /dev/block/platform/*/by-name; do
            if [ -n "$slot" ] && [ -b "$dir/init_boot$slot" ]; then init_boot_target="$dir/init_boot$slot"; break; fi
            if [ -b "$dir/init_boot" ]; then init_boot_target="$dir/init_boot"; break; fi
        done
        if [ -n "$init_boot_target" ] && [ "$init_boot_target" != "$target_image" ]; then
            target_image=$(readlink -f "$init_boot_target" 2>/dev/null || echo "$init_boot_target")
            ui_print "- Retrying with init_boot: $target_image"
            cat "$target_image" > "$BACKUP_DIR/backup_boot.img" 2>/dev/null
            echo "$target_image" > "$BACKUP_DIR/target_partition" 2>/dev/null
            patch_output=$(sh ./boot_patch.sh "$target_image" 2>&1)
            patch_code=$?
        fi
    fi

    if [ "$patch_code" -ne 0 ] || [ ! -f "$SCRIPTSDIR/new-boot.img" ]; then
        ui_print "! Auto-boot ramdisk patch skipped ($patch_output)"
        ui_print "! Core Android Modem UI will install normally."
        $magiskboot_bin cleanup 2>/dev/null
        rm -f "$SCRIPTSDIR/new-boot.img" 2>/dev/null
        return 0
    fi

    # 6. Flash the new patched boot image
    ui_print "- Flashing patched boot image..."
    blockdev --setrw "$target_image" 2>/dev/null
    if cat "$SCRIPTSDIR/new-boot.img" > "$target_image" 2>/dev/null; then
        $magiskboot_bin cleanup 2>/dev/null
        rm -f "$SCRIPTSDIR/new-boot.img" 2>/dev/null

        echo "1" > "$DATA_DIR/autoboot_installed"
        rm -f "$DATA_DIR/autoboot_disabled" 2>/dev/null
        rm -f "/cache/autoboot_disabled" 2>/dev/null
        rm -f "/persist/autoboot_disabled" 2>/dev/null
        rm -f "/metadata/autoboot_disabled" 2>/dev/null

        if [ -f "$CONFIG_FILE" ]; then
            if grep -q "^AUTOBOOT_ON_CHARGE=" "$CONFIG_FILE"; then
                sed -i 's/^AUTOBOOT_ON_CHARGE=.*/AUTOBOOT_ON_CHARGE=1/' "$CONFIG_FILE"
            else
                echo "AUTOBOOT_ON_CHARGE=1" >> "$CONFIG_FILE"
            fi
        fi

        ui_print "- Auto-boot on charge: INSTALLED successfully!"
        ui_print "- magiskinit charger-bypass and multi-trigger RC applied."
        ui_print "- Perangkat akan menyala otomatis saat charger dicolok."
    else
        ui_print "! Flash error: Unable to write to $target_image (read-only)."
        ui_print "! Skipping auto-boot. Core module continues."
        $magiskboot_bin cleanup 2>/dev/null
        rm -f "$SCRIPTSDIR/new-boot.img" 2>/dev/null
    fi
}

# Auto-boot on charge is installed directly and safely.
# If boot partition cannot be patched, core module continues installation.
if [ -f "$DATA_DIR/skip_autoboot" ] || [ -f "/data/local/tmp/skip_autoboot" ] || [ -f "/sdcard/no_autoboot" ]; then
    ui_print "- Flag skip_autoboot terdeteksi: Melewati patching boot image."
else
    install_autoboot
fi

ui_print ""
ui_print "==========================================="
ui_print " Installation complete! Please reboot.    "
ui_print " After reboot, connect to hotspot and     "
ui_print " open: http://<gateway>:8080              "
ui_print " (gateway shown in hotspot settings)      "
ui_print "==========================================="
