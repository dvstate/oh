import React, { useState, useEffect, useRef } from "react";
import { authActions } from "../../stores/auth";
import SensorDataTable from "./SensorDataTable";
import type { SensorReading } from "./SensorDataTable";
import logger from "../../lib/logger";

// Circular buffer for bandwidth tracking
class CircularBuffer {
  private buffer: { timestamp: number; bytes: number }[];
  private index: number;
  private size: number;

  constructor(size: number) {
    this.size = size;
    this.buffer = new Array(size);
    this.index = 0;
  }

  add(bytes: number): void {
    this.buffer[this.index] = { timestamp: Date.now(), bytes };
    this.index = (this.index + 1) % this.size;
  }

  getBytesPerSecond(): number {
    const now = Date.now();
    const oneSecondAgo = now - 1000;

    let totalBytes = 0;
    let validEntries = 0;

    for (let i = 0; i < this.size; i++) {
      const entry = this.buffer[i];
      if (entry && entry.timestamp >= oneSecondAgo) {
        totalBytes += entry.bytes;
        validEntries++;
      }
    }

    return totalBytes; // Bytes in the last second
  }

  clear(): void {
    this.buffer = new Array(this.size);
    this.index = 0;
  }
}

const SensorTailComponent: React.FC = () => {
  const [serverUrl, setServerUrl] = useState<string>("");
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [sensorData, setSensorData] = useState<Map<string, SensorReading>>(new Map());
  const [connectionError, setConnectionError] = useState<string>("");
  const [maxAge, setMaxAge] = useState<number>(30); // Default to 30 seconds
  const [bandwidth, setBandwidth] = useState<number>(0); // Bytes per second
  const [totalBytes, setTotalBytes] = useState<number>(0); // Total bytes received

  const wsRef = useRef<WebSocket | null>(null);
  const bandwidthBufferRef = useRef<CircularBuffer>(new CircularBuffer(100)); // Track last 100 messages

  // Check for server query parameter on mount
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const serverParam = urlParams.get("server");
    const portParam = urlParams.get("port");

    let fullServerParam = serverParam || "";
    if (fullServerParam && portParam) {
      // Append port if provided
      fullServerParam = `${fullServerParam}:${portParam}`;
    }
    if (fullServerParam) {
      setServerUrl(fullServerParam);
      // Auto-connect after a short delay to allow state to update
      setTimeout(() => {
        connectToServer(fullServerParam);
      }, 100);
    }
  }, []);

  // Max age options for the dropdown
  const maxAgeOptions = [
    { value: 5, label: "5s" },
    { value: 10, label: "10s" },
    { value: 15, label: "15s" },
    { value: 30, label: "30s" },
    { value: 60, label: "60s" },
    { value: 0, label: "None" },
  ];

  // Update bandwidth calculation every 500ms for smooth updates
  useEffect(() => {
    const interval = setInterval(() => {
      const currentBandwidth = bandwidthBufferRef.current.getBytesPerSecond();
      setBandwidth(currentBandwidth);
    }, 500);

    return () => clearInterval(interval);
  }, []);

  // Format bandwidth for display
  const formatBandwidth = (bytesPerSecond: number): string => {
    if (bytesPerSecond < 1024) {
      return `${bytesPerSecond.toFixed(0)} B/s`;
    } else if (bytesPerSecond < 1024 * 1024) {
      return `${(bytesPerSecond / 1024).toFixed(1)} KB/s`;
    } else {
      return `${(bytesPerSecond / (1024 * 1024)).toFixed(2)} MB/s`;
    }
  };

  // Format total bytes for display
  const formatTotalBytes = (bytes: number): string => {
    if (bytes < 1024) {
      return `${bytes} B`;
    } else if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    } else if (bytes < 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    } else {
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(3)} GB`;
    }
  };

  const connectToServer = (inputServerUrl?: string) => {
    if (wsRef.current) {
      wsRef.current.close();
    }

    const urlToConnect = inputServerUrl || serverUrl;
    if (!urlToConnect.trim()) {
      setConnectionError("Please enter a server URL");
      return;
    }

    setIsConnecting(true);
    setConnectionError("");
    setSensorData(new Map());
    setBandwidth(0);
    setTotalBytes(0);
    bandwidthBufferRef.current.clear();

    // Parse the server URL
    let cleanUrl = urlToConnect.trim();

    // Remove protocol if present
    cleanUrl = cleanUrl.replace(/^https?:\/\//, "");
    cleanUrl = cleanUrl.replace(/^wss?:\/\//, "");

    // If no port is specified, default to 5001
    const finalUrl = cleanUrl.includes(":") ? cleanUrl : `${cleanUrl}:5001`;

    // Get JWT token for authentication
    const authService = authActions.getAuthService();
    const token = authService.getToken();

    if (!token) {
      setConnectionError("Authentication required - please log in first");
      setIsConnecting(false);
      return;
    }

    // Construct WebSocket URL with JWT token authentication
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${finalUrl}/stream?token=${encodeURIComponent(token)}`;

    logger.websocket("Attempting to connect", finalUrl, {
      wsUrl: wsUrl.replace(/token=[^&]+/, "token=***"),
    });

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setIsConnecting(false);
        setConnectionError("");
        logger.websocket("Connected", finalUrl);
      };

      ws.onmessage = (event) => {
        logger.verbose("Received WebSocket message", {
          messageSize: new Blob([event.data]).size,
        });

        // Track bandwidth - count bytes in the message
        const messageBytes = new Blob([event.data]).size;
        bandwidthBufferRef.current.add(messageBytes);
        setTotalBytes((prev) => prev + messageBytes);

        try {
          const message = JSON.parse(event.data);
          const receivedAt = Date.now();

          // Check if this is a sensor data message
          if (message.type !== "SENSOR_DATA" || !message.data) {
            logger.debug("Ignoring non-sensor message", { messageType: message.type });
            return;
          }

          const sensorData = message.data;

          // Extract sensor information from the data property
          const sensorId = sensorData.SensorId || sensorData.sensorId || "unknown";
          const sensorTimestamp = sensorData.Time || new Date().toISOString(); // This is message.data.Time

          // Extract fields from the Fields property
          const fields: Record<string, any> = {};
          if (sensorData.Fields && typeof sensorData.Fields === "object") {
            Object.entries(sensorData.Fields).forEach(([key, value]) => {
              fields[key] = value;
            });
          }

          // Extract tags from the Tags property
          const tags: Record<string, string> = {};
          if (sensorData.Tags && typeof sensorData.Tags === "object") {
            Object.entries(sensorData.Tags).forEach(([key, value]) => {
              tags[key] = String(value);
            });
          }

          const newSensorReading: SensorReading = {
            sensorId,
            timestamp: sensorTimestamp, // This is message.data.Time (sensor's original timestamp)
            receivedAt,
            messageTimestamp: message.timestamp || null, // This is message.timestamp (server relay timestamp)
            fields,
            tags,
          };

          logger.verbose("Parsed sensor reading", {
            sensorId: newSensorReading.sensorId,
            fieldsCount: Object.keys(newSensorReading.fields).length,
            tagsCount: Object.keys(newSensorReading.tags).length,
          });

          // Create a unique key that combines sensor ID with tag values
          // This ensures sensors with same ID but different tags get separate rows
          const createSensorKey = (id: string, tags: Record<string, string>): string => {
            const sortedTags = Object.entries(tags)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, value]) => `${key}=${value}`)
              .join("|");
            return sortedTags ? `${id}:${sortedTags}` : id;
          };

          const sensorKey = createSensorKey(sensorId, tags);

          // Update sensor data map (replace existing entry only if sensor ID AND tags match exactly)
          setSensorData((prev) => {
            const newMap = new Map(prev);
            newMap.set(sensorKey, newSensorReading);
            return newMap;
          });
        } catch (error) {
          logger.error("Error parsing sensor data", error instanceof Error ? error : new Error(String(error)));
          logger.debug("Raw message that failed to parse", { rawMessage: event.data });
        }
      };

      ws.onerror = (error) => {
        logger.websocket("Error", finalUrl, { error });
        setConnectionError("WebSocket connection error - check server URL and port");
        setIsConnecting(false);
      };

      ws.onclose = (event) => {
        setIsConnected(false);
        setIsConnecting(false);
        logger.websocket("Connection closed", finalUrl, {
          code: event.code,
          reason: event.reason || "No reason provided",
          wasClean: event.wasClean,
        });

        if (event.code !== 1000) {
          setConnectionError(
            `Connection closed unexpectedly (Code: ${event.code}): ${
              event.reason || "Server may be unreachable or endpoint doesn't exist"
            }`,
          );
        }
      };
    } catch (error) {
      setIsConnecting(false);
      logger.error("Failed to create WebSocket", error instanceof Error ? error : new Error(String(error)));
      setConnectionError(`Failed to connect: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

  const disconnect = () => {
    if (wsRef.current) {
      wsRef.current.close(1000, "User disconnected");
      wsRef.current = null;
    }
  };

  const clearData = () => {
    setSensorData(new Map());
    setBandwidth(0);
    setTotalBytes(0);
    bandwidthBufferRef.current.clear();
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return (
    <div className="w-full h-full bg-white dark:bg-gray-900">
      {/* Control Panel */}
      <div className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* Server URL Input */}
          <div className="flex items-center gap-2">
            <label htmlFor="server-input" className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Server:
            </label>
            <input
              id="server-input"
              type="text"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              disabled={isConnected || isConnecting}
              placeholder="http://localhost:5001"
              className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 min-w-[200px]"
            />
          </div>

          {/* Connection Controls */}
          <div className="flex items-center gap-2">
            {!isConnected && !isConnecting && (
              <button
                onClick={() => connectToServer()}
                disabled={!serverUrl.trim()}
                className="px-4 py-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white text-sm rounded-md transition-colors"
              >
                Connect
              </button>
            )}

            {isConnecting && (
              <button disabled className="px-4 py-1 bg-yellow-500 text-white text-sm rounded-md">
                Connecting...
              </button>
            )}

            {isConnected && (
              <button
                onClick={disconnect}
                className="px-4 py-1 bg-red-600 hover:bg-red-700 text-white text-sm rounded-md transition-colors"
              >
                Disconnect
              </button>
            )}
          </div>

          {/* Max Age Selection */}
          <div className="flex items-center gap-2">
            <label htmlFor="max-age-select" className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Max Age:
            </label>
            <select
              id="max-age-select"
              value={maxAge}
              onChange={(e) => setMaxAge(parseInt(e.target.value))}
              className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {maxAgeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* Clear Data */}
          <button
            onClick={clearData}
            className="px-4 py-1 bg-gray-600 hover:bg-gray-700 text-white text-sm rounded-md transition-colors"
          >
            Clear Data
          </button>

          {/* Connection Status */}
          <div className="flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                isConnected ? "bg-green-500" : isConnecting ? "bg-yellow-500" : "bg-red-500"
              }`}
            />
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {isConnected ? "Connected" : isConnecting ? "Connecting" : "Disconnected"}
            </span>
          </div>

          {/* Bandwidth Display */}
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              <span className="font-medium">Bandwidth:</span>{" "}
              <span className="font-mono text-blue-600 dark:text-blue-400">{formatBandwidth(bandwidth)}</span>
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">
              <span className="font-medium">Total:</span>{" "}
              <span className="font-mono text-green-600 dark:text-green-400">{formatTotalBytes(totalBytes)}</span>
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-400">
              <span className="font-medium">Sensors:</span> <span className="font-mono">{sensorData.size}</span>
            </div>
          </div>
        </div>

        {/* Error Display */}
        {connectionError && (
          <div className="mt-2 p-2 bg-red-100 dark:bg-red-900 border border-red-300 dark:border-red-700 rounded-md">
            <p className="text-sm text-red-700 dark:text-red-300">{connectionError}</p>
          </div>
        )}

        {/* Connection Troubleshooting */}
        {serverUrl && connectionError && (
          <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900 border border-blue-200 dark:border-blue-700 rounded-md">
            <h4 className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-2">Connection Details</h4>
            {(() => {
              // Parse the server URL
              let cleanUrl = serverUrl.trim();

              // Remove protocol if present
              cleanUrl = cleanUrl.replace(/^https?:\/\//, "");
              cleanUrl = cleanUrl.replace(/^wss?:\/\//, "");

              // If no port is specified, default to 5001
              const finalUrl = cleanUrl.includes(":") ? cleanUrl : `${cleanUrl}:5001`;

              const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
              const wsUrl = `${protocol}//${finalUrl}/stream`;
              const httpUrl = `http://${finalUrl}`;

              return (
                <div className="space-y-1 text-sm text-blue-700 dark:text-blue-300">
                  <div>
                    <strong>Server URL:</strong> {serverUrl}
                  </div>
                  <div>
                    <strong>WebSocket URL:</strong> {wsUrl}
                  </div>
                  <div>
                    <strong>HTTP Base URL:</strong> {httpUrl}
                  </div>
                  <div className="mt-2 text-xs text-blue-600 dark:text-blue-400">
                    <strong>Troubleshooting Tips:</strong>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      <li>Verify the server is running and accessible at {httpUrl}</li>
                      <li>
                        Check if the server supports WebSocket connections on /stream endpoint with JWT authentication
                      </li>
                      <li>Ensure you are logged in - JWT token is required for WebSocket connections</li>
                      <li>Ensure no firewall is blocking the connection</li>
                      <li>Try connecting to the HTTP endpoint first to verify server is reachable</li>
                      <li>If no port is specified, port 5001 will be used by default</li>
                    </ul>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Sensor Data Table */}
      <div className="w-full">
        <SensorDataTable sensorData={sensorData} maxAge={maxAge} />
      </div>
    </div>
  );
};

export default SensorTailComponent;
