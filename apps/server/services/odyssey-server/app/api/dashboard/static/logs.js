/**
 * Odyssey Health Server - Log Viewer
 * Fetches logs from /devtools/logs and renders them in a table with grouping support.
 */

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let currentView = "flat"; // "flat" or "grouped"
let autoRefreshTimer = null;
let debounceTimer = null;
let lastLogs = [];

// ---------------------------------------------------------------------------
// Level colors
// ---------------------------------------------------------------------------
const LEVEL_COLORS = {
  CRITICAL: {
    bg: "bg-red-100",
    text: "text-red-800",
    border: "border-red-200",
  },
  ERROR: { bg: "bg-red-50", text: "text-red-700", border: "border-red-100" },
  WARNING: {
    bg: "bg-yellow-50",
    text: "text-yellow-700",
    border: "border-yellow-100",
  },
  INFO: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-100" },
  DEBUG: { bg: "bg-gray-50", text: "text-gray-500", border: "border-gray-100" },
};

const LEVEL_BADGE = {
  CRITICAL: "bg-red-600 text-white",
  ERROR: "bg-red-500 text-white",
  WARNING: "bg-yellow-500 text-white",
  INFO: "bg-blue-500 text-white",
  DEBUG: "bg-gray-400 text-white",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function formatTimestamp(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    const ms = String(d.getMilliseconds()).padStart(3, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${ms}`;
  } catch {
    return iso;
  }
}

function formatFullTimestamp(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

// ---------------------------------------------------------------------------
// Data Fetching
// ---------------------------------------------------------------------------

async function fetchLogs() {
  const level = document.getElementById("filter-level").value;
  const loggerName = document.getElementById("filter-logger").value.trim();
  const search = document.getElementById("filter-search").value.trim();
  const limit = document.getElementById("filter-limit").value;

  const params = new URLSearchParams();
  params.set("limit", limit);
  if (level) params.set("level", level);
  if (loggerName) params.set("logger_name", loggerName);
  if (search) params.set("search", search);

  const statusEl = document.getElementById("log-status");
  if (statusEl) statusEl.textContent = "Loading…";

  try {
    const resp = await fetch(`/devtools/logs?${params.toString()}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    lastLogs = data.logs || [];

    if (statusEl) {
      statusEl.textContent = `${lastLogs.length} of ${data.total_in_buffer} entries • ${new Date().toLocaleTimeString()}`;
    }

    renderCurrentView();
  } catch (err) {
    console.error("Failed to fetch logs:", err);
    if (statusEl) statusEl.textContent = `Error: ${err.message}`;
  }
}

function debounceFetch() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(fetchLogs, 400);
}

// ---------------------------------------------------------------------------
// View Toggling
// ---------------------------------------------------------------------------

function setView(view) {
  currentView = view;
  const btnFlat = document.getElementById("btn-flat");
  const btnGrouped = document.getElementById("btn-grouped");
  const flatContainer = document.getElementById("log-container");
  const groupedContainer = document.getElementById("grouped-container");

  if (view === "flat") {
    btnFlat.className =
      "text-xs px-2 py-1 rounded border border-primary-500 bg-primary-50 text-primary-700 font-medium";
    btnGrouped.className =
      "text-xs px-2 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-50";
    flatContainer.classList.remove("hidden");
    groupedContainer.classList.add("hidden");
  } else {
    btnGrouped.className =
      "text-xs px-2 py-1 rounded border border-primary-500 bg-primary-50 text-primary-700 font-medium";
    btnFlat.className =
      "text-xs px-2 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-50";
    flatContainer.classList.add("hidden");
    groupedContainer.classList.remove("hidden");
  }

  renderCurrentView();
}

function renderCurrentView() {
  if (currentView === "flat") {
    renderFlatView(lastLogs);
  } else {
    renderGroupedView(lastLogs);
  }
}

// ---------------------------------------------------------------------------
// Flat (Chronological) View
// ---------------------------------------------------------------------------

function renderFlatView(logs) {
  const tbody = document.getElementById("log-table-body");
  if (!tbody) return;

  if (logs.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4" class="px-3 py-8 text-center text-gray-400 text-sm">No log entries found</td></tr>';
    return;
  }

  tbody.innerHTML = logs
    .map((log) => {
      const colors = LEVEL_COLORS[log.level] || LEVEL_COLORS.DEBUG;
      const badge = LEVEL_BADGE[log.level] || LEVEL_BADGE.DEBUG;
      return `
        <tr class="log-row border-b border-gray-100 ${colors.bg}">
          <td class="px-3 py-1 text-gray-500 whitespace-nowrap" title="${escapeHtml(formatFullTimestamp(log.timestamp))}">${formatTimestamp(log.timestamp)}</td>
          <td class="px-3 py-1"><span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${badge}">${log.level}</span></td>
          <td class="px-3 py-1 ${colors.text} truncate max-w-[160px]" title="${escapeHtml(log.logger_name)}">${escapeHtml(log.logger_name)}</td>
          <td class="px-3 py-1 text-gray-800 break-words">${escapeHtml(log.message)}</td>
        </tr>`;
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Grouped View
// ---------------------------------------------------------------------------

function renderGroupedView(logs) {
  const container = document.getElementById("grouped-container");
  if (!container) return;

  if (logs.length === 0) {
    container.innerHTML =
      '<p class="text-center text-gray-400 text-sm py-8">No log entries found</p>';
    return;
  }

  // Group by logger_name
  const groups = {};
  logs.forEach((log) => {
    const name = log.logger_name || "unknown";
    if (!groups[name]) {
      groups[name] = {
        logs: [],
        counts: { CRITICAL: 0, ERROR: 0, WARNING: 0, INFO: 0, DEBUG: 0 },
      };
    }
    groups[name].logs.push(log);
    if (log.level in groups[name].counts) {
      groups[name].counts[log.level]++;
    }
  });

  // Sort groups by name
  const sortedNames = Object.keys(groups).sort();

  container.innerHTML = sortedNames
    .map((name) => {
      const group = groups[name];
      const countBadges = Object.entries(group.counts)
        .filter(([, count]) => count > 0)
        .map(([level, count]) => {
          const badge = LEVEL_BADGE[level] || LEVEL_BADGE.DEBUG;
          return `<span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${badge}">${count} ${level}</span>`;
        })
        .join(" ");

      const rows = group.logs
        .map((log) => {
          const colors = LEVEL_COLORS[log.level] || LEVEL_COLORS.DEBUG;
          const badge = LEVEL_BADGE[log.level] || LEVEL_BADGE.DEBUG;
          return `
            <tr class="log-row border-b border-gray-50 ${colors.bg}">
              <td class="px-3 py-1 text-gray-500 whitespace-nowrap text-xs font-mono" title="${escapeHtml(formatFullTimestamp(log.timestamp))}">${formatTimestamp(log.timestamp)}</td>
              <td class="px-3 py-1"><span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${badge}">${log.level}</span></td>
              <td class="px-3 py-1 text-gray-800 text-xs font-mono break-words">${escapeHtml(log.message)}</td>
            </tr>`;
        })
        .join("");

      return `
        <details class="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden" open>
          <summary class="px-4 py-3 cursor-pointer hover:bg-gray-50 flex items-center justify-between">
            <div class="flex items-center space-x-2">
              <span class="font-mono text-sm font-medium text-gray-900">${escapeHtml(name)}</span>
              <span class="text-xs text-gray-400">(${group.logs.length} entries)</span>
            </div>
            <div class="flex items-center space-x-1">${countBadges}</div>
          </summary>
          <div class="overflow-x-auto max-h-96 overflow-y-auto border-t border-gray-200">
            <table class="w-full text-xs font-mono">
              <thead class="bg-gray-50 border-b border-gray-200 sticky top-0">
                <tr>
                  <th class="px-3 py-1.5 text-left text-xs font-medium text-gray-500 uppercase w-32">Time</th>
                  <th class="px-3 py-1.5 text-left text-xs font-medium text-gray-500 uppercase w-20">Level</th>
                  <th class="px-3 py-1.5 text-left text-xs font-medium text-gray-500 uppercase">Message</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </details>`;
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Auto-refresh
// ---------------------------------------------------------------------------

function toggleAutoRefresh() {
  const checked = document.getElementById("auto-refresh").checked;
  if (checked) {
    autoRefreshTimer = setInterval(fetchLogs, 5000);
  } else {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
  fetchLogs();
});
