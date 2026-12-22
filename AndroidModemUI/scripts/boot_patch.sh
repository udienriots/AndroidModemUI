#!/system/bin/sh
#######################################################################################
# Auto-Boot Ramdisk Patcher for Universal Android Modem UI
# Injects overlay.d/init.autoboot.rc and overlay.d/sbin/autoboot.sh into ramdisk.cpio
#######################################################################################

BOOTIMAGE="$1"
if [ -z "$BOOTIMAGE" ] || [ ! -e "$BOOTIMAGE" ]; then
    echo "! Boot image target not provided or does not exist: $BOOTIMAGE"
    exit 1
fi

[ -z "$magiskboot" ] && magiskboot="magiskboot"

# Check if target is a character device (NAND)
BOOTNAND=""
if [ -c "$BOOTIMAGE" ]; then
    nanddump -f boot.img "$BOOTIMAGE" 2>/dev/null
    BOOTNAND="$BOOTIMAGE"
    BOOTIMAGE=boot.img
fi

# Clean previous temporary artifacts
$magiskboot cleanup 2>/dev/null
rm -f new-boot.img ramdisk.cpio kernel dtb extra 2>/dev/null

echo "- Unpacking $BOOTIMAGE..."
$magiskboot unpack "$BOOTIMAGE" >/dev/null 2>&1
unpack_status=$?

if [ ! -f ramdisk.cpio ]; then
    # Exit code 2 indicates no ramdisk present (e.g. Android 13 GKI where ramdisk is in init_boot)
    echo "! No ramdisk.cpio found in $BOOTIMAGE (status=$unpack_status)"
    $magiskboot cleanup 2>/dev/null
    exit 2
fi

# 1. Hex-patch magiskinit to bypass charger mode abort
# In modern Magisk (v24–v30+), magiskinit checks for 'charger\0' and aborts overlay.d loading.
# Replacing 'charger\0' (6368617267657200) with 'nocharg\0' (6e6f636861726700) allows
# Magisk to process overlay.d and run autoboot scripts when charger is connected while powered off.
if $magiskboot cpio ramdisk.cpio "exists init" >/dev/null 2>&1; then
    echo "- Patching magiskinit to bypass charger mode abort..."
    $magiskboot cpio ramdisk.cpio "extract init init_bin" >/dev/null 2>&1
    if [ -f init_bin ]; then
        if $magiskboot hexpatch init_bin 6368617267657200 6e6f636861726700 >/dev/null 2>&1; then
            if ! $magiskboot cpio ramdisk.cpio "add 0750 init init_bin" >/dev/null 2>&1; then
                echo "! Warning: Failed to update patched init in ramdisk.cpio"
            fi
        else
            echo "! Notice: charger string not found in init binary; leaving init unmodified."
        fi
        rm -f init_bin
    fi
fi

# 2. If init.rc is present in ramdisk.cpio (legacy SAR / custom ROMs), inject direct triggers
if $magiskboot cpio ramdisk.cpio "exists init.rc" >/dev/null 2>&1; then
    echo "- Injecting autoboot triggers into ramdisk init.rc..."
    $magiskboot cpio ramdisk.cpio "extract init.rc init.rc.orig" >/dev/null 2>&1
    if [ -f init.rc.orig ]; then
        if ! grep -q "AndroidModemUI_AutoBoot" init.rc.orig 2>/dev/null; then
            echo "" >> init.rc.orig
            echo "# AndroidModemUI_AutoBoot" >> init.rc.orig
            cat files/init.autoboot.rc >> init.rc.orig
            $magiskboot cpio ramdisk.cpio "add 0750 init.rc init.rc.orig" >/dev/null 2>&1
        fi
        rm -f init.rc.orig
    fi
fi

echo "- Injecting Auto-Boot overlay and scripts into ramdisk.cpio..."
$magiskboot cpio ramdisk.cpio \
    "mkdir 0750 overlay.d" \
    "mkdir 0750 overlay.d/sbin" \
    "add 0750 overlay.d/init.autoboot.rc files/init.autoboot.rc" \
    "add 0750 overlay.d/sbin/autoboot.sh files/autoboot.sh" \
    "add 0750 overlay.d/autoboot.sh files/autoboot.sh" \
    "add 0750 autoboot.sh files/autoboot.sh" \
    "patch" >/dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "! Failed to inject overlay into ramdisk.cpio"
    $magiskboot cleanup 2>/dev/null
    exit 1
fi

echo "- Repacking boot image..."
if ! $magiskboot repack "$BOOTIMAGE" >/dev/null 2>&1 || [ ! -f new-boot.img ]; then
    echo "! Failed to repack new-boot.img"
    $magiskboot cleanup 2>/dev/null
    exit 1
fi

echo "- Patched new-boot.img created successfully."
exit 0
