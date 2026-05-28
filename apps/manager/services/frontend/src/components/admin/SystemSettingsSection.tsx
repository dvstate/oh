import React, { useState, useEffect } from "react";
import {
  FiSettings,
  FiAlertCircle,
  FiLoader,
  FiSave,
  FiRefreshCw,
  FiAlertTriangle,
  FiCheck,
  FiX,
} from "react-icons/fi";
import { AuthService } from "../../lib/auth-service";
import { config } from "../../config";

interface ActiveMissionInfo {
  userId: string;
  missionId: string | null;
  activatedAt: string | null;
}

interface ClearedMissionInfo {
  userId: string;
  missionId: string | null;
}

interface SystemSettingsData {
  managerId: string | null;
  effectiveManagerId: string;
  source: "redis" | "env" | "default";
  updatedAt: string | null;
  updatedBy: string | null;
  activeMissions: ActiveMissionInfo[];
  canModifyManagerId: boolean;
}

interface ConfirmationDialogState {
  isOpen: boolean;
  type: "save" | "reset";
  activeMissions: ActiveMissionInfo[];
}

const SystemSettingsSection: React.FC = () => {
  const [settings, setSettings] = useState<SystemSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [managerIdInput, setManagerIdInput] = useState("");
  const [hasChanges, setHasChanges] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmationDialogState>({
    isOpen: false,
    type: "save",
    activeMissions: [],
  });

  const authService = new AuthService(config.backend.baseUrl);

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    if (settings) {
      const currentValue = settings.managerId || settings.effectiveManagerId;
      setHasChanges(managerIdInput !== currentValue);
    }
  }, [managerIdInput, settings]);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await authService.authenticatedFetch(`${config.backend.baseUrl}/api/system/settings`, {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch system settings: ${response.status}`);
      }

      const responseData = await response.json();
      const data = responseData.data as SystemSettingsData;
      setSettings(data);
      setManagerIdInput(data.managerId || data.effectiveManagerId);
    } catch (err) {
      console.error("Failed to fetch system settings:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch system settings");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (force: boolean = false) => {
    if (!settings || !hasChanges) return;

    try {
      setSaving(true);
      setError(null);
      setSuccessMessage(null);

      const response = await authService.authenticatedFetch(`${config.backend.baseUrl}/api/system/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ managerId: managerIdInput || null, force }),
      });

      const responseData = await response.json();

      if (!response.ok) {
        if (response.status === 409 && responseData.error?.requiresConfirmation) {
          // Show confirmation dialog instead of error
          setConfirmDialog({
            isOpen: true,
            type: "save",
            activeMissions: responseData.error.activeMissions || [],
          });
          setSaving(false);
          return;
        }
        throw new Error(responseData.message || `Failed to save: ${response.status}`);
      }

      // Close confirmation dialog if open
      setConfirmDialog({ isOpen: false, type: "save", activeMissions: [] });

      // Show success message including cleared missions info
      let message = responseData.message || "Manager ID updated successfully";
      if (responseData.clearedMissions?.length > 0) {
        const clearedUsers = responseData.clearedMissions.map((m: ClearedMissionInfo) => m.userId).join(", ");
        message += ` Cleared missions for: ${clearedUsers}`;
      }
      setSuccessMessage(message);
      setSettings(responseData.data);
      setManagerIdInput(responseData.data.managerId || responseData.data.effectiveManagerId);
      setHasChanges(false);

      // Show logout prompt after a brief delay
      if (responseData.data?.requiresReauth) {
        setTimeout(async () => {
          if (
            confirm("Manager ID updated. You need to log out and back in for the change to take effect. Log out now?")
          ) {
            await authService.logout();
            window.location.href = "/";
          }
        }, 500);
      }
    } catch (err) {
      console.error("Failed to save system settings:", err);
      setError(err instanceof Error ? err.message : "Failed to save system settings");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (force: boolean = false) => {
    if (!settings) return;

    if (!force && settings.activeMissions.length === 0) {
      if (!confirm("Reset Manager ID to the default value? This will require you to re-login.")) {
        return;
      }
    }

    try {
      setSaving(true);
      setError(null);
      setSuccessMessage(null);

      const url = force
        ? `${config.backend.baseUrl}/api/system/settings/manager-id?force=true`
        : `${config.backend.baseUrl}/api/system/settings/manager-id`;

      const response = await authService.authenticatedFetch(url, {
        method: "DELETE",
      });

      const responseData = await response.json();

      if (!response.ok) {
        if (response.status === 409 && responseData.error?.requiresConfirmation) {
          // Show confirmation dialog instead of error
          setConfirmDialog({
            isOpen: true,
            type: "reset",
            activeMissions: responseData.error.activeMissions || [],
          });
          setSaving(false);
          return;
        }
        throw new Error(responseData.message || `Failed to reset: ${response.status}`);
      }

      // Close confirmation dialog if open
      setConfirmDialog({ isOpen: false, type: "reset", activeMissions: [] });

      // Show success message including cleared missions info
      let message = responseData.message || "Manager ID reset to default";
      if (responseData.clearedMissions?.length > 0) {
        const clearedUsers = responseData.clearedMissions.map((m: ClearedMissionInfo) => m.userId).join(", ");
        message += ` Cleared missions for: ${clearedUsers}`;
      }
      setSuccessMessage(message);
      setSettings(responseData.data);
      setManagerIdInput(responseData.data.effectiveManagerId);
      setHasChanges(false);

      if (responseData.data?.requiresReauth) {
        setTimeout(async () => {
          if (confirm("Manager ID reset. You need to log out and back in. Log out now?")) {
            await authService.logout();
            window.location.href = "/";
          }
        }, 500);
      }
    } catch (err) {
      console.error("Failed to reset manager ID:", err);
      setError(err instanceof Error ? err.message : "Failed to reset manager ID");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAction = () => {
    if (confirmDialog.type === "save") {
      handleSave(true);
    } else {
      handleReset(true);
    }
  };

  const handleCancelConfirmation = () => {
    setConfirmDialog({ isOpen: false, type: "save", activeMissions: [] });
  };

  const getSourceLabel = (source: string) => {
    switch (source) {
      case "redis":
        return "Custom (saved in database)";
      case "env":
        return "Environment variable (HEALTH_MANAGER_ID)";
      case "default":
        return "Default value";
      default:
        return source;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex items-center space-x-3 text-gray-500 dark:text-gray-400">
          <FiLoader className="w-5 h-5 animate-spin" />
          <span>Loading system settings...</span>
        </div>
      </div>
    );
  }

  if (error && !settings) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6">
        <div className="flex items-start space-x-3">
          <FiAlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Failed to Load Settings</h3>
            <p className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>
            <button
              onClick={fetchSettings}
              className="mt-3 text-sm text-red-600 dark:text-red-400 hover:text-red-500 underline"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Confirmation Dialog */}
      {confirmDialog.isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-start space-x-3 mb-4">
              <FiAlertTriangle className="w-6 h-6 text-amber-500 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {confirmDialog.type === "save" ? "Confirm Manager ID Change" : "Confirm Manager ID Reset"}
                </h3>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                  {confirmDialog.activeMissions.length} user(s) have active missions that will be{" "}
                  <span className="font-semibold text-red-600 dark:text-red-400">deactivated</span> if you proceed:
                </p>
              </div>
            </div>

            {/* List of affected users */}
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mb-4">
              <ul className="text-sm text-amber-800 dark:text-amber-200 space-y-1">
                {confirmDialog.activeMissions.map((m, idx) => (
                  <li key={idx} className="flex items-center space-x-2">
                    <span>•</span>
                    <span className="font-medium">{m.userId}</span>
                    <span className="text-amber-600 dark:text-amber-400">({m.missionId || "unknown mission"})</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
              This action cannot be undone. Users will need to reactivate their missions after you change the manager
              ID.
            </p>

            {/* Action buttons */}
            <div className="flex justify-end space-x-3">
              <button
                onClick={handleCancelConfirmation}
                disabled={saving}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 transition-colors"
              >
                <FiX className="w-4 h-4" />
                <span>Cancel</span>
              </button>
              <button
                onClick={handleConfirmAction}
                disabled={saving}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                {saving ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiAlertTriangle className="w-4 h-4" />}
                <span>{saving ? "Processing..." : "Proceed and Clear Missions"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">System Settings</h2>
        <p className="text-gray-600 dark:text-gray-400">
          Configure system-wide settings for this health manager instance.
        </p>
      </div>

      {/* Important Instructions */}
      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
        <div className="flex items-start space-x-3">
          <FiAlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <h4 className="font-medium text-amber-800 dark:text-amber-200 mb-1">
              Important: Before Changing Manager ID
            </h4>
            <ul className="text-amber-700 dark:text-amber-300 space-y-1 list-disc list-inside">
              <li>
                Update <code className="bg-amber-100 dark:bg-amber-900/40 px-1 rounded">managers.json</code> on all
                connected Odyssey servers
              </li>
              <li>You will need to log out and back in after saving</li>
              <li>Active missions will be deactivated if any exist</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Success Message */}
      {successMessage && (
        <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
          <div className="flex items-center space-x-3">
            <FiCheck className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0" />
            <p className="text-sm text-green-700 dark:text-green-300">{successMessage}</p>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-center space-x-3">
            <FiAlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          </div>
        </div>
      )}

      {/* Active Missions Warning (informational, not blocking) */}
      {settings && settings.activeMissions.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
          <div className="flex items-start space-x-3">
            <FiAlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <h4 className="text-sm font-medium text-amber-800 dark:text-amber-200 mb-2">
                Warning: Active Missions Detected
              </h4>
              <p className="text-sm text-amber-700 dark:text-amber-300 mb-2">
                The following users have active missions. Changing the Manager ID will{" "}
                <span className="font-semibold">deactivate all missions</span>:
              </p>
              <ul className="text-sm text-amber-600 dark:text-amber-400 space-y-1">
                {settings.activeMissions.map((m, idx) => (
                  <li key={idx} className="flex items-center space-x-2">
                    <span>•</span>
                    <span className="font-medium">{m.userId}</span>
                    <span className="text-amber-500 dark:text-amber-500">({m.missionId || "unknown mission"})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Manager ID Configuration */}
      {settings && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4 flex items-center space-x-2">
            <FiSettings className="w-5 h-5" />
            <span>Manager ID Configuration</span>
          </h3>

          <div className="space-y-4">
            <div>
              <label htmlFor="managerId" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Manager ID
              </label>
              <input
                type="text"
                id="managerId"
                value={managerIdInput}
                onChange={(e) => setManagerIdInput(e.target.value)}
                disabled={saving}
                placeholder="Enter manager ID..."
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white border-gray-300 dark:border-gray-600"
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Current source: <span className="font-medium">{getSourceLabel(settings.source)}</span>
              </p>
              {settings.updatedAt && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Last updated: {new Date(settings.updatedAt).toLocaleString()} by {settings.updatedBy || "unknown"}
                </p>
              )}
            </div>

            <div className="flex items-center space-x-3 pt-2">
              <button
                onClick={() => handleSave(false)}
                disabled={saving || !hasChanges}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  hasChanges && !saving
                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                    : "bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed"
                }`}
              >
                {saving ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiSave className="w-4 h-4" />}
                <span>Save Changes</span>
              </button>

              <button
                onClick={() => handleReset(false)}
                disabled={saving || settings.source !== "redis"}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  settings.source === "redis" && !saving
                    ? "bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300"
                    : "bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 cursor-not-allowed"
                }`}
              >
                <FiRefreshCw className="w-4 h-4" />
                <span>Reset to Default</span>
              </button>

              <button
                onClick={fetchSettings}
                disabled={saving}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 transition-colors"
              >
                <FiRefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemSettingsSection;
