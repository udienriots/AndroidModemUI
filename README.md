# Universal Android ModemUI - Magisk Module

Transform **any Android device** (Magisk / KernelSU / APatch rooted) into a dedicated, high-performance standalone 4G LTE modem and Wi-Fi/USB router with an offline, modern web management dashboard.

![Version](https://img.shields.io/badge/version-2.5.1-blue)
![Target](https://img.shields.io/badge/target-Universal%20Android-orange)
![OS](https://img.shields.io/badge/android-Android%2010%2B-green)
![Root](https://img.shields.io/badge/root-Magisk%20%7C%20KernelSU%20%7C%20APatch-purple)
![License](https://img.shields.io/badge/license-GPLv3%20%2F%20MIT-lightgrey)

---

## Compatibility

The module supports Android 10+ (API 29+) and retains a minimum Magisk requirement
of 20.4 (`minMagisk=20400`). Magisk v31.1 and Android 17 (API 37) are supported
for the shell-based module functionality; this repository does not use Zygisk.
Device-specific modem, tethering, and SMS behavior still depends on the ROM and
vendor implementation and should be tested on the target device.

On Android 17/API 37, the optional auto-boot-on-charge feature does not patch
`boot` or `init_boot` during installation by default. To explicitly opt in after
backing up the original image, create
`/data/adb/modem-ui/enable_autoboot_patch` before reinstalling. The boot patch is
device-specific and is not claimed as validated on every Android 17 device.

## Key Highlights

- **100% Offline**: Zero external CDN dependencies, zero external fonts. Everything runs locally on device.
- **Ultra Lightweight**: Consumes < 5 MB RAM and 0% CPU idle. Powered by Magisk built-in BusyBox HTTP daemon.
- **Auto-Start Wi-Fi Hotspot on Boot**: Dedicated background worker (`modem-autohotspot`) automatically initializes and broadcasts the Wi-Fi hotspot upon boot completion without manual touch interaction.
- **Standalone Hotspot Gateway & DHCP Fallback**: Automatically configures static gateway `192.168.43.1/24`, iptables NAT masquerading, DNS forwarding (8.8.8.8 / 1.1.1.1), and BusyBox `udhcpd` DHCP lease allocation (`192.168.43.20` - `192.168.43.200`) for seamless client connectivity.
- **Airplane Mode Radio Isolation**: Restricts airplane mode triggers strictly to cellular radios (`cell,nfc,wimax`). Resetting cell connectivity does not disrupt the active Wi-Fi hotspot or drop web dashboard access.
- **Resilient Signal & Telephony Parsing**: Multi-layer parser supports both legacy Android 5.1/6.0/7.0 positional telephony dumpsys and modern Android 11/12/13/14 key-value outputs (LTE RSRP, RSRQ, RSSI, dBm, ASU, signal bars 0-4, and dual-SIM sanitization).
- **Optimistic UI with State Guarding**: Instant toggle response with pending visual state, debounced inputs to prevent rapid button thrashing, and automatic rollback on network failure.
- **Multi-Target Diagnostics Logging**: Mirrored service logging across `/data/adb/modem-ui/modem-web.log`, `/cache/modem-web.log`, and `/data/local/tmp/modem-web.log`.
- **Command Abstraction Layer (`modemctl`)**: Strict whitelist-only command execution preventing arbitrary shell injection.
- **Dynamic Interface Detection**: Automatically resolves USB RNDIS interfaces (`rndis0`, `usb0`) and wireless interfaces (`wlan0`, `wlan1`, `ap0`, `softap0`) dynamically.
- **Mobile & Desktop Optimized**: Responsive layout with desktop top navigation, mobile bottom navigation bar, live SVG speedometer, and real-time canvas traffic graph.

---

## Repository Structure

```text
AndroidModemUI/
├── module.prop                  # Magisk module definition (v2.5.1)
├── customize.sh                 # TWRP / Magisk app installer & standalone boot hook setup
├── service.sh                   # Late-start boot service & watchdog daemon
├── post-fs-data.sh              # Pre-boot initialization & tether provisioning setup
├── uninstall.sh                 # Clean uninstaller script & radio state restoration
│
├── system/
│   └── bin/
│       ├── modemctl             # Command abstraction layer (Telephony & Network controls)
│       ├── modem-web            # Web server daemon launcher (BusyBox httpd manager)
│       └── modem-autohotspot    # Dedicated boot worker for auto-starting Wi-Fi hotspot
│
├── config/
│   ├── modem.conf               # User configuration (Credentials, port, polling interval)
│   └── httpd.conf               # BusyBox HTTP server configuration
│
└── web/
    ├── index.html               # Main Web UI dashboard
    ├── style.css                # Dark mode styles & responsive layout
    ├── app.js                   # Reactive SPA logic & traffic monitor
    └── cgi-bin/
        └── api                  # Whitelisted REST API CGI gateway
```

---

## Quick Start / Installation

### 1. Build the Magisk Module ZIP

Run the build script on your computer:
```bash
./build.sh
```
This generates `UniversalAndroidModemUI.zip` along with verification checksums (`.sha256` and `.md5`).

### 2. Flash in Magisk / KernelSU / APatch

1. Transfer `UniversalAndroidModemUI.zip` to your Android device internal storage or SD card.
2. Open **Magisk App** (or KernelSU / APatch Manager) -> Go to **Modules** tab.
3. Tap **Install from storage** and select `UniversalAndroidModemUI.zip`.
4. Wait for installation to finish, then tap **Reboot**.

### 3. Connect & Access Dashboard

After device reboot, the module automatically starts the web daemon and broadcasts the Wi-Fi hotspot:

- **Default Wi-Fi SSID**: `AndroidModem`
- **Default Wi-Fi Password**: `12345678`
- **Default Wi-Fi Band**: `2.4 GHz` (WPA2-PSK)

Open your browser and navigate to:

- **Via Wi-Fi Hotspot**: [http://192.168.43.1:8080](http://192.168.43.1:8080)
- **Via USB Tethering**: [http://192.168.42.129:8080](http://192.168.42.129:8080) (or host assigned gateway IP)
- **Via Local Wi-Fi Network**: `http://<PHONE-LOCAL-IP>:8080`

---

## Local Preview & Development

To preview and test the Web UI interface on your development machine:
```bash
./run_local_test.sh
```
Then visit [http://localhost:8080](http://localhost:8080) in your web browser.

---

## REST API Reference

The backend exposes whitelisted JSON REST API endpoints handled by `modemctl`:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/cgi-bin/api/status` | Full device status, cellular metrics, traffic bytes, and capabilities |
| `GET` | `/cgi-bin/api/network` | Detailed SIM, operator, MCC/MNC, dBm, ASU, and mobile IP |
| `GET` | `/cgi-bin/api/interfaces` | List of all network interfaces (`wlan0`, `rmnet0`, `rndis0`) with RX/TX statistics |
| `GET` | `/cgi-bin/api/hotspot` | Current Wi-Fi hotspot status, SSID, frequency band, gateway, and security |
| `GET` | `/cgi-bin/api/usb-tether` | Current USB tethering status and detected interface |
| `GET` | `/cgi-bin/api/clients` | List of connected client devices (IP, MAC, Hostname, status) |
| `GET` | `/cgi-bin/api/system` | System hardware telemetry (CPU %, RAM, Storage, Battery, Temp) |
| `GET` | `/cgi-bin/api/logs` | Recent service logs from `/data/adb/modem-ui/modem-web.log` |
| `GET` / `POST` | `/cgi-bin/api/setup-gateway` | Force setup static gateway IP `192.168.43.1`, BusyBox `udhcpd`, and iptables NAT |
| `GET` / `POST` | `/cgi-bin/api/teardown-gateway` | Teardown static gateway, kill `udhcpd`, and flush forwarding rules |
| `POST` | `/cgi-bin/api/mobile-data` | Toggle mobile data (`{"state": "on"\|"off"\|true\|false\|1\|0}`) |
| `POST` | `/cgi-bin/api/hotspot` | Toggle Wi-Fi hotspot (`{"state": "on"\|"off"\|true\|false\|1\|0}`) |
| `POST` | `/cgi-bin/api/usb-tether` | Toggle USB tethering (`{"state": "on"\|"off"\|true\|false\|1\|0}`) |
| `POST` | `/cgi-bin/api/airplane` | Toggle Airplane mode (`{"state": "on"\|"off"\|true\|false\|1\|0}`) |
| `POST` | `/cgi-bin/api/reboot` | Safely reboot the device |

---

## Configuration (`/data/adb/modem-ui/modem.conf`)

Edit `/data/adb/modem-ui/modem.conf` on your phone to customize parameters:

```ini
# Web UI Port (Default: 8080)
PORT=8080

# Bind Address (0.0.0.0 listens on all interfaces)
BIND_ADDRESS=0.0.0.0

# Frontend Polling Interval (ms)
POLL_INTERVAL=2000

# Logging Level (INFO, WARN, ERROR, DEBUG)
LOG_LEVEL=INFO

# Wi-Fi Hotspot Configuration
HOTSPOT_SSID=AndroidModem
HOTSPOT_BAND=2.4GHz
HOTSPOT_KEY=12345678
HOTSPOT_SECURITY=wpa2

# Auto-start Wi-Fi Hotspot on boot (1 = enabled, 0 = disabled)
AUTO_START_HOTSPOT=1

# USB Tethering Auto-detection (1 = enabled, 0 = manual)
USB_TETHER_AUTODETECT=1
```

---

## Boot Lifecycle & Hotspot Gateway Architecture

The module employs a multi-tiered boot orchestration strategy designed for custom ROM stability:

1. **Pre-Boot (`post-fs-data.sh`)**: Sets file permissions, disables carrier tethering provisioning check (`net.tethering.noprovisioning=true`), and activates the standalone `/data/adb/service.d/00_modem_ui.sh` boot hook.
2. **Late-Start Boot (`service.sh`)**: Waits for `sys.boot_completed=1` (with a 30s timeout guard), restricts airplane mode radios to cellular, applies IPv4 forwarding kernel flags, starts the `modem-web` HTTP daemon, and initiates the watchdog process.
3. **Auto-Hotspot Daemon (`modem-autohotspot`)**: Spawns detached via `nohup`, verifies Wi-Fi system service availability in `servicemanager`, and triggers multi-stage SoftAP activation through Android Binder calls, `cmd wifi`, or legacy codes.
4. **Gateway & DHCP Daemon (`setup_hotspot_gateway`)**: Dynamically resolves the AP interface (`wlan0`, `ap0`, `softap0`), configures `192.168.43.1/24`, applies iptables NAT masquerading with DNS redirection, and launches BusyBox `udhcpd` to manage leases for client devices.

---

## Safety & Security Adherence

- No arbitrary command execution (`/api/exec` is strictly prohibited).
- Does NOT modify IMEI, baseband firmware, NVRAM calibrations, or modem partitions.
- Never logs passwords, Wi-Fi PSK keys, or sensitive credentials (sensitive data is masked as `[REDACTED SENSITIVE DATA]`).
- Clean uninstallation via `uninstall.sh`: wipes daemon processes, restores default Android `airplane_mode_radios`, and cleans module directories systemlessly.

---

## License

GPL v3 / MIT Open Source — Universal Android ModemUI, compatible with any Android device running Magisk / KernelSU / APatch.
