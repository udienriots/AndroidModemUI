#!/system/bin/sh
##########################################################################################
# Universal Android Modem Web UI - Magisk Uninstall Script
# Triggered when module is uninstalled via Magisk app
##########################################################################################

LOG_FILE="/data/adb/modem-ui/modem-web.log"
PID_FILE="/data/adb/modem-ui/modem-web.pid"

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

# Clean up module configuration and logs
rm -rf /data/adb/modem-ui
rm -f /data/adb/service.d/00_oppo_modem.sh 2>/dev/null
rm -f /cache/modem-web.log /data/local/tmp/modem-web.log 2>/dev/null

# Restore default airplane mode radio behavior
settings delete global airplane_mode_radios 2>/dev/null
settings delete global airplane_mode_toggleable_radios 2>/dev/null

exit 0
