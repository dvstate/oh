import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { healthChecksState, healthChecksActions } from "../../stores/health-checks";
import { healthCheckGroupsState, healthCheckGroupsActions } from "../../stores/health-check-groups";
import type { HealthCheck, HealthCheckGroup, GroupHierarchyNode } from "../../types";
import HealthCheckForm from "./HealthCheckForm";
import { getHierarchicalDisplayName } from "../../util/health-check-groups-utils";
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
  FiMove,
} from "react-icons/fi";
import logger from "../../lib/logger";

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
                healthCheck.defaultStatus,
              )}`}
            >
              {healthCheck.defaultStatus}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getRuleEvalColor(
                healthCheck.ruleEvaluation,
              )}`}
            >
              {healthCheck.ruleEvaluation.replace("_", " ")}
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">ID: {healthCheck.id}</p>
          <p className="text-xs text-gray-600 dark:text-gray-300">{healthCheck.prettyDesc}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{healthCheck.rules?.length || 0} rules</p>
        </div>
        <div className="flex items-center space-x-2 ml-4">
          {/* Quick reassign dropdown */}
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) {
                onReassign(e.target.value);
                e.target.value = ""; // Reset selection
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

const HealthCheckRepositorySection: React.FC = () => {
  const { healthChecks } = useStore(healthChecksState);
  const { groups, hierarchy, expandedGroups, isLoading, error } = useStore(healthCheckGroupsState);

  // Health Check Form State
  const [showHealthCheckForm, setShowHealthCheckForm] = useState(false);
  const [editingHealthCheck, setEditingHealthCheck] = useState<HealthCheck | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | undefined>(undefined);

  // Group Form State
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState<HealthCheckGroup | null>(null);
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedParentId, setSelectedParentId] = useState<string | undefined>(undefined);

  // Search and Filter State
  const [searchTerm, setSearchTerm] = useState("");

  // Load groups on component mount
  useEffect(() => {
    healthCheckGroupsActions.loadGroups();
  }, []);

  // Get health checks assigned to a specific group
  const getHealthChecksForGroup = (groupId: string): HealthCheck[] => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return [];

    return healthChecks.filter((hc) => group.healthCheckIds.includes(hc.id));
  };

  // Get unassigned health checks (for Default group)
  const getUnassignedHealthChecks = (): HealthCheck[] => {
    const assignedIds = new Set<string>();
    groups.forEach((group) => {
      group.healthCheckIds.forEach((id) => assignedIds.add(id));
    });

    return healthChecks.filter((hc) => !assignedIds.has(hc.id));
  };

  // Get all health checks that match the search term across all groups
  const getAllMatchingHealthChecks = (): Array<{ healthCheck: HealthCheck; groupName: string; groupId: string }> => {
    if (!searchTerm.trim()) return [];

    const results: Array<{ healthCheck: HealthCheck; groupName: string; groupId: string }> = [];
    const searchLower = searchTerm.toLowerCase();

    // Search through all groups
    groups.forEach((group) => {
      const groupHealthChecks =
        group.id === "default" ? getUnassignedHealthChecks() : getHealthChecksForGroup(group.id);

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

  // Health Check Actions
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

  const handleDeleteHealthCheck = async (healthCheckId: string) => {
    if (confirm("Are you sure you want to delete this health check?")) {
      try {
        await healthChecksActions.deleteHealthCheck(healthCheckId);
      } catch (error) {
        logger.error("Failed to delete health check", error instanceof Error ? error : new Error(String(error)));
        alert(error instanceof Error ? error.message : "Failed to delete health check");
      }
    }
  };

  const handleReassignHealthCheck = async (healthCheckId: string, newGroupId: string) => {
    try {
      // First, remove from current group
      const currentGroup = groups.find((g) => g.healthCheckIds.includes(healthCheckId));
      if (currentGroup) {
        await healthCheckGroupsActions.unassignHealthCheck(currentGroup.id, healthCheckId);
      }

      // Then assign to new group
      await healthCheckGroupsActions.assignHealthCheck(newGroupId, healthCheckId);
    } catch (error) {
      logger.error("Failed to reassign health check", error instanceof Error ? error : new Error(String(error)));
      alert(error instanceof Error ? error.message : "Failed to reassign health check");
    }
  };

  const handleCloseHealthCheckForm = () => {
    setShowHealthCheckForm(false);
    setEditingHealthCheck(null);
    setSelectedGroupId(undefined);
  };

  // Group Actions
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

  const handleDeleteGroup = async (groupId: string) => {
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
      try {
        await healthCheckGroupsActions.deleteGroup(groupId);
      } catch (error) {
        logger.error("Failed to delete group", error instanceof Error ? error : new Error(String(error)));
        alert(error instanceof Error ? error.message : "Failed to delete group");
      }
    }
  };

  const handleSaveGroup = async () => {
    if (!newGroupName.trim()) return;

    try {
      if (editingGroup) {
        await healthCheckGroupsActions.updateGroup(editingGroup.id, {
          name: newGroupName.trim(),
          parentId: selectedParentId,
        });
      } else {
        await healthCheckGroupsActions.createGroup({
          name: newGroupName.trim(),
          parentId: selectedParentId,
        });
      }
      handleCancelGroupForm();
    } catch (error) {
      logger.error("Failed to save group", error instanceof Error ? error : new Error(String(error)));
      alert(error instanceof Error ? error.message : "Failed to save group");
    }
  };

  const handleCancelGroupForm = () => {
    setShowGroupForm(false);
    setEditingGroup(null);
    setNewGroupName("");
    setSelectedParentId(undefined);
  };

  const toggleGroupExpansion = (groupId: string) => {
    healthCheckGroupsActions.toggleGroupExpansion(groupId);
  };

  // Render group node with health checks
  const renderGroupNode = (node: GroupHierarchyNode, depth: number = 0) => {
    const { group, children } = node;
    const isExpanded = expandedGroups.has(group.id);
    const hasChildren = children.length > 0;
    const isDefault = group.id === "default";

    // Get health checks for this group
    const groupHealthChecks = isDefault ? getUnassignedHealthChecks() : getHealthChecksForGroup(group.id);

    // Filter health checks based on search term
    const filteredHealthChecks = groupHealthChecks.filter(
      (hc) =>
        searchTerm === "" ||
        hc.prettyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        hc.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        hc.prettyDesc.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    return (
      <div key={group.id} className="space-y-2">
        {/* Group Header */}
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
            {/* Add Health Check Button */}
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

  // Get available parents for group form
  const getAvailableParents = (excludeId?: string): HealthCheckGroup[] => {
    return groups.filter((group) => {
      if (group.id === excludeId) return false;
      if (excludeId && group.parentId === excludeId) return false;
      if (group.id === "default") return false;
      return true;
    });
  };

  // Calculate repository statistics
  const totalHealthChecks = healthChecks.length;
  const totalGroups = groups.length;
  const unassignedCount = getUnassignedHealthChecks().length;

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Health Check Repository</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Your personal repository of organized health check configurations.
            </p>
          </div>
        </div>

        <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0">
              <FiTrash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Error Loading Repository</h3>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">{error}</p>
              <button
                onClick={() => {
                  healthCheckGroupsActions.clearError();
                  healthCheckGroupsActions.loadGroups();
                }}
                className="mt-2 text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 underline"
              >
                Try Again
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
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              {editingHealthCheck ? "Edit Health Check" : "Add Health Check"}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              {editingHealthCheck ? "Modify the health check configuration" : "Create a new health check definition"}
            </p>
          </div>
        </div>

        <HealthCheckForm
          healthCheck={editingHealthCheck}
          selectedGroupId={selectedGroupId}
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
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              {editingGroup ? "Edit Group" : "Add Group"}
            </h2>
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
              disabled={!newGroupName.trim() || isLoading}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FiFolder className="w-4 h-4 mr-2" />
              {isLoading ? "Saving..." : editingGroup ? "Update Group" : "Create Group"}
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
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Health Check Repository</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Your personal repository of organized health check configurations.
          </p>
        </div>
        <button
          onClick={() => handleAddGroup()}
          className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors"
        >
          <FiPlus className="w-4 h-4 mr-2" />
          Add Group
        </button>
      </div>

      {/* Search Health Checks */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <FiSearch className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">Search Health Checks</h3>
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
                    <h4 className="text-sm font-medium text-gray-900 dark:text-white">
                      Search Results ({searchResults.length})
                    </h4>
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
                          {/* Group context badge */}
                          <div className="mb-2">
                            <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-full">
                              <FiFolder className="w-3 h-3 mr-1" />
                              {groupName}
                            </span>
                          </div>

                          {/* Health Check Card - modified to remove left margin for search results */}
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
                                      switch (healthCheck.defaultStatus) {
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
                                    {healthCheck.defaultStatus}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${(() => {
                                      switch (healthCheck.ruleEvaluation) {
                                        case "WORST":
                                          return "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300";
                                        case "FIRST_MATCH":
                                          return "bg-teal-100 text-teal-800 dark:bg-teal-900/20 dark:text-teal-300";
                                        default:
                                          return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300";
                                      }
                                    })()}`}
                                  >
                                    {healthCheck.ruleEvaluation.replace("_", " ")}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">ID: {healthCheck.id}</p>
                                <p className="text-xs text-gray-600 dark:text-gray-300">{healthCheck.prettyDesc}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                  {healthCheck.rules?.length || 0} rules
                                </p>
                              </div>
                              <div className="flex items-center space-x-2 ml-4">
                                {/* Quick reassign dropdown */}
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleReassignHealthCheck(healthCheck.id, e.target.value);
                                      e.target.value = ""; // Reset selection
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
          {isLoading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="text-gray-600 dark:text-gray-400 mt-4">Loading repository...</p>
            </div>
          ) : hierarchy.length === 0 ? (
            <div className="text-center py-12">
              <FiDatabase className="w-12 h-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Repository is Empty</h3>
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
    </div>
  );
};

export default HealthCheckRepositorySection;
