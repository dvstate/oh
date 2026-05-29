import React, { useState, useEffect } from "react";
import type { Tag } from "../../../../types";
import { FormField, FormSection, ActionButton } from "../../../ui";

interface TagFormProps {
  initialData?: Tag;
  onSave: (tag: Tag) => void;
  onCancel: () => void;
  existingTagIds?: string[];
}

const TagForm: React.FC<TagFormProps> = ({ initialData, onSave, onCancel, existingTagIds = [] }) => {
  const [formData, setFormData] = useState<Tag>(
    initialData || {
      id: "",
      description: "",
      values: [],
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

    // Validate tag ID
    if (!formData.id.trim()) {
      newErrors.id = "Tag ID is required";
    } else if (!/^[a-zA-Z0-9_-]+$/.test(formData.id)) {
      newErrors.id = "Tag ID can only contain letters, numbers, underscores, and hyphens";
    } else if (existingTagIds.includes(formData.id.trim()) && formData.id !== initialData?.id) {
      newErrors.id = "Tag ID must be unique within this sensor";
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
        values: formData.values.filter((value) => value.trim() !== ""),
      });
    }
  };

  const handleInputChange = (field: keyof Tag, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const addValue = () => {
    setFormData((prev) => ({
      ...prev,
      values: [...prev.values, ""],
    }));
  };

  const updateValue = (index: number, value: string) => {
    setFormData((prev) => ({
      ...prev,
      values: prev.values.map((v, i) => (i === index ? value : v)),
    }));
  };

  const removeValue = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      values: prev.values.filter((_, i) => i !== index),
    }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormSection title="Tag Configuration" description="Define the tag properties and possible values">
        <div className="space-y-4">
          <FormField
            label="Tag ID"
            required
            error={errors.id}
            description="Unique identifier for this tag (letters, numbers, _, -)"
          >
            <input
              type="text"
              value={formData.id}
              onChange={(e) => handleInputChange("id", e.target.value)}
              placeholder="tag_id"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField
            label="Description"
            error={errors.description}
            description={`Brief description of this tag (${formData.description.length}/50 characters)`}
          >
            <input
              type="text"
              value={formData.description}
              onChange={(e) => handleInputChange("description", e.target.value.slice(0, 50))}
              placeholder="Tag description"
              maxLength={50}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </FormField>

          <FormField label="Tag Values" description="Define the possible values for this tag">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600 dark:text-gray-400">Values ({formData.values.length})</span>
                <ActionButton variant="secondary" size="sm" onClick={addValue}>
                  <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Value
                </ActionButton>
              </div>

              {formData.values.length === 0 ? (
                <div className="text-center py-4 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    No values defined. Click "Add Value" to add possible tag values.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {formData.values.map((value, index) => (
                    <div key={index} className="flex items-center space-x-2">
                      <input
                        type="text"
                        value={value}
                        onChange={(e) => updateValue(index, e.target.value)}
                        placeholder={`Value ${index + 1}`}
                        className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeValue(index)}
                        className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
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
          disabled={!formData.id.trim()}
          className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {initialData ? "Update Tag" : "Add Tag"}
        </button>
      </div>
    </form>
  );
};

export default TagForm;
