import React, { useMemo, useEffect, useState } from "react";

export interface SensorReading {
  sensorId: string;
  timestamp: string; // ISO timestamp from sensor
  receivedAt: number; // Local timestamp when received (milliseconds)
  messageTimestamp: string | null; // WebSocket message header timestamp
  fields: Record<string, any>;
  tags: Record<string, string>;
}

interface SensorDataTableProps {
  sensorData: Map<string, SensorReading>;
  maxAge: number | null; // Maximum age in seconds, null for no limit
}

const SensorDataTable: React.FC<SensorDataTableProps> = ({ sensorData, maxAge }) => {
  // Force re-render every second for age updates
  const [, setTick] = useState(0);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  useEffect(() => {
    const interval = setInterval(() => {
      setTick((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const toggleRowExpansion = (uniqueKey: string) => {
    setExpandedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(uniqueKey)) {
        newSet.delete(uniqueKey);
      } else {
        newSet.add(uniqueKey);
      }
      return newSet;
    });
  };
  // Sort sensor data by unique key (which includes sensor ID + tags)
  const sortedSensorData = useMemo(() => {
    return Array.from(sensorData.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([uniqueKey, reading]) => ({ uniqueKey, reading }));
  }, [sensorData]);

  const calculatePublisherLatency = (sensorTimestamp: string, messageTimestamp: string | null): number => {
    try {
      if (!messageTimestamp) {
        return 0;
      }

      // Parse both timestamps to milliseconds since Unix epoch
      const msgTime = new Date(messageTimestamp).getTime();
      const sensorTime = new Date(sensorTimestamp).getTime();
      const latency = msgTime - sensorTime;

      return latency;
    } catch (error) {
      return 0;
    }
  };

  const calculateServerLatency = (messageTimestamp: string | null, receivedAt: number): number => {
    try {
      if (!messageTimestamp) {
        return 0;
      }

      // Parse message timestamp to milliseconds since Unix epoch
      const msgTime = new Date(messageTimestamp).getTime();
      const latency = receivedAt - msgTime;

      return latency;
    } catch (error) {
      return 0;
    }
  };

  const validateSensorData = (reading: SensorReading): string[] => {
    const warnings: string[] = [];

    try {
      const now = Date.now();
      const fiveMinutesMs = 5 * 60 * 1000; // 5 minutes in milliseconds

      // Parse timestamps
      const sensorTime = new Date(reading.timestamp).getTime();
      const receivedTime = reading.receivedAt;

      // Check if we have message timestamp for comparison
      if (reading.messageTimestamp) {
        const messageTime = new Date(reading.messageTimestamp).getTime();

        // Check if publisher and server clocks differ (sensor time vs message time)
        if (Math.abs(messageTime - sensorTime) > fiveMinutesMs) {
          warnings.push("Publisher and Odyssey Server clocks differ!");
        }

        // Check if server clock differs from this system (message time vs received time)
        if (Math.abs(receivedTime - messageTime) > fiveMinutesMs) {
          warnings.push("Odyssey Server clock differs from this system!");
        }
      }

      // Check if publisher clock differs from this system (sensor time vs received time)
      if (Math.abs(receivedTime - sensorTime) > fiveMinutesMs) {
        warnings.push("Publisher clock differs from this system!");
      }
    } catch (error) {
      warnings.push("Error validating timestamps");
    }

    return warnings;
  };

  const calculateAge = (sensorTimestamp: string): number => {
    try {
      const sensorTime = new Date(sensorTimestamp).getTime();
      const now = Date.now();
      return Math.max(0, (now - sensorTime) / 1000); // Age in seconds
    } catch {
      return 0;
    }
  };

  const getAgeColor = (age: number): string => {
    if (maxAge === null) {
      // No max age limit, always show green
      return "rgb(34, 197, 94)"; // green-500
    }

    const ratio = Math.min(age / maxAge, 1); // Clamp to 1

    // Interpolate from green (34, 197, 94) to gray (107, 114, 128)
    const green = { r: 34, g: 197, b: 94 };
    const gray = { r: 107, g: 114, b: 128 };

    const r = Math.round(green.r + (gray.r - green.r) * ratio);
    const g = Math.round(green.g + (gray.g - green.g) * ratio);
    const b = Math.round(green.b + (gray.b - green.b) * ratio);

    return `rgb(${r}, ${g}, ${b})`;
  };

  const getTextColor = (age: number): string => {
    if (maxAge === null) {
      // Green background, use white text for contrast
      return "white";
    }

    const ratio = Math.min(age / maxAge, 1);

    // For green to medium gray transition, white text works well throughout
    // But we can adjust based on luminance if needed
    if (ratio < 0.3) {
      return "white"; // White on green/light gray
    } else {
      return "white"; // White on darker gray
    }
  };

  const formatAge = (age: number): string => {
    if (age < 60) {
      return `${age.toFixed(0)}s`;
    } else if (age < 3600) {
      return `${(age / 60).toFixed(0)}m`;
    } else {
      return `${(age / 3600).toFixed(0)}h`;
    }
  };

  const formatTimestamp = (timestamp: number): string => {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  const formatLatency = (latency: number): string => {
    if (latency === 0) return "N/A";
    return `${latency}ms`;
  };

  const renderFieldsAndValues = (fields: Record<string, any>): React.ReactElement[] => {
    return Object.entries(fields).map(([fieldName, value], index) => (
      <div key={`${fieldName}-${index}`} className="text-xs leading-tight">
        <span className="text-yellow-600 dark:text-yellow-400">{fieldName}</span>
        <span className="text-gray-500 dark:text-gray-400 mx-1">=</span>
        <span className="text-green-600 dark:text-green-400">
          {typeof value === "object" ? JSON.stringify(value) : String(value)}
        </span>
      </div>
    ));
  };

  const renderTagsAndValues = (tags: Record<string, string>): React.ReactElement[] => {
    return Object.entries(tags).map(([tagName, value], index) => (
      <div key={`${tagName}-${index}`} className="text-xs leading-tight">
        <span className="text-purple-600 dark:text-purple-400">{tagName}</span>
        <span className="text-gray-500 dark:text-gray-400 mx-1">=</span>
        <span className="text-blue-600 dark:text-blue-300">{value}</span>
      </div>
    ));
  };

  if (sortedSensorData.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        <div className="text-center">
          <p className="text-lg mb-2">No sensor data received</p>
          <p className="text-sm">Connect to a server to start streaming sensor data</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-900">
      <table className="w-full text-sm font-mono">
        <thead className="sticky top-0 bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <tr>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[50px]"></th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[120px]">Received At</th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[120px]">
              Publisher Latency
            </th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[120px]">Server Latency</th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[150px]">Sensor</th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[200px]">Fields</th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[200px]">Tags</th>
            <th className="text-left p-3 text-gray-600 dark:text-gray-300 font-medium min-w-[80px]">Age</th>
          </tr>
        </thead>
        <tbody>
          {sortedSensorData.map(({ uniqueKey, reading }) => {
            const publisherLatency = calculatePublisherLatency(reading.timestamp, reading.messageTimestamp);
            const serverLatency = calculateServerLatency(reading.messageTimestamp, reading.receivedAt);
            const age = calculateAge(reading.timestamp);
            const ageColor = getAgeColor(age);
            const fieldsEntries = renderFieldsAndValues(reading.fields);
            const tagsEntries = renderTagsAndValues(reading.tags);
            const warnings = validateSensorData(reading);
            const isExpanded = expandedRows.has(uniqueKey);

            return (
              <React.Fragment key={uniqueKey}>
                <tr className="border-b border-gray-200 dark:border-gray-800 hover:bg-gray-100/50 dark:hover:bg-gray-800/50 transition-colors duration-150">
                  <td className="p-3 align-top">
                    {warnings.length > 0 ? (
                      <button
                        onClick={() => toggleRowExpansion(uniqueKey)}
                        className="flex items-center justify-center w-5 h-5 text-yellow-600 dark:text-yellow-400 hover:text-yellow-700 dark:hover:text-yellow-300 transition-colors cursor-pointer"
                      >
                        <svg
                          className="w-5 h-5"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            fillRule="evenodd"
                            d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                    ) : null}
                  </td>
                  <td className="p-3 text-gray-500 dark:text-gray-400 align-top">
                    {formatTimestamp(reading.receivedAt)}
                  </td>
                  <td className="p-3 align-top">
                    <span
                      className={`${
                        publisherLatency > 1000
                          ? "text-red-600 dark:text-red-400"
                          : publisherLatency > 500
                            ? "text-yellow-600 dark:text-yellow-400"
                            : "text-green-600 dark:text-green-400"
                      }`}
                    >
                      {formatLatency(publisherLatency)}
                    </span>
                  </td>
                  <td className="p-3 align-top">
                    <span
                      className={`${
                        serverLatency > 1000
                          ? "text-red-600 dark:text-red-400"
                          : serverLatency > 500
                            ? "text-yellow-600 dark:text-yellow-400"
                            : "text-green-600 dark:text-green-400"
                      }`}
                    >
                      {formatLatency(serverLatency)}
                    </span>
                  </td>
                  <td className="p-3 text-blue-600 dark:text-blue-400 align-top font-medium">{reading.sensorId}</td>
                  <td className="p-3 align-top">
                    <div className="space-y-1">
                      {fieldsEntries.length > 0 ? (
                        fieldsEntries
                      ) : (
                        <div className="text-xs text-gray-500">No fields</div>
                      )}
                    </div>
                  </td>
                  <td className="p-3 align-top">
                    <div className="space-y-1">
                      {tagsEntries.length > 0 ? tagsEntries : <div className="text-xs text-gray-500">No tags</div>}
                    </div>
                  </td>
                  <td className="p-3 align-top">
                    <div className="flex justify-center">
                      <div
                        className="w-8 h-8 rounded-full border border-gray-600 flex items-center justify-center"
                        style={{ backgroundColor: ageColor }}
                      >
                        <span className="text-xs font-medium" style={{ color: getTextColor(age) }}>
                          {formatAge(age)}
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
                {isExpanded && warnings.length > 0 && (
                  <tr className="border-b border-gray-200 dark:border-gray-800">
                    <td colSpan={8} className="px-3 py-2 bg-yellow-100 dark:bg-yellow-900/20">
                      <div className="flex items-start space-x-2">
                        <svg
                          className="w-4 h-4 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                        <div className="flex-1">
                          <div className="text-xs font-medium text-yellow-700 dark:text-yellow-300 mb-1">
                            Validation Warnings:
                          </div>
                          <div className="space-y-1">
                            {warnings.map((warning, index) => (
                              <div key={index} className="text-xs text-yellow-800 dark:text-yellow-200 leading-relaxed">
                                • {warning}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default SensorDataTable;
