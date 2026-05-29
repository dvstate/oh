import React, { useState, useEffect } from "react";
import type { Field } from "../../../../types";
import { FormField, FormSection } from "../../../ui";

interface FieldFormProps {
  initialData?: Field;
  onSave: (field: Field) => void;
  onCancel: () => void;
  existingFieldIds?: string[];
}

const FieldForm: React.FC<FieldFormProps> = ({ initialData, onSave, onCancel, existingFieldIds = [] }) => {
  const [formData, setFormData] = useState<Field>(
    initialData || {
      id: "",
      description: "",
      type: "STRING",
    },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialData) {
      setFormData(initialData);
    }
  }, [initialData]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // Validate field ID
    if (!formData.id.trim()) {
      newErrors.id = "Field ID is required";
    } else if (!/^[a-zA-Z0-9_-]+$/.test(formData.id)) {
      newErrors.id = "Field ID can only contain letters, numbers, underscores, and hyphens";
    } else if (existingFieldIds.includes(formData.id.trim()) && formData.id !== initialData?.id) {
      newErrors.id = "Field ID must be unique within this sensor";
    }

    // Validate description
    if (formData.description.length > 50) {
      newErrors.description = "Description cannot exceed 50 characters";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (validateForm()) {
      onSave({
        ...formData,
        id: formData.id.trim(),
        description: formData.description.trim(),
      });
    }
  };

  const handleInputChange = (field: keyof Field, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormSection title="Field Configuration" description="Define the field properties and data type">
        <div className="space-y-4">
          <FormField
            label="Field ID"
            required
            error={errors.id}
            description="Unique identifier for this field (letters, numbers, _, -)"
          >
            <input
              type="text"
              value={formData.id}
              onChange={(e) => handleInputChange("id", e.target.value)}
              placeholder="field_id"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField label="Data Type" required description="The data type for this field">
            <select
              value={formData.type}
              onChange={(e) => handleInputChange("type", e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            >
              <option value="STRING">String</option>
              <option value="FLOAT">Float</option>
              <option value="BOOL">Boolean</option>
              <option value="INT">Int</option>
            </select>
          </FormField>

          <FormField
            label="Description"
            error={errors.description}
            description={`Brief description of this field (${formData.description.length}/50 characters)`}
          >
            <input
              type="text"
              value={formData.description}
              onChange={(e) => handleInputChange("description", e.target.value.slice(0, 50))}
              placeholder="Field description"
              maxLength={50}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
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
          disabled={!formData.id.trim()}
          className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {initialData ? "Update Field" : "Add Field"}
        </button>
      </div>
    </form>
  );
};

export default FieldForm;
