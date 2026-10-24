#!/system/bin/sh
##########################################################################################
# Universal Android Modem Web UI - Magisk Uninstall Script
# Triggered when module is uninstalled via Magisk app
##########################################################################################

LOG_FILE="/data/adb/modem-ui/modem-web.log"
PID_FILE="/data/adb/modem-ui/modem-web.pid"
BACKUP_DIR="/data/adb/modem-ui/autoboot-backup"
MODPATH=${0%/*}

# Stop running modem-web server
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    kill -TERM "$PID" 2>/dev/null
    sleep 1
    kill -9 "$PID" 2>/dev/null
    rm -f "$PID_FILE"
fi

# Kill any leftover httpd, udhcpd, or nc bound to modem UI
pkill -f "modem-web" 2>/dev/null
pkill -f "busybox httpd.*modem-ui" 2>/dev/null
pkill -f "udhcpd.*udhcpd.conf" 2>/dev/null

# Restore auto-boot patched boot image if it was installed
if [ -f "$BACKUP_DIR/backup_boot.img" ]; then
    TARGET=""
    if [ -f "$BACKUP_DIR/target_partition" ]; then
        TARGET=$(cat "$BACKUP_DIR/target_partition" 2>/dev/null)
    fi
    if [ -n "$TARGET" ] && [ -b "$TARGET" ]; then
        blockdev --setrw "$TARGET" 2>/dev/null
        cat "$BACKUP_DIR/backup_boot.img" > "$TARGET" 2>/dev/null
    fi
fi

# Disable ADB TCP if it was enabled
setprop service.adb.tcp.port -1 2>/dev/null
setprop persist.adb.tcp.port -1 2>/dev/null

# Clean up module configuration and logs
rm -rf /data/adb/modem-ui
rm -f /cache/autoboot_disabled /persist/autoboot_disabled /metadata/autoboot_disabled 2>/dev/null
rm -f /data/adb/service.d/00_oppo_modem.sh 2>/dev/null
rm -f /cache/modem-web.log /data/local/tmp/modem-web.log 2>/dev/null

# Restore default airplane mode radio behavior
settings delete global airplane_mode_radios 2>/dev/null
settings delete global airplane_mode_toggleable_radios 2>/dev/null

exit 0
