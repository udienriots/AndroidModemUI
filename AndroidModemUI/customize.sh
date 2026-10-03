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
set_perm "$MODPATH/service.sh"       0 0 0755
set_perm "$MODPATH/customize.sh"     0 0 0755
[ -f "$MODPATH/post-fs-data.sh" ] && set_perm "$MODPATH/post-fs-data.sh" 0 0 0755
[ -f "$MODPATH/uninstall.sh" ]     && set_perm "$MODPATH/uninstall.sh"   0 0 0755

ui_print "==========================================="
ui_print " Installation complete! Please reboot.    "
ui_print " After reboot, connect to hotspot and     "
ui_print " open: http://<gateway>:8080              "
ui_print " (gateway shown in hotspot settings)      "
ui_print "==========================================="
