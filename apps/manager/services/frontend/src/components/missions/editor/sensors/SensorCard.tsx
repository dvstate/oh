import React from "react";
import type { Sensor, Field, Tag } from "../../../../types";
import { ActionButton } from "../../../ui";

interface SensorCardProps {
  sensor: Sensor;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
}

// Read-only Field Row component (no edit/delete buttons)
const FieldDisplayRow: React.FC<{ field: Field }> = ({ field }) => {
  return (
    <div className="flex items-center space-x-4 py-2 px-3 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">
      <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{field.id}</span>
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
        {field.type}
      </span>
      {field.description && (
        <span className="text-xs text-gray-600 dark:text-gray-400 truncate">{field.description}</span>
      )}
    </div>
  );
};

// Read-only Tag Row component (no edit/delete buttons)
const TagDisplayRow: React.FC<{ tag: Tag }> = ({ tag }) => {
  return (
    <div className="flex items-center space-x-4 py-2 px-3 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">
      <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{tag.id}</span>

      {tag.values.length > 0 && (
        <div className="flex items-center space-x-1">
          {tag.values.slice(0, 5).map((value, valueIndex) => (
            <span
              key={valueIndex}
              className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
            >
              {value || `Value ${valueIndex + 1}`}
            </span>
          ))}
          {tag.values.length > 5 && (
            <span className="text-xs text-gray-500 dark:text-gray-400">+{tag.values.length - 5}</span>
          )}
        </div>
      )}
      {tag.description && <span className="text-xs text-gray-600 dark:text-gray-400 truncate">{tag.description}</span>}
    </div>
  );
};

const SensorCard: React.FC<SensorCardProps> = ({ sensor, index, onEdit, onDelete }) => {
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
      {/* Header Section - Keep as-is */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center">
          <div className="flex-shrink-0">
            <div className="w-8 h-8 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center">
              <svg
                className="w-4 h-4 text-green-600 dark:text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
                />
              </svg>
            </div>
          </div>
          <div className="ml-3">
            <h5 className="text-sm font-medium text-gray-900 dark:text-white">{sensor.id || `Sensor ${index + 1}`}</h5>
            <p className="text-xs text-gray-500 dark:text-gray-400">{sensor.description || "No description"}</p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <ActionButton variant="secondary" size="sm" onClick={onEdit}>
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
            Edit
          </ActionButton>
          <ActionButton variant="danger" size="sm" onClick={onDelete}>
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
            Delete
          </ActionButton>
        </div>
      </div>

      {/* Separator Line - Replace count badges */}
      <div className="border-t border-gray-200 dark:border-gray-600 mb-4"></div>

      {/* Detailed Fields Section */}
      {sensor.fields.length > 0 && (
        <div className="mb-4">
          <h6 className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-2">
            Fields ({sensor.fields.length})
          </h6>
          <div className="space-y-2">
            {sensor.fields.map((field, fieldIndex) => (
              <FieldDisplayRow key={fieldIndex} field={field} />
            ))}
          </div>
        </div>
      )}

      {/* Detailed Tags Section */}
      {sensor.tags.length > 0 && (
        <div>
          <h6 className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-2">
            Tags ({sensor.tags.length})
          </h6>
          <div className="space-y-2">
            {sensor.tags.map((tag, tagIndex) => (
              <TagDisplayRow key={tagIndex} tag={tag} />
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {sensor.fields.length === 0 && sensor.tags.length === 0 && (
        <div className="text-center py-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">No fields or tags configured</p>
        </div>
      )}
    </div>
  );
};

export default SensorCard;
