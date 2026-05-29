import React, { useState, useEffect } from "react";
import type { Server } from "../../../../types";
import { FormField, FormSection } from "../../../ui";
import { generateServerId, extractExistingIds } from "../../../../lib/id-utils";

interface ServerFormProps {
  server: Server | null;
  onSave: (server: Server) => void;
  onCancel: () => void;
  editMode: boolean;
  existingServers?: Server[];
}

const ServerForm: React.FC<ServerFormProps> = ({ server, onSave, onCancel, editMode, existingServers = [] }) => {
  const [localServer, setLocalServer] = useState<Server>(
    server ?? {
      id: "",
      name: "",
      url: "",
      port: 8080,
      allowUnauthenticatedPublishers: false,
      publishers: [],
      healthChecks: [],
    },
  );

  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // Validate server name
    if (!localServer.name.trim()) {
      newErrors.name = "Server name is required";
    }

    // Validate server URL
    if (!localServer.url.trim()) {
      newErrors.url = "Server URL is required";
    } else {
      try {
        const url = new URL(localServer.url);
        if (!["http:", "https:"].includes(url.protocol)) {
          newErrors.url = "URL must use http:// or https:// protocol";
        }
      } catch {
        newErrors.url = "Invalid URL format";
      }
    }

    // Validate port number
    if (!localServer.port || localServer.port < 1 || localServer.port > 65535) {
      newErrors.port = "Port must be between 1 and 65535";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (validateForm()) {
      // Generate ID for new servers (when not in edit mode)
      const serverToSave = { ...localServer };
      if (!editMode || !serverToSave.id) {
        const existingIds = extractExistingIds(existingServers);
        serverToSave.id = generateServerId(serverToSave.name, existingIds);
      }
      onSave(serverToSave);
    }
  };

  const handleInputChange = (field: keyof Server, value: string | number | boolean) => {
    const updatedServer = {
      ...localServer,
      [field]: value,
    };
    setLocalServer(updatedServer);

    // Clear error when user starts typing
    if (errors[field as string]) {
      setErrors((prev) => ({ ...prev, [field as string]: "" }));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormSection title="Server Configuration" description="Configure the Odyssey Health Server connection details">
        <div className="space-y-4">
          <FormField label="Server Name" required error={errors.name} description="Display name for this server">
            <input
              type="text"
              value={localServer.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              placeholder="Enter server name"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField
            label="Server URL"
            required
            error={errors.url}
            description="Full URL of the Odyssey Health Server (including protocol)"
          >
            <input
              type="url"
              value={localServer.url}
              onChange={(e) => handleInputChange("url", e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField
            label="Port Number"
            required
            error={errors.port}
            description="Port number for the server connection (1-65535)"
          >
            <input
              type="number"
              value={localServer.port}
              onChange={(e) => handleInputChange("port", parseInt(e.target.value) || 8080)}
              min="1"
              max="65535"
              placeholder="8080"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField
            label="Allow Unauthenticated Publishers"
            description="Enable publishers to connect without authentication (less secure)"
          >
            <div className="flex items-center">
              <input
                type="checkbox"
                id="allowUnauthenticatedPublishers"
                checked={localServer.allowUnauthenticatedPublishers || false}
                onChange={(e) => handleInputChange("allowUnauthenticatedPublishers", e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 rounded dark:bg-gray-700"
              />
              <label
                htmlFor="allowUnauthenticatedPublishers"
                className="ml-2 block text-sm text-gray-900 dark:text-gray-300"
              >
                Allow publishers to connect without authentication
              </label>
            </div>
          </FormField>
        </div>
      </FormSection>

      <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200 dark:border-gray-600">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!localServer.name.trim() || !localServer.url.trim()}
          className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {editMode ? "Update Server" : "Add Server"}
        </button>
      </div>
    </form>
  );
};

export default ServerForm;
