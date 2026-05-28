/**
 * Publisher Simulator - Frontend Application
 * Handles UI interactions and API communication for the publisher simulator.
 */

// ============================================================================
// State
// ============================================================================

let state = {
  config: {
    serverUrl: "http://localhost:8000",
    publisherId: "data_simulator",
    publishRateHz: 1.0,
    sensors: [],
  },
  isRunning: false,
  publishedCount: 0,
  errorCount: 0,
  filterText: "",
};

let statusPollingInterval = null;

// ============================================================================
// Initialization
// ============================================================================

document.addEventListener("DOMContentLoaded", async () => {
  console.log("Publisher Simulator initialized");

  // Load initial config from server
  await loadConfigFromServer();

  // Start status polling
  startStatusPolling();

  // Update UI
  renderSensorsTable();
  updateUIFromState();
});

// ============================================================================
// API Functions
// ============================================================================

async function apiCall(endpoint, method = "GET", body = null) {
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
    },
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(`/api${endpoint}`, options);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "API error");
    }

    return data;
  } catch (error) {
    console.error(`API error (${endpoint}):`, error);
    throw error;
  }
}

async function loadConfigFromServer() {
  try {
    const config = await apiCall("/config");
    state.config = config;
    updateUIFromState();
    renderSensorsTable();
  } catch (error) {
    console.error("Failed to load config:", error);
  }
}

async function fetchStatus() {
  try {
    const status = await apiCall("/status");
    state.isRunning = status.isRunning;
    state.publishedCount = status.publishedCount;
    state.errorCount = status.errorCount;
    updateStatusUI(status);
  } catch (error) {
    console.error("Failed to fetch status:", error);
    updateConnectionStatus(false);
  }
}

function startStatusPolling() {
  // Poll every second
  statusPollingInterval = setInterval(fetchStatus, 1000);
  // Initial fetch
  fetchStatus();
}

function stopStatusPolling() {
  if (statusPollingInterval) {
    clearInterval(statusPollingInterval);
    statusPollingInterval = null;
  }
}

// ============================================================================
// UI Update Functions
// ============================================================================

function updateUIFromState() {
  document.getElementById("server-url").value =
    state.config.serverUrl || "http://localhost:8000";
  document.getElementById("publisher-id").value =
    state.config.publisherId || "data_simulator";
  document.getElementById("publish-rate").value =
    state.config.publishRateHz || 1;
  document.getElementById("publish-rate-slider").value = Math.min(
    state.config.publishRateHz || 1,
    10,
  );
}

function updateStatusUI(status) {
  // Update connection status
  updateConnectionStatus(true, status.isRunning);

  // Update counts
  document.getElementById("published-count").textContent =
    status.publishedCount.toLocaleString();
  document.getElementById("error-count").textContent =
    status.errorCount.toLocaleString();

  // Update button state
  updateToggleButton(status.isRunning);
}

function updateConnectionStatus(connected, running = false) {
  const dot = document.getElementById("connection-dot");
  const text = document.getElementById("connection-text");

  if (!connected) {
    dot.className = "w-2.5 h-2.5 rounded-full bg-gray-400";
    text.textContent = "Disconnected";
  } else if (running) {
    dot.className = "w-2.5 h-2.5 rounded-full bg-green-500 status-dot";
    text.textContent = "Publishing";
  } else {
    dot.className = "w-2.5 h-2.5 rounded-full bg-blue-500";
    text.textContent = "Connected";
  }
}

function updateToggleButton(isRunning) {
  const btn = document.getElementById("toggle-btn");
  const playIcon = document.getElementById("play-icon");
  const stopIcon = document.getElementById("stop-icon");
  const text = document.getElementById("toggle-text");

  if (isRunning) {
    btn.className =
      "px-4 py-2 rounded-lg font-medium text-white bg-red-600 hover:bg-red-700 transition-colors flex items-center space-x-2";
    playIcon.classList.add("hidden");
    stopIcon.classList.remove("hidden");
    text.textContent = "Stop";
  } else {
    btn.className =
      "px-4 py-2 rounded-lg font-medium text-white bg-green-600 hover:bg-green-700 transition-colors flex items-center space-x-2";
    playIcon.classList.remove("hidden");
    stopIcon.classList.add("hidden");
    text.textContent = "Start";
  }
}

function updateRateDisplay(value) {
  document.getElementById("publish-rate").value = value;
}

// ============================================================================
// Sensors Table
// ============================================================================

function renderSensorsTable() {
  const tbody = document.getElementById("sensors-table");
  const noSensorsRow = document.getElementById("no-sensors-row");
  const sensorCount = document.getElementById("sensor-count");

  // Clear existing rows except the no-sensors placeholder
  const existingRows = tbody.querySelectorAll("tr:not(#no-sensors-row)");
  existingRows.forEach((row) => row.remove());

  const sensors = state.config.sensors || [];
  const filteredSensors = filterSensorsList(sensors, state.filterText);

  // Update sensor count
  sensorCount.textContent = `(${sensors.length} sensors)`;

  if (sensors.length === 0) {
    noSensorsRow.style.display = "";
    return;
  }

  noSensorsRow.style.display = "none";

  // Build rows - one row per sensor/field combination
  filteredSensors.forEach((sensor, sensorIndex) => {
    sensor.fields.forEach((field, fieldIndex) => {
      const row = createSensorFieldRow(
        sensor,
        sensorIndex,
        field,
        fieldIndex,
        fieldIndex === 0,
      );
      tbody.appendChild(row);
    });
  });
}

function createSensorFieldRow(
  sensor,
  sensorIndex,
  field,
  fieldIndex,
  isFirstField,
) {
  const row = document.createElement("tr");
  row.className = "sensor-row";
  row.dataset.sensorId = sensor.sensorId;
  row.dataset.fieldId = field.fieldId;

  // Enable checkbox (only on first field of sensor)
  const checkboxCell = document.createElement("td");
  checkboxCell.className = "px-4 py-3";
  if (isFirstField) {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = sensor.enabled;
    checkbox.className =
      "rounded border-gray-300 text-primary-600 focus:ring-primary-500";
    checkbox.onchange = () =>
      toggleSensorEnabled(sensor.sensorId, checkbox.checked);
    checkboxCell.appendChild(checkbox);
  }
  row.appendChild(checkboxCell);

  // Sensor ID (only on first field)
  const sensorIdCell = document.createElement("td");
  sensorIdCell.className = "px-4 py-3 text-sm font-medium text-gray-900";
  if (isFirstField) {
    sensorIdCell.textContent = sensor.sensorId;
    if (!sensor.enabled) {
      sensorIdCell.classList.add("text-gray-400");
    }
  }
  row.appendChild(sensorIdCell);

  // Field ID
  const fieldIdCell = document.createElement("td");
  fieldIdCell.className = "px-4 py-3 text-sm text-gray-600";
  fieldIdCell.textContent = field.fieldId;
  if (!sensor.enabled) {
    fieldIdCell.classList.add("text-gray-400");
  }
  row.appendChild(fieldIdCell);

  // Value input
  const valueCell = document.createElement("td");
  valueCell.className = "px-4 py-3";
  const valueInput = createValueInput(sensor, field);
  valueCell.appendChild(valueInput);
  row.appendChild(valueCell);

  // Type
  const typeCell = document.createElement("td");
  typeCell.className = "px-4 py-3 text-sm text-gray-500";
  typeCell.innerHTML = `<span class="px-2 py-1 bg-gray-100 rounded text-xs font-mono">${field.type}</span>`;
  row.appendChild(typeCell);

  // Tags (only on first field)
  const tagsCell = document.createElement("td");
  tagsCell.className = "px-4 py-3 text-sm text-gray-500";
  if (isFirstField && sensor.tags && Object.keys(sensor.tags).length > 0) {
    const tagsStr = Object.entries(sensor.tags)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
    tagsCell.textContent = tagsStr;
  }
  row.appendChild(tagsCell);

  return row;
}

function createValueInput(sensor, field) {
  const container = document.createElement("div");
  container.className = "flex items-center";

  const type = (field.type || "string").toLowerCase();

  if (type === "bool" || type === "boolean") {
    // Toggle switch for booleans
    const label = document.createElement("label");
    label.className = "relative inline-flex items-center cursor-pointer";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = field.value === true;
    input.disabled = !sensor.enabled;
    input.className = "sr-only peer";
    input.onchange = () =>
      updateFieldValue(sensor.sensorId, field.fieldId, input.checked);

    const toggle = document.createElement("div");
    toggle.className =
      "w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600";

    label.appendChild(input);
    label.appendChild(toggle);
    container.appendChild(label);
  } else if (type === "array" || type === "list") {
    // Array display with edit button
    const display = document.createElement("span");
    display.className = "text-sm text-gray-600 font-mono truncate max-w-32";
    const arrayStr = JSON.stringify(field.value || []);
    display.textContent =
      arrayStr.length > 30 ? arrayStr.substring(0, 27) + "..." : arrayStr;
    display.title = arrayStr;
    container.appendChild(display);

    const editBtn = document.createElement("button");
    editBtn.className =
      "ml-2 px-2 py-1 text-xs text-primary-600 hover:bg-primary-50 rounded";
    editBtn.textContent = "Edit";
    editBtn.disabled = !sensor.enabled;
    editBtn.onclick = () =>
      editArrayValue(sensor.sensorId, field.fieldId, field.value);
    container.appendChild(editBtn);
  } else {
    // Number/string input
    const input = document.createElement("input");
    input.type =
      type === "int" ||
      type === "integer" ||
      type === "float" ||
      type === "double" ||
      type === "number"
        ? "number"
        : "text";
    input.value = field.value ?? "";
    input.disabled = !sensor.enabled;
    input.step = type === "float" || type === "double" ? "0.01" : "1";
    input.className =
      "w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 disabled:text-gray-400";

    // Debounced update
    let timeout;
    input.oninput = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        let value = input.value;
        if (type === "int" || type === "integer") {
          value = parseInt(value) || 0;
        } else if (type === "float" || type === "double" || type === "number") {
          value = parseFloat(value) || 0;
        }
        updateFieldValue(sensor.sensorId, field.fieldId, value);
      }, 300);
    };

    container.appendChild(input);
  }

  return container;
}

function filterSensorsList(sensors, filterText) {
  if (!filterText) return sensors;

  const lower = filterText.toLowerCase();
  return sensors.filter(
    (sensor) =>
      sensor.sensorId.toLowerCase().includes(lower) ||
      sensor.fields.some((f) => f.fieldId.toLowerCase().includes(lower)),
  );
}

function filterSensors(filterText) {
  state.filterText = filterText;
  renderSensorsTable();
}

// ============================================================================
// Sensor Actions
// ============================================================================

async function toggleSensorEnabled(sensorId, enabled) {
  try {
    await apiCall(`/sensors/${sensorId}/enabled`, "PUT", { enabled });

    // Update local state
    const sensor = state.config.sensors.find((s) => s.sensorId === sensorId);
    if (sensor) {
      sensor.enabled = enabled;
    }

    renderSensorsTable();
  } catch (error) {
    showToast("Failed to update sensor: " + error.message, true);
  }
}

async function updateFieldValue(sensorId, fieldId, value) {
  try {
    await apiCall(`/sensors/${sensorId}/field/${fieldId}`, "PUT", { value });

    // Update local state
    const sensor = state.config.sensors.find((s) => s.sensorId === sensorId);
    if (sensor) {
      const field = sensor.fields.find((f) => f.fieldId === fieldId);
      if (field) {
        field.value = value;
      }
    }
  } catch (error) {
    showToast("Failed to update field: " + error.message, true);
  }
}

function editArrayValue(sensorId, fieldId, currentValue) {
  const newValue = prompt(
    "Enter array value (JSON format):",
    JSON.stringify(currentValue || []),
  );
  if (newValue !== null) {
    try {
      const parsed = JSON.parse(newValue);
      if (Array.isArray(parsed)) {
        updateFieldValue(sensorId, fieldId, parsed);
        renderSensorsTable();
      } else {
        showToast("Value must be an array", true);
      }
    } catch (e) {
      showToast("Invalid JSON format", true);
    }
  }
}

async function enableAllSensors() {
  try {
    await apiCall("/sensors/enable-all", "POST");
    state.config.sensors.forEach((s) => (s.enabled = true));
    renderSensorsTable();
    showToast("All sensors enabled");
  } catch (error) {
    showToast("Failed to enable sensors: " + error.message, true);
  }
}

async function disableAllSensors() {
  try {
    await apiCall("/sensors/disable-all", "POST");
    state.config.sensors.forEach((s) => (s.enabled = false));
    renderSensorsTable();
    showToast("All sensors disabled");
  } catch (error) {
    showToast("Failed to disable sensors: " + error.message, true);
  }
}

function toggleAllSelection(checked) {
  // For now, this acts as enable/disable all
  if (checked) {
    enableAllSensors();
  } else {
    disableAllSensors();
  }
}

// ============================================================================
// Publishing Controls
// ============================================================================

async function togglePublishing() {
  if (state.isRunning) {
    await stopPublishing();
  } else {
    await startPublishing();
  }
}

async function startPublishing() {
  try {
    // First update config
    await updateConfig();

    // Then start publishing
    const result = await apiCall("/publish/start", "POST");

    if (result.success) {
      showToast("Publishing started");
    } else {
      showToast(result.message || "Failed to start publishing", true);
    }
  } catch (error) {
    showToast("Failed to start: " + error.message, true);
  }
}

async function stopPublishing() {
  try {
    const result = await apiCall("/publish/stop", "POST");

    if (result.success) {
      showToast("Publishing stopped");
    }
  } catch (error) {
    showToast("Failed to stop: " + error.message, true);
  }
}

// ============================================================================
// Configuration Management
// ============================================================================

async function updateConfig() {
  const config = {
    serverUrl: document.getElementById("server-url").value,
    publisherId: document.getElementById("publisher-id").value,
    publishRateHz:
      parseFloat(document.getElementById("publish-rate").value) || 1,
    sensors: state.config.sensors,
  };

  try {
    await apiCall("/config", "PUT", config);
    state.config = config;
  } catch (error) {
    showToast("Failed to update config: " + error.message, true);
  }
}

function toggleControlPanel() {
  const panel = document.getElementById("control-panel");
  const arrow = document.getElementById("control-panel-arrow");

  if (panel.style.display === "none") {
    panel.style.display = "";
    arrow.classList.remove("rotate-180");
  } else {
    panel.style.display = "none";
    arrow.classList.add("rotate-180");
  }
}

// ============================================================================
// Load/Save Dialogs
// ============================================================================

async function showLoadDialog() {
  const modal = document.getElementById("load-modal");
  const listContainer = document.getElementById("config-files-list");

  modal.classList.remove("hidden");
  modal.classList.add("flex");

  listContainer.innerHTML =
    '<p class="text-gray-500 text-center py-4">Loading...</p>';

  try {
    const result = await apiCall("/config/files");

    if (result.files.length === 0) {
      listContainer.innerHTML =
        '<p class="text-gray-500 text-center py-4">No saved configurations found.</p>';
      return;
    }

    listContainer.innerHTML = "";
    result.files.forEach((file) => {
      const item = document.createElement("div");
      item.className =
        "flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg border border-gray-200";

      item.innerHTML = `
                <div>
                    <div class="font-medium text-gray-900">${file.name}</div>
                    <div class="text-xs text-gray-500">${new Date(file.modified).toLocaleString()}</div>
                </div>
                <div class="flex space-x-2">
                    <button onclick="loadConfigFile('${file.filename}')" class="px-3 py-1 text-sm text-primary-600 hover:bg-primary-50 rounded">Load</button>
                    <button onclick="deleteConfigFile('${file.filename}')" class="px-3 py-1 text-sm text-red-600 hover:bg-red-50 rounded">Delete</button>
                </div>
            `;

      listContainer.appendChild(item);
    });
  } catch (error) {
    listContainer.innerHTML =
      '<p class="text-red-500 text-center py-4">Failed to load files.</p>';
  }
}

function hideLoadDialog() {
  const modal = document.getElementById("load-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function loadConfigFile(filename) {
  try {
    const result = await apiCall("/config/load", "POST", { filename });
    state.config = result.config;
    updateUIFromState();
    renderSensorsTable();
    hideLoadDialog();
    showToast(`Loaded ${filename}`);
  } catch (error) {
    showToast("Failed to load: " + error.message, true);
  }
}

async function deleteConfigFile(filename) {
  if (!confirm(`Delete configuration "${filename}"?`)) return;

  try {
    await apiCall("/config/delete", "POST", { filename });
    showLoadDialog(); // Refresh list
    showToast("Configuration deleted");
  } catch (error) {
    showToast("Failed to delete: " + error.message, true);
  }
}

function showSaveDialog() {
  const modal = document.getElementById("save-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  document.getElementById("save-config-name").focus();
}

function hideSaveDialog() {
  const modal = document.getElementById("save-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function saveConfig() {
  const name =
    document.getElementById("save-config-name").value.trim() || "simulation";

  try {
    // First update config to ensure we save latest values
    await updateConfig();

    const result = await apiCall("/config/save", "POST", { name });
    hideSaveDialog();
    showToast(`Saved as ${result.filename}`);
  } catch (error) {
    showToast("Failed to save: " + error.message, true);
  }
}

// ============================================================================
// Import Mission
// ============================================================================

function showImportMissionDialog() {
  const modal = document.getElementById("import-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  document.getElementById("mission-json").value = "";
}

function hideImportMissionDialog() {
  const modal = document.getElementById("import-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function importMission() {
  const jsonText = document.getElementById("mission-json").value.trim();

  if (!jsonText) {
    showToast("Please paste mission JSON", true);
    return;
  }

  let missionData;
  try {
    missionData = JSON.parse(jsonText);
  } catch (e) {
    showToast("Invalid JSON format", true);
    return;
  }

  try {
    const result = await apiCall("/config/from-mission", "POST", missionData);
    state.config = result.config;
    updateUIFromState();
    renderSensorsTable();
    hideImportMissionDialog();
    showToast(`Imported ${result.sensorCount} sensors from mission`);
  } catch (error) {
    showToast("Failed to import: " + error.message, true);
  }
}

function handleFileDrop(event) {
  event.preventDefault();
  event.target.classList.remove("border-primary-500");

  const file = event.dataTransfer.files[0];
  if (file) {
    readFile(file);
  }
}

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (file) {
    readFile(file);
  }
}

function readFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    document.getElementById("mission-json").value = e.target.result;
  };
  reader.readAsText(file);
}

// ============================================================================
// Toast Notifications
// ============================================================================

let toastTimeout;

function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");

  clearTimeout(toastTimeout);

  toastMessage.textContent = message;

  const bgClass = isError ? "bg-red-600" : "bg-gray-800";
  toast.querySelector("div").className =
    `${bgClass} text-white px-4 py-3 rounded-lg shadow-lg flex items-center space-x-2`;

  // Show toast
  toast.classList.remove("translate-y-20", "opacity-0");
  toast.classList.add("translate-y-0", "opacity-100");

  // Hide after 3 seconds
  toastTimeout = setTimeout(() => {
    toast.classList.add("translate-y-20", "opacity-0");
    toast.classList.remove("translate-y-0", "opacity-100");
  }, 3000);
}
