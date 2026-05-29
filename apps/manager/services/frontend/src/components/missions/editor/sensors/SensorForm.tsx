import React, { useState, useEffect } from "react";
import type { Sensor, Field, Tag } from "../../../../types";
import { FormField, FormSection } from "../../../ui";
import FieldListEditor from "../fields/FieldListEditor";
import TagListEditor from "../tags/TagListEditor";
import { validateMixedCaseId, isIdUnique } from "../../../../lib/id-utils";
import logger from "../../../../lib/logger";

interface SensorFormProps {
  sensor: Sensor | null;
  onSave: (sensor: Sensor) => void;
  onCancel: () => void;
  existingSensorIds?: string[];
  editMode?: boolean;
}

const SensorForm: React.FC<SensorFormProps> = ({ sensor, onSave, onCancel, existingSensorIds = [], editMode }) => {
  const [localSensor, setLocalSensor] = useState<Sensor>(
    sensor ?? {
      id: "",
      description: "",
      fields: [],
      tags: [],
    },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // Validate sensor ID using utility function
    const idValidation = validateMixedCaseId(localSensor.id.trim());
    if (!idValidation.isValid) {
      newErrors.id = idValidation.error!;
    } else if (!editMode && !isIdUnique(localSensor.id.trim(), existingSensorIds)) {
      newErrors.id = "Sensor ID must be unique within this publisher";
    } else if (
      editMode &&
      sensor &&
      localSensor.id.trim() !== sensor.id &&
      !isIdUnique(localSensor.id.trim(), existingSensorIds)
    ) {
      newErrors.id = "Sensor ID must be unique within this publisher";
    }

    // Validate description
    if (localSensor.description && localSensor.description.length > 1000) {
      newErrors.description = "Description must be 1000 characters or less";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (validateForm()) {
      logger.debug("SensorForm handleSubmit localSensor:", localSensor);
      onSave({
        ...localSensor,
        id: localSensor.id.trim(),
        description: (localSensor.description || "").trim(),
      });
    }
  };

  const handleInputChange = (field: keyof Sensor, value: string) => {
    const updatedSensor = { ...localSensor, [field]: value };
    setLocalSensor(updatedSensor);

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleFieldsChange = (fields: Field[]) => {
    setLocalSensor((prev) => ({ ...prev, fields }));
  };

  const handleTagsChange = (tags: Tag[]) => {
    setLocalSensor((prev) => ({ ...prev, tags }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormSection title="Sensor Configuration" description="Define sensors published by this publisher">
        <div className="space-y-4">
          <FormField
            label="Sensor ID"
            required
            error={errors.id}
            description="Unique identifier for this sensor (letters, numbers, _, -)"
          >
            <input
              type="text"
              value={localSensor.id}
              onChange={(e) => handleInputChange("id", e.target.value)}
              placeholder="sensor_id"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField
            label="Description"
            error={errors.description}
            description={`Brief description of this sensor (${(localSensor.description || "").length}/1000 characters)`}
          >
            <textarea
              rows={3}
              value={localSensor.description || ""}
              onChange={(e) => handleInputChange("description", e.target.value)}
              placeholder="Sensor description"
              maxLength={1000}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>
        </div>
      </FormSection>

      {/* Fields Section */}
      <FormSection title="Fields" description="Define the data fields that this sensor will provide">
        <FieldListEditor fields={localSensor.fields} onChange={handleFieldsChange} />
      </FormSection>

      {/* Tags Section */}
      <FormSection title="Tags" description="Define metadata tags for categorizing sensor data">
        <TagListEditor tags={localSensor.tags} onChange={handleTagsChange} />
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
          disabled={!localSensor.id.trim()}
          className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {editMode ? "Update Sensor" : "Add Sensor"}
        </button>
      </div>
    </form>
  );
};

export default SensorForm;
