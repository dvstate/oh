/**
 * Odyssey Health Server — Queue Inspector
 * Polls /dashboard/queue/data to display the contents of the sensor_data_queue.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const POLL_INTERVAL_MS = 5000;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let pollTimer = null;
let currentOffset = 0;
let currentPageSize = 50;
let lastQueueLength = 0;
let fetchInProgress = false;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format a number with locale-aware commas. */
function fmtNum(n) {
  if (n === null || n === undefined) return "—";
  return Number(n).toLocaleString();
}

/** Set text content of an element by ID safely. */
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text ?? "—";
}

/** Escape HTML to prevent XSS. */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  const div = document.createElement("div");
  div.textContent = String(str);
  return div.innerHTML;
}

/** Pretty-print a JS object as compact JSON for table cells. */
function compactJson(obj) {
  if (!obj || (typeof obj === "object" && Object.keys(obj).length === 0)) {
    return '<span class="text-gray-300">{ }</span>';
  }
  try {
    const s = JSON.stringify(obj, null, 2);
    return `<pre class="json-preview">${escapeHtml(s)}</pre>`;
  } catch {
    return escapeHtml(String(obj));
  }
}

/** Format an ISO timestamp into a short readable form. */
function shortTime(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

/** Format an ISO timestamp to relative "X ago" string. */
function timeAgo(iso) {
  if (!iso) return "";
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
    return "";
  }
}

// ---------------------------------------------------------------------------
// Data Fetching
// ---------------------------------------------------------------------------

async function fetchQueueData() {
  if (fetchInProgress) return;
  fetchInProgress = true;

  const spinner = document.getElementById("refresh-spinner");
  if (spinner) spinner.classList.remove("hidden");

  try {
    const url = `/dashboard/queue/data?offset=${currentOffset}&count=${currentPageSize}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    lastQueueLength = data.queue_length || 0;
    updateUI(data);
  } catch (err) {
    console.error("Failed to fetch queue data:", err);
  } finally {
    fetchInProgress = false;
    if (spinner) spinner.classList.add("hidden");
    setText("last-refresh", new Date().toLocaleTimeString());
  }
}

async function clearQueue() {
  try {
    const resp = await fetch("/dashboard/queue/clear", { method: "POST" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    console.log(`Queue cleared: ${data.cleared} items removed`);
    currentOffset = 0;
    await fetchQueueData();
  } catch (err) {
    console.error("Failed to clear queue:", err);
    alert("Failed to clear queue. Check the console for details.");
  }
}

// ---------------------------------------------------------------------------
// UI Updates
// ---------------------------------------------------------------------------

function updateUI(data) {
  const queueLength = data.queue_length || 0;
  const items = data.items || [];
  const oldest = data.oldest_item;

  // --- Stats cards ---
  const lengthEl = document.getElementById("stat-queue-length");
  if (lengthEl) {
    lengthEl.textContent = fmtNum(queueLength);
    // Color code
    lengthEl.className = "text-3xl font-bold mt-1 ";
    if (queueLength > 50000) lengthEl.className += "text-red-600";
    else if (queueLength > 10000) lengthEl.className += "text-yellow-600";
    else if (queueLength > 1000) lengthEl.className += "text-yellow-500";
    else if (queueLength === 0) lengthEl.className += "text-gray-400";
    else lengthEl.className += "text-gray-900";
  }

  // Page info
  if (items.length > 0) {
    const from = currentOffset + 1;
    const to = currentOffset + items.length;
    setText("stat-page-info", `${fmtNum(from)} – ${fmtNum(to)}`);
  } else {
    setText("stat-page-info", "empty");
  }

  // Oldest item
  if (oldest) {
    setText("stat-oldest-sensor", oldest.SensorId || "—");
    const timeStr = oldest.Time ? shortTime(oldest.Time) : "—";
    const ago = oldest.Time ? timeAgo(oldest.Time) : "";
    setText("stat-oldest-time", ago ? `${timeStr} (${ago})` : timeStr);
  } else {
    setText("stat-oldest-sensor", "—");
    setText("stat-oldest-time", "—");
  }

  // --- Pagination buttons ---
  updatePaginationButtons(queueLength);

  // --- Table ---
  const tbody = document.getElementById("queue-table-body");
  if (!tbody) return;

  if (items.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="px-4 py-8 text-center text-gray-400">Queue is empty</td></tr>';
    return;
  }

  tbody.innerHTML = items
    .map((item) => {
      const pos = item._queue_position ?? "?";
      const parseError = item._parse_error;

      if (parseError) {
        return `
          <tr class="hover:bg-red-50">
            <td class="px-3 py-2 text-xs text-gray-400 font-mono">${escapeHtml(pos)}</td>
            <td colspan="4" class="px-3 py-2 text-xs text-red-500">
              Parse error: ${escapeHtml(parseError)}
              <br><span class="text-gray-400">${escapeHtml(item._raw_preview || "")}</span>
            </td>
          </tr>`;
      }

      return `
        <tr class="hover:bg-gray-50 transition-colors">
          <td class="px-3 py-2 text-xs text-gray-400 font-mono align-top">${escapeHtml(pos)}</td>
          <td class="px-3 py-2 text-xs font-mono font-medium text-gray-900 align-top">${escapeHtml(item.SensorId || "—")}</td>
          <td class="px-3 py-2 text-xs text-gray-600 align-top whitespace-nowrap">
            ${escapeHtml(shortTime(item.Time))}
            <span class="text-gray-400 text-[10px] block">${escapeHtml(timeAgo(item.Time))}</span>
          </td>
          <td class="px-3 py-2 align-top">${compactJson(item.Tags)}</td>
          <td class="px-3 py-2 align-top">${compactJson(item.Fields)}</td>
        </tr>`;
    })
    .join("");
}

function updatePaginationButtons(queueLength) {
  const btnFirst = document.getElementById("btn-first");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnLast = document.getElementById("btn-last");
  const pageNum = document.getElementById("page-num");

  const currentPage = Math.floor(currentOffset / currentPageSize) + 1;
  const totalPages = Math.max(1, Math.ceil(queueLength / currentPageSize));

  if (pageNum) pageNum.textContent = `${currentPage} / ${totalPages}`;

  if (btnFirst) btnFirst.disabled = currentOffset === 0;
  if (btnPrev) btnPrev.disabled = currentOffset === 0;
  if (btnNext)
    btnNext.disabled = currentOffset + currentPageSize >= queueLength;
  if (btnLast)
    btnLast.disabled = currentOffset + currentPageSize >= queueLength;
}

// ---------------------------------------------------------------------------
// Pagination Handlers
// ---------------------------------------------------------------------------

function goFirst() {
  currentOffset = 0;
  fetchQueueData();
}

function goPrev() {
  currentOffset = Math.max(0, currentOffset - currentPageSize);
  fetchQueueData();
}

function goNext() {
  if (currentOffset + currentPageSize < lastQueueLength) {
    currentOffset += currentPageSize;
    fetchQueueData();
  }
}

function goLast() {
  if (lastQueueLength > 0) {
    currentOffset =
      Math.floor((lastQueueLength - 1) / currentPageSize) * currentPageSize;
    fetchQueueData();
  }
}

// ---------------------------------------------------------------------------
// Clear Queue Modal
// ---------------------------------------------------------------------------

function showClearModal() {
  const modal = document.getElementById("clear-modal");
  const countEl = document.getElementById("modal-count");
  if (countEl) countEl.textContent = fmtNum(lastQueueLength);
  if (modal) modal.classList.remove("hidden");
}

function hideClearModal() {
  const modal = document.getElementById("clear-modal");
  if (modal) modal.classList.add("hidden");
}

function confirmClear() {
  hideClearModal();
  clearQueue();
}

// ---------------------------------------------------------------------------
// Polling
// ---------------------------------------------------------------------------

function startPolling() {
  fetchQueueData();
  pollTimer = setInterval(() => {
    const autoRefresh = document.getElementById("auto-refresh");
    if (autoRefresh && autoRefresh.checked) {
      fetchQueueData();
    }
  }, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

// ---------------------------------------------------------------------------
// Event Binding
// ---------------------------------------------------------------------------

function bindEvents() {
  // Pagination
  document.getElementById("btn-first")?.addEventListener("click", goFirst);
  document.getElementById("btn-prev")?.addEventListener("click", goPrev);
  document.getElementById("btn-next")?.addEventListener("click", goNext);
  document.getElementById("btn-last")?.addEventListener("click", goLast);

  // Page size
  document.getElementById("page-size")?.addEventListener("change", (e) => {
    currentPageSize = parseInt(e.target.value, 10) || 50;
    currentOffset = 0;
    fetchQueueData();
  });

  // Clear queue
  document
    .getElementById("btn-clear")
    ?.addEventListener("click", showClearModal);
  document
    .getElementById("modal-cancel")
    ?.addEventListener("click", hideClearModal);
  document
    .getElementById("modal-confirm")
    ?.addEventListener("click", confirmClear);

  // Close modal on backdrop click
  document.getElementById("clear-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "clear-modal") hideClearModal();
  });
}

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  startPolling();
});
