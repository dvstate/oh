import React, { useState, useEffect } from "react";
import type { Publisher, Sensor } from "../../../../types";
import { FormField, FormSection } from "../../../ui";
import SensorListEditor from "../sensors/SensorListEditor";
import { generatePublisherId, extractExistingIds } from "../../../../lib/id-utils";
import logger from "../../../../lib/logger";

interface PublisherFormProps {
  publisher: Publisher | null;
  onSave: (publisher: Publisher) => void;
  onCancel: () => void;
  editMode: boolean;
  existingPublishers?: Publisher[];
}

const PublisherForm: React.FC<PublisherFormProps> = ({
  publisher,
  onSave,
  onCancel,
  editMode,
  existingPublishers = [],
}) => {
  const [localPublisher, setLocalPublisher] = useState<Publisher>(
    publisher ?? {
      id: "",
      name: "",
      publicKey: "",
      sensors: [],
    },
  );
  logger.debug("PublisherForm initialized", {
    publisherName: localPublisher.name,
    sensorCount: localPublisher.sensors.length,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // Validate publisher name
    if (!localPublisher.name.trim()) {
      newErrors.name = "Publisher name is required";
    }

    // Validate public key (optional, only validate if provided)
    if (localPublisher.publicKey?.trim()) {
      const publicKeyPattern = /^-----BEGIN PUBLIC KEY-----[\s\S]*-----END PUBLIC KEY-----$/;
      if (!publicKeyPattern.test(localPublisher.publicKey.trim())) {
        newErrors.publicKey = "Invalid RSA public key format";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    logger.debug("PublisherForm handleSubmit", {
      publisherName: localPublisher.name,
      sensorCount: localPublisher.sensors.length,
    });
    if (validateForm()) {
      // Generate ID for new publishers (when not in edit mode)
      const publisherToSave = { ...localPublisher };
      if (!editMode || !publisherToSave.id) {
        const existingIds = extractExistingIds(existingPublishers);
        publisherToSave.id = generatePublisherId(publisherToSave.name, existingIds);
      }
      onSave(publisherToSave);
    }
  };

  const handleInputChange = (field: keyof Publisher, value: string | undefined) => {
    const updatedPublisher = {
      ...localPublisher,
      [field]: value,
    };
    setLocalPublisher(updatedPublisher);

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleSensorListEditorChange = (sensors: Sensor[]) => {
    logger.debug("PublisherForm handleSensorListEditorChange", { sensorCount: sensors.length });
    setLocalPublisher((prev) => ({ ...prev, sensors: sensors }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormSection title="Publisher Configuration" description="Define the publisher properties and authentication">
        <div className="space-y-4">
          <FormField label="Publisher Name" required error={errors.name} description="Display name for this publisher">
            <input
              type="text"
              value={localPublisher.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              placeholder="Enter publisher name"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField
            label="RSA Public Key"
            error={errors.publicKey}
            description="RSA public key for JWT signature verification (optional)"
          >
            <textarea
              rows={5}
              value={localPublisher.publicKey || ""}
              onChange={(e) => handleInputChange("publicKey", e.target.value || undefined)}
              placeholder="-----BEGIN PUBLIC KEY-----&#10;...&#10;-----END PUBLIC KEY-----"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white font-mono text-sm"
            />
          </FormField>
        </div>
      </FormSection>

      {/* Sensors Section */}
      <FormSection title="Sensors" description="Define the sensors that this publisher will provide data for">
        <SensorListEditor sensors={localPublisher.sensors} onChange={handleSensorListEditorChange} />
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
          disabled={!localPublisher.name.trim()}
          className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {editMode ? "Update Publisher" : "Add Publisher"}
        </button>
      </div>
    </form>
  );
};

export default PublisherForm;
