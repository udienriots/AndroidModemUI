#!/system/bin/sh
##########################################################################################
# Universal Android Modem Web UI - Post-FS-Data Script
##########################################################################################

MODDIR=${0%/*}
umask 077
[ -d "$MODDIR/system" ] || MODDIR="/data/adb/modules/android-modem-ui"

mkdir -p /data/adb/modem-ui 2>/dev/null
chmod 700 /data/adb/modem-ui 2>/dev/null
touch /data/adb/modem-ui/modem-web.log 2>/dev/null
chmod 600 /data/adb/modem-ui/modem-web.log 2>/dev/null

# Ensure all scripts and binaries have proper permissions
chmod 755 "$MODDIR/system/bin/"* 2>/dev/null
chmod 755 "$MODDIR/web/cgi-bin/"* 2>/dev/null
chmod 755 "$MODDIR/service.sh" 2>/dev/null
chmod 755 "$MODDIR/uninstall.sh" 2>/dev/null

# Ensure service.d hook is active
if [ -f /data/adb/service.d/00_oppo_modem.sh ]; then
    chmod 755 /data/adb/service.d/00_oppo_modem.sh 2>/dev/null
fi

# Disable tethering carrier provisioning check on Android 13/AOSP
resetprop net.tethering.noprovisioning true 2>/dev/null
