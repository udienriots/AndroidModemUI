# Product Requirements Document (PRD)

## Universal Android ModemUI — Magisk Module

**Version:** 1.0
**Target Device:** Any Android device (Magisk / KernelSU / APatch rooted)
**Android:** Android 13 Custom ROM
**Root:** Magisk
**Project Type:** Local Web UI + Magisk Module
**Primary Purpose:** Mengubah Android device menjadi modem/router yang dapat dikontrol dan dimonitor melalui Web UI lokal.

---

# 1. Ringkasan Produk

Proyek ini bertujuan mengubah perangkat Android apa pun yang memiliki akses root (Magisk / KernelSU / APatch) menjadi perangkat modem/router sederhana.

Pengguna dapat mengakses sebuah Web UI melalui browser dari perangkat lain yang berada pada jaringan yang sama dengan perangkat Android tersebut.

Web UI digunakan untuk:

* Melihat status jaringan seluler.
* Melihat informasi SIM dan operator.
* Melihat kekuatan sinyal.
* Melihat status koneksi internet.
* Mengontrol Mobile Data.
* Mengontrol Wi-Fi Hotspot.
* Mengontrol USB Tethering.
* Melihat perangkat yang terhubung.
* Melihat informasi jaringan.
* Melakukan restart/reboot perangkat.
* Melakukan monitoring sistem.

Aplikasi harus berjalan secara lokal dan tidak membutuhkan koneksi internet tambahan untuk Web UI.

---

# 2. Tujuan

## 2.1 Tujuan Utama

Menyediakan antarmuka sederhana untuk menjadikan perangkat Android sebagai modem/router yang dapat dikontrol tanpa harus membuka terminal atau menjalankan command secara manual.

## 2.2 Tujuan Sekunder

* Mengurangi kebutuhan menggunakan ADB.
* Menyediakan monitoring jaringan secara real-time.
* Menyediakan kontrol tethering dari browser.
* Membuat sistem mudah di-install melalui Magisk.
* Membuat sistem ringan sehingga cocok untuk perangkat lama.
* Meminimalkan penggunaan RAM dan CPU.

---

# 3. Target Pengguna

Target pengguna adalah pemilik perangkat Android yang:

* Memiliki perangkat yang sudah di-root menggunakan Magisk.
* Menggunakan Android 13 Custom ROM.
* Ingin menggunakan perangkat sebagai modem/router.
* Memerlukan kontrol modem melalui browser.
* Memiliki pengetahuan dasar mengenai Android, root, dan jaringan.

---

# 4. Batasan Platform

Target utama:

```text
Device:
Android Device

Android:
Android 13 Custom ROM

Architecture:
ARM64/ARM sesuai ROM/device

Root:
Magisk

Network:
4G LTE
Wi-Fi
USB Tethering
```

Implementasi harus mendeteksi architecture perangkat secara dinamis dan tidak mengasumsikan lokasi binary tertentu jika tidak diperlukan.

---

# 5. Arsitektur Sistem

```text
                     ┌─────────────────────┐
                     │      Browser        │
                     │ PC / Laptop / Phone │
                     └──────────┬──────────┘
                                │
                           HTTP :8080
                                │
                     ┌──────────▼──────────┐
                     │      Web UI         │
                     │ HTML / CSS / JS     │
                     └──────────┬──────────┘
                                │
                            REST API
                                │
                     ┌──────────▼──────────┐
                     │     Web Backend     │
                     │    modem-web        │
                     └──────────┬──────────┘
                                │
                       Privileged Commands
                                │
             ┌──────────────────┼──────────────────┐
             │                  │                  │
             ▼                  ▼                  ▼
        Telephony             Wi-Fi            Tethering
             │                  │                  │
          SIM/4G             Hotspot          USB/RNDIS
```

---

# 6. Komponen Sistem

## 6.1 Magisk Module

Module bertanggung jawab untuk:

* Instalasi backend.
* Instalasi Web UI.
* Menjalankan service secara otomatis.
* Menyediakan binary/script.
* Menyediakan konfigurasi.
* Menangani uninstall.
* Memastikan service berjalan setelah reboot.

Struktur yang diharapkan:

```text
AndroidModemUI/
├── module.prop
├── service.sh
├── post-fs-data.sh
├── uninstall.sh
│
├── system/
│   └── bin/
│       ├── modemctl
│       └── modem-web
│
├── config/
│   └── modem.conf
│
└── web/
    ├── index.html
    ├── style.css
    ├── app.js
    └── assets/
```

---

# 7. Web Server

Web server harus:

* Ringan.
* Berjalan di Android.
* Berjalan sebagai root atau menggunakan mekanisme privilege yang aman.
* Start otomatis ketika Android selesai boot.
* Listen pada port yang dapat dikonfigurasi.
* Default port: `8080`.

Default:

```text
http://DEVICE_IP:8080
```

Contoh:

```text
http://192.168.43.1:8080
```

Web server tidak boleh membuka akses shell arbitrary.

---

# 8. Security Requirement

Keamanan merupakan bagian penting.

Backend **DILARANG** menyediakan API seperti:

```text
/api/exec?cmd=<arbitrary command>
```

Frontend hanya boleh mengakses command yang telah di-whitelist.

Contoh:

```text
GET  /api/status
GET  /api/network
GET  /api/hotspot
GET  /api/clients

POST /api/mobile-data
POST /api/hotspot
POST /api/usb-tether
POST /api/reboot
```

Command harus divalidasi oleh backend.

---

# 9. Dashboard

Dashboard adalah halaman utama.

Informasi yang ditampilkan:

### Device

* Model perangkat.
* Android version.
* Kernel version.
* Magisk status.
* Uptime.
* CPU usage.
* RAM usage.
* Storage usage.
* Battery level.
* Charging status.
* Temperature.

### Cellular

* SIM status.
* Operator.
* MCC/MNC jika tersedia.
* Network type.
* Signal strength.
* Data connection status.
* Mobile IP jika tersedia.

### Network

* Wi-Fi status.
* Wi-Fi interface.
* Hotspot status.
* USB tether status.
* IP address.
* Gateway.
* DNS.
* Default route.

---

# 10. Signal Monitoring

Web UI harus menampilkan:

```text
Signal:
- dBm
- ASU jika tersedia
- Level
- Network type
```

Contoh:

```text
Signal

-87 dBm

████████░░

4G LTE
```

Jika data tidak tersedia:

```text
Signal
N/A
```

Jangan menampilkan nilai palsu.

---

# 11. Network Type

Web UI harus mendukung deteksi:

```text
2G
3G
4G
5G
Unknown
```

Kemampuan aktual bergantung pada modem dan ROM perangkat yang digunakan.

Backend harus mendeteksi kemampuan perangkat daripada mengasumsikan perangkat mendukung 5G.

---

# 12. Mobile Data Control

Web UI harus menyediakan:

```text
Mobile Data

[ ON ]
[ OFF ]
```

Ketika tombol ditekan:

1. Frontend mengirim request.
2. Backend memvalidasi request.
3. Backend menjalankan command Android yang sesuai.
4. Backend mengembalikan status.
5. Frontend melakukan refresh status.

Jika operasi gagal:

```text
Failed to change mobile data state.
```

Jangan menganggap command berhasil hanya karena proses command selesai.

---

# 13. Wi-Fi Hotspot

Fitur:

* Enable hotspot.
* Disable hotspot.
* Menampilkan SSID.
* Menampilkan status hotspot.
* Menampilkan jumlah client.
* Menampilkan client yang terhubung jika API Android memungkinkan.

Contoh:

```text
Wi-Fi Hotspot

Status: ON

SSID:
AndroidModem

Connected:
3 devices
```

---

# 14. Hotspot Configuration

Jika memungkinkan pada ROM:

* SSID.
* Password.
* Security type.
* Band.
* Hidden SSID.

Perubahan konfigurasi harus memperhatikan batasan Android 13.

Jika konfigurasi tidak dapat diubah secara aman melalui API yang tersedia, UI harus menampilkan:

```text
Not supported by this ROM
```

Jangan menggunakan command yang berpotensi merusak konfigurasi Wi-Fi.

---

# 15. USB Tethering

Web UI harus menyediakan:

```text
USB Tethering

Status: OFF

[ Enable ]
[ Disable ]
```

Backend harus mendeteksi interface USB tethering.

Contoh interface:

```text
rndis0
usb0
```

Nama interface tidak boleh di-hardcode.

Backend harus mendeteksi interface yang tersedia.

---

# 16. Network Interface

Web UI harus menyediakan halaman:

```text
Network Interfaces
```

Contoh:

```text
wlan0
Status: UP
IP: 192.168.43.1

rmnet0
Status: UP

rndis0
Status: DOWN
```

Informasi:

* Interface.
* State.
* IPv4.
* IPv6 jika tersedia.
* RX bytes.
* TX bytes.

---

# 17. Connected Clients

Jika hotspot aktif dan informasi tersedia, tampilkan:

```text
Connected Devices

Device 1
IP: 192.168.43.2
MAC: XX:XX:XX:XX:XX:XX

Device 2
IP: 192.168.43.3
MAC: XX:XX:XX:XX:XX:XX
```

MAC address harus ditampilkan dengan memperhatikan keterbatasan Android modern.

Jika informasi tidak tersedia:

```text
Client information unavailable
```

---

# 18. Network Statistics

Dashboard menampilkan:

```text
Download
12.4 Mbps

Upload
3.8 Mbps
```

Perhitungan dapat menggunakan counter:

```text
RX bytes
TX bytes
```

dari network interface.

Frontend melakukan polling misalnya setiap:

```text
1–3 seconds
```

Interval harus dapat dikonfigurasi.

---

# 19. System Information

Halaman System menampilkan:

```text
Device
Android Device

Android
13

Kernel
...

Architecture
...

RAM
...

Storage
...

Battery
...

Temperature
...
```

---

# 20. Reboot

Web UI menyediakan:

```text
System

[ Reboot Device ]
```

Harus menggunakan confirmation dialog:

```text
Are you sure you want to reboot?

[ Cancel ] [ Reboot ]
```

Backend hanya menjalankan reboot setelah request valid.

---

# 21. Service Management

Magisk service harus:

1. Menunggu Android selesai boot.
2. Memastikan network subsystem tersedia.
3. Menjalankan Web Server.
4. Menyimpan PID.
5. Menangani service restart jika diperlukan.

Contoh:

```text
Android Boot
     ↓
Magisk service.sh
     ↓
Wait for boot completion
     ↓
Check modem-web
     ↓
Start modem-web
     ↓
Listen :8080
```

---

# 22. Logging

Backend harus menyediakan log lokal.

Contoh:

```text
/data/adb/modem-ui/modem-web.log
```

Log harus mencatat:

* Service start.
* Service stop.
* API request penting.
* Command failure.
* Network state change.
* Error.

Jangan mencatat password hotspot atau data sensitif.

---

# 23. Configuration

Konfigurasi dapat disimpan di:

```text
/data/adb/modem-ui/
```

Contoh:

```text
modem.conf
```

Konfigurasi:

```text
PORT=8080
BIND_ADDRESS=0.0.0.0
POLL_INTERVAL=2000
LOG_LEVEL=INFO
```

---

# 24. Web UI Design

UI harus:

* Responsive.
* Bisa digunakan dari smartphone.
* Bisa digunakan dari desktop.
* Tidak membutuhkan framework besar jika tidak diperlukan.
* Tidak membutuhkan internet.
* Tidak menggunakan CDN eksternal.

Prioritas:

```text
Simple
Fast
Lightweight
Readable
Mobile-friendly
```

---

# 25. Halaman Web

Minimal terdapat:

```text
/
Dashboard

/network
Network

/hotspot
Hotspot

/devices
Connected Devices

/system
System

/logs
Logs
```

Navigasi mobile menggunakan bottom navigation atau sidebar sederhana.

---

# 26. REST API

Minimal API:

```text
GET /api/status
GET /api/network
GET /api/interfaces
GET /api/hotspot
GET /api/clients
GET /api/system
GET /api/logs
```

Control:

```text
POST /api/mobile-data
POST /api/hotspot
POST /api/usb-tether
POST /api/airplane
POST /api/reboot
```

Response menggunakan JSON.

Contoh:

```json
{
  "success": true,
  "status": "enabled"
}
```

Error:

```json
{
  "success": false,
  "error": "Operation not supported"
}
```

---

# 27. Command Abstraction

Semua command Android/Linux harus melalui satu abstraction layer.

Contoh:

```text
modemctl status
modemctl mobile-data on
modemctl mobile-data off
modemctl hotspot on
modemctl hotspot off
modemctl usb-tether on
modemctl usb-tether off
modemctl reboot
```

Web backend tidak boleh langsung menyebarkan command shell di banyak tempat.

Dengan demikian apabila command Android 13 Custom ROM berbeda, cukup memperbaiki `modemctl`.

---

# 28. Compatibility Layer

Command dapat berbeda antar ROM dan perangkat Android.

Sistem harus menyediakan capability detection.

Contoh:

```json
{
  "mobile_data": true,
  "wifi_hotspot": true,
  "usb_tether": true,
  "airplane_mode": true,
  "network_type_control": false
}
```

Frontend hanya menampilkan kontrol yang tersedia.

Contoh:

```text
Network Mode

Not supported by this ROM
```

---

# 29. Root Detection

Pada startup:

```text
Check Magisk/root
```

Jika root tidak tersedia:

```text
ERROR

Root access is required.
Please install Magisk and grant root access.
```

Web server tetap boleh berjalan dalam mode read-only apabila memungkinkan.

---

# 30. Error Handling

Semua command harus memiliki:

* Exit code validation.
* Timeout.
* Error message.
* Logging.
* Fallback jika tersedia.

Jangan membuat UI mengatakan:

```text
Success
```

jika command sebenarnya gagal.

---

# 31. Performance Requirement

Target penggunaan resource:

```text
RAM:
< 50 MB ideal

CPU:
< 5% idle

Web UI:
Tidak lebih dari beberapa MB
```

Polling harus dihentikan ketika halaman tidak aktif jika memungkinkan.

---

# 32. Offline Requirement

Web UI harus berfungsi sepenuhnya tanpa internet.

Dilarang bergantung pada:

* CDN.
* Google Fonts.
* External API.
* External JavaScript.
* External CSS.

Semua asset harus berada di dalam Magisk module.

---

# 33. Installation

Pengguna meng-install:

```text
Magisk
→ Modules
→ Install from storage
→ UniversalAndroidModemUI.zip
→ Reboot
```

Setelah reboot:

```text
Web UI:
http://DEVICE_IP:8080
```

Module harus membuat konfigurasi default secara otomatis.

---

# 34. Uninstallation

Ketika module dihapus:

* Stop Web Server.
* Hapus service.
* Hapus binary module.
* Hapus konfigurasi yang dibuat module.
* Jangan menghapus konfigurasi Android.
* Jangan mengubah partition sistem secara permanen.

---

# 35. Safety Requirement

Module tidak boleh:

* Mengubah IMEI.
* Mengubah modem firmware.
* Mengubah radio calibration.
* Mengubah partition modem.
* Mengubah bootloader.
* Menghapus data pengguna.
* Mengubah SELinux secara permanen tanpa alasan.
* Menonaktifkan security Android secara global.
* Menjalankan arbitrary command melalui Web UI.

Fokus module hanya pada:

```text
Network
Tethering
Monitoring
Device Control
```

---

# 36. Future Features

Fitur berikut tidak wajib pada versi 1.0 tetapi harus memungkinkan untuk dikembangkan:

### Traffic Monitor

```text
Daily
Weekly
Monthly
```

### Data Usage

```text
Today:
1.2 GB

This Month:
42.8 GB
```

### Connection History

Mencatat:

```text
Time
Network
Signal
IP
```

### Automatic Reconnect

Jika koneksi internet mati:

```text
Detect connection
      ↓
Retry
      ↓
Reconnect mobile data
```

### Scheduled Reboot

Contoh:

```text
Reboot every day at 04:00
```

### Signal Graph

```text
dBm
 │
-70 ┤      ╭──╮
-80 ┤ ─────╯  ╰───
-90 ┤
    └────────────── time
```

### APN Manager

Menampilkan dan mengelola konfigurasi APN jika didukung ROM.

---

# 37. Acceptance Criteria

Project dianggap berhasil apabila:

### Installation

* [ ] ZIP dapat di-install melalui Magisk.
* [ ] Module aktif setelah reboot.
* [ ] Service otomatis berjalan.

### Web UI

* [ ] Web UI dapat dibuka melalui browser.
* [ ] UI responsive pada smartphone.
* [ ] Tidak membutuhkan internet.
* [ ] Dashboard menampilkan status perangkat.

### Network

* [ ] Operator dapat ditampilkan jika tersedia.
* [ ] Signal dapat ditampilkan jika tersedia.
* [ ] Network type dapat ditampilkan.
* [ ] IP address dapat ditampilkan.
* [ ] Network interface dapat ditampilkan.

### Tethering

* [ ] Wi-Fi Hotspot dapat dikontrol.
* [ ] USB Tethering dapat dikontrol.
* [ ] Status tethering dapat ditampilkan.
* [ ] Connected clients dapat ditampilkan jika tersedia.

### Security

* [ ] Tidak ada arbitrary shell execution.
* [ ] API menggunakan whitelist.
* [ ] Password hotspot tidak dicatat ke log.
* [ ] API control hanya dapat menjalankan operasi yang telah ditentukan.

### Reliability

* [ ] Service tetap berjalan setelah reboot.
* [ ] Web server tidak crash ketika command gagal.
* [ ] UI menampilkan error dengan benar.
* [ ] Module dapat di-uninstall tanpa merusak Android.

---

# 38. Prioritas Pengembangan

## Phase 1 — Core

```text
Magisk Module
       ↓
Service
       ↓
Web Server
       ↓
Dashboard
```

## Phase 2 — Network

```text
Signal
Operator
Network Type
IP
Interface
Traffic
```

## Phase 3 — Tethering

```text
Wi-Fi Hotspot
USB Tethering
Connected Clients
```

## Phase 4 — System

```text
Battery
Temperature
RAM
Storage
Uptime
Reboot
```

## Phase 5 — Advanced

```text
Data Usage
Signal Graph
APN
Auto Reconnect
Scheduling
```

---

# 39. Definition of Done

Versi 1.0 dinyatakan selesai apabila perangkat Android:

```text
Boot
  ↓
Magisk
  ↓
Modem Web Service
  ↓
Web UI
  ↓
Dashboard
  ↓
Network Monitoring
  ↓
Hotspot / USB Tethering Control
```

dapat berjalan secara otomatis dan stabil tanpa membutuhkan PC atau ADB untuk penggunaan sehari-hari.

Pengguna cukup membuka:

```text
http://PHONE-LOCAL-IP:8080
```

untuk mengoperasikan perangkat sebagai modem/router.

---

# 40. Prinsip Implementasi

Prioritas teknis proyek:

1. **Compatibility**
2. **Stability**
3. **Security**
4. **Low resource usage**
5. **Simple UI**
6. **Easy installation**
7. **Easy maintenance**

Implementasi harus mengutamakan kompatibilitas dengan berbagai ROM Android dan perangkat dan menggunakan capability detection daripada mengasumsikan command atau interface tertentu.
