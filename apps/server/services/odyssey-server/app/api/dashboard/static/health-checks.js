/**
 * Odyssey Health Server — Health Check Inspector
 * Polls /dashboard/health-checks/data to display health check definitions,
 * execution status, and detailed rule evaluation results.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const POLL_INTERVAL_MS = 5000;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let pollTimer = null;
let fetchInProgress = false;
let lastData = null;
let expandedRows = new Set(); // Track which rows are expanded

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function timeAgo(iso) {
  if (!iso) return "never";
  try {
    const d = new Date(iso);
    const now = new Date();
    const diffS = Math.floor((now - d) / 1000);
    if (diffS < 0) return "just now";
    if (diffS < 5) return "just now";
    if (diffS < 60) return `${diffS}s ago`;
    if (diffS < 3600) return `${Math.floor(diffS / 60)}m ago`;
    if (diffS < 86400) return `${Math.floor(diffS / 3600)}h ago`;
    return `${Math.floor(diffS / 86400)}d ago`;
  } catch {
    return iso;
  }
}

function shortTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return iso;
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text ?? "—";
}

// Status badge styling
const STATUS_STYLES = {
  HEALTHY: {
    bg: "bg-green-100",
    text: "text-green-800",
    label: "Healthy",
    icon: "✓",
  },
  DEGRADED: {
    bg: "bg-yellow-100",
    text: "text-yellow-800",
    label: "Degraded",
    icon: "⚠",
  },
  WARNING: {
    bg: "bg-orange-100",
    text: "text-orange-800",
    label: "Warning",
    icon: "⚠",
  },
  CRITICAL: {
    bg: "bg-red-100",
    text: "text-red-800",
    label: "Critical",
    icon: "✗",
  },
  UNKNOWN: {
    bg: "bg-gray-100",
    text: "text-gray-600",
    label: "Unknown",
    icon: "?",
  },
  NOT_SCORED: {
    bg: "bg-gray-50",
    text: "text-gray-400",
    label: "Not Scored",
    icon: "⏳",
  },
};

function statusBadge(status) {
  const s = STATUS_STYLES[status] || STATUS_STYLES.UNKNOWN;
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${s.bg} ${s.text}">${s.icon} ${s.label}</span>`;
}

function statusDot(status) {
  const colors = {
    HEALTHY: "bg-green-500",
    DEGRADED: "bg-yellow-500",
    WARNING: "bg-orange-500",
    CRITICAL: "bg-red-500",
    UNKNOWN: "bg-gray-400",
    NOT_SCORED: "bg-gray-300",
  };
  return `<span class="inline-block w-2.5 h-2.5 rounded-full ${colors[status] || colors.UNKNOWN} ${status !== "NOT_SCORED" ? "pulse-dot" : ""}"></span>`;
}

// ---------------------------------------------------------------------------
// Data Fetching
// ---------------------------------------------------------------------------

async function fetchData() {
  if (fetchInProgress) return;
  fetchInProgress = true;
  const spinner = document.getElementById("refresh-spinner");
  if (spinner) spinner.classList.remove("hidden");

  try {
    const resp = await fetch("/dashboard/health-checks/data");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    lastData = data;
    updateUI(data);
  } catch (err) {
    console.error("Failed to fetch health check data:", err);
  } finally {
    fetchInProgress = false;
    if (spinner) spinner.classList.add("hidden");
    setText("last-refresh", new Date().toLocaleTimeString());
  }
}

// ---------------------------------------------------------------------------
// UI Updates
// ---------------------------------------------------------------------------

function updateUI(data) {
  const missions = data.missions || [];
  const filter = document.getElementById("status-filter")?.value || "all";

  // Compute totals
  let totalHC = 0;
  let totalScored = 0;
  missions.forEach((m) => {
    totalHC += m.health_check_count;
    totalScored += m.scored_count;
  });

  setText("stat-missions", missions.length);
  setText("stat-total-hc", totalHC);
  setText("stat-scored", totalScored);
  setText("stat-not-scored", totalHC - totalScored);

  const container = document.getElementById("missions-container");
  if (!container) return;

  if (missions.length === 0) {
    container.innerHTML = `
      <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
        <p class="text-gray-400 text-sm">No active missions found.</p>
        <p class="text-gray-400 text-xs mt-1">Activate a mission from the Manager app to see health checks here.</p>
      </div>`;
    return;
  }

  container.innerHTML = missions.map((m) => renderMission(m, filter)).join("");
}

function renderMission(mission, filter) {
  const hcs = mission.health_checks || [];
  const filtered =
    filter === "all" ? hcs : hcs.filter((hc) => hc.status === filter);
  const missionKey = `${mission.manager_id}:${mission.user_id}:${mission.mission_id}`;

  return `
    <div class="bg-white rounded-lg shadow-sm border border-gray-200 mb-4">
      <!-- Mission Header -->
      <div class="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h2 class="text-sm font-semibold text-gray-900">${escapeHtml(mission.mission_name)}</h2>
          <p class="text-xs text-gray-500">
            ${escapeHtml(mission.manager_id)} : ${escapeHtml(mission.user_id)}
            · Activated ${timeAgo(mission.activated_at)}
          </p>
        </div>
        <div class="flex items-center space-x-3 text-xs">
          <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
            ${mission.scored_count} / ${mission.health_check_count} scored
          </span>
          <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
            ${mission.alert_rule_count} alert rules
          </span>
        </div>
      </div>

      <!-- Health Check Table -->
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-gray-50 border-b border-gray-200">
            <tr>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase w-8"></th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Health Check</th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Last Scored</th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Data Time</th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Depends On</th>
              <th class="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Rules</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            ${
              filtered.length === 0
                ? `<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400 text-xs">No health checks match the selected filter</td></tr>`
                : filtered
                    .map((hc) => renderHealthCheckRow(hc, missionKey))
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderHealthCheckRow(hc, missionKey) {
  const rowId = `${missionKey}:${hc.id}`;
  const isExpanded = expandedRows.has(rowId);

  // Main row
  let html = `
    <tr class="expand-row transition-colors" onclick="toggleRow('${escapeHtml(rowId)}')">
      <td class="px-4 py-2 text-gray-400">
        <svg class="w-4 h-4 transition-transform ${isExpanded ? "rotate-90" : ""}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
        </svg>
      </td>
      <td class="px-4 py-2">${statusBadge(hc.status)}</td>
      <td class="px-4 py-2">
        <p class="font-medium text-gray-900 text-xs">${escapeHtml(hc.prettyName)}</p>
        <p class="text-[11px] text-gray-500 font-mono">${escapeHtml(hc.id)}</p>
      </td>
      <td class="px-4 py-2 text-xs ${hc.scored ? "text-gray-700" : "text-gray-400"}">
        ${hc.scored ? timeAgo(hc.scoredAt) : "never"}
      </td>
      <td class="px-4 py-2 text-xs text-gray-500">
        ${hc.sensorDataTimestamp ? shortTime(hc.sensorDataTimestamp) : "—"}
      </td>
      <td class="px-4 py-2">
        ${hc.sensorDependencies
          .map(
            (s) =>
              `<span class="inline-block text-[11px] font-mono bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded mr-1 mb-0.5">${escapeHtml(s)}</span>`,
          )
          .join("")}
      </td>
      <td class="px-4 py-2 text-center text-xs text-gray-500">${hc.ruleCount}</td>
    </tr>`;

  // Detail panel (expandable)
  html += `
    <tr class="detail-panel ${isExpanded ? "open" : ""}" id="detail-${CSS.escape(rowId)}">
      <td colspan="7" class="px-4 py-3 bg-gray-50 border-t border-gray-100">
        ${renderDetailPanel(hc)}
      </td>
    </tr>`;

  return html;
}

function renderDetailPanel(hc) {
  let html = `
    <div class="space-y-3">
      <!-- Description -->
      <div>
        <p class="text-xs text-gray-500">${escapeHtml(hc.prettyDesc)}</p>
        <div class="flex items-center space-x-4 mt-1 text-[11px] text-gray-400">
          <span>Evaluation: <strong class="text-gray-600">${hc.ruleEvaluation}</strong></span>
          <span>Default: <strong class="text-gray-600">${hc.defaultStatus}</strong></span>
          <span>Staleness: <strong class="text-gray-600">${hc.stalenessThresholdSeconds}s</strong></span>
        </div>
      </div>`;

  // Rule results (if scored)
  if (hc.ruleResults && hc.ruleResults.length > 0) {
    html += `
      <div>
        <p class="text-xs font-semibold text-gray-700 mb-1">Rule Evaluation Results</p>
        <div class="space-y-2">
          ${hc.ruleResults.map((rr, idx) => renderRuleResult(rr, idx)).join("")}
        </div>
      </div>`;
  } else if (!hc.scored) {
    html += `
      <div class="bg-yellow-50 border border-yellow-200 rounded-md px-3 py-2">
        <p class="text-xs text-yellow-800">
          <strong>⏳ Not yet scored.</strong> The sensor data required by this health check 
          (${hc.sensorDependencies.map((s) => `<code class="bg-yellow-100 px-1 rounded">${escapeHtml(s)}</code>`).join(", ")})
          has not been received yet. Ensure the publisher is sending data for these sensors.
        </p>
      </div>`;
  }

  html += "</div>";
  return html;
}

function renderRuleResult(rr, idx) {
  const matched = rr.ruleMatched;
  const borderColor = matched ? "border-l-blue-500" : "border-l-gray-300";
  const bgColor = matched ? "bg-blue-50" : "bg-white";

  let html = `
    <div class="border rounded-md ${bgColor} border-l-4 ${borderColor} px-3 py-2">
      <div class="flex items-center justify-between mb-1">
        <span class="text-[11px] font-medium text-gray-700">
          Rule ${idx + 1} · ${rr.conditionLogic}
          ${matched ? `→ <span class="font-bold">${rr.resultStatus}</span>` : ""}
        </span>
        <span class="text-[11px] ${matched ? "text-blue-600 font-medium" : "text-gray-400"}">
          ${matched ? "✓ Matched" : "✗ Not matched"}
        </span>
      </div>`;

  // Condition details
  if (rr.conditionResults && rr.conditionResults.length > 0) {
    html += `<table class="w-full text-[11px]">
      <thead>
        <tr class="text-gray-500">
          <th class="text-left py-0.5 pr-2 font-medium">Sensor.Field</th>
          <th class="text-left py-0.5 pr-2 font-medium">Actual</th>
          <th class="text-left py-0.5 pr-2 font-medium">Operator</th>
          <th class="text-left py-0.5 pr-2 font-medium">Expected</th>
          <th class="text-center py-0.5 font-medium">Pass</th>
        </tr>
      </thead>
      <tbody>
        ${rr.conditionResults
          .map((cr) => {
            const passClass = cr.passed ? "text-green-600" : "text-red-500";
            const passIcon = cr.passed ? "✓" : "✗";
            const actualDisplay =
              cr.actualValue !== null && cr.actualValue !== undefined
                ? String(cr.actualValue)
                : '<span class="text-gray-300 italic">null</span>';
            return `
            <tr>
              <td class="py-0.5 pr-2 font-mono text-gray-700">${escapeHtml(cr.sensorId)}.${escapeHtml(cr.fieldId)}</td>
              <td class="py-0.5 pr-2 font-mono font-medium text-gray-900">${actualDisplay}</td>
              <td class="py-0.5 pr-2 text-gray-500">${escapeHtml(cr.operator)}</td>
              <td class="py-0.5 pr-2 font-mono text-gray-700">${escapeHtml(String(cr.expectedValue))}</td>
              <td class="py-0.5 text-center ${passClass} font-bold">${passIcon}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>`;
  }

  html += "</div>";
  return html;
}

// ---------------------------------------------------------------------------
// Interaction
// ---------------------------------------------------------------------------

function toggleRow(rowId) {
  if (expandedRows.has(rowId)) {
    expandedRows.delete(rowId);
  } else {
    expandedRows.add(rowId);
  }
  // Re-render with current data
  if (lastData) {
    updateUI(lastData);
  }
}

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

function startPolling() {
  fetchData();
  pollTimer = setInterval(() => {
    const autoRefresh = document.getElementById("auto-refresh");
    if (autoRefresh && autoRefresh.checked) {
      fetchData();
    }
  }, POLL_INTERVAL_MS);
}

// Filter change handler
document.addEventListener("DOMContentLoaded", () => {
  startPolling();

  const filter = document.getElementById("status-filter");
  if (filter) {
    filter.addEventListener("change", () => {
      if (lastData) updateUI(lastData);
    });
  }
});
