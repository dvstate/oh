import React from "react";
import type { Field } from "../../../../types";
import { ActionButton } from "../../../ui";

interface FieldCardProps {
  field: Field;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
}

const FieldCard: React.FC<FieldCardProps> = ({
  field,
  index,
  onEdit,
  onDelete,
}) => {
  const getFieldTypeDisplay = (type: string) => {
    switch (type) {
      case "STRING":
        return "String";
      case "NUMBER":
        return "Number";
      case "BOOLEAN":
        return "Boolean";
      case "DATE":
        return "Date";
      case "JSON":
        return "JSON";
      default:
        return type;
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h5 className="text-sm font-medium text-gray-900 dark:text-white">
          {field.id || `Field ${index + 1}`}
        </h5>
        <div className="flex items-center space-x-2">
          <ActionButton variant="secondary" size="sm" onClick={onEdit}>
            <svg
              className="w-3 h-3 mr-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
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
            <svg
              className="w-3 h-3 mr-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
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

      <div className="space-y-2">
        <div>
          <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
            Type:
          </span>
          <span className="ml-2 inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
            {getFieldTypeDisplay(field.type)}
          </span>
        </div>
        <div>
          <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
            Description:
          </span>
          <span className="ml-2 text-xs text-gray-600 dark:text-gray-400">
            {field.description || "No description"}
          </span>
        </div>
      </div>
    </div>
  );
};

export default FieldCard;
