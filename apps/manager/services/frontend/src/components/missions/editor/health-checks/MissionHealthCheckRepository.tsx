import React, { useState, useEffect, useRef } from "react";
import { useStore } from "@nanostores/react";
import { healthChecksState } from "../../../../stores/health-checks";
import { healthCheckGroupsState } from "../../../../stores/health-check-groups";
import type { HealthCheck, HealthCheckGroup, GroupHierarchyNode, Server } from "../../../../types";
import MissionHealthCheckForm from "./MissionHealthCheckForm";
import { getHierarchicalDisplayName } from "../../../../util/health-check-groups-utils";
import { createHealthCheckWithHash, updateHealthCheckWithHash } from "../../../../lib/hash-utils";
import {
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiFolder,
  FiFolderPlus,
  FiChevronDown,
  FiChevronRight,
  FiActivity,
  FiDatabase,
  FiSearch,
  FiDownload,
} from "react-icons/fi";
import logger from "../../../../lib/logger";

interface HealthCheckCardProps {
  healthCheck: HealthCheck;
  onEdit: () => void;
  onDelete: () => void;
  onReassign: (groupId: string) => void;
  availableGroups: HealthCheckGroup[];
}

const HealthCheckCard: React.FC<HealthCheckCardProps> = ({
  healthCheck,
  onEdit,
  onDelete,
  onReassign,
  availableGroups,
}) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case "HEALTHY":
        return "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300";
      case "DEGRADED":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300";
      case "WARNING":
        return "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300";
      case "CRITICAL":
        return "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300";
      case "UNKNOWN":
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
    }
  };

  const getRuleEvalColor = (mode: string) => {
    switch (mode) {
      case "WORST":
        return "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300";
      case "FIRST_MATCH":
        return "bg-teal-100 text-teal-800 dark:bg-teal-900/20 dark:text-teal-300";
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
    }
  };

  return (
    <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600 ml-8">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <div className="flex items-center space-x-3 mb-2">
            <FiActivity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h4 className="text-sm font-medium text-gray-900 dark:text-white">{healthCheck.prettyName}</h4>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                healthCheck.defaultStatus || "UNKNOWN",
              )}`}
            >
              {healthCheck.defaultStatus || "UNKNOWN"}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getRuleEvalColor(
                healthCheck.ruleEvaluation || "WORST",
              )}`}
            >
              {(healthCheck.ruleEvaluation || "WORST").replace("_", " ")}
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">ID: {healthCheck.id}</p>
          <p className="text-xs text-gray-600 dark:text-gray-300">{healthCheck.prettyDesc}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{healthCheck.rules?.length || 0} rules</p>
        </div>
        <div className="flex items-center space-x-2 ml-4">
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) {
                onReassign(e.target.value);
                e.target.value = "";
              }
            }}
            className="px-2 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-600 dark:text-white"
            title="Move to group"
          >
            <option value="">Move to...</option>
            {availableGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {getHierarchicalDisplayName(group, availableGroups)}
              </option>
            ))}
          </select>
          <button
            onClick={onEdit}
            className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            title="Edit health check"
          >
            <FiEdit2 className="w-4 h-4" />
          </button>
          <button
            onClick={onDelete}
            className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
            title="Delete health check"
          >
            <FiTrash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (healthChecks: HealthCheck[], groups: HealthCheckGroup[]) => void;
  globalHealthChecks: HealthCheck[];
  globalGroups: HealthCheckGroup[];
}

const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose, onImport, globalHealthChecks, globalGroups }) => {
  const [selectedHealthChecks, setSelectedHealthChecks] = useState<Set<string>>(new Set());
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const handleImport = () => {
    const healthChecksToImport = globalHealthChecks.filter((hc) => selectedHealthChecks.has(hc.id));
    const groupsToImport = globalGroups.filter((g) => selectedGroups.has(g.id));
    onImport(healthChecksToImport, groupsToImport);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-4xl max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">Import from Repository</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <FiTrash2 className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6">
          <div>
            <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">Health Checks</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {globalHealthChecks.map((hc) => (
                <label
                  key={hc.id}
                  className="flex items-center space-x-3 p-2 hover:bg-gray-50 dark:hover:bg-gray-700 rounded"
                >
                  <input
                    type="checkbox"
                    checked={selectedHealthChecks.has(hc.id)}
                    onChange={(e) => {
                      const newSet = new Set(selectedHealthChecks);
                      if (e.target.checked) {
                        newSet.add(hc.id);
                      } else {
                        newSet.delete(hc.id);
                      }
                      setSelectedHealthChecks(newSet);
                    }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{hc.prettyName}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{hc.id}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">Groups</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {globalGroups.map((group) => (
                <label
                  key={group.id}
                  className="flex items-center space-x-3 p-2 hover:bg-gray-50 dark:hover:bg-gray-700 rounded"
                >
                  <input
                    type="checkbox"
                    checked={selectedGroups.has(group.id)}
                    onChange={(e) => {
                      const newSet = new Set(selectedGroups);
                      if (e.target.checked) {
                        newSet.add(group.id);
                      } else {
                        newSet.delete(group.id);
                      }
                      setSelectedGroups(newSet);
                    }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{group.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {group.healthCheckIds.length} health checks
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end space-x-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleImport}
            disabled={selectedHealthChecks.size === 0 && selectedGroups.size === 0}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FiDownload className="w-4 h-4 mr-2" />
            Import Selected
          </button>
        </div>
      </div>
    </div>
  );
};

interface MissionHealthCheckRepositoryProps {
  server: Server;
  serverIndex: number;
  onServerChange: (serverIndex: number, updatedServer: Server) => void;
}

const MissionHealthCheckRepository: React.FC<MissionHealthCheckRepositoryProps> = ({
  server,
  serverIndex,
  onServerChange,
}) => {
  const { healthChecks: globalHealthChecks } = useStore(healthChecksState);
  const { groups: globalGroups } = useStore(healthCheckGroupsState);

  const [healthChecks, setHealthChecks] = useState<HealthCheck[]>(server.healthChecks || []);
  const [groups, setGroups] = useState<HealthCheckGroup[]>(() => {
    const serverGroups = server.healthCheckGroups || [];
    if (serverGroups.length === 0) {
      // Check if server already has a default group to avoid creating new timestamps
      const existingDefault = serverGroups.find((g) => g.id === "default");
      if (existingDefault) {
        return serverGroups;
      }

      // Only create default group if it truly doesn't exist
      // Use a fixed timestamp to avoid triggering change detection on every load
      const defaultGroup = {
        id: "default",
        name: "Default",
        parentId: undefined,
        childIds: [],
        healthCheckIds: [],
        created_at: "2024-01-01T00:00:00.000Z", // Fixed timestamp
        updated_at: "2024-01-01T00:00:00.000Z", // Fixed timestamp
        isVirtual: true,
      };

      return [defaultGroup];
    }
    return serverGroups;
  });
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["default"]));
  const [error, setError] = useState<string | null>(null);

  const [showHealthCheckForm, setShowHealthCheckForm] = useState(false);
  const [editingHealthCheck, setEditingHealthCheck] = useState<HealthCheck | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | undefined>(undefined);

  const [showGroupForm, setShowGroupForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState<HealthCheckGroup | null>(null);
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedParentId, setSelectedParentId] = useState<string | undefined>(undefined);

  const [showImportModal, setShowImportModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Track initial mount to prevent false change detection
  const isInitialMount = useRef(true);

  useEffect(() => {
    // Skip the first render to avoid triggering change detection on mount
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    const updatedServer = {
      ...server,
      healthChecks,
      healthCheckGroups: groups,
    };
    onServerChange(serverIndex, updatedServer);
  }, [healthChecks, groups, serverIndex]);

  const buildHierarchy = (groups: HealthCheckGroup[]): GroupHierarchyNode[] => {
    const rootNodes: GroupHierarchyNode[] = [];
    const nodeMap = new Map<string, GroupHierarchyNode>();

    groups.forEach((group) => {
      const node: GroupHierarchyNode = {
        group,
        children: [],
        depth: 0,
      };
      nodeMap.set(group.id, node);
    });

    groups.forEach((group) => {
      const node = nodeMap.get(group.id)!;
      if (group.parentId && nodeMap.has(group.parentId)) {
        const parent = nodeMap.get(group.parentId)!;
        parent.children.push(node);
        node.depth = parent.depth + 1;
      } else {
        rootNodes.push(node);
      }
    });

    return rootNodes;
  };

  const hierarchy = buildHierarchy(groups);

  const getHealthChecksForGroup = (groupId: string): HealthCheck[] => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return [];

    // For the default group, we need to handle both explicitly assigned health checks
    // and truly unassigned ones for backward compatibility
    if (groupId === "default") {
      const explicitlyAssigned = healthChecks.filter((hc) => group.healthCheckIds.includes(hc.id));
      const unassigned = getUnassignedHealthChecks();

      // Combine explicitly assigned to default and truly unassigned, avoiding duplicates
      const combined = [...explicitlyAssigned];
      unassigned.forEach((hc) => {
        if (!combined.find((existing) => existing.id === hc.id)) {
          combined.push(hc);
        }
      });

      return combined;
    }

    return healthChecks.filter((hc) => group.healthCheckIds.includes(hc.id));
  };

  const getUnassignedHealthChecks = (): HealthCheck[] => {
    const assignedIds = new Set<string>();
    groups.forEach((group) => {
      // Don't count default group assignments as "assigned" for this function
      if (group.id !== "default") {
        group.healthCheckIds.forEach((id) => assignedIds.add(id));
      }
    });
    return healthChecks.filter((hc) => !assignedIds.has(hc.id));
  };

  const getAllMatchingHealthChecks = (): Array<{ healthCheck: HealthCheck; groupName: string; groupId: string }> => {
    if (!searchTerm.trim()) return [];

    const results: Array<{ healthCheck: HealthCheck; groupName: string; groupId: string }> = [];
    const searchLower = searchTerm.toLowerCase();

    groups.forEach((group) => {
      const groupHealthChecks = getHealthChecksForGroup(group.id);

      groupHealthChecks.forEach((hc) => {
        const matches =
          hc.prettyName.toLowerCase().includes(searchLower) ||
          hc.id.toLowerCase().includes(searchLower) ||
          hc.prettyDesc.toLowerCase().includes(searchLower);

        if (matches) {
          results.push({
            healthCheck: hc,
            groupName: group.name,
            groupId: group.id,
          });
        }
      });
    });

    return results;
  };

  const generateHealthCheckId = (baseId: string): string => {
    const existingIds = new Set(healthChecks.map((hc) => hc.id));
    let counter = 1;
    let newId = baseId;

    while (existingIds.has(newId)) {
      newId = `${baseId}_${counter}`;
      counter++;
    }

    return newId;
  };

  const generateGroupId = (baseName: string): string => {
    const existingIds = new Set(groups.map((g) => g.id));
    const baseId = baseName.toLowerCase().replace(/[^a-z0-9]/g, "_");
    let counter = 1;
    let newId = baseId;

    while (existingIds.has(newId)) {
      newId = `${baseId}_${counter}`;
      counter++;
    }

    return newId;
  };

  const handleAddHealthCheck = (groupId?: string) => {
    setEditingHealthCheck(null);
    setSelectedGroupId(groupId);
    setShowHealthCheckForm(true);
  };

  const handleEditHealthCheck = (healthCheck: HealthCheck) => {
    setEditingHealthCheck(healthCheck);
    setSelectedGroupId(undefined);
    setShowHealthCheckForm(true);
  };

  const handleDeleteHealthCheck = (healthCheckId: string) => {
    if (confirm("Are you sure you want to delete this health check?")) {
      setHealthChecks((prev) => prev.filter((hc) => hc.id !== healthCheckId));
      setGroups((prev) =>
        prev.map((group) => ({
          ...group,
          healthCheckIds: group.healthCheckIds.filter((id) => id !== healthCheckId),
          updated_at: new Date().toISOString(),
        })),
      );
    }
  };

  const handleReassignHealthCheck = (healthCheckId: string, newGroupId: string) => {
    const currentGroup = groups.find((g) => g.healthCheckIds.includes(healthCheckId));
    if (currentGroup) {
      setGroups((prev) =>
        prev.map((group) =>
          group.id === currentGroup.id
            ? {
                ...group,
                healthCheckIds: group.healthCheckIds.filter((id) => id !== healthCheckId),
                updated_at: new Date().toISOString(),
              }
            : group,
        ),
      );
    }

    setGroups((prev) =>
      prev.map((group) =>
        group.id === newGroupId
          ? {
              ...group,
              healthCheckIds: [...group.healthCheckIds, healthCheckId],
              updated_at: new Date().toISOString(),
            }
          : group,
      ),
    );
  };

  const handleSaveHealthCheck = async (healthCheckData: Partial<HealthCheck>) => {
    logger.debug("handleSaveHealthCheck called", {
      healthCheckId: healthCheckData.id,
      selectedGroupId,
      isEditing: !!editingHealthCheck,
    });

    if (editingHealthCheck) {
      // Update existing health check with proper hash generation
      const updatedHealthCheck = await updateHealthCheckWithHash(editingHealthCheck, healthCheckData);

      setHealthChecks((prev) => prev.map((hc) => (hc.id === editingHealthCheck.id ? updatedHealthCheck : hc)));
    } else {
      // Create new health check with proper hash generation
      const healthCheckForCreation = {
        id: generateHealthCheckId(healthCheckData.id || "health_check"),
        prettyName: healthCheckData.prettyName || "",
        prettyDesc: healthCheckData.prettyDesc || "",
        defaultStatus: healthCheckData.defaultStatus || "UNKNOWN",
        rules: healthCheckData.rules || [],
        ruleEvaluation: healthCheckData.ruleEvaluation || "WORST",
      };

      const newHealthCheck = await createHealthCheckWithHash(healthCheckForCreation);

      logger.debug("Created new health check", {
        healthCheckId: newHealthCheck.id,
        healthCheckName: newHealthCheck.prettyName,
      });
      setHealthChecks((prev) => {
        const updated = [...prev, newHealthCheck];
        logger.debug("Updated health checks", { healthCheckCount: updated.length });
        return updated;
      });

      // Assign to the selected group, or default group if no group is selected
      const targetGroupId = selectedGroupId || "default";
      logger.debug("Assigning to group", { targetGroupId, healthCheckId: newHealthCheck.id });

      setGroups((prev) => {
        const updated = prev.map((group) =>
          group.id === targetGroupId
            ? {
                ...group,
                healthCheckIds: [...group.healthCheckIds, newHealthCheck.id],
                updated_at: new Date().toISOString(),
              }
            : group,
        );
        logger.debug("Updated groups", { groupCount: updated.length });
        return updated;
      });
    }

    handleCloseHealthCheckForm();
  };

  const handleCloseHealthCheckForm = () => {
    setShowHealthCheckForm(false);
    setEditingHealthCheck(null);
    setSelectedGroupId(undefined);
  };

  const handleAddGroup = (parentId?: string) => {
    setEditingGroup(null);
    setNewGroupName("");
    setSelectedParentId(parentId);
    setShowGroupForm(true);
  };

  const handleEditGroup = (group: HealthCheckGroup) => {
    setEditingGroup(group);
    setNewGroupName(group.name);
    setSelectedParentId(group.parentId || undefined);
    setShowGroupForm(true);
  };

  const handleDeleteGroup = (groupId: string) => {
    if (groupId === "default") {
      alert("Cannot delete the default group");
      return;
    }

    const group = groups.find((g) => g.id === groupId);
    if (!group) return;

    const confirmMessage =
      group.healthCheckIds.length > 0
        ? `Are you sure you want to delete "${group.name}"? Its ${group.healthCheckIds.length} health check(s) will be moved to the Default group.`
        : `Are you sure you want to delete "${group.name}"?`;

    if (confirm(confirmMessage)) {
      if (group.healthCheckIds.length > 0) {
        setGroups((prev) =>
          prev.map((g) =>
            g.id === "default"
              ? {
                  ...g,
                  healthCheckIds: [...g.healthCheckIds, ...group.healthCheckIds],
                  updated_at: new Date().toISOString(),
                }
              : g,
          ),
        );
      }

      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      setGroups((prev) =>
        prev.map((g) => ({
          ...g,
          childIds: g.childIds.filter((id) => id !== groupId),
          updated_at: new Date().toISOString(),
        })),
      );
    }
  };

  const handleSaveGroup = () => {
    if (!newGroupName.trim()) return;

    if (editingGroup) {
      setGroups((prev) =>
        prev.map((group) =>
          group.id === editingGroup.id
            ? {
                ...group,
                name: newGroupName.trim(),
                parentId: selectedParentId,
                updated_at: new Date().toISOString(),
              }
            : group,
        ),
      );
    } else {
      const newGroup: HealthCheckGroup = {
        id: generateGroupId(newGroupName),
        name: newGroupName.trim(),
        parentId: selectedParentId,
        childIds: [],
        healthCheckIds: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      setGroups((prev) => [...prev, newGroup]);

      if (selectedParentId) {
        setGroups((prev) =>
          prev.map((group) =>
            group.id === selectedParentId
              ? {
                  ...group,
                  childIds: [...group.childIds, newGroup.id],
                  updated_at: new Date().toISOString(),
                }
              : group,
          ),
        );
      }
    }

    handleCancelGroupForm();
  };

  const handleCancelGroupForm = () => {
    setShowGroupForm(false);
    setEditingGroup(null);
    setNewGroupName("");
    setSelectedParentId(undefined);
  };

  const toggleGroupExpansion = (groupId: string) => {
    setExpandedGroups((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(groupId)) {
        newSet.delete(groupId);
      } else {
        newSet.add(groupId);
      }
      return newSet;
    });
  };

  const handleImportFromRepository = () => {
    setShowImportModal(true);
  };

  const handleImportHealthChecks = async (selectedHealthChecks: HealthCheck[], selectedGroups: HealthCheckGroup[]) => {
    const importedHealthChecks = await Promise.all(
      selectedHealthChecks.map(async (hc) => {
        const healthCheckForCreation = {
          ...hc,
          id: generateHealthCheckId(hc.id),
        };
        // Remove hash and lastModified to regenerate them
        const { hash: _, lastModified: __, ...dataForHash } = healthCheckForCreation;
        return await createHealthCheckWithHash(dataForHash);
      }),
    );

    const groupIdMap = new Map<string, string>();
    const importedGroups = selectedGroups.map((group) => {
      const newId = generateGroupId(group.name);
      groupIdMap.set(group.id, newId);
      return {
        ...group,
        id: newId,
        parentId: group.parentId ? groupIdMap.get(group.parentId) : undefined,
        childIds: [] as string[],
        healthCheckIds: [] as string[],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    });

    importedGroups.forEach((group) => {
      const originalGroup = selectedGroups.find((g) => groupIdMap.get(g.id) === group.id);
      if (originalGroup) {
        const mappedChildIds = originalGroup.childIds
          .map((childId) => groupIdMap.get(childId))
          .filter((id): id is string => id !== undefined);
        group.childIds = mappedChildIds;
      }
    });

    setHealthChecks((prev) => [...prev, ...importedHealthChecks]);
    setGroups((prev) => [...prev, ...importedGroups]);
    setShowImportModal(false);
  };

  const renderGroupNode = (node: GroupHierarchyNode, depth: number = 0) => {
    const { group, children } = node;
    const isExpanded = expandedGroups.has(group.id);
    const hasChildren = children.length > 0;
    const isDefault = group.id === "default";

    const groupHealthChecks = getHealthChecksForGroup(group.id);

    const filteredHealthChecks = groupHealthChecks.filter(
      (hc) =>
        searchTerm === "" ||
        hc.prettyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        hc.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        hc.prettyDesc.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    return (
      <div key={group.id} className="space-y-2">
        <div
          className="flex items-center justify-between p-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
          style={{ marginLeft: depth > 0 ? `${depth * 24}px` : "0px" }}
        >
          <div className="flex items-center space-x-3">
            {hasChildren || groupHealthChecks.length > 0 ? (
              <button
                onClick={() => toggleGroupExpansion(group.id)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              >
                {isExpanded ? <FiChevronDown className="w-4 h-4" /> : <FiChevronRight className="w-4 h-4" />}
              </button>
            ) : (
              <div className="w-6 h-6" />
            )}

            <FiFolder className="w-5 h-5 text-blue-600 dark:text-blue-400" />

            <div>
              <h3 className="text-sm font-medium text-gray-900 dark:text-white">{group.name}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {groupHealthChecks.length} health check{groupHealthChecks.length !== 1 ? "s" : ""}
                {hasChildren && ` • ${children.length} subgroup${children.length !== 1 ? "s" : ""}`}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => handleAddHealthCheck(group.id)}
              className="inline-flex items-center px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
              title="Add health check to this group"
            >
              <FiPlus className="w-3 h-3 mr-1" />
              Add Health Check
            </button>

            {!isDefault && (
              <button
                onClick={() => handleAddGroup(group.id)}
                className="inline-flex items-center px-2 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                title="Add subgroup"
              >
                <FiFolderPlus className="w-4 h-4 mr-1" />
                Add Subgroup
              </button>
            )}

            {!isDefault && (
              <button
                onClick={() => handleEditGroup(group)}
                className="p-2 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                title="Edit group"
              >
                <FiEdit2 className="w-4 h-4" />
              </button>
            )}

            {!isDefault && (
              <button
                onClick={() => handleDeleteGroup(group.id)}
                className="p-2 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                title="Delete group"
              >
                <FiTrash2 className="w-4 h-4" />
              </button>
            )}

            {isDefault && (
              <span className="text-xs text-gray-500 dark:text-gray-400 italic">Unassigned Health Checks</span>
            )}
          </div>
        </div>

        {/* Health Checks for this group */}
        {isExpanded && filteredHealthChecks.length > 0 && (
          <div className="space-y-2">
            {filteredHealthChecks.map((healthCheck) => (
              <HealthCheckCard
                key={healthCheck.id}
                healthCheck={healthCheck}
                onEdit={() => handleEditHealthCheck(healthCheck)}
                onDelete={() => handleDeleteHealthCheck(healthCheck.id)}
                onReassign={(newGroupId) => handleReassignHealthCheck(healthCheck.id, newGroupId)}
                availableGroups={groups.filter((g) => g.id !== group.id)}
              />
            ))}
          </div>
        )}

        {/* Child Groups */}
        {isExpanded && hasChildren && (
          <div className="space-y-2">{children.map((childNode) => renderGroupNode(childNode, depth + 1))}</div>
        )}
      </div>
    );
  };

  const getAvailableParents = (excludeId?: string): HealthCheckGroup[] => {
    return groups.filter((group) => {
      if (group.id === excludeId) return false;
      if (excludeId && group.parentId === excludeId) return false;
      if (group.id === "default") return false;
      return true;
    });
  };

  const totalHealthChecks = healthChecks.length;
  const totalGroups = groups.length;
  const unassignedCount = getUnassignedHealthChecks().length;

  if (error) {
    return (
      <div className="space-y-6">
        <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0">
              <FiTrash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Error Loading Health Checks</h3>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">{error}</p>
              <button
                onClick={() => setError(null)}
                className="mt-2 text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (showHealthCheckForm) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
              {editingHealthCheck ? "Edit Health Check" : "Add Health Check"}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              {editingHealthCheck ? "Modify the health check configuration" : "Create a new health check definition"}
            </p>
          </div>
        </div>

        <MissionHealthCheckForm
          healthCheck={editingHealthCheck}
          selectedGroupId={selectedGroupId}
          existingHealthChecks={healthChecks}
          onSave={handleSaveHealthCheck}
          onClose={handleCloseHealthCheckForm}
        />
      </div>
    );
  }

  if (showGroupForm) {
    const availableParents = getAvailableParents(editingGroup?.id);

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
              {editingGroup ? "Edit Group" : "Add Group"}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              {editingGroup ? "Modify the group configuration" : "Create a new health check group"}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Group Name</label>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Enter group name"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveGroup();
                  if (e.key === "Escape") handleCancelGroupForm();
                }}
                autoFocus
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Parent Group</label>
              <select
                value={selectedParentId || ""}
                onChange={(e) => setSelectedParentId(e.target.value || undefined)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
              >
                <option value="">No Parent (Root Level)</option>
                {availableParents.map((group) => (
                  <option key={group.id} value={group.id}>
                    {getHierarchicalDisplayName(group, groups)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Select a parent group to create a hierarchy, or leave empty for a root-level group.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-6 border-t border-gray-200 dark:border-gray-700 mt-6">
            <button
              onClick={handleCancelGroupForm}
              className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveGroup}
              disabled={!newGroupName.trim()}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FiFolder className="w-4 h-4 mr-2" />
              {editingGroup ? "Update Group" : "Create Group"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Repository Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">Health Check Management</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Manage health checks and groups for this server within the mission.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={handleImportFromRepository}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
          >
            <FiDownload className="w-4 h-4 mr-2" />
            Import from Repository
          </button>
          <button
            onClick={() => handleAddGroup()}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors"
          >
            <FiPlus className="w-4 h-4 mr-2" />
            Add Group
          </button>
        </div>
      </div>

      {/* Search Health Checks */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <FiSearch className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <div>
              <h4 className="text-lg font-medium text-gray-900 dark:text-white">Search Health Checks</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {totalHealthChecks} health checks • {totalGroups} groups • {unassignedCount} unassigned
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search health checks..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white text-sm"
              />
            </div>
          </div>
        </div>

        {/* Search Results */}
        {searchTerm.trim() && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            {(() => {
              const searchResults = getAllMatchingHealthChecks();
              return (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <h5 className="text-sm font-medium text-gray-900 dark:text-white">
                      Search Results ({searchResults.length})
                    </h5>
                    {searchResults.length > 0 && (
                      <button
                        onClick={() => setSearchTerm("")}
                        className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 underline"
                      >
                        Clear search
                      </button>
                    )}
                  </div>

                  {searchResults.length === 0 ? (
                    <div className="text-center py-8">
                      <FiSearch className="w-8 h-8 text-gray-400 dark:text-gray-500 mx-auto mb-3" />
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        No health checks found matching "{searchTerm}"
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {searchResults.map(({ healthCheck, groupName, groupId }) => (
                        <div key={healthCheck.id} className="relative">
                          <div className="mb-2">
                            <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-full">
                              <FiFolder className="w-3 h-3 mr-1" />
                              {groupName}
                            </span>
                          </div>

                          <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                            <div className="flex items-center justify-between">
                              <div className="flex-1">
                                <div className="flex items-center space-x-3 mb-2">
                                  <FiActivity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                  <h4 className="text-sm font-medium text-gray-900 dark:text-white">
                                    {healthCheck.prettyName}
                                  </h4>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${(() => {
                                      switch (healthCheck.defaultStatus || "UNKNOWN") {
                                        case "HEALTHY":
                                          return "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300";
                                        case "DEGRADED":
                                          return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300";
                                        case "WARNING":
                                          return "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300";
                                        case "CRITICAL":
                                          return "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300";
                                        default:
                                          return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
                                      }
                                    })()}`}
                                  >
                                    {healthCheck.defaultStatus || "UNKNOWN"}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${(() => {
                                      switch (healthCheck.ruleEvaluation || "WORST") {
                                        case "WORST":
                                          return "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300";
                                        case "FIRST_MATCH":
                                          return "bg-teal-100 text-teal-800 dark:bg-teal-900/20 dark:text-teal-300";
                                        default:
                                          return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
                                      }
                                    })()}`}
                                  >
                                    {(healthCheck.ruleEvaluation || "WORST").replace("_", " ")}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">ID: {healthCheck.id}</p>
                                <p className="text-xs text-gray-600 dark:text-gray-300">{healthCheck.prettyDesc}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                  {healthCheck.rules?.length || 0} rules
                                </p>
                              </div>
                              <div className="flex items-center space-x-2 ml-4">
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleReassignHealthCheck(healthCheck.id, e.target.value);
                                      e.target.value = "";
                                    }
                                  }}
                                  className="px-2 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-600 dark:text-white"
                                  title="Move to group"
                                >
                                  <option value="">Move to...</option>
                                  {groups
                                    .filter((g) => g.id !== groupId)
                                    .map((group) => (
                                      <option key={group.id} value={group.id}>
                                        {getHierarchicalDisplayName(group, groups)}
                                      </option>
                                    ))}
                                </select>
                                <button
                                  onClick={() => handleEditHealthCheck(healthCheck)}
                                  className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                  title="Edit health check"
                                >
                                  <FiEdit2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteHealthCheck(healthCheck.id)}
                                  className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                                  title="Delete health check"
                                >
                                  <FiTrash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Repository Content - Only show when not searching */}
      {!searchTerm.trim() && (
        <>
          {hierarchy.length === 0 ? (
            <div className="text-center py-12">
              <FiDatabase className="w-12 h-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
              <h4 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No Health Checks</h4>
              <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-md mx-auto">
                Get started by creating your first group to organize your health check configurations.
              </p>
              <button
                onClick={() => handleAddGroup()}
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors"
              >
                <FiPlus className="w-4 h-4 mr-2" />
                Create Your First Group
              </button>
            </div>
          ) : (
            <div className="space-y-3">{hierarchy.map((node) => renderGroupNode(node))}</div>
          )}
        </>
      )}

      {/* Import Modal */}
      <ImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImportHealthChecks}
        globalHealthChecks={globalHealthChecks}
        globalGroups={globalGroups}
      />
    </div>
  );
};

export default MissionHealthCheckRepository;
