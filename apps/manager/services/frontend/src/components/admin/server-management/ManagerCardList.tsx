import React, { useState } from "react";
import { FiPlus, FiEdit2, FiTrash2, FiKey, FiCalendar } from "react-icons/fi";
import type { ManagerConfig } from "../../../types";

interface ManagerCardListProps {
  serverId: string;
  managers: ManagerConfig[];
  onAdd: () => void;
  onEdit: (manager: ManagerConfig) => void;
  onDelete: (managerId: string) => void;
}

const ManagerCardList: React.FC<ManagerCardListProps> = ({ serverId, managers, onAdd, onEdit, onDelete }) => {
  const getManagerInitials = (manager: ManagerConfig) => {
    const words = manager.name.trim().split(/\s+/);
    if (words.length === 1) {
      return words[0].substring(0, 2).toUpperCase();
    }
    return words
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase();
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "N/A";
    }
  };

  const handleDelete = (manager: ManagerConfig) => {
    if (confirm(`Are you sure you want to delete manager "${manager.name}"? This action cannot be undone.`)) {
      onDelete(manager.id);
    }
  };

  return (
    <div className="flex-1 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h4 className="text-lg font-medium text-gray-900 dark:text-white">Trusted Managers</h4>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Specify which managers are authorized to manage this server.
          </p>
        </div>
        <button
          onClick={onAdd}
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
        >
          <FiPlus className="w-4 h-4 mr-2" />
          Add Manager
        </button>
      </div>

      {/* Managers List */}
      {managers.length === 0 ? (
        <div className="text-center py-12">
          <FiKey className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400 mb-4">
            No managers configured. Add your first manager to get started.
          </p>
          <button
            onClick={onAdd}
            className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            <FiPlus className="mr-2 h-4 w-4" />
            Add First Manager
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {managers.map((manager) => (
            <div
              key={manager.id}
              className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-center space-x-4">
                <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                  <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    {getManagerInitials(manager)}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2 mb-1">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{manager.name}</p>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                      {manager.id}
                    </span>
                  </div>
                  {manager.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-2 line-clamp-2">{manager.description}</p>
                  )}
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center text-xs text-gray-500 dark:text-gray-400">
                      <FiKey className="w-3 h-3 mr-1" />
                      Key: {manager.publicKey.substring(0, 16)}...
                    </div>
                    {manager.createdAt && (
                      <div className="flex items-center text-xs text-gray-500 dark:text-gray-400">
                        <FiCalendar className="w-3 h-3 mr-1" />
                        Created: {formatDate(manager.createdAt)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => onEdit(manager)}
                  className="p-2 rounded-lg text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors duration-200"
                  title="Edit manager"
                >
                  <FiEdit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(manager)}
                  className="p-2 rounded-lg text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors duration-200"
                  title="Delete manager"
                >
                  <FiTrash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ManagerCardList;
