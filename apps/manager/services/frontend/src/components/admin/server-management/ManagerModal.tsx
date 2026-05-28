import React, { useState, useEffect } from "react";
import { FiSave, FiX } from "react-icons/fi";
import Modal from "../../ui/modals/Modal";
import type { ManagerConfig } from "../../../types";

interface ManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (manager: ManagerConfig) => Promise<void>;
  initialData?: ManagerConfig | null;
  mode: "add" | "edit";
}

const ManagerModal: React.FC<ManagerModalProps> = ({ isOpen, onClose, onSave, initialData, mode }) => {
  const [formData, setFormData] = useState<ManagerConfig>({
    id: "",
    name: "",
    description: "",
    publicKey: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form when modal opens/closes or initialData changes
  useEffect(() => {
    if (isOpen) {
      if (mode === "edit" && initialData) {
        setFormData({ ...initialData });
      } else {
        setFormData({
          id: "",
          name: "",
          description: "",
          publicKey: "",
        });
      }
      setError(null);
    }
  }, [isOpen, initialData, mode]);

  const handleInputChange = (field: keyof ManagerConfig, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    // Clear error when user starts typing
    if (error) setError(null);
  };

  const validateForm = (): string | null => {
    if (!formData.id.trim()) return "Manager ID is required";
    if (!formData.name.trim()) return "Manager name is required";
    if (!formData.publicKey.trim()) return "Public key is required";

    // Basic ID validation (alphanumeric, underscore, hyphen)
    if (!/^[a-zA-Z0-9_-]+$/.test(formData.id)) {
      return "Manager ID can only contain letters, numbers, underscores, and hyphens";
    }

    // Basic public key validation (should be a reasonable length)
    if (formData.publicKey.length < 32) {
      return "Public key appears to be too short";
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await onSave(formData);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save manager");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    if (!isLoading) {
      onClose();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={mode === "add" ? "Add Manager" : "Edit Manager"} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Error Display */}
        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          </div>
        )}

        {/* Manager ID */}
        <div>
          <label htmlFor="manager-id" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Manager ID *
          </label>
          <input
            id="manager-id"
            type="text"
            value={formData.id}
            onChange={(e) => handleInputChange("id", e.target.value)}
            disabled={mode === "edit" || isLoading}
            placeholder="e.g., manager_001"
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed"
          />
          {mode === "edit" && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Manager ID cannot be changed after creation</p>
          )}
        </div>

        {/* Manager Name */}
        <div>
          <label htmlFor="manager-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Manager Name *
          </label>
          <input
            id="manager-name"
            type="text"
            value={formData.name}
            onChange={(e) => handleInputChange("name", e.target.value)}
            disabled={isLoading}
            placeholder="e.g., Primary Manager"
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800"
          />
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="manager-description"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Description
          </label>
          <textarea
            id="manager-description"
            value={formData.description}
            onChange={(e) => handleInputChange("description", e.target.value)}
            disabled={isLoading}
            placeholder="Optional description of this manager's role or purpose"
            rows={3}
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800"
          />
        </div>

        {/* Public Key */}
        <div>
          <label
            htmlFor="manager-public-key"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Public Key *
          </label>
          <textarea
            id="manager-public-key"
            value={formData.publicKey}
            onChange={(e) => handleInputChange("publicKey", e.target.value)}
            disabled={isLoading}
            placeholder="Paste the manager's public key here"
            rows={4}
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800 font-mono text-sm"
          />
        </div>

        {/* Form Actions */}
        <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            onClick={handleClose}
            disabled={isLoading}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
          >
            <FiX className="w-4 h-4 mr-2 inline" />
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Saving...
              </>
            ) : (
              <>
                <FiSave className="w-4 h-4 mr-2" />
                {mode === "add" ? "Add Manager" : "Save Changes"}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default ManagerModal;
