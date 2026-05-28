import React from "react";
import type { Tag } from "../../../../types";
import { ActionButton } from "../../../ui";

interface TagCardProps {
  tag: Tag;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
}

const TagCard: React.FC<TagCardProps> = ({ tag, index, onEdit, onDelete }) => {
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h5 className="text-sm font-medium text-gray-900 dark:text-white">
          {tag.id || `Tag ${index + 1}`}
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
            Values:
          </span>
          <span className="ml-2 inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200">
            {tag.values.length} value{tag.values.length !== 1 ? "s" : ""}
          </span>
        </div>
        <div>
          <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
            Description:
          </span>
          <span className="ml-2 text-xs text-gray-600 dark:text-gray-400">
            {tag.description || "No description"}
          </span>
        </div>
        {tag.values.length > 0 && (
          <div>
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
              Sample Values:
            </span>
            <div className="mt-1 flex flex-wrap gap-1">
              {tag.values.slice(0, 3).map((value, valueIndex) => (
                <span
                  key={valueIndex}
                  className="inline-flex items-center px-2 py-1 rounded text-xs bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200"
                >
                  {value || `Value ${valueIndex + 1}`}
                </span>
              ))}
              {tag.values.length > 3 && (
                <span className="inline-flex items-center px-2 py-1 rounded text-xs bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
                  +{tag.values.length - 3} more
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TagCard;
