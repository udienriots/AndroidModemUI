#!/system/bin/sh
##########################################################################################
# Universal Android Modem Web UI - Magisk Service Daemon  v1.7
# Executes in background during late_start service mode
##########################################################################################

##########################################################################################
# RESOLVE MODULE DIRECTORY robustly
##########################################################################################
SELF="$0"
umask 077
while [ -L "$SELF" ]; do SELF=$(readlink "$SELF"); done
MODDIR=$(cd "$(dirname "$SELF")" && pwd)

# service.sh is at <MODDIR>/service.sh  → MODDIR is the module root
if [ ! -d "$MODDIR/system/bin" ]; then
    for try_dir in \
        "/data/adb/modules/android-modem-ui" \
        "/data/adb/modem-ui"; do
        if [ -d "$try_dir/system/bin" ]; then
            MODDIR="$try_dir"
            break
        fi
    done
fi

DATA_DIR="/data/adb/modem-ui"
LOG_FILE="$DATA_DIR/modem-web.log"
PID_FILE="$DATA_DIR/modem-web.pid"
CONFIG_FILE="$DATA_DIR/modem.conf"

mkdir -p "$DATA_DIR" 2>/dev/null
chmod 700 "$DATA_DIR" 2>/dev/null

# Rotate log on boot to keep it fresh
echo "" > "$LOG_FILE" 2>/dev/null
chmod 600 "$LOG_FILE" 2>/dev/null

log_msg() {
    local msg="[$(date '+%Y-%m-%d %H:%M:%S')] [SERVICE] $1"
    echo "$msg" >> "$LOG_FILE" 2>/dev/null
    echo "$msg" >> "/cache/modem-web.log" 2>/dev/null
}

log_msg "service.sh started. MODDIR=$MODDIR"

##########################################################################################
# 1. Wait for Android boot completion (max 60s)
##########################################################################################
TIMEOUT=60
ELAPSED=0
while [ "$(getprop sys.boot_completed)" != "1" ]; do
    sleep 2
    ELAPSED=$((ELAPSED + 2))
    if [ "$ELAPSED" -ge "$TIMEOUT" ]; then
        log_msg "boot_completed timed out after ${TIMEOUT}s. Proceeding anyway."
        break
    fi
done

log_msg "Boot ready. Starting setup..."
sleep 3

##########################################################################################
# 2. Cleanup leftovers from old versions
##########################################################################################
rm -f /data/adb/service.d/00_oppo_modem.sh 2>/dev/null

# Remove stale policy routing rules from old v1.5 setup
ip rule del from 192.168.43.0/24 2>/dev/null || true
ip rule del iif wlan0   2>/dev/null || true
ip rule del iif ap0     2>/dev/null || true
ip rule del iif softap0 2>/dev/null || true

##########################################################################################
# 3. Network / tethering global flags
##########################################################################################
settings put global airplane_mode_radios         "cell,nfc,wimax"  2>/dev/null
settings put global airplane_mode_toggleable_radios "wifi,bluetooth" 2>/dev/null
settings put global tether_offload_disabled      1                 2>/dev/null
settings put global tether_dun_required          0                 2>/dev/null
echo 1 > /proc/sys/net/ipv4/ip_forward 2>/dev/null

##########################################################################################
# 4. Open Web UI port in firewall (guaranteed before httpd starts)
##########################################################################################
PORT=8080
[ -f "$DATA_DIR/modem.conf" ] && PORT=$(sed -n 's/^PORT=//p' "$DATA_DIR/modem.conf" | tail -n 1)
[ -z "$PORT" ] && [ -f "$MODDIR/config/modem.conf" ] && PORT=$(sed -n 's/^PORT=//p' "$MODDIR/config/modem.conf" | tail -n 1)

iptables -D INPUT -p tcp --dport "$PORT" -j ACCEPT 2>/dev/null || true
iptables -I INPUT 1 -p tcp --dport "$PORT" -j ACCEPT 2>/dev/null

##########################################################################################
# 5. Ensure default config exists in DATA_DIR
##########################################################################################
if [ ! -f "$CONFIG_FILE" ] && [ -f "$MODDIR/config/modem.conf" ]; then
    cp "$MODDIR/config/modem.conf" "$CONFIG_FILE"
    log_msg "Copied default config to $CONFIG_FILE"
fi

if [ -f "$CONFIG_FILE" ] && ! grep -q "AUTO_START_HOTSPOT=" "$CONFIG_FILE"; then
    echo "AUTO_START_HOTSPOT=1" >> "$CONFIG_FILE"
fi

# Ensure ADB_TCP_ENABLED key exists
if [ -f "$CONFIG_FILE" ] && ! grep -q "ADB_TCP_ENABLED=" "$CONFIG_FILE"; then
    echo "ADB_TCP_ENABLED=0" >> "$CONFIG_FILE"
fi

# Ensure AUTOBOOT_ON_CHARGE key exists
if [ -f "$CONFIG_FILE" ] && ! grep -q "AUTOBOOT_ON_CHARGE=" "$CONFIG_FILE"; then
    echo "AUTOBOOT_ON_CHARGE=1" >> "$CONFIG_FILE"
fi

##########################################################################################
# 5b. Apply ADB over TCP setting from config
##########################################################################################
ADB_TCP_ENABLED=0
AUTOBOOT_ON_CHARGE=1
[ -f "$CONFIG_FILE" ] && ADB_TCP_ENABLED=$(sed -n 's/^ADB_TCP_ENABLED=//p' "$CONFIG_FILE" | tail -n 1)
[ -f "$CONFIG_FILE" ] && AUTOBOOT_ON_CHARGE=$(sed -n 's/^AUTOBOOT_ON_CHARGE=//p' "$CONFIG_FILE" | tail -n 1)
if [ "$ADB_TCP_ENABLED" = "1" ]; then
    log_msg "Enabling ADB over TCP on port 5555 (from modem.conf)..."
    setprop service.adb.tcp.port 5555 2>/dev/null
    setprop persist.adb.tcp.port 5555 2>/dev/null
    stop adbd 2>/dev/null
    start adbd 2>/dev/null
    setprop ctl.restart adbd 2>/dev/null
    killall -9 adbd 2>/dev/null
    log_msg "ADB TCP enabled on port 5555."
fi

# Sync Auto-Boot state with flag files
if [ "$AUTOBOOT_ON_CHARGE" = "0" ]; then
    touch "$DATA_DIR/autoboot_disabled" 2>/dev/null
    touch "/cache/autoboot_disabled" 2>/dev/null
    touch "/persist/autoboot_disabled" 2>/dev/null
    touch "/metadata/autoboot_disabled" 2>/dev/null
elif [ "$AUTOBOOT_ON_CHARGE" = "1" ]; then
    rm -f "$DATA_DIR/autoboot_disabled" 2>/dev/null
    rm -f "/cache/autoboot_disabled" 2>/dev/null
    rm -f "/persist/autoboot_disabled" 2>/dev/null
    rm -f "/metadata/autoboot_disabled" 2>/dev/null
fi

##########################################################################################
# 6. Ensure binary permissions
##########################################################################################
chmod 755 "$MODDIR/system/bin/"* 2>/dev/null
chmod 755 "$MODDIR/web/cgi-bin/"* 2>/dev/null

# Export PATH so modem-web and modemctl can find each other
export PATH="$MODDIR/system/bin:/data/adb/modules/android-modem-ui/system/bin:/data/adb/magisk:/system/bin:/system/xbin:$PATH"
export MODDIR="$MODDIR"

##########################################################################################
# 7. Start Web Server Daemon
##########################################################################################
log_msg "Launching modem-web (MODDIR=$MODDIR)..."
"$MODDIR/system/bin/modem-web" start
EXIT_CODE=$?
log_msg "modem-web start returned exit code: $EXIT_CODE"

if [ "$EXIT_CODE" -ne 0 ]; then
    log_msg "ERROR: modem-web failed to start. Attempting retry in 5s..."
    sleep 5
    "$MODDIR/system/bin/modem-web" start
    log_msg "modem-web retry returned: $?"
fi

##########################################################################################
# 8. Spawn Auto-Hotspot daemon (detached)
##########################################################################################
log_msg "Spawning modem-autohotspot daemon..."
nohup "$MODDIR/system/bin/modem-autohotspot" >> "$LOG_FILE" 2>&1 &

##########################################################################################
# 9. Watchdog loop — restart httpd and setup gateway alias if they die
##########################################################################################
log_msg "Entering watchdog loop..."
(
    while true; do
        sleep 20

        # Watchdog: restart modem-web if it died
        if [ -f "$PID_FILE" ]; then
            WD_PID=$(cat "$PID_FILE" 2>/dev/null)
            if [ -n "$WD_PID" ] && ! kill -0 "$WD_PID" 2>/dev/null; then
                log_msg "Watchdog: modem-web died (PID $WD_PID). Restarting..."
                "$MODDIR/system/bin/modem-web" start
            fi
        else
            # PID file missing — try to restart
            log_msg "Watchdog: PID file missing. Restarting modem-web..."
            "$MODDIR/system/bin/modem-web" start
        fi

        # Watchdog: re-apply gateway alias when hotspot is active
        if ip -4 addr show 2>/dev/null | grep -qE "inet 192\.168\.(4[0-9]|5[0-9]|[0-9]+)\."; then
            # Hotspot interface has an IP but may not have the alias
            AP_IFACE=$(ip -o -4 addr show 2>/dev/null | grep -E "inet 192\.168\." | awk '{print $2}' | head -n 1)
            if [ -n "$AP_IFACE" ] && ! ip -4 addr show dev "$AP_IFACE" 2>/dev/null | grep -q "192\.168\.43\.1"; then
                ip addr add 192.168.43.1/24 broadcast 192.168.43.255 dev "$AP_IFACE" 2>/dev/null
            fi
        fi
    done
) &

log_msg "service.sh complete. Daemon background processes running."
exit 0
