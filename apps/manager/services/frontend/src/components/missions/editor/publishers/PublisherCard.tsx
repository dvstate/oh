import React from "react";
import type { Publisher, Sensor } from "../../../../types";
import { ActionButton } from "../../../ui";

interface PublisherCardProps {
  publisher: Publisher;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
}

// Component to display detailed sensor information
const SensorDetailRow: React.FC<{ sensor: Sensor }> = ({ sensor }) => {
  return (
    <div className="space-y-2">
      {/* Sensor Name Row */}
      <div className="flex items-center">
        {/* Sensor Icon */}
        <div className="flex-shrink-0 mr-2">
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
        <span className="text-sm font-medium text-gray-900 dark:text-white">{sensor.id}</span>
        {sensor.description && (
          <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">{sensor.description}</span>
        )}
      </div>

      {/* Fields Row */}
      {sensor.fields.length > 0 && (
        <div className="ml-4">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-400 mr-2">Fields:</span>
          <div className="inline-flex flex-wrap gap-1">
            {sensor.fields.map((field, fieldIndex) => (
              <span
                key={fieldIndex}
                className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
              >
                {field.id}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tags Row */}
      {sensor.tags.length > 0 && (
        <div className="ml-4">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-400 mr-2">Tags:</span>
          <div className="inline-flex flex-wrap gap-1">
            {sensor.tags.map((tag, tagIndex) => (
              <div key={tagIndex} className="inline-flex items-center">
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 mr-1">
                  {tag.id}
                </span>
                {tag.values.length > 0 && (
                  <div className="inline-flex gap-0.5 mr-2">
                    {tag.values.slice(0, 3).map((value, valueIndex) => (
                      <span
                        key={valueIndex}
                        className="inline-flex items-center px-1 py-0.5 rounded text-xs bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                      >
                        {value}
                      </span>
                    ))}
                    {tag.values.length > 3 && (
                      <span className="text-xs text-gray-500 dark:text-gray-400">+{tag.values.length - 3}</span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const PublisherCard: React.FC<PublisherCardProps> = ({ publisher, index, onEdit, onDelete }) => {
  const hasPublicKey = publisher.publicKey && publisher.publicKey.trim() !== "";

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
      {/* Header Section */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center">
          {/* Publisher Icon */}
          <div className="flex-shrink-0">
            <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
              <svg
                className="w-4 h-4 text-blue-600 dark:text-blue-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V6a2 2 0 00-2-2M9 12l2 2 4-4"
                />
              </svg>
            </div>
          </div>

          {/* Publisher Name */}
          <div className="ml-3">
            <h4 className="text-sm font-medium text-gray-900 dark:text-white">
              {publisher.name || `Publisher ${index + 1}`}
            </h4>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {/* Key Status Icon - Right Side */}
          <div className="flex-shrink-0 relative" title={hasPublicKey ? "Public key configured" : "No public key set"}>
            {hasPublicKey ? (
              // Secured - Green key icon
              <svg className="w-5 h-5 text-green-600 dark:text-green-400" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 8a6 6 0 01-7.743 5.743L10 14l-1 1-1 1H6v2H2v-4l4.257-4.257A6 6 0 1118 8zm-6-4a1 1 0 100 2 2 2 0 012 2 1 1 0 102 0 4 4 0 00-4-4z"
                  clipRule="evenodd"
                />
              </svg>
            ) : (
              // Not secured - Key with prohibition symbol
              <div className="relative">
                <svg className="w-5 h-5 text-gray-400 dark:text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M18 8a6 6 0 01-7.743 5.743L10 14l-1 1-1 1H6v2H2v-4l4.257-4.257A6 6 0 1118 8zm-6-4a1 1 0 100 2 2 2 0 012 2 1 1 0 102 0 4 4 0 00-4-4z"
                    clipRule="evenodd"
                  />
                </svg>
                {/* Prohibition symbol overlay */}
                <svg
                  className="absolute inset-0 w-5 h-5 text-red-500 dark:text-red-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <circle cx="12" cy="12" r="10" strokeWidth="2" />
                  <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" strokeWidth="2" />
                </svg>
              </div>
            )}
          </div>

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

      {/* Separator Line */}
      <div className="border-t border-gray-200 dark:border-gray-600 mb-4"></div>

      {/* Detailed Sensors Section */}
      {publisher.sensors.length > 0 && (
        <div>
          <h6 className="text-xs font-semibold text-blue-700 dark:text-blue-300 uppercase tracking-wide mb-3">
            Sensors ({publisher.sensors.length})
          </h6>
          <div className="space-y-4">
            {publisher.sensors.map((sensor, sensorIndex) => (
              <SensorDetailRow key={sensorIndex} sensor={sensor} />
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {publisher.sensors.length === 0 && (
        <div className="text-center py-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">No sensors configured</p>
        </div>
      )}
    </div>
  );
};

export default PublisherCard;
