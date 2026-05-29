import React, { useState, useRef } from "react";
import { FiUpload, FiX, FiAlertCircle, FiCheck, FiFileText } from "react-icons/fi";
import { missionActions } from "../../stores/missions";
import type { Mission } from "../../types";

interface MissionExport {
  exportVersion: string;
  exportDate: string;
  mission: Mission;
}

interface ImportMissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (missionId: string) => void;
  existingMissions: Mission[];
}

const ImportMissionModal: React.FC<ImportMissionModalProps> = ({ isOpen, onClose, onSuccess, existingMissions }) => {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importData, setImportData] = useState<MissionExport | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<{
    idConflict: boolean;
    nameConflict: boolean;
    suggestedId: string;
    suggestedName: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset state when modal opens/closes
  React.useEffect(() => {
    if (!isOpen) {
      resetState();
    }
  }, [isOpen]);

  const resetState = () => {
    setImportFile(null);
    setImportData(null);
    setIsImporting(false);
    setImportError(null);
    setConflicts(null);
  };

  // Generate unique ID when there's a conflict
  const generateUniqueId = (baseId: string): string => {
    const existingIds = existingMissions.map((m) => m.id);
    if (!existingIds.includes(baseId)) {
      return baseId;
    }

    let counter = 1;
    let newId = `${baseId}_${counter}`;
    while (existingIds.includes(newId)) {
      counter++;
      newId = `${baseId}_${counter}`;
    }
    return newId;
  };

  // Generate unique name when there's a conflict
  const generateUniqueName = (baseName: string): string => {
    const existingNames = existingMissions.map((m) => m.name);
    if (!existingNames.includes(baseName)) {
      return baseName;
    }

    let newName = `${baseName} (Imported)`;
    let counter = 2;
    while (existingNames.includes(newName)) {
      newName = `${baseName} (Imported ${counter})`;
      counter++;
    }
    return newName;
  };

  // Handle file selection
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    setImportError(null);
    setConflicts(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsedData: MissionExport = JSON.parse(e.target?.result as string);

        // Validate file format
        if (!parsedData.exportVersion || !parsedData.exportDate || !parsedData.mission) {
          throw new Error("Invalid mission export file format");
        }

        // Validate mission structure - check only actual required fields
        const mission = parsedData.mission;
        const missingFields: string[] = [];

        if (!mission.id) missingFields.push("id");
        if (!mission.name) missingFields.push("name");

        if (missingFields.length > 0) {
          throw new Error(
            `Invalid mission data: missing required field${missingFields.length > 1 ? "s" : ""}: ${missingFields.join(
              ", ",
            )}`,
          );
        }

        setImportData(parsedData);

        // Check for conflicts
        const existingIds = existingMissions.map((m) => m.id);
        const existingNames = existingMissions.map((m) => m.name);

        const idConflict = existingIds.includes(mission.id);
        const nameConflict = existingNames.includes(mission.name);

        if (idConflict || nameConflict) {
          setConflicts({
            idConflict,
            nameConflict,
            suggestedId: generateUniqueId(mission.id),
            suggestedName: generateUniqueName(mission.name),
          });
        }
      } catch (error) {
        setImportError(error instanceof Error ? error.message : "Failed to parse mission file");
        setImportData(null);
        setConflicts(null);
      }
    };

    reader.readAsText(file);
    event.target.value = "";
  };

  // Handle import
  const handleImport = async () => {
    if (!importData) return;

    setIsImporting(true);
    setImportError(null);

    try {
      const mission = { ...importData.mission };

      // Apply conflict resolutions
      if (conflicts) {
        if (conflicts.idConflict) {
          mission.id = conflicts.suggestedId;
        }
        if (conflicts.nameConflict) {
          mission.name = conflicts.suggestedName;
        }
      }

      // Remove timestamps as they'll be set by the backend
      delete (mission as any).created_at;
      delete (mission as any).updated_at;

      // Create the mission
      const createdMission = await missionActions.createMission({
        id: mission.id,
        name: mission.name,
        description: mission.description,
      });

      // Update with full mission data
      await missionActions.updateMission(createdMission.id, {
        id: mission.id,
        name: mission.name,
        description: mission.description || "",
        servers: mission.servers || [],
        dashboards: mission.dashboards || [],
      });

      onSuccess(createdMission.id);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Failed to import mission");
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center space-x-3">
            <div className="flex items-center justify-center w-8 h-8 bg-green-100 dark:bg-green-900/20 rounded-lg">
              <FiUpload className="w-4 h-4 text-green-600 dark:text-green-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">Import Mission</h3>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {!importData ? (
            /* File Selection */
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Select a JSON mission export file to import. The system will automatically handle any conflicts with
                existing missions.
              </p>

              <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileSelect} className="hidden" />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center px-4 py-3 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg hover:border-green-400 dark:hover:border-green-500 transition-colors"
              >
                <FiUpload className="w-5 h-5 text-gray-400 mr-2" />
                <span className="text-sm text-gray-600 dark:text-gray-400">Choose mission file to import</span>
              </button>
            </div>
          ) : (
            /* Import Preview */
            <div className="space-y-4">
              <div className="flex items-center space-x-3">
                <FiFileText className="w-5 h-5 text-blue-500" />
                <div>
                  <h4 className="text-sm font-medium text-gray-900 dark:text-white">{importData.mission.name}</h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400">ID: {importData.mission.id}</p>
                </div>
              </div>

              {importData.mission.description && (
                <p className="text-sm text-gray-600 dark:text-gray-400">{importData.mission.description}</p>
              )}

              <div className="text-xs text-gray-500 dark:text-gray-400">
                <p>Exported: {new Date(importData.exportDate).toLocaleString()}</p>
                <p>Servers: {importData.mission.servers?.length || 0}</p>
                <p>Dashboards: {importData.mission.dashboards?.length || 0}</p>
              </div>

              {/* Conflict Resolution */}
              {conflicts && (
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                  <div className="flex items-center space-x-2 mb-3">
                    <FiAlertCircle className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />
                    <h5 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">Conflicts Detected</h5>
                  </div>

                  <div className="space-y-2 text-sm">
                    {conflicts.idConflict && (
                      <div>
                        <p className="text-yellow-700 dark:text-yellow-300">
                          <strong>ID Conflict:</strong> Mission ID "{importData.mission.id}" already exists
                        </p>
                        <p className="text-yellow-600 dark:text-yellow-400">Will use: "{conflicts.suggestedId}"</p>
                      </div>
                    )}

                    {conflicts.nameConflict && (
                      <div>
                        <p className="text-yellow-700 dark:text-yellow-300">
                          <strong>Name Conflict:</strong> Mission name "{importData.mission.name}" already exists
                        </p>
                        <p className="text-yellow-600 dark:text-yellow-400">Will use: "{conflicts.suggestedName}"</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-between">
                <button
                  onClick={resetState}
                  className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  Choose Different File
                </button>
              </div>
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

        {/* Footer */}
        <div className="flex justify-end space-x-3 px-6 py-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Cancel
          </button>

          {importData && (
            <button
              onClick={handleImport}
              disabled={isImporting}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-green-600 border border-transparent rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isImporting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Importing...
                </>
              ) : (
                <>
                  <FiCheck className="w-4 h-4 mr-2" />
                  Import Mission
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportMissionModal;
