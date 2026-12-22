/**
 * Universal Android Modem UI - Frontend Application Logic
 * Pure Vanilla JavaScript - 100% Offline, Zero Dependencies
 */

(function () {
  'use strict';

  // API Gateway URL detection (Supports both direct /api and CGI /cgi-bin/api)
  let API_BASE = '/cgi-bin/api';
  let csrfToken = '';
  let sessionReady = false;
  let sessionPromise = null;
  let pollIntervalMs = 2000;
  let pollTimer = null;
  let isRequestPending = false;
  let usagePeriod = 'daily';
  const USAGE_STORAGE_KEY = 'modem_ui_daily_usage_v1';

  // Previous metrics for traffic calculation
  let prevRxBytes = 0;
  let prevTxBytes = 0;
  let prevTimestamp = 0;
  let sessionStartRx = 0;
  let sessionStartTx = 0;
  let sessionInitialized = false;

  // Traffic history array for canvas chart (last 30 samples)
  const MAX_HISTORY = 30;
  const historyDl = new Array(MAX_HISTORY).fill(0);
  const historyUl = new Array(MAX_HISTORY).fill(0);

  // DOM Elements Cache
  const elements = {
    // Header
    headerOperator: document.getElementById('header-operator'),
    headerSignalVal: document.getElementById('header-signal-val'),
    headerSignalBars: document.getElementById('header-signal-bars'),
    headerBattery: document.getElementById('header-battery'),
    badgeClientsCount: document.getElementById('badge-clients-count'),

    // Dashboard - Traffic
    speedDlVal: document.getElementById('speed-dl-val'),
    speedDlUnit: document.getElementById('speed-dl-unit'),
    speedUlVal: document.getElementById('speed-ul-val'),
    speedUlUnit: document.getElementById('speed-ul-unit'),
    trafficTotalVal: document.getElementById('traffic-total-val'),
    trafficTotalUnit: document.getElementById('traffic-total-unit'),
    trafficSessionBreakdown: document.getElementById('traffic-session-breakdown'),
    trafficChart: document.getElementById('traffic-chart'),

    // Dashboard - Switches
    toggleMobileData: document.getElementById('toggle-mobile-data'),
    mobileDataStateText: document.getElementById('mobile-data-state-text'),
    toggleHotspot: document.getElementById('toggle-hotspot'),
    hotspotStateText: document.getElementById('hotspot-state-text'),
    toggleUsbTether: document.getElementById('toggle-usb-tether'),
    usbStateText: document.getElementById('usb-state-text'),
    toggleAirplane: document.getElementById('toggle-airplane'),
    airplaneStateText: document.getElementById('airplane-state-text'),

    // Dashboard - Cellular Card
    dashNetworkType: document.getElementById('dash-network-type'),
    dashSignalDbm: document.getElementById('dash-signal-dbm'),
    dashSignalBars: document.getElementById('dash-signal-bars'),
    dashSignalQuality: document.getElementById('dash-signal-quality'),
    dashOperator: document.getElementById('dash-operator'),
    dashMccMnc: document.getElementById('dash-mcc-mnc'),
    dashSimState: document.getElementById('dash-sim-state'),
    dashMobileIp: document.getElementById('dash-mobile-ip'),

    // Dashboard - Hardware Meters
    dashCpuPct: document.getElementById('dash-cpu-pct'),
    dashCpuBar: document.getElementById('dash-cpu-bar'),
    dashRamDesc: document.getElementById('dash-ram-desc'),
    dashRamBar: document.getElementById('dash-ram-bar'),
    dashStorageDesc: document.getElementById('dash-storage-desc'),
    dashStorageBar: document.getElementById('dash-storage-bar'),
    dashBatteryDesc: document.getElementById('dash-battery-desc'),
    dashBatteryBar: document.getElementById('dash-battery-bar'),
    dashUptime: document.getElementById('dash-uptime'),
    dashOsVersion: document.getElementById('dash-os-version'),
    dashDeviceModel: document.getElementById('dash-device-model'),

    // Usage Summary Card
    usageToggleDaily: document.getElementById('usage-toggle-daily'),
    usageToggleWeekly: document.getElementById('usage-toggle-weekly'),
    usageThisPeriod: document.getElementById('usage-this-period'),
    usageAverageDay: document.getElementById('usage-average-day'),
    usageSummaryChart: document.getElementById('usage-summary-chart'),

    // Cellular Tab
    netOperator: document.getElementById('net-operator'),
    netSimState: document.getElementById('net-sim-state'),
    netMccMnc: document.getElementById('net-mcc-mnc'),
    netTypePill: document.getElementById('net-type-pill'),
    netDataState: document.getElementById('net-data-state'),
    netMobileIp: document.getElementById('net-mobile-ip'),
    netDbmVal: document.getElementById('net-dbm-val'),
    netLevelVal: document.getElementById('net-level-val'),
    netAsuVal: document.getElementById('net-asu-val'),

    // Tethering Tab
    hotspotStatusBadge: document.getElementById('hotspot-status-badge'),
    btnToggleHotspot: document.getElementById('btn-toggle-hotspot'),
    hotspotSsid: document.getElementById('hotspot-ssid'),
    hotspotBand: document.getElementById('hotspot-band'),
    hotspotClientCount: document.getElementById('hotspot-client-count'),
    usbStatusBadge: document.getElementById('usb-status-badge'),
    btnToggleUsb: document.getElementById('btn-toggle-usb'),
    usbIfaceName: document.getElementById('usb-iface-name'),
    usbCableState: document.getElementById('usb-cable-state'),

    // Clients Tab
    clientsTableBody: document.getElementById('clients-table-body'),
    btnRefreshClients: document.getElementById('btn-refresh-clients'),

    // Interfaces Tab
    interfacesTableBody: document.getElementById('interfaces-table-body'),

    // System Tab
    sysModel: document.getElementById('sys-model'),
    sysSoc: document.getElementById('sys-soc'),
    sysArch: document.getElementById('sys-arch'),
    sysAndroid: document.getElementById('sys-android'),
    sysMagisk: document.getElementById('sys-magisk'),
    sysKernel: document.getElementById('sys-kernel'),
    sysUptime: document.getElementById('sys-uptime'),
    sysWebPort: document.getElementById('sys-web-port'),
    sysPollInterval: document.getElementById('sys-poll-interval'),
    btnOpenRebootModal: document.getElementById('btn-open-reboot-modal'),

    // Logs Tab
    logContent: document.getElementById('log-content'),
    logAutoscroll: document.getElementById('log-autoscroll'),
    btnRefreshLogs: document.getElementById('btn-refresh-logs'),

    // Modals & Toasts
    modalReboot: document.getElementById('modal-reboot'),
    btnCancelReboot: document.getElementById('btn-cancel-reboot'),
    btnConfirmReboot: document.getElementById('btn-confirm-reboot'),
    toastContainer: document.getElementById('toast-container')
  };

  /* ==========================================================================
     API Gateway Layer
     ========================================================================== */

  async function ensureSession(force = false) {
    if (sessionReady && !force) return;
    if (sessionPromise && !force) return sessionPromise;

    sessionPromise = (async () => {
      const response = await fetch(`${API_BASE}/session`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) throw new Error(`Session setup failed (${response.status})`);
      const data = await response.json();
      if (!data.success || !data.csrfToken) throw new Error('Session setup returned no token');
      csrfToken = data.csrfToken;
      sessionReady = true;
    })();

    try {
      await sessionPromise;
    } finally {
      sessionPromise = null;
    }
  }

  async function apiRequest(endpoint, method = 'GET', body = null, _retried = false) {
    await ensureSession();
    const url = `${API_BASE}/${endpoint}`;
    const options = {
      method: method,
      credentials: 'same-origin',
      headers: {
        'Accept': 'application/json',
        'X-Modem-CSRF': csrfToken
      }
    };

    if (body !== null && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, options);
      if (response.status === 401 && !_retried) {
        sessionReady = false;
        await ensureSession(true);
        return await apiRequest(endpoint, method, body, true);
      }
      if (!response.ok) {
        throw new Error(`HTTP Error ${response.status}`);
      }
      return await response.json();
    } catch (err) {
      console.warn(`API Request to ${url} failed:`, err);
      // Fallback check: if /cgi-bin/api failed, try /api/
      if (API_BASE.includes('cgi-bin') && !_retried) {
        try {
          const fallbackUrl = `/api/${endpoint}`;
          const res = await fetch(fallbackUrl, options);
          if (res.ok) {
            API_BASE = '/api';
            return await res.json();
          }
        } catch (_) {}
      }
      throw err;
    }
  }

  /* ==========================================================================
     Toast Notifications
     ========================================================================== */

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;

    elements.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  /* ==========================================================================
     Formatting Utilities
     ========================================================================== */

  function formatBytes(bytes, decimals = 1) {
    if (!bytes || bytes <= 0) return { val: '0.0', unit: 'B' };
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const val = parseFloat((bytes / Math.pow(k, i)).toFixed(dm));
    return { val: val.toString(), unit: sizes[i] };
  }

  function formatSpeed(bytesPerSec) {
    const bitsPerSec = bytesPerSec * 8;
    if (bitsPerSec >= 1000000) {
      return { val: (bitsPerSec / 1000000).toFixed(1), unit: 'Mbps' };
    } else if (bitsPerSec >= 1000) {
      return { val: (bitsPerSec / 1000).toFixed(1), unit: 'Kbps' };
    } else {
      return { val: (bitsPerSec).toFixed(0), unit: 'bps' };
    }
  }

  /* ==========================================================================
     Telemetry & State Updates
     ========================================================================== */

  async function fetchOverallStatus() {
    if (isRequestPending) return;
    isRequestPending = true;

    try {
      const data = await apiRequest('status');
      renderDashboard(data);
    } catch (e) {
      console.error('Failed to fetch status:', e);
      document.getElementById('header-online-text').textContent = 'Connecting...';
      document.getElementById('chip-online').classList.remove('pulse-badge');
    } finally {
      isRequestPending = false;
    }
  }

  function renderDashboard(data) {
    const now = Date.now();
    const cell = data.cellular || {};
    const sys = data.system || {};

    // 1. Header Updates
    const hasBatt = sys.battery_level !== undefined && sys.battery_level !== null && sys.battery_level !== '';
    const battText = hasBatt ? `${sys.battery_level}%` : '--%';
    elements.headerOperator.textContent = cell.operator || 'No SIM';
    elements.headerBattery.textContent = battText;
    elements.dashUptime.textContent = sys.uptime_formatted || '--';
    elements.sysUptime.textContent = sys.uptime_formatted || '--';
    if (elements.dashOsVersion) elements.dashOsVersion.textContent = `Android ${sys.android_version || '--'}`;
    if (elements.dashDeviceModel) elements.dashDeviceModel.textContent = sys.model || 'Android';

    // Signal level & bars in header
    const sigLvl = cell.signal_level || 0;
    elements.headerSignalBars.className = `mini-signal-bars lvl-${sigLvl}`;
    elements.headerSignalVal.textContent = cell.signal_dbm || '-- dBm';

    // Mobile Drawer Status Banner
    const drawerOp = document.getElementById('drawer-operator');
    if (drawerOp) drawerOp.textContent = cell.operator || 'No SIM';
    const drawerSig = document.getElementById('drawer-signal');
    if (drawerSig) drawerSig.textContent = cell.signal_dbm || '-- dBm';
    const drawerBat = document.getElementById('drawer-battery');
    if (drawerBat) drawerBat.textContent = battText;

    document.getElementById('header-online-text').textContent = 'Online';
    document.getElementById('chip-online').classList.add('pulse-badge');

    // 2. Real-Time Traffic Calculation
    const totalRx = data.total_rx_bytes || 0;
    const totalTx = data.total_tx_bytes || 0;

    if (!sessionInitialized) {
      sessionStartRx = totalRx;
      sessionStartTx = totalTx;
      prevRxBytes = totalRx;
      prevTxBytes = totalTx;
      prevTimestamp = now;
      sessionInitialized = true;
    } else {
      const timeDiffSec = (now - prevTimestamp) / 1000;
      if (timeDiffSec > 0.5) {
        const deltaRx = Math.max(0, totalRx - prevRxBytes);
        const deltaTx = Math.max(0, totalTx - prevTxBytes);

        const rxSpeed = deltaRx / timeDiffSec;
        const txSpeed = deltaTx / timeDiffSec;

        const dlFormatted = formatSpeed(rxSpeed);
        const ulFormatted = formatSpeed(txSpeed);

        elements.speedDlVal.textContent = dlFormatted.val;
        elements.speedDlUnit.textContent = dlFormatted.unit;
        elements.speedUlVal.textContent = ulFormatted.val;
        elements.speedUlUnit.textContent = ulFormatted.unit;

        // Push to chart history (in Mbps for consistent charting)
        const rxMbps = (rxSpeed * 8) / 1000000;
        const txMbps = (txSpeed * 8) / 1000000;
        historyDl.shift();
        historyDl.push(rxMbps);
        historyUl.shift();
        historyUl.push(txMbps);
        drawTrafficChart();

        prevRxBytes = totalRx;
        prevTxBytes = totalTx;
        prevTimestamp = now;

        recordUsageDelta(deltaRx + deltaTx);
        renderUsageSummary();
      }
    }

    // Cumulative Data
    const sessionRx = Math.max(0, totalRx - sessionStartRx);
    const sessionTx = Math.max(0, totalTx - sessionStartTx);
    const sessionTotal = sessionRx + sessionTx;
    const totalFormatted = formatBytes(sessionTotal);
    elements.trafficTotalVal.textContent = totalFormatted.val;
    elements.trafficTotalUnit.textContent = totalFormatted.unit;

    const rxF = formatBytes(sessionRx);
    const txF = formatBytes(sessionTx);
    elements.trafficSessionBreakdown.textContent = `RX: ${rxF.val} ${rxF.unit} · TX: ${txF.val} ${txF.unit}`;

    // 3. Quick Controls Switches State Sync
    const isMobileDataOn = data.mobile_data_status === 'enabled';
    if (!pendingToggles['mobile-data']) {
      elements.toggleMobileData.checked = isMobileDataOn;
      elements.mobileDataStateText.textContent = isMobileDataOn ? 'Connected' : 'Disconnected';
    }

    if (!pendingToggles['hotspot']) {
      const isHotspotOn = data.hotspot_status === 'enabled';
      elements.toggleHotspot.checked = isHotspotOn;
      elements.hotspotStateText.textContent = isHotspotOn ? 'Broadcasting (ON)' : 'Disabled (OFF)';
      elements.hotspotStatusBadge.textContent = isHotspotOn ? 'Active' : 'Disabled';
      elements.hotspotStatusBadge.className = `status-indicator-pill ${isHotspotOn ? 'active' : ''}`;
      elements.btnToggleHotspot.textContent = isHotspotOn ? 'Disable Hotspot' : 'Enable Hotspot';
      elements.btnToggleHotspot.className = `btn ${isHotspotOn ? 'btn-danger' : 'btn-primary'}`;
    }

    if (!pendingToggles['usb-tether']) {
      const isUsbOn = data.usb_tether_status === 'enabled';
      elements.toggleUsbTether.checked = isUsbOn;
      elements.usbStateText.textContent = isUsbOn ? 'Connected (ON)' : 'Disconnected (OFF)';
      elements.usbStatusBadge.textContent = isUsbOn ? 'Active' : 'Disabled';
      elements.usbStatusBadge.className = `status-indicator-pill ${isUsbOn ? 'active' : ''}`;
      elements.btnToggleUsb.textContent = isUsbOn ? 'Disable USB Tether' : 'Enable USB Tether';
      elements.btnToggleUsb.className = `btn ${isUsbOn ? 'btn-danger' : 'btn-secondary'}`;
      elements.usbCableState.textContent = isUsbOn ? 'Connected & Tethered' : 'Cable plugged or ready';
    }

    if (!pendingToggles['airplane']) {
      const isAirplaneOn = data.airplane_status === 'enabled';
      elements.toggleAirplane.checked = isAirplaneOn;
      elements.airplaneStateText.textContent = isAirplaneOn ? 'Active (ON)' : 'OFF';
    }

    // 4. Cellular Status Card & Details
    const rawDbm = parseInt(cell.signal_dbm) || 0;
    elements.dashSignalDbm.textContent = rawDbm !== 0 ? rawDbm : '--';
    elements.dashSignalBars.className = `signal-strength-bars-large lvl-${sigLvl}`;

    let qualityText = 'No Signal';
    if (sigLvl === 4) qualityText = 'Excellent (4G LTE)';
    else if (sigLvl === 3) qualityText = 'Good Signal';
    else if (sigLvl === 2) qualityText = 'Fair / Moderate';
    else if (sigLvl === 1) qualityText = 'Weak / Poor';
    elements.dashSignalQuality.textContent = qualityText;

    elements.dashNetworkType.textContent = cell.network_type || '4G LTE';
    elements.dashOperator.textContent = cell.operator || 'Unknown';
    elements.dashMccMnc.textContent = cell.mcc_mnc || 'N/A';
    elements.dashSimState.textContent = cell.sim_state || 'UNKNOWN';
    elements.dashMobileIp.textContent = cell.mobile_ip || 'N/A';

    // Network Tab
    elements.netOperator.textContent = cell.operator || 'Unknown';
    elements.netSimState.textContent = cell.sim_state || 'UNKNOWN';
    elements.netMccMnc.textContent = cell.mcc_mnc || 'N/A';
    elements.netTypePill.textContent = cell.network_type || '4G LTE';
    elements.netDataState.textContent = isMobileDataOn ? 'Active (Connected)' : 'Disconnected';
    elements.netMobileIp.textContent = cell.mobile_ip || 'N/A';
    elements.netDbmVal.textContent = cell.signal_dbm || 'N/A';
    elements.netLevelVal.textContent = `${sigLvl} / 4`;
    elements.netAsuVal.textContent = cell.signal_asu || 'N/A';

    // 5. Hardware Meters
    const cpuPct = sys.cpu_usage_percent || 0;
    elements.dashCpuPct.textContent = `${cpuPct}%`;
    elements.dashCpuBar.style.width = `${Math.min(100, Math.max(5, cpuPct))}%`;

    const ramUsed = sys.ram_used_mb || 0;
    const ramTotal = sys.ram_total_mb || 0;
    const ramPct = sys.ram_percent || 0;
    elements.dashRamDesc.textContent = `${ramUsed} / ${ramTotal} MB (${ramPct}%)`;
    elements.dashRamBar.style.width = `${Math.min(100, Math.max(5, ramPct))}%`;

    const storageUsed = sys.storage_used || '0G';
    const storageTotal = sys.storage_total || '0G';
    const storagePct = sys.storage_percent || 50;
    elements.dashStorageDesc.textContent = `${storageUsed} / ${storageTotal}`;
    elements.dashStorageBar.style.width = `${Math.min(100, Math.max(5, storagePct))}%`;

    const battLvl = hasBatt ? Number(sys.battery_level) : 0;
    const battTemp = sys.battery_temp_c || '--';
    elements.dashBatteryDesc.textContent = `${hasBatt ? battLvl : '--'}% · ${battTemp}°C (${sys.battery_status || 'Discharging'})`;
    elements.dashBatteryBar.style.width = `${Math.min(100, Math.max(hasBatt ? 5 : 0, battLvl))}%`;

    // 6. System Tab Specs
    elements.sysModel.textContent = sys.model || 'Android';
    if (elements.sysSoc) {
      elements.sysSoc.textContent = sys.soc || sys.processor || '--';
    }
    elements.sysArch.textContent = sys.architecture || 'ARM64 / ARM';
    elements.sysAndroid.textContent = `Android ${sys.android_version || '13'}`;
    elements.sysMagisk.textContent = sys.magisk_version || 'Magisk Active';
    elements.sysKernel.textContent = sys.kernel_version || '--';
  }

  /* ==========================================================================
     Real-Time Canvas Chart
     ========================================================================== */

  function drawTrafficChart() {
    const canvas = elements.trafficChart;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    // Find max value in history to auto-scale (minimum 2.0 Mbps)
    const maxVal = Math.max(2.0, ...historyDl, ...historyUl);

    // Draw horizontal grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (height / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Helper to plot line
    function plotLine(data, strokeColor, fillColor) {
      ctx.beginPath();
      const step = width / (MAX_HISTORY - 1);

      ctx.moveTo(0, height - (data[0] / maxVal) * (height - 10));

      for (let i = 1; i < data.length; i++) {
        const x = i * step;
        const y = height - (data[i] / maxVal) * (height - 10);
        ctx.lineTo(x, y);
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Fill area under curve
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();
    }

    // Upload line (Purple)
    plotLine(historyUl, '#a855f7', 'rgba(168, 85, 247, 0.08)');

    // Download line (Cyan)
    plotLine(historyDl, '#0ea5e9', 'rgba(14, 165, 233, 0.15)');
  }

  /* ==========================================================================
     Usage Summary (Daily / Weekly persisted in localStorage)
     ========================================================================== */

  function getUsageBuckets() {
    try {
      const raw = localStorage.getItem(USAGE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function recordUsageDelta(bytes) {
    if (!bytes || bytes <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const buckets = getUsageBuckets();
    buckets[today] = (buckets[today] || 0) + bytes;
    // Keep last 30 days
    const keys = Object.keys(buckets).sort();
    while (keys.length > 30) {
      delete buckets[keys.shift()];
    }
    try {
      localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(buckets));
    } catch (_) {}
  }

  function renderUsageSummary() {
    if (!elements.usageThisPeriod || !elements.usageAverageDay || !elements.usageSummaryChart) return;
    const buckets = getUsageBuckets();
    const daysCount = usagePeriod === 'weekly' ? 7 : 1;
    const labels = [];
    const values = [];
    const now = new Date();
    let total = 0;

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const v = buckets[key] || 0;
      labels.push(key.slice(5));
      values.push(v);
      total += v;
    }

    const totalF = formatBytes(total);
    const avgF = formatBytes(total / daysCount);
    elements.usageThisPeriod.textContent = `${totalF.val} ${totalF.unit}`;
    elements.usageAverageDay.textContent = `${avgF.val} ${avgF.unit}`;

    const canvas = elements.usageSummaryChart;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const maxVal = Math.max(1024, ...values);
    const barGap = 12;
    const barWidth = Math.max(16, (w - barGap * (values.length + 1)) / values.length);
    values.forEach((v, idx) => {
      const bh = Math.max(4, (v / maxVal) * (h - 28));
      const x = barGap + idx * (barWidth + barGap);
      const y = h - 18 - bh;
      ctx.fillStyle = 'rgba(14, 165, 233, 0.75)';
      ctx.fillRect(x, y, barWidth, bh);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[idx], x + barWidth / 2, h - 4);
    });
  }

  /* ==========================================================================
     Connected Clients Tab
     ========================================================================== */

  async function loadConnectedClients() {
    elements.clientsTableBody.innerHTML = '<tr><td colspan="5" class="table-empty">Refreshing connected devices...</td></tr>';
    try {
      const clients = await apiRequest('clients');
      renderClientsTable(clients);
    } catch (err) {
      elements.clientsTableBody.innerHTML = '<tr><td colspan="5" class="table-empty">Unable to fetch connected clients.</td></tr>';
    }
  }

  function renderClientsTable(clients) {
    if (!Array.isArray(clients) || clients.length === 0) {
      elements.clientsTableBody.innerHTML = '<tr><td colspan="5" class="table-empty">No devices currently connected to Hotspot or USB.</td></tr>';
      elements.badgeClientsCount.textContent = '0';
      const drawerBadge = document.getElementById('badge-clients-count-drawer');
      if (drawerBadge) drawerBadge.textContent = '0';
      elements.hotspotClientCount.textContent = '0 devices';
      return;
    }

    elements.badgeClientsCount.textContent = clients.length.toString();
    const drawerBadge = document.getElementById('badge-clients-count-drawer');
    if (drawerBadge) drawerBadge.textContent = clients.length.toString();
    elements.hotspotClientCount.textContent = `${clients.length} device${clients.length > 1 ? 's' : ''}`;

    let html = '';
    clients.forEach(c => {
      html += `
        <tr>
          <td><strong>${escapeHtml(c.hostname || 'Device')}</strong></td>
          <td><code class="code">${escapeHtml(c.ip || '--')}</code></td>
          <td><code>${escapeHtml(c.mac || '--')}</code></td>
          <td><span class="badge-pill">${escapeHtml(c.interface || 'wlan0')}</span></td>
          <td><span class="status-indicator-pill active">${escapeHtml(c.status || 'CONNECTED')}</span></td>
        </tr>
      `;
    });
    elements.clientsTableBody.innerHTML = html;
  }

  /* ==========================================================================
     Network Interfaces Tab
     ========================================================================== */

  async function loadNetworkInterfaces() {
    try {
      const ifaces = await apiRequest('interfaces');
      renderInterfacesTable(ifaces);
    } catch (err) {
      elements.interfacesTableBody.innerHTML = '<tr><td colspan="7" class="table-empty">Failed to load interfaces.</td></tr>';
    }
  }

  function renderInterfacesTable(ifaces) {
    if (!Array.isArray(ifaces) || ifaces.length === 0) {
      elements.interfacesTableBody.innerHTML = '<tr><td colspan="7" class="table-empty">No network interfaces detected.</td></tr>';
      return;
    }

    let html = '';
    ifaces.forEach(i => {
      const isUp = i.state === 'UP';
      const rxF = formatBytes(i.rx_bytes);
      const txF = formatBytes(i.tx_bytes);

      html += `
        <tr>
          <td><strong>${escapeHtml(i.name || '')}</strong></td>
          <td><span class="badge-pill">${escapeHtml(i.type || 'other')}</span></td>
          <td><span class="status-indicator-pill ${isUp ? 'active' : ''}">${escapeHtml(i.state || 'DOWN')}</span></td>
          <td><code>${escapeHtml(i.ipv4 && i.ipv4 !== 'null' ? i.ipv4 : '—')}</code></td>
          <td><code>${escapeHtml(i.ipv6 && i.ipv6 !== 'null' ? i.ipv6 : '—')}</code></td>
          <td>${escapeHtml(rxF.val)} ${escapeHtml(rxF.unit)}</td>
          <td>${escapeHtml(txF.val)} ${escapeHtml(txF.unit)}</td>
        </tr>
      `;
    });
    elements.interfacesTableBody.innerHTML = html;
  }

  /* ==========================================================================
     Service Logs Tab
     ========================================================================== */

  async function loadServiceLogs() {
    elements.logContent.textContent = 'Loading logs...';
    try {
      const data = await apiRequest('logs');
      if (data && Array.isArray(data.logs)) {
        elements.logContent.textContent = data.logs.join('\n');
        if (elements.logAutoscroll.checked) {
          elements.logContent.scrollTop = elements.logContent.scrollHeight;
        }
      } else {
        elements.logContent.textContent = 'No log entries available.';
      }
    } catch (err) {
      elements.logContent.textContent = 'Error loading log file.';
    }
  }

  /* ==========================================================================
     Controls & Action Handlers
     ========================================================================== */

  const pendingToggles = {
    'mobile-data': false,
    'hotspot': false,
    'usb-tether': false,
    'airplane': false
  };

  async function handleToggle(endpoint, targetState, title) {
    if (pendingToggles[endpoint]) return;
    pendingToggles[endpoint] = true;

    let toggleEl = null;
    let descEl = null;
    let btnEl = null;

    if (endpoint === 'mobile-data') {
      toggleEl = elements.toggleMobileData;
      descEl = elements.mobileDataStateText;
    } else if (endpoint === 'hotspot') {
      toggleEl = elements.toggleHotspot;
      descEl = elements.hotspotStateText;
      btnEl = elements.btnToggleHotspot;
    } else if (endpoint === 'usb-tether') {
      toggleEl = elements.toggleUsbTether;
      descEl = elements.usbStateText;
      btnEl = elements.btnToggleUsb;
    } else if (endpoint === 'airplane') {
      toggleEl = elements.toggleAirplane;
      descEl = elements.airplaneStateText;
    }

    const prevChecked = (targetState !== 'on');
    if (toggleEl) {
      toggleEl.disabled = true;
      toggleEl.checked = (targetState === 'on');
    }
    if (btnEl) btnEl.disabled = true;
    if (descEl) descEl.textContent = 'Updating...';

    showToast(`Sending request: ${title} -> ${targetState.toUpperCase()}...`, 'info');
    try {
      const res = await apiRequest(endpoint, 'POST', { state: targetState });
      if (res && res.success) {
        const isNowOn = res.status ? (res.status === 'enabled') : (targetState === 'on');
        if (toggleEl) toggleEl.checked = isNowOn;
        if (descEl) {
          if (endpoint === 'mobile-data') descEl.textContent = isNowOn ? 'Connected' : 'Disconnected';
          else if (endpoint === 'hotspot') descEl.textContent = isNowOn ? 'Broadcasting (ON)' : 'Disabled (OFF)';
          else if (endpoint === 'usb-tether') descEl.textContent = isNowOn ? 'Connected (ON)' : 'Disconnected (OFF)';
          else if (endpoint === 'airplane') descEl.textContent = isNowOn ? 'Active (ON)' : 'OFF';
        }
        showToast(`${title} successfully turned ${targetState.toUpperCase()}!`, 'success');
        setTimeout(() => {
          pendingToggles[endpoint] = false;
          if (toggleEl) toggleEl.disabled = false;
          if (btnEl) btnEl.disabled = false;
          fetchOverallStatus();
        }, 1200);
      } else {
        if (toggleEl) toggleEl.checked = prevChecked;
        pendingToggles[endpoint] = false;
        if (toggleEl) toggleEl.disabled = false;
        if (btnEl) btnEl.disabled = false;
        showToast(`Failed: ${(res && res.error) ? res.error : 'Operation failed'}`, 'error');
        fetchOverallStatus();
      }
    } catch (e) {
      if (toggleEl) toggleEl.checked = prevChecked;
      pendingToggles[endpoint] = false;
      if (toggleEl) toggleEl.disabled = false;
      if (btnEl) btnEl.disabled = false;
      showToast(`Error connecting to modem service: ${e.message}`, 'error');
      fetchOverallStatus();
    }
  }

  function setupControlListeners() {
    // Mobile Data switch
    elements.toggleMobileData.addEventListener('change', (e) => {
      const state = e.target.checked ? 'on' : 'off';
      handleToggle('mobile-data', state, 'Mobile Data');
    });

    // Hotspot switch & button
    elements.toggleHotspot.addEventListener('change', (e) => {
      const state = e.target.checked ? 'on' : 'off';
      handleToggle('hotspot', state, 'Wi-Fi Hotspot');
    });
    elements.btnToggleHotspot.addEventListener('click', () => {
      const state = elements.toggleHotspot.checked ? 'off' : 'on';
      handleToggle('hotspot', state, 'Wi-Fi Hotspot');
    });

    // USB Tethering switch & button
    elements.toggleUsbTether.addEventListener('change', (e) => {
      const state = e.target.checked ? 'on' : 'off';
      handleToggle('usb-tether', state, 'USB Tethering');
    });
    elements.btnToggleUsb.addEventListener('click', () => {
      const state = elements.toggleUsbTether.checked ? 'off' : 'on';
      handleToggle('usb-tether', state, 'USB Tethering');
    });

    // Airplane mode switch
    elements.toggleAirplane.addEventListener('change', (e) => {
      const state = e.target.checked ? 'on' : 'off';
      handleToggle('airplane', state, 'Airplane Mode');
    });

    // Refresh buttons
    elements.btnRefreshClients.addEventListener('click', loadConnectedClients);
    elements.btnRefreshLogs.addEventListener('click', loadServiceLogs);

    // Usage summary toggle buttons
    if (elements.usageToggleDaily && elements.usageToggleWeekly) {
      elements.usageToggleDaily.addEventListener('click', () => {
        usagePeriod = 'daily';
        elements.usageToggleDaily.classList.add('active');
        elements.usageToggleWeekly.classList.remove('active');
        renderUsageSummary();
      });
      elements.usageToggleWeekly.addEventListener('click', () => {
        usagePeriod = 'weekly';
        elements.usageToggleWeekly.classList.add('active');
        elements.usageToggleDaily.classList.remove('active');
        renderUsageSummary();
      });
    }

    // Reboot modal controls (PRD Section 20)
    elements.btnOpenRebootModal.addEventListener('click', () => {
      elements.modalReboot.classList.add('active');
    });
    elements.btnCancelReboot.addEventListener('click', () => {
      elements.modalReboot.classList.remove('active');
    });
    elements.btnConfirmReboot.addEventListener('click', async () => {
      elements.modalReboot.classList.remove('active');
      showToast('Initiating device reboot...', 'error');
      try {
        await apiRequest('reboot', 'POST', {});
        showToast('Device is rebooting now. Web UI will reconnect once Android finishes boot.', 'info');
      } catch (err) {
        showToast('Reboot command sent.', 'info');
      }
    });
  }

  /* ==========================================================================
     Mobile Navigation Drawer Controls
     ========================================================================== */

  function openMobileDrawer() {
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    const btn = document.getElementById('btn-burger-menu');
    if (drawer) drawer.classList.add('open');
    if (backdrop) backdrop.classList.add('open');
    if (btn) {
      btn.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    }
    document.body.classList.add('drawer-open');
  }

  function closeMobileDrawer() {
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    const btn = document.getElementById('btn-burger-menu');
    if (drawer) drawer.classList.remove('open');
    if (backdrop) backdrop.classList.remove('open');
    if (btn) {
      btn.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }
    document.body.classList.remove('drawer-open');
  }

  function toggleMobileDrawer() {
    const drawer = document.getElementById('mobile-drawer');
    if (drawer && drawer.classList.contains('open')) {
      closeMobileDrawer();
    } else {
      openMobileDrawer();
    }
  }

  /* ==========================================================================
     Tab Navigation (Desktop & Mobile Burger Drawer)
     ========================================================================== */

  function switchTab(tabId) {
    // Auto-close mobile drawer
    closeMobileDrawer();

    // Update active views
    document.querySelectorAll('.tab-view').forEach(v => v.classList.remove('active'));
    const targetView = document.getElementById(`view-${tabId}`);
    if (targetView) targetView.classList.add('active');

    // Update desktop nav buttons
    document.querySelectorAll('.desktop-nav .nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
    });

    // Update mobile drawer nav buttons
    document.querySelectorAll('.drawer-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
    });

    // Load data specific to tabs
    if (tabId === 'clients') loadConnectedClients();
    if (tabId === 'interfaces') loadNetworkInterfaces();
    if (tabId === 'logs') loadServiceLogs();
    if (tabId === 'sms' && currentSmsData.length === 0) loadSMS(currentSmsBox);
    if (tabId === 'settings') loadSettings();
    if (tabId === 'tethering') loadTetheringDetails();

    // Set URL hash
    window.location.hash = tabId;
  }

  async function loadTetheringDetails() {
    try {
      const [hs, usb] = await Promise.all([
        apiRequest('hotspot').catch(() => null),
        apiRequest('usb-tether').catch(() => null)
      ]);
      if (hs) {
        if (elements.hotspotSsid && hs.ssid) elements.hotspotSsid.textContent = hs.ssid;
        if (elements.hotspotBand && hs.band) elements.hotspotBand.textContent = hs.band;
      }
      if (usb && elements.usbIfaceName) {
        elements.usbIfaceName.textContent = usb.interface && usb.interface !== 'none' ? usb.interface : 'Not connected';
      }
    } catch (_) {}
  }

  function setupNavigation() {
    // All tab trigger buttons (Desktop + Drawer)
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        switchTab(tab);
      });
    });

    // Burger Menu toggle
    const burgerBtn = document.getElementById('btn-burger-menu');
    if (burgerBtn) {
      burgerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMobileDrawer();
      });
    }

    // Drawer close button
    const closeBtn = document.getElementById('btn-close-drawer');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeMobileDrawer);
    }

    // Drawer backdrop click
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', closeMobileDrawer);
    }

    // Drawer Reboot action shortcut
    const drawerReboot = document.getElementById('btn-drawer-reboot');
    if (drawerReboot) {
      drawerReboot.addEventListener('click', () => {
        closeMobileDrawer();
        if (elements.modalReboot) {
          elements.modalReboot.classList.add('active');
        }
      });
    }

    // Close drawer on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMobileDrawer();
      }
    });

    // Handle initial hash in URL
    const hash = window.location.hash.replace('#', '');
    if (hash && document.getElementById(`view-${hash}`)) {
      switchTab(hash);
    }
  }

  /* ==========================================================================
     Resource-Saving Background Visibility Handler (PRD Section 31)
     ========================================================================== */

  function setupVisibilityHandler() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        // Tab is in background: slow down polling to save phone CPU & battery
        clearInterval(pollTimer);
        pollTimer = setInterval(fetchOverallStatus, 10000);
      } else {
        // Tab is active again: restore fast polling
        clearInterval(pollTimer);
        fetchOverallStatus();
        pollTimer = setInterval(fetchOverallStatus, pollIntervalMs);
      }
    });
  }

  /* ==========================================================================
     SMS INBOX MODULE
     ========================================================================== */
  let currentSmsBox = 'inbox';
  let currentSmsData = [];
  let currentSmsId = null;

  function loadSMS(box) {
    box = box || currentSmsBox;
    currentSmsBox = box;

    const list   = document.getElementById('sms-list');
    const empty  = document.getElementById('sms-empty');
    const loading = document.getElementById('sms-loading');

    if (!list) return;

    list.innerHTML = '';
    empty.style.display = 'none';
    loading.style.display = 'flex';

    // Update pill active state
    document.querySelectorAll('.pill-btn[data-box]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.box === box);
    });

    apiRequest('sms?box=' + encodeURIComponent(box))
      .then(data => {
        loading.style.display = 'none';
        if (!data.success || !data.messages || data.messages.length === 0) {
          empty.style.display = 'flex';
          updateSMSBadge(0);
          return;
        }
        currentSmsData = data.messages;
        renderSMSList(data.messages);
        const unread = data.messages.filter(m => m.read === '0').length;
        updateSMSBadge(unread);
      })
      .catch(() => {
        loading.style.display = 'none';
        empty.style.display = 'flex';
      });
  }

  function updateSMSBadge(count) {
    const badge  = document.getElementById('badge-sms-unread');
    const drawer = document.getElementById('badge-sms-unread-drawer');
    const burgerDot = document.getElementById('burger-badge-sms');
    if (badge)  { badge.textContent = count; badge.style.display = count > 0 ? '' : 'none'; }
    if (drawer) { drawer.textContent = count; drawer.style.display = count > 0 ? '' : 'none'; }
    if (burgerDot) { burgerDot.style.display = count > 0 ? 'block' : 'none'; }
  }

  function renderSMSList(messages) {
    const list  = document.getElementById('sms-list');
    const empty = document.getElementById('sms-empty');
    list.innerHTML = '';

    if (messages.length === 0) { empty.style.display = 'flex'; return; }
    empty.style.display = 'none';

    messages.forEach(msg => {
      const isSent   = msg.type === '2';
      const isUnread = msg.read === '0' && !isSent;
      const addr     = msg.address || 'Unknown';
      const initial  = addr.replace(/[^a-zA-Z0-9]/g, '').charAt(0) || '#';
      const dateMs   = parseInt(msg.date, 10);
      const dateStr  = isNaN(dateMs) ? msg.date : formatSMSDate(dateMs);
      const preview  = (msg.body || '').substring(0, 80);

      const li = document.createElement('li');
      li.className = 'sms-item' + (isUnread ? ' unread' : '');
      li.dataset.id = msg.id;
      li.innerHTML =
        '<div class="sms-avatar' + (isSent ? ' sent' : '') + '">' + escapeHtml(initial) + '</div>' +
        '<div class="sms-item-content">' +
          '<div class="sms-item-meta">' +
            '<span class="sms-item-sender">' + escapeHtml(addr) + '</span>' +
            (isSent ? '<span class="sms-type-badge">Terkirim</span>' : '') +
            '<span class="sms-item-time">' + escapeHtml(dateStr) + '</span>' +
          '</div>' +
          '<div class="sms-item-preview">' + escapeHtml(preview) + (msg.body && msg.body.length > 80 ? '…' : '') + '</div>' +
        '</div>' +
        '<button class="sms-item-del" title="Hapus" data-id="' + escapeHtml(msg.id) + '">' +
          '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>' +
        '</button>';

      li.addEventListener('click', function (e) {
        if (e.target.closest('.sms-item-del')) return;
        openSMSDetail(msg);
      });
      li.querySelector('.sms-item-del').addEventListener('click', function (e) {
        e.stopPropagation();
        confirmDeleteSMS(msg.id);
      });

      list.appendChild(li);
    });
  }

  function formatSMSDate(ms) {
    const d = new Date(ms);
    const now = new Date();
    const diffDays = Math.floor((now - d) / 86400000);
    if (diffDays === 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (diffDays === 1) return 'Kemarin';
    if (diffDays < 7)  return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { day: '2-digit', month: 'short' });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function openSMSDetail(msg) {
    currentSmsId = msg.id;
    const isSent   = msg.type === '2';
    const addr     = msg.address || 'Unknown';
    const initial  = addr.replace(/[^a-zA-Z0-9]/g, '').charAt(0) || '#';
    const dateMs   = parseInt(msg.date, 10);
    const dateStr  = isNaN(dateMs) ? msg.date : new Date(dateMs).toLocaleString();

    document.getElementById('sms-detail-avatar').textContent  = initial.toUpperCase();
    document.getElementById('sms-detail-address').textContent = addr;
    document.getElementById('sms-detail-time').textContent    = dateStr + (isSent ? '  · Terkirim' : '  · Masuk');
    document.getElementById('sms-detail-body').textContent    = msg.body || '';
    document.getElementById('sms-detail-overlay').style.display = 'flex';
  }

  function closeSMSDetail() {
    document.getElementById('sms-detail-overlay').style.display = 'none';
    currentSmsId = null;
  }

  function confirmDeleteSMS(id) {
    if (!id) return;
    if (!confirm('Hapus SMS ini? Tindakan tidak dapat dibatalkan.')) return;
    deleteSMS(id);
  }

  function deleteSMS(id) {
    apiRequest('sms-delete', 'POST', { id: String(id) })
    .then(data => {
      if (data.success) {
        closeSMSDetail();
        // Remove from DOM immediately for snappy UX
        const item = document.querySelector('.sms-item[data-id="' + id + '"]');
        if (item) item.remove();
        // Update data array
        currentSmsData = currentSmsData.filter(m => m.id !== String(id));
        if (currentSmsData.length === 0) {
          document.getElementById('sms-empty').style.display = 'flex';
        }
        const unread = currentSmsData.filter(m => m.read === '0').length;
        updateSMSBadge(unread);
      } else {
        alert('Gagal menghapus SMS: ' + (data.error || 'Unknown error'));
      }
    })
    .catch(() => alert('Gagal menghapus SMS. Periksa koneksi.'));
  }

  function setupSMSListeners() {
    // Pill buttons
    document.querySelectorAll('.pill-btn[data-box]').forEach(btn => {
      btn.addEventListener('click', () => loadSMS(btn.dataset.box));
    });
    // Refresh button
    const btnRefresh = document.getElementById('btn-refresh-sms');
    if (btnRefresh) btnRefresh.addEventListener('click', () => loadSMS(currentSmsBox));
    // Detail close buttons
    const close1 = document.getElementById('sms-detail-close');
    const close2 = document.getElementById('sms-detail-close2');
    if (close1) close1.addEventListener('click', closeSMSDetail);
    if (close2) close2.addEventListener('click', closeSMSDetail);
    // Detail delete button
    const delBtn = document.getElementById('sms-detail-delete');
    if (delBtn) delBtn.addEventListener('click', () => { if (currentSmsId) confirmDeleteSMS(currentSmsId); });
    // Close overlay on backdrop click
    const overlay = document.getElementById('sms-detail-overlay');
    if (overlay) overlay.addEventListener('click', e => { if (e.target === overlay) closeSMSDetail(); });
  }

  /* ==========================================================================
     Initialization
     ========================================================================== */

  function init() {
    setupNavigation();
    setupControlListeners();
    setupVisibilityHandler();
    setupSMSListeners();
    setupSettingsListeners();
    renderUsageSummary();

    // Initial data fetch (share single session request)
    ensureSession()
      .then(() => {
        fetchOverallStatus();
        loadConnectedClients();
        loadTetheringDetails();
      })
      .catch(() => {
        fetchOverallStatus();
      });

    // Periodic polling loop
    pollTimer = setInterval(fetchOverallStatus, pollIntervalMs);
  }

  /* ==========================================================================
     SETTINGS PAGE
     ========================================================================== */

  let settingsLoaded = false;

  function loadSettings() {
    if (settingsLoaded) return; // only fetch once per session unless forced

    // Load config, ADB TCP, and Auto-boot status in parallel (after session ready)
    const configPromise = apiRequest('get-config');
    const adbPromise = apiRequest('adb-tcp').catch(() => null);
    const autobootPromise = apiRequest('autoboot').catch(() => null);

    Promise.all([configPromise, adbPromise, autobootPromise])
      .then(([cfg, adbData, autobootData]) => {
        settingsLoaded = true;
        populateSettingsForm(cfg);

        // Populate ADB TCP toggle
        const adbToggle = document.getElementById('cfg-adb-tcp');
        const adbInfoBox = document.getElementById('adb-tcp-info-box');
        const adbCmd = document.getElementById('adb-connect-cmd');
        if (adbToggle && adbData) {
          const isOn = adbData.status === 'enabled';
          adbToggle.checked = isOn;
          if (adbInfoBox) adbInfoBox.style.display = isOn ? '' : 'none';
          if (adbCmd && adbData.connect_cmd) adbCmd.textContent = adbData.connect_cmd;
        }

        // Populate Auto-boot toggle
        const autobootToggle = document.getElementById('cfg-autoboot');
        const autobootBox = document.getElementById('autoboot-status-box');
        const autobootBadge = document.getElementById('badge-autoboot');
        if (autobootToggle && autobootData) {
          const isInstalled = (autobootData.status === 'installed' || autobootData.status === 'enabled');
          autobootToggle.checked = isInstalled;
          if (autobootBox) autobootBox.style.display = isInstalled ? '' : 'none';
          if (autobootBadge) {
            autobootBadge.textContent = isInstalled ? 'Active' : 'Disabled';
            autobootBadge.style.color = isInstalled ? '#10b981' : '#6b7280';
            autobootBadge.style.background = isInstalled ? 'rgba(16,185,129,.15)' : 'rgba(107,114,128,.15)';
          }
        }
      })
      .catch(() => {
        showToast('Could not load configuration from device.', 'error');
      });
  }

  function populateSettingsForm(cfg) {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (!el || val === undefined || val === null) return;
      if (el.type === 'checkbox') {
        el.checked = (val === '1' || val === 'true' || val === true);
      } else {
        el.value = val;
      }
    };

    set('cfg-hotspot-ssid',     cfg.HOTSPOT_SSID);
    set('cfg-hotspot-band',     cfg.HOTSPOT_BAND);
    set('cfg-hotspot-security', cfg.HOTSPOT_SECURITY);
    set('cfg-auto-start-hotspot', cfg.AUTO_START_HOTSPOT);

    set('cfg-port',          cfg.PORT);
    set('cfg-bind-address',  cfg.BIND_ADDRESS);
    set('cfg-poll-interval', cfg.POLL_INTERVAL);
    set('cfg-log-level',     cfg.LOG_LEVEL);
    set('cfg-usb-autodetect', cfg.USB_TETHER_AUTODETECT);

    // Show masked password hint
    const maskedEl = document.getElementById('cfg-hotspot-key-masked');
    if (maskedEl && cfg.HOTSPOT_KEY_MASKED) {
      maskedEl.textContent = 'Current: ' + cfg.HOTSPOT_KEY_MASKED;
    }

    // Update System tab port & polling badges
    if (elements.sysWebPort && cfg.PORT) {
      elements.sysWebPort.textContent = `Port ${cfg.PORT} (HTTP)`;
    }
    if (elements.sysPollInterval && cfg.POLL_INTERVAL) {
      elements.sysPollInterval.textContent = `${cfg.POLL_INTERVAL} ms`;
    }
    if (elements.hotspotSsid && cfg.HOTSPOT_SSID) {
      elements.hotspotSsid.textContent = cfg.HOTSPOT_SSID;
    }
    if (elements.hotspotBand && cfg.HOTSPOT_BAND) {
      elements.hotspotBand.textContent = cfg.HOTSPOT_BAND;
    }
    const parsedPoll = parseInt(cfg.POLL_INTERVAL, 10);
    if (parsedPoll >= 500 && parsedPoll !== pollIntervalMs) {
      pollIntervalMs = parsedPoll;
      clearInterval(pollTimer);
      pollTimer = setInterval(fetchOverallStatus, pollIntervalMs);
    }
  }

  /**
   * Collect fields for a group and POST them sequentially with noApply=true,
   * then call apply-config once so modem.conf writes never race and services restart once.
   */
  async function saveSettingsGroup(group, btn) {
    const fieldMap = {
      hotspot: [
        { id: 'cfg-hotspot-ssid',        field: 'HOTSPOT_SSID',        type: 'text' },
        { id: 'cfg-hotspot-key',         field: 'HOTSPOT_KEY',         type: 'password', skipEmpty: true },
        { id: 'cfg-hotspot-band',        field: 'HOTSPOT_BAND',        type: 'select' },
        { id: 'cfg-hotspot-security',    field: 'HOTSPOT_SECURITY',    type: 'select' },
        { id: 'cfg-auto-start-hotspot',  field: 'AUTO_START_HOTSPOT',  type: 'checkbox' },
      ],
      server: [
        { id: 'cfg-port',          field: 'PORT',                   type: 'number' },
        { id: 'cfg-bind-address',  field: 'BIND_ADDRESS',           type: 'text' },
        { id: 'cfg-poll-interval', field: 'POLL_INTERVAL',          type: 'number' },
        { id: 'cfg-log-level',     field: 'LOG_LEVEL',              type: 'select' },
        { id: 'cfg-usb-autodetect', field: 'USB_TETHER_AUTODETECT', type: 'checkbox' },
      ]
    };

    const fields = fieldMap[group] || [];
    const payload = [];

    fields.forEach(f => {
      const el = document.getElementById(f.id);
      if (!el) return;
      let value;
      if (f.type === 'checkbox') {
        value = el.checked ? '1' : '0';
      } else {
        value = el.value.trim();
      }
      if (f.skipEmpty && !value) return; // skip blank password = keep existing
      payload.push({ field: f.field, value: value, noApply: true });
    });

    if (payload.length === 0) {
      showToast('Nothing to save.', 'info');
      return;
    }

    btn.classList.add('saving');
    btn.textContent = 'Saving…';

    try {
      const results = [];
      for (const item of payload) {
        results.push(await apiRequest('set-config', 'POST', item));
      }
      const errors = results.filter(r => !r || !r.success);
      if (errors.length > 0) {
        const msg = errors.map(e => (e && e.error) ? e.error : 'Unknown error').join('; ');
        showToast('Save error: ' + msg, 'error');
      } else {
        await apiRequest('apply-config', 'POST', { group: group }).catch(() => null);
        showToast('Settings saved successfully!', 'success');
        btn.classList.add('saved');
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> Saved!';
        setTimeout(() => {
          btn.classList.remove('saved');
          btn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> Save ' + (group === 'hotspot' ? 'Hotspot' : 'Server') + ' Settings';
        }, 2500);
        // Reset loaded flag so next open re-fetches
        settingsLoaded = false;

        // If poll interval / port changed, update live labels
        if (group === 'server') {
          const newInterval = parseInt(document.getElementById('cfg-poll-interval')?.value, 10);
          if (newInterval >= 500 && newInterval !== pollIntervalMs) {
            pollIntervalMs = newInterval;
            clearInterval(pollTimer);
            pollTimer = setInterval(fetchOverallStatus, pollIntervalMs);
          }
          if (elements.sysPollInterval && newInterval >= 500) {
            elements.sysPollInterval.textContent = `${newInterval} ms`;
          }
          const newPort = document.getElementById('cfg-port')?.value;
          if (elements.sysWebPort && newPort) {
            elements.sysWebPort.textContent = `Port ${newPort} (HTTP)`;
          }
        }
      }
    } catch (_) {
      showToast('Network error while saving settings.', 'error');
    } finally {
      btn.classList.remove('saving');
      if (!btn.classList.contains('saved')) {
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> Save ' + (group === 'hotspot' ? 'Hotspot' : 'Server') + ' Settings';
      }
    }
  }

  function setupSettingsListeners() {
    // Save buttons
    document.querySelectorAll('.settings-save-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.group;
        saveSettingsGroup(group, btn);
      });
    });

    // Password visibility toggle
    const eyeBtn = document.getElementById('btn-toggle-key-visibility');
    const keyInput = document.getElementById('cfg-hotspot-key');
    const eyeShow = document.getElementById('eye-icon-show');
    const eyeHide = document.getElementById('eye-icon-hide');

    if (eyeBtn && keyInput) {
      eyeBtn.addEventListener('click', () => {
        const isHidden = keyInput.type === 'password';
        keyInput.type = isHidden ? 'text' : 'password';
        if (eyeShow) eyeShow.style.display = isHidden ? 'none' : '';
        if (eyeHide) eyeHide.style.display = isHidden ? '' : 'none';
      });
    }

    // ADB TCP toggle — live toggle via API (not part of save groups)
    const adbToggle = document.getElementById('cfg-adb-tcp');
    if (adbToggle) {
      adbToggle.addEventListener('change', () => {
        const state = adbToggle.checked ? 'on' : 'off';
        adbToggle.disabled = true;
        showToast(`${state === 'on' ? 'Enabling' : 'Disabling'} ADB over Wi-Fi...`, 'info');

        apiRequest('adb-tcp', 'POST', { state: state })
        .then(data => {
          adbToggle.disabled = false;
          if (data.success) {
            const isOn = data.status === 'enabled';
            adbToggle.checked = isOn;
            const infoBox = document.getElementById('adb-tcp-info-box');
            const cmdEl = document.getElementById('adb-connect-cmd');
            if (infoBox) infoBox.style.display = isOn ? '' : 'none';
            if (cmdEl && data.connect_cmd) cmdEl.textContent = data.connect_cmd;
            showToast(
              isOn ? `ADB TCP enabled! Connect: ${data.connect_cmd || 'adb connect <IP>:5555'}` : 'ADB TCP disabled.',
              'success'
            );
          } else {
            adbToggle.checked = !adbToggle.checked;
            showToast('Failed: ' + (data.error || 'Unknown error'), 'error');
          }
        })
        .catch(() => {
          adbToggle.disabled = false;
          adbToggle.checked = !adbToggle.checked;
          showToast('Network error toggling ADB TCP.', 'error');
        });
      });
    }

    // Auto-Boot on Charge toggle — live toggle via API
    const autobootToggle = document.getElementById('cfg-autoboot');
    if (autobootToggle) {
      autobootToggle.addEventListener('change', () => {
        const state = autobootToggle.checked ? 'on' : 'off';
        autobootToggle.disabled = true;
        showToast(
          state === 'on' ? 'Enabling Auto-Boot on Charge...' : 'Disabling Auto-Boot on Charge...',
          'info'
        );

        apiRequest('autoboot', 'POST', { state: state })
        .then(data => {
          autobootToggle.disabled = false;
          if (data.success) {
            const isInstalled = (data.status === 'installed' || data.status === 'enabled');
            autobootToggle.checked = isInstalled;
            const autobootBox = document.getElementById('autoboot-status-box');
            const autobootBadge = document.getElementById('badge-autoboot');
            if (autobootBox) autobootBox.style.display = isInstalled ? '' : 'none';
            if (autobootBadge) {
              autobootBadge.textContent = isInstalled ? 'Active' : 'Disabled';
              autobootBadge.style.color = isInstalled ? '#10b981' : '#6b7280';
              autobootBadge.style.background = isInstalled ? 'rgba(16,185,129,.15)' : 'rgba(107,114,128,.15)';
            }
            showToast(
              isInstalled
                ? 'Auto-Boot on Charge enabled! Device will auto-boot when plugged in.'
                : 'Auto-Boot on Charge disabled.',
              'success'
            );
          } else {
            autobootToggle.checked = !autobootToggle.checked;
            showToast('Failed: ' + (data.error || 'Unknown error'), 'error');
          }
        })
        .catch(() => {
          autobootToggle.disabled = false;
          autobootToggle.checked = !autobootToggle.checked;
          showToast('Network error while configuring Auto-Boot.', 'error');
        });
      });
    }
  }

  // Start when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
