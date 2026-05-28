/**
 * Odyssey Health Server - Status Dashboard
 * Polls /dashboard/status and /dashboard/sensors to keep the UI up-to-date.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const POLL_INTERVAL_MS = 5000; // 5 seconds
const SENSOR_POLL_INTERVAL_MS = 5000;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let statusTimer = null;
let sensorTimer = null;
let lastStatusData = null;
let fetchInProgress = false;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format seconds into a human-friendly uptime string. */
function formatUptime(seconds) {
  if (!seconds || seconds <= 0) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (parts.length === 0) parts.push(`${s}s`);
  return parts.join(" ");
}

/** Format a number with commas. */
function fmtNum(n) {
  if (n === null || n === undefined) return "—";
  return Number(n).toLocaleString();
}

/** Round to N decimal places. */
function round(n, decimals = 1) {
  if (n === null || n === undefined) return "—";
  return Number(n).toFixed(decimals);
}

/** Set text content of an element by ID safely. */
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text ?? "—";
}

/** Set innerHTML of an element by ID safely. */
function setHTML(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

/** Format an ISO timestamp to a short local time string. */
function shortTime(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString();
  } catch {
    return iso;
  }
}

/** Format an ISO timestamp to relative "X ago" string. */
function timeAgo(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    const now = new Date();
    const diffS = Math.floor((now - d) / 1000);
    if (diffS < 5) return "just now";
    if (diffS < 60) return `${diffS}s ago`;
    if (diffS < 3600) return `${Math.floor(diffS / 60)}m ago`;
    if (diffS < 86400) return `${Math.floor(diffS / 3600)}h ago`;
    return `${Math.floor(diffS / 86400)}d ago`;
  } catch {
    return iso;
  }
}

/** Create an enabled/disabled badge. */
function enabledBadge(enabled) {
  if (enabled) {
    return '<span class="text-green-600 font-medium">Enabled</span>';
  }
  return '<span class="text-gray-400">Disabled</span>';
}

/** Create a file exists badge. */
function fileBadge(exists) {
  if (exists) {
    return '<span class="text-green-600">✓</span>';
  }
  return '<span class="text-red-500">✗ missing</span>';
}

// ---------------------------------------------------------------------------
// Data Fetching
// ---------------------------------------------------------------------------

async function fetchStatus() {
  if (fetchInProgress) return;
  fetchInProgress = true;
  const spinner = document.getElementById("refresh-spinner");
  if (spinner) spinner.classList.remove("hidden");

  try {
    const resp = await fetch("/dashboard/status");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    lastStatusData = data;
    updateStatusUI(data);
  } catch (err) {
    console.error("Failed to fetch status:", err);
  } finally {
    fetchInProgress = false;
    if (spinner) spinner.classList.add("hidden");
    setText("last-refresh", new Date().toLocaleTimeString());
  }
}

async function fetchSensors() {
  try {
    const resp = await fetch("/dashboard/sensors?limit=50");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    updateSensorsUI(data);
  } catch (err) {
    console.error("Failed to fetch sensors:", err);
  }
}

// ---------------------------------------------------------------------------
// UI Updates
// ---------------------------------------------------------------------------

function updateStatusUI(data) {
  // -- Header subtitle --
  const srv = data.server || {};
  setText(
    "header-subtitle",
    `${srv.id || "unknown"} • v${srv.version || "?"} • up ${formatUptime(srv.uptime_seconds)}`,
  );

  // -- Overall Health Badge --
  const health = data.stack_health || {};
  updateHealthBadge(health.status);

  // -- Server Info --
  setText("srv-id", srv.id);
  setText("srv-version", srv.version);
  setText("srv-uptime", formatUptime(srv.uptime_seconds));
  setText(
    "srv-platform",
    `${srv.platform || "?"} • Python ${srv.python_version || "?"}`,
  );

  // -- Stack Health --
  updateStackHealth(health);

  // -- Resources --
  const res = data.resources || {};
  setText("res-memory", res.memory_rss_mb ? `${res.memory_rss_mb} MB` : "—");
  setText(
    "res-cpu",
    res.cpu_percent !== undefined ? `${res.cpu_percent}%` : "—",
  );
  setText("res-threads", fmtNum(res.thread_count));

  // -- Performance Metrics --
  const perf = data.performance || {};
  const reqProc = perf.request_processing || {};
  const netLat = perf.network_latency || {};
  setText("metric-req-count", fmtNum(reqProc.count));
  setText(
    "metric-avg-proc",
    reqProc.avg_ms !== undefined ? `${round(reqProc.avg_ms, 2)}ms` : "—",
  );
  setText(
    "metric-avg-lat",
    netLat.avg_ms !== undefined ? `${round(netLat.avg_ms, 1)}ms` : "—",
  );

  // -- Pipeline --
  const pipe = data.pipeline || {};
  const queueEl = document.getElementById("metric-queue");
  if (queueEl) {
    queueEl.textContent = fmtNum(pipe.queue_length);
    // Color-code queue depth
    queueEl.className = "text-2xl font-bold mt-1 ";
    if (pipe.queue_health === "critical") queueEl.className += "text-red-600";
    else if (pipe.queue_health === "warning")
      queueEl.className += "text-yellow-600";
    else if (pipe.queue_health === "elevated")
      queueEl.className += "text-yellow-500";
    else queueEl.className += "text-gray-900";
  }

  // -- WebSocket --
  const ws = data.websocket || {};
  setText("metric-ws", fmtNum(ws.active_connections));

  // -- Alerts --
  const alerts = data.alerts || {};
  const alertTotal = alerts.total || 0;
  const alertEl = document.getElementById("metric-alerts");
  if (alertEl) {
    alertEl.textContent = fmtNum(alertTotal);
    alertEl.className = "text-2xl font-bold mt-1 ";
    if (alertTotal > 0) alertEl.className += "text-red-600";
    else alertEl.className += "text-gray-900";
  }
  updateAlertSeverities(alerts.by_severity || {});

  // -- Active Missions --
  updateMissions(data.missions || []);

  // -- Sensor Activity Summary --
  const sa = data.sensor_activity || {};
  setText("sensor-unique-count", `(${fmtNum(sa.unique_sensors)} sensors)`);
  setText("sensor-total", fmtNum(sa.total_received));
  setText("sensor-rate", `${sa.avg_rate_per_second || 0}/s`);

  // -- Config --
  const cfg = data.config || {};
  setHTML("cfg-pub-sec", enabledBadge(cfg.publisher_security_enabled));
  setHTML("cfg-devtools", enabledBadge(cfg.devtools_enabled));
  setHTML("cfg-logbuf", enabledBadge(cfg.log_buffer_enabled));
  setText("cfg-max-ws", fmtNum(cfg.max_websocket_connections));
  setHTML(
    "cfg-pub-file",
    `${fileBadge(cfg.publishers_file_exists)} <span class="text-gray-500 text-xs ml-1">${cfg.publisher_config_file || ""}</span>`,
  );
  setHTML(
    "cfg-mgr-file",
    `${fileBadge(cfg.managers_file_exists)} <span class="text-gray-500 text-xs ml-1">${cfg.managers_config_file || ""}</span>`,
  );

  // -- Log Summary --
  updateLogSummary(data.logs || {});
}

function updateHealthBadge(status) {
  const dot = document.getElementById("health-dot");
  const txt = document.getElementById("health-text");
  const badge = document.getElementById("health-badge");
  if (!dot || !txt || !badge) return;

  // Remove previous color classes
  dot.className = "w-2.5 h-2.5 rounded-full pulse-dot ";
  badge.className =
    "flex items-center space-x-1.5 px-3 py-1 rounded-full text-sm font-medium ";

  if (status === "healthy") {
    dot.className += "bg-green-500";
    badge.className += "bg-green-50 text-green-700";
    txt.textContent = "Healthy";
  } else if (status === "unhealthy") {
    dot.className += "bg-red-500";
    badge.className += "bg-red-50 text-red-700";
    txt.textContent = "Unhealthy";
  } else {
    dot.className += "bg-yellow-400";
    badge.className += "bg-yellow-50 text-yellow-700";
    txt.textContent = status || "Unknown";
  }
}

function updateStackHealth(health) {
  const dot = document.getElementById("stack-dot");
  const txt = document.getElementById("stack-text");
  const msgList = document.getElementById("stack-messages");
  const checked = document.getElementById("stack-last-checked");

  if (dot) {
    dot.className = "w-3 h-3 rounded-full ";
    if (health.status === "healthy") dot.className += "bg-green-500";
    else if (health.status === "unhealthy") dot.className += "bg-red-500";
    else dot.className += "bg-yellow-400";
  }

  if (txt) {
    txt.textContent =
      health.status === "healthy"
        ? "All Services Healthy"
        : health.status === "unhealthy"
          ? "Service Issues Detected"
          : health.status || "Unknown";
    txt.className = "text-sm font-medium ";
    if (health.status === "healthy") txt.className += "text-green-700";
    else if (health.status === "unhealthy") txt.className += "text-red-700";
    else txt.className += "text-yellow-700";
  }

  if (msgList) {
    const msgs = health.messages || [];
    if (msgs.length === 0) {
      msgList.innerHTML =
        '<li class="text-green-600">✓ All systems operational</li>';
    } else {
      msgList.innerHTML = msgs
        .map((m) => {
          const isGood =
            m.toLowerCase().includes("healthy") ||
            m.toLowerCase().includes("all services");
          return `<li class="${isGood ? "text-green-600" : "text-red-600"}">• ${escapeHtml(m)}</li>`;
        })
        .join("");
    }
  }

  if (checked && health.last_checked) {
    checked.textContent = `Last checked: ${timeAgo(health.last_checked)}`;
  }
}

function updateAlertSeverities(bySeverity) {
  const levels = ["Emergency", "Critical", "Warning", "Info"];
  const colors = {
    Emergency: { active: "text-red-700", zero: "text-gray-300" },
    Critical: { active: "text-red-600", zero: "text-gray-300" },
    Warning: { active: "text-yellow-600", zero: "text-gray-300" },
    Info: { active: "text-blue-600", zero: "text-gray-300" },
  };

  levels.forEach((level) => {
    const el = document.getElementById(`alert-${level.toLowerCase()}`);
    if (!el) return;
    const count = bySeverity[level] || 0;
    el.textContent = count;
    el.className = `text-xl font-bold ${count > 0 ? colors[level].active : colors[level].zero}`;
  });
}

function updateMissions(missions) {
  setText("mission-count", `(${missions.length})`);
  const body = document.getElementById("missions-body");
  if (!body) return;

  if (missions.length === 0) {
    body.innerHTML =
      '<p class="text-sm text-gray-400 text-center py-4">No active missions</p>';
    return;
  }

  body.innerHTML = missions
    .map(
      (m) => `
      <div class="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
        <div>
          <p class="text-sm font-medium text-gray-900">${escapeHtml(m.mission_name || m.mission_id)}</p>
          <p class="text-xs text-gray-500">${escapeHtml(m.manager_id)} : ${escapeHtml(m.user_id)}</p>
        </div>
        <div class="flex items-center space-x-3 text-xs">
          <a href="/dashboard/health-checks" class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors" title="${m.health_check_results_count} of ${m.health_check_count} scored — click to inspect">${m.health_check_count} HC${m.health_check_results_count > 0 ? ` (${m.health_check_results_count} scored)` : ""} →</a>
          <span class="px-2 py-0.5 rounded-full ${m.active_alert_count > 0 ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-500"}" title="${m.alert_rule_count} rules defined, ${m.active_alert_count} active">${m.active_alert_count > 0 ? m.active_alert_count : m.alert_rule_count} Alert${m.active_alert_count > 0 ? "s active" : " rules"}</span>
        </div>
      </div>`,
    )
    .join("");
}

function updateSensorsUI(data) {
  const sensors = data.sensors || [];
  const summary = data.summary || {};
  const tbody = document.getElementById("sensors-table");
  if (!tbody) return;

  // Update summary in header
  setText("sensor-unique-count", `(${fmtNum(summary.unique_sensors)} sensors)`);
  setText("sensor-total", fmtNum(summary.total_received));
  setText("sensor-rate", `${summary.avg_rate_per_second || 0}/s`);

  if (sensors.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4" class="px-4 py-6 text-center text-gray-400">No sensor data received yet</td></tr>';
    return;
  }

  tbody.innerHTML = sensors
    .map(
      (s) => `
      <tr class="hover:bg-gray-50 transition-colors">
        <td class="px-4 py-1.5 font-mono text-xs text-gray-900">${escapeHtml(s.sensor_id)}</td>
        <td class="px-4 py-1.5 text-xs text-gray-500">${s.publisher_id ? escapeHtml(s.publisher_id) : '<span class="text-gray-300">—</span>'}</td>
        <td class="px-4 py-1.5 text-xs text-right text-gray-700 font-medium">${fmtNum(s.count)}</td>
        <td class="px-4 py-1.5 text-xs text-right text-gray-500">${timeAgo(s.last_seen)}</td>
      </tr>`,
    )
    .join("");
}

function updateLogSummary(logs) {
  const container = document.getElementById("log-summary");
  if (!container) return;

  if (!logs.enabled) {
    container.innerHTML =
      '<p class="text-sm text-gray-400">Log buffer disabled</p>';
    return;
  }

  const byLevel = logs.by_level || {};
  const levels = [
    { key: "CRITICAL", label: "Critical", color: "bg-red-600" },
    { key: "ERROR", label: "Error", color: "bg-red-500" },
    { key: "WARNING", label: "Warning", color: "bg-yellow-500" },
    { key: "INFO", label: "Info", color: "bg-blue-500" },
    { key: "DEBUG", label: "Debug", color: "bg-gray-400" },
  ];

  const total = logs.total_entries || 0;

  let html = `<p class="text-xs text-gray-500 mb-2">${fmtNum(total)} entries in buffer</p>`;
  html += '<div class="space-y-1.5">';

  levels.forEach((l) => {
    const count = byLevel[l.key] || 0;
    const pct = total > 0 ? Math.max(1, (count / total) * 100) : 0;
    const isAlert = (l.key === "ERROR" || l.key === "CRITICAL") && count > 0;
    html += `
      <div class="flex items-center space-x-2 text-xs">
        <span class="w-14 text-gray-500">${l.label}</span>
        <div class="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
          <div class="${l.color} h-full rounded-full" style="width:${count > 0 ? Math.max(2, pct) : 0}%"></div>
        </div>
        <span class="${isAlert ? "text-red-600 font-medium" : "text-gray-600"} w-10 text-right">${fmtNum(count)}</span>
      </div>`;
  });

  html += "</div>";
  container.innerHTML = html;
}

/** Escape HTML to prevent XSS. */
function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

function startPolling() {
  // Fetch immediately
  fetchStatus();
  fetchSensors();

  // Then poll
  statusTimer = setInterval(fetchStatus, POLL_INTERVAL_MS);
  sensorTimer = setInterval(fetchSensors, SENSOR_POLL_INTERVAL_MS);
}

// Start when DOM is ready
document.addEventListener("DOMContentLoaded", startPolling);
