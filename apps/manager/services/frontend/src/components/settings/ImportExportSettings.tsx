import React, { useState, useRef } from "react";
import { useStore } from "@nanostores/react";
import { settingsState, settingsActions } from "../../stores/settings";
import { healthCheckGroupsState, healthCheckGroupsActions } from "../../stores/health-check-groups";
import { getHealthChecksService } from "../../lib/health-checks-service";
import {
  FiDownload,
  FiUpload,
  FiCheck,
  FiAlertCircle,
  FiChevronRight,
  FiChevronDown,
  FiFileText,
  FiDatabase,
} from "react-icons/fi";
import type { HealthCheck, HealthCheckGroup } from "../../types";
import logger from "../../lib/logger";

interface ExportData {
  exportVersion: string;
  exportDate: string;
  generalSettings?: {
    refreshInterval: number;
    autoRefresh: boolean;
  };
  healthCheckGroups?: Array<{
    group: HealthCheckGroup;
    healthChecks: HealthCheck[];
  }>;
}

interface ImportPreview {
  hasGeneralSettings: boolean;
  healthCheckGroups: Array<{
    group: HealthCheckGroup;
    healthChecks: HealthCheck[];
    conflicts: boolean;
  }>;
}

interface ConflictResolution {
  [key: string]: "replace" | "skip";
}

const ImportExportSettings: React.FC = () => {
  const { settings } = useStore(settingsState);
  const { groups, hierarchy } = useStore(healthCheckGroupsState);

  // Export state
  const [exportGeneralSettings, setExportGeneralSettings] = useState(false);
  const [exportHealthChecks, setExportHealthChecks] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set());
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState(false);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importData, setImportData] = useState<ExportData | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importGeneralSettings, setImportGeneralSettings] = useState(false);
  const [importSelectedGroups, setImportSelectedGroups] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState(false);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [currentConflict, setCurrentConflict] = useState<{
    type: "group" | "generalSettings";
    name: string;
    onResolve: (action: "replace" | "skip") => void;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Helper function to get health checks for a group
  const getHealthChecksForGroup = async (groupId: string): Promise<HealthCheck[]> => {
    try {
      const group = groups.find((g) => g.id === groupId);
      if (!group || !group.healthCheckIds.length) {
        return [];
      }

      const healthChecksService = getHealthChecksService();
      const allHealthChecks = await healthChecksService.getHealthChecks();
      const filteredHealthChecks = allHealthChecks.filter((hc: HealthCheck) => group.healthCheckIds.includes(hc.id));

      // If no health checks were found but the group has healthCheckIds,
      // this indicates a data inconsistency. Log a warning but continue.
      if (filteredHealthChecks.length === 0 && group.healthCheckIds.length > 0) {
        logger.warning("Data inconsistency detected in health check group", {
          groupName: group.name,
          groupId,
          missingHealthCheckIds: group.healthCheckIds,
          availableHealthCheckIds: allHealthChecks.map((hc) => hc.id),
        });
      }

      return filteredHealthChecks;
    } catch (error) {
      logger.error("Failed to get health checks for group", error instanceof Error ? error : new Error(String(error)));
      return [];
    }
  };

  // Toggle group selection
  const toggleGroupSelection = (groupId: string) => {
    const newSelected = new Set(selectedGroups);
    if (newSelected.has(groupId)) {
      newSelected.delete(groupId);
    } else {
      newSelected.add(groupId);
    }
    setSelectedGroups(newSelected);
  };

  // Toggle group expansion
  const toggleGroupExpansion = (groupId: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupId)) {
      newExpanded.delete(groupId);
    } else {
      newExpanded.add(groupId);
    }
    setExpandedGroups(newExpanded);
  };

  // Render group hierarchy for export selection
  const renderGroupHierarchy = (nodes: typeof hierarchy, depth = 0) => {
    return nodes.map((node) => (
      <div key={node.group.id} className="space-y-1">
        <div className="flex items-center space-x-2 py-1" style={{ paddingLeft: `${depth * 20}px` }}>
          {node.children.length > 0 && (
            <button
              onClick={() => toggleGroupExpansion(node.group.id)}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
            >
              {expandedGroups.has(node.group.id) ? (
                <FiChevronDown className="w-3 h-3" />
              ) : (
                <FiChevronRight className="w-3 h-3" />
              )}
            </button>
          )}
          {node.children.length === 0 && <div className="w-5" />}

          <label className="flex items-center space-x-2 cursor-pointer flex-1">
            <input
              type="checkbox"
              checked={selectedGroups.has(node.group.id)}
              onChange={() => toggleGroupSelection(node.group.id)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-gray-900 dark:text-gray-100">{node.group.name}</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              ({node.group.healthCheckIds.length} checks)
            </span>
          </label>
        </div>

        {expandedGroups.has(node.group.id) && node.children.length > 0 && (
          <div>{renderGroupHierarchy(node.children, depth + 1)}</div>
        )}
      </div>
    ));
  };

  // Handle export
  const handleExport = async () => {
    if (!exportGeneralSettings && !exportHealthChecks) {
      return;
    }

    setIsExporting(true);
    try {
      const exportData: ExportData = {
        exportVersion: "1.0",
        exportDate: new Date().toISOString(),
      };

      // Add general settings if selected
      if (exportGeneralSettings) {
        exportData.generalSettings = settings.general;
      }

      // Add health check groups if selected
      if (exportHealthChecks && selectedGroups.size > 0) {
        exportData.healthCheckGroups = [];

        for (const groupId of selectedGroups) {
          const group = groups.find((g) => g.id === groupId);
          if (group) {
            const healthChecks = await getHealthChecksForGroup(groupId);
            exportData.healthCheckGroups.push({
              group,
              healthChecks,
            });
          }
        }
      }

      // Generate and download file
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `odyssey-export-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      logger.error("Export failed", error instanceof Error ? error : new Error(String(error)));
    } finally {
      setIsExporting(false);
    }
  };

  // Handle file selection for import
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    setImportError(null);
    setImportSuccess(false);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsedImportData: ExportData = JSON.parse(e.target?.result as string);

        // Validate file format
        if (!parsedImportData.exportVersion || !parsedImportData.exportDate) {
          throw new Error("Invalid export file format");
        }

        // Store the import data for later use
        setImportData(parsedImportData);

        // Build preview
        const preview: ImportPreview = {
          hasGeneralSettings: !!parsedImportData.generalSettings,
          healthCheckGroups: [],
        };

        if (parsedImportData.healthCheckGroups) {
          for (const item of parsedImportData.healthCheckGroups) {
            const existingGroup = groups.find((g) => g.id === item.group.id);
            preview.healthCheckGroups.push({
              group: item.group,
              healthChecks: item.healthChecks,
              conflicts: !!existingGroup,
            });
          }
        }

        setImportPreview(preview);
        setImportGeneralSettings(preview.hasGeneralSettings);
        setImportSelectedGroups(new Set(preview.healthCheckGroups.map((item) => item.group.id)));
      } catch (error) {
        setImportError(error instanceof Error ? error.message : "Failed to parse import file");
        setImportPreview(null);
        setImportData(null);
      }
    };

    reader.readAsText(file);
    event.target.value = "";
  };

  // Handle import with conflict resolution
  const handleImport = async () => {
    if (!importPreview) return;

    setIsImporting(true);
    setImportError(null);

    try {
      const conflicts: Array<{
        type: "group" | "generalSettings";
        name: string;
        id?: string;
      }> = [];

      // Check for conflicts
      if (importGeneralSettings && importPreview.hasGeneralSettings) {
        conflicts.push({ type: "generalSettings", name: "General Settings" });
      }

      for (const groupId of importSelectedGroups) {
        const existingGroup = groups.find((g) => g.id === groupId);
        const importGroup = importPreview.healthCheckGroups.find((item) => item.group.id === groupId);
        if (existingGroup && importGroup) {
          conflicts.push({
            type: "group",
            name: importGroup.group.name,
            id: groupId,
          });
        }
      }

      // If conflicts exist, resolve them one by one
      if (conflicts.length > 0) {
        const resolutions: ConflictResolution = {};

        for (const conflict of conflicts) {
          const resolution = await new Promise<"replace" | "skip">((resolve) => {
            setCurrentConflict({
              type: conflict.type,
              name: conflict.name,
              onResolve: resolve,
            });
            setShowConflictModal(true);
          });

          const key = conflict.type === "generalSettings" ? "generalSettings" : conflict.id!;
          resolutions[key] = resolution;
        }

        setShowConflictModal(false);
        setCurrentConflict(null);

        // Apply import based on resolutions
        await applyImport(resolutions);
      } else {
        // No conflicts, import directly
        await applyImport({});
      }

      setImportSuccess(true);
      setTimeout(() => setImportSuccess(false), 3000);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Import failed");
    } finally {
      setIsImporting(false);
    }
  };

  // Apply import with conflict resolutions
  const applyImport = async (resolutions: ConflictResolution) => {
    if (!importPreview) return;

    // Import general settings
    if (importGeneralSettings && importPreview.hasGeneralSettings && importData) {
      if (resolutions.generalSettings !== "skip") {
        // Use the stored import data
        if (importData.generalSettings) {
          settingsActions.updateGeneralSettings(importData.generalSettings);
        }
      }
    }

    // Import health check groups
    for (const groupId of importSelectedGroups) {
      if (resolutions[groupId] === "skip") continue;

      const importItem = importPreview.healthCheckGroups.find((item) => item.group.id === groupId);
      if (!importItem) continue;

      try {
        // Create or update the group
        const existingGroup = groups.find((g) => g.id === groupId);
        if (existingGroup) {
          await healthCheckGroupsActions.updateGroup(groupId, {
            name: importItem.group.name,
            parentId: importItem.group.parentId || undefined,
          });
        } else {
          await healthCheckGroupsActions.createGroup({
            name: importItem.group.name,
            parentId: importItem.group.parentId || undefined,
          });
        }

        // Import health checks for this group
        const healthChecksService = getHealthChecksService();
        for (const healthCheck of importItem.healthChecks) {
          try {
            await healthChecksService.createHealthCheck(healthCheck);
            await healthCheckGroupsActions.assignHealthCheck(groupId, healthCheck.id);
          } catch (error) {
            // Health check might already exist, try to assign it
            try {
              await healthCheckGroupsActions.assignHealthCheck(groupId, healthCheck.id);
            } catch (assignError) {
              logger.warning("Failed to import health check", {
                healthCheckId: healthCheck.id,
                error: assignError instanceof Error ? assignError.message : String(assignError),
              });
            }
          }
        }
      } catch (error) {
        logger.error("Failed to import group", {
          groupId,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }
  };

  // Reset import state
  const resetImport = () => {
    setImportFile(null);
    setImportData(null);
    setImportPreview(null);
    setImportGeneralSettings(false);
    setImportSelectedGroups(new Set());
    setImportError(null);
    setImportSuccess(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Import / Export</h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Export your settings and health check configurations, or import them from a previously exported file.
        </p>
      </div>

      {/* Export Section */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center space-x-3 mb-6">
          <div className="flex items-center justify-center w-8 h-8 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
            <FiDownload className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">Export</h3>
        </div>

        <div className="space-y-6">
          {/* General Settings Selection */}
          <div>
            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={exportGeneralSettings}
                onChange={(e) => setExportGeneralSettings(e.target.checked)}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <div className="flex items-center space-x-2">
                <FiFileText className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">General User Settings</span>
              </div>
            </label>
            <p className="ml-6 mt-1 text-xs text-gray-500 dark:text-gray-400">
              Includes refresh interval, auto-refresh, and default view preferences
            </p>
          </div>

          {/* Health Checks Selection */}
          <div>
            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={exportHealthChecks}
                onChange={(e) => {
                  setExportHealthChecks(e.target.checked);
                  if (!e.target.checked) {
                    setSelectedGroups(new Set());
                  }
                }}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <div className="flex items-center space-x-2">
                <FiDatabase className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">Health Checks</span>
              </div>
            </label>
            <p className="ml-6 mt-1 text-xs text-gray-500 dark:text-gray-400">
              Select which health check groups to include in the export
            </p>

            {/* Group Selection Tree */}
            {exportHealthChecks && (
              <div className="ml-6 mt-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {hierarchy.length > 0 ? (
                    renderGroupHierarchy(hierarchy)
                  ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400">No health check groups available</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Export Button */}
          <div className="flex justify-end">
            <button
              onClick={handleExport}
              disabled={
                (!exportGeneralSettings && !exportHealthChecks) ||
                (exportHealthChecks && selectedGroups.size === 0) ||
                isExporting
              }
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Generating...
                </>
              ) : (
                <>
                  <FiDownload className="w-4 h-4 mr-2" />
                  Download Export File
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Import Section */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center space-x-3 mb-6">
          <div className="flex items-center justify-center w-8 h-8 bg-green-100 dark:bg-green-900/20 rounded-lg">
            <FiUpload className="w-4 h-4 text-green-600 dark:text-green-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">Import</h3>
        </div>

        <div className="space-y-6">
          {!importPreview ? (
            /* File Selection */
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Select a JSON export file to import. You'll be able to choose exactly what gets imported and handle any
                conflicts with existing data.
              </p>

              <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileSelect} className="hidden" />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-green-600 border border-transparent rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
              >
                <FiUpload className="w-4 h-4 mr-2" />
                Import From File
              </button>
            </div>
          ) : (
            /* Import Preview and Controls */
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  Import Preview: {importFile?.name}
                </h4>
                <button
                  onClick={resetImport}
                  className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  Choose Different File
                </button>
              </div>

              {/* General Settings Import */}
              {importPreview.hasGeneralSettings && (
                <div>
                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importGeneralSettings}
                      onChange={(e) => setImportGeneralSettings(e.target.checked)}
                      className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                    />
                    <div className="flex items-center space-x-2">
                      <FiFileText className="w-4 h-4 text-gray-500" />
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        Import General Settings
                      </span>
                    </div>
                  </label>
                </div>
              )}

              {/* Health Check Groups Import */}
              {importPreview.healthCheckGroups.length > 0 && (
                <div>
                  <div className="flex items-center space-x-2 mb-3">
                    <FiDatabase className="w-4 h-4 text-gray-500" />
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      Health Check Groups ({importPreview.healthCheckGroups.length} found)
                    </span>
                  </div>

                  <div className="space-y-2 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                    {importPreview.healthCheckGroups.map((item) => (
                      <div key={item.group.id} className="flex items-center justify-between">
                        <label className="flex items-center space-x-3 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={importSelectedGroups.has(item.group.id)}
                            onChange={(e) => {
                              const newSelected = new Set(importSelectedGroups);
                              if (e.target.checked) {
                                newSelected.add(item.group.id);
                              } else {
                                newSelected.delete(item.group.id);
                              }
                              setImportSelectedGroups(newSelected);
                            }}
                            className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                          />
                          <span className="text-sm text-gray-900 dark:text-gray-100">{item.group.name}</span>
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            ({item.healthChecks.length} checks)
                          </span>
                        </label>
                        {item.conflicts && (
                          <div className="flex items-center space-x-1 text-yellow-600 dark:text-yellow-400">
                            <FiAlertCircle className="w-3 h-3" />
                            <span className="text-xs">Will overwrite</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Import Button */}
              <div className="flex justify-end space-x-3">
                <button
                  onClick={handleImport}
                  disabled={(!importGeneralSettings && importSelectedGroups.size === 0) || isImporting}
                  className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-green-600 border border-transparent rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isImporting ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Importing...
                    </>
                  ) : (
                    <>
                      <FiUpload className="w-4 h-4 mr-2" />
                      Import
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Success Message */}
          {importSuccess && (
            <div className="flex items-center p-3 text-sm text-green-700 bg-green-100 border border-green-200 rounded-md dark:bg-green-900/20 dark:text-green-400 dark:border-green-800">
              <FiCheck className="w-4 h-4 mr-2" />
              Settings imported successfully!
            </div>
          )}

          {/* Error Message */}
          {importError && (
            <div className="flex items-center p-3 text-sm text-red-700 bg-red-100 border border-red-200 rounded-md dark:bg-red-900/20 dark:text-red-400 dark:border-red-800">
              <FiAlertCircle className="w-4 h-4 mr-2" />
              {importError}
            </div>
          )}
        </div>
      </div>

      {/* Conflict Resolution Modal */}
      {showConflictModal && currentConflict && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center space-x-3 mb-4">
              <FiAlertCircle className="w-6 h-6 text-yellow-500" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">Conflict Detected</h3>
            </div>

            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
              <strong>{currentConflict.name}</strong> already exists and will be overwritten. What would you like to do?
            </p>

            <div className="flex justify-end space-x-3">
              <button
                onClick={() => currentConflict.onResolve("skip")}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600"
              >
                Skip
              </button>
              <button
                onClick={() => currentConflict.onResolve("replace")}
                className="px-4 py-2 text-sm font-medium text-white bg-yellow-600 border border-transparent rounded-md hover:bg-yellow-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ImportExportSettings;
