import React, { useState, useEffect } from "react";
import { FiSave, FiX, FiPlus, FiTrash2 } from "react-icons/fi";
import Modal from "../../ui/modals/Modal";
import type { PublisherConfig } from "../../../types";

interface PublisherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (publisher: PublisherConfig) => Promise<void>;
  initialData?: PublisherConfig | null;
  mode: "add" | "edit";
}

const PublisherModal: React.FC<PublisherModalProps> = ({ isOpen, onClose, onSave, initialData, mode }) => {
  const [formData, setFormData] = useState<PublisherConfig>({
    id: "",
    name: "",
    description: "",
    sensorIds: [],
    publicKey: "",
  });
  const [newSensorId, setNewSensorId] = useState("");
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
          sensorIds: [],
          publicKey: "",
        });
      }
      setNewSensorId("");
      setError(null);
    }
  }, [isOpen, initialData, mode]);

  const handleInputChange = (field: keyof Omit<PublisherConfig, "sensorIds">, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    // Clear error when user starts typing
    if (error) setError(null);
  };

  const handleAddSensorId = () => {
    const trimmedId = newSensorId.trim();
    if (!trimmedId) return;

    if (formData.sensorIds.includes(trimmedId)) {
      setError("Sensor ID already exists in the list");
      return;
    }

    setFormData((prev) => ({
      ...prev,
      sensorIds: [...prev.sensorIds, trimmedId],
    }));
    setNewSensorId("");
    if (error) setError(null);
  };

  const handleRemoveSensorId = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      sensorIds: prev.sensorIds.filter((_, i) => i !== index),
    }));
  };

  const handleSensorIdKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddSensorId();
    }
  };

  const validateForm = (): string | null => {
    if (!formData.id.trim()) return "Publisher ID is required";
    if (!formData.name.trim()) return "Publisher name is required";
    if (!formData.publicKey.trim()) return "Public key is required";

    // Basic ID validation (alphanumeric, underscore, hyphen)
    if (!/^[a-zA-Z0-9_-]+$/.test(formData.id)) {
      return "Publisher ID can only contain letters, numbers, underscores, and hyphens";
    }

    // Basic public key validation (should be a reasonable length)
    if (formData.publicKey.length < 32) {
      return "Public key appears to be too short";
    }

    // Validate sensor IDs
    for (const sensorId of formData.sensorIds) {
      if (!/^[a-zA-Z0-9_-]+$/.test(sensorId)) {
        return `Sensor ID "${sensorId}" contains invalid characters. Only letters, numbers, underscores, and hyphens are allowed.`;
      }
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
      setError(err instanceof Error ? err.message : "Failed to save publisher");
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
    <Modal isOpen={isOpen} onClose={handleClose} title={mode === "add" ? "Add Publisher" : "Edit Publisher"} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Error Display */}
        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          </div>
        )}

        {/* Publisher ID */}
        <div>
          <label htmlFor="publisher-id" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Publisher ID *
          </label>
          <input
            id="publisher-id"
            type="text"
            value={formData.id}
            onChange={(e) => handleInputChange("id", e.target.value)}
            disabled={mode === "edit" || isLoading}
            placeholder="e.g., publisher_001"
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed"
          />
          {mode === "edit" && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Publisher ID cannot be changed after creation
            </p>
          )}
        </div>

        {/* Publisher Name */}
        <div>
          <label htmlFor="publisher-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Publisher Name *
          </label>
          <input
            id="publisher-name"
            type="text"
            value={formData.name}
            onChange={(e) => handleInputChange("name", e.target.value)}
            disabled={isLoading}
            placeholder="e.g., Sensor Data Publisher"
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800"
          />
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="publisher-description"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Description
          </label>
          <textarea
            id="publisher-description"
            value={formData.description}
            onChange={(e) => handleInputChange("description", e.target.value)}
            disabled={isLoading}
            placeholder="Optional description of this publisher's role or purpose"
            rows={3}
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800"
          />
        </div>

        {/* Sensor IDs */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Sensor IDs</label>
          <div className="space-y-2">
            {/* Add new sensor ID */}
            <div className="flex space-x-2">
              <input
                type="text"
                value={newSensorId}
                onChange={(e) => setNewSensorId(e.target.value)}
                onKeyPress={handleSensorIdKeyPress}
                disabled={isLoading}
                placeholder="Enter sensor ID and press Enter or click Add"
                className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800"
              />
              <button
                type="button"
                onClick={handleAddSensorId}
                disabled={isLoading || !newSensorId.trim()}
                className="px-3 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FiPlus className="w-4 h-4" />
              </button>
            </div>

            {/* List of sensor IDs */}
            {formData.sensorIds.length > 0 && (
              <div className="border border-gray-200 dark:border-gray-600 rounded-md p-3 bg-gray-50 dark:bg-gray-800">
                <div className="space-y-2">
                  {formData.sensorIds.map((sensorId, index) => (
                    <div key={index} className="flex items-center justify-between py-1">
                      <span className="text-sm text-gray-900 dark:text-gray-100 font-mono">{sensorId}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSensorId(index)}
                        disabled={isLoading}
                        className="p-1 text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors duration-200 disabled:opacity-50"
                        title="Remove sensor ID"
                      >
                        <FiTrash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {formData.sensorIds.length === 0 && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                No sensor IDs configured. Add sensor IDs that this publisher is allowed to publish data for.
              </p>
            )}
          </div>
        </div>

        {/* Public Key */}
        <div>
          <label
            htmlFor="publisher-public-key"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Public Key *
          </label>
          <textarea
            id="publisher-public-key"
            value={formData.publicKey}
            onChange={(e) => handleInputChange("publicKey", e.target.value)}
            disabled={isLoading}
            placeholder="Paste the publisher's public key here"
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
                {mode === "add" ? "Add Publisher" : "Save Changes"}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default PublisherModal;
