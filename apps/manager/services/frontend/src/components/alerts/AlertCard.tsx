import React, { useState } from "react";
import {
  FiAlertTriangle,
  FiAlertCircle,
  FiAlertOctagon,
  FiInfo,
  FiCheck,
  FiChevronDown,
  FiChevronUp,
  FiClock,
  FiCpu,
} from "react-icons/fi";
import type { ActiveAlertWithAck } from "../../lib/odyssey-health-client";

// Severity styling configuration
const SEVERITY_STYLES: Record<string, { bg: string; border: string; text: string; icon: string; badge: string }> = {
  Emergency: {
    bg: "bg-red-100 dark:bg-red-900/40",
    border: "border-red-500 dark:border-red-600",
    text: "text-red-900 dark:text-red-100",
    icon: "text-red-600 dark:text-red-400",
    badge: "bg-red-600 text-white",
  },
  Critical: {
    bg: "bg-red-50 dark:bg-red-900/30",
    border: "border-red-400 dark:border-red-700",
    text: "text-red-800 dark:text-red-200",
    icon: "text-red-500 dark:text-red-400",
    badge: "bg-red-500 text-white",
  },
  Warning: {
    bg: "bg-yellow-50 dark:bg-yellow-900/30",
    border: "border-yellow-400 dark:border-yellow-700",
    text: "text-yellow-800 dark:text-yellow-200",
    icon: "text-yellow-600 dark:text-yellow-400",
    badge: "bg-yellow-500 text-white",
  },
  Info: {
    bg: "bg-blue-50 dark:bg-blue-900/30",
    border: "border-blue-400 dark:border-blue-700",
    text: "text-blue-800 dark:text-blue-200",
    icon: "text-blue-500 dark:text-blue-400",
    badge: "bg-blue-500 text-white",
  },
};

// Get icon component based on severity
function getSeverityIcon(severity: string, className: string = "w-5 h-5") {
  switch (severity) {
    case "Emergency":
      return <FiAlertOctagon className={className} />;
    case "Critical":
      return <FiAlertCircle className={className} />;
    case "Warning":
      return <FiAlertTriangle className={className} />;
    case "Info":
    default:
      return <FiInfo className={className} />;
  }
}

// Format relative time
function getRelativeTime(timestamp: string): string {
  const now = new Date();
  const alertTime = new Date(timestamp);
  const diffMs = now.getTime() - alertTime.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) {
    return `${diffSeconds}s ago`;
  } else if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  } else if (diffHours < 24) {
    return `${diffHours}h ago`;
  } else {
    return `${diffDays}d ago`;
  }
}

interface AlertCardProps {
  alert: ActiveAlertWithAck;
  serverId: string;
  onAcknowledge?: (serverId: string, alertId: string) => void;
  onUnacknowledge?: (serverId: string, alertId: string) => void;
  isAcknowledging?: boolean;
  compact?: boolean;
  showDetails?: boolean;
}

const AlertCard: React.FC<AlertCardProps> = ({
  alert,
  serverId,
  onAcknowledge,
  onUnacknowledge,
  isAcknowledging = false,
  compact = false,
  showDetails = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(showDetails);

  const styles = SEVERITY_STYLES[alert.alert.severity] || SEVERITY_STYLES.Info;
  const relativeTime = getRelativeTime(alert.alert.triggered_at);

  const handleAcknowledgeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (alert.acknowledged) {
      onUnacknowledge?.(serverId, alert.alert.alert_id);
    } else {
      onAcknowledge?.(serverId, alert.alert.alert_id);
    }
  };

  if (compact) {
    // Compact view for banner
    return (
      <div
        className={`flex items-center justify-between p-2 rounded-md border ${styles.bg} ${styles.border} ${styles.text}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className={styles.icon}>{getSeverityIcon(alert.alert.severity, "w-4 h-4 flex-shrink-0")}</span>
          <span className="font-medium truncate">{alert.alert.name}</span>
          <span className="text-xs opacity-70 flex-shrink-0">{relativeTime}</span>
        </div>
        {onAcknowledge && !alert.acknowledged && (
          <button
            onClick={handleAcknowledgeClick}
            disabled={isAcknowledging}
            className="ml-2 px-2 py-1 text-xs font-medium rounded bg-white/20 hover:bg-white/30 
                       dark:bg-black/20 dark:hover:bg-black/30 transition-colors disabled:opacity-50"
          >
            {isAcknowledging ? "..." : "Ack"}
          </button>
        )}
        {alert.acknowledged && (
          <span className="ml-2 text-xs opacity-70 flex items-center gap-1">
            <FiCheck className="w-3 h-3" />
            <span className="hidden sm:inline">Acknowledged</span>
          </span>
        )}
      </div>
    );
  }

  // Full card view
  return (
    <div className={`rounded-lg border-l-4 shadow-sm overflow-hidden ${styles.border} ${styles.bg}`}>
      {/* Header */}
      <div
        className={`p-4 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${styles.text}`}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className={`${styles.icon} mt-0.5`}>{getSeverityIcon(alert.alert.severity, "w-5 h-5")}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2 py-0.5 text-xs font-semibold rounded ${styles.badge}`}>
                  {alert.alert.severity.toUpperCase()}
                </span>
                <h3 className="font-semibold truncate">{alert.alert.name}</h3>
              </div>
              <p className="mt-1 text-sm opacity-90">{alert.alert.message}</p>
              <div className="mt-2 flex items-center gap-4 text-xs opacity-70">
                <span className="flex items-center gap-1">
                  <FiCpu className="w-3 h-3" />
                  {alert.alert.system}
                </span>
                <span className="flex items-center gap-1">
                  <FiClock className="w-3 h-3" />
                  {relativeTime}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {alert.acknowledged ? (
              <span className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
                <FiCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Acknowledged</span>
              </span>
            ) : (
              <button
                onClick={handleAcknowledgeClick}
                disabled={isAcknowledging}
                className="px-3 py-1.5 text-sm font-medium rounded-md bg-white dark:bg-gray-800 
                           border border-gray-300 dark:border-gray-600 hover:bg-gray-50 
                           dark:hover:bg-gray-700 transition-colors disabled:opacity-50
                           text-gray-700 dark:text-gray-200"
              >
                {isAcknowledging ? "Acknowledging..." : "Acknowledge"}
              </button>
            )}
            <button className="p-1 opacity-50 hover:opacity-100 transition-opacity">
              {isExpanded ? <FiChevronUp className="w-4 h-4" /> : <FiChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Expanded Details */}
      {isExpanded && (
        <div className={`px-4 pb-4 border-t ${styles.border} bg-white/50 dark:bg-black/20`}>
          <div className="pt-4 space-y-4">
            {/* Alert Details */}
            <div>
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Alert Details</h4>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt className="text-gray-500 dark:text-gray-400">Alert ID:</dt>
                <dd className="text-gray-900 dark:text-gray-100 font-mono text-xs">{alert.alert.alert_id}</dd>
                <dt className="text-gray-500 dark:text-gray-400">Triggered:</dt>
                <dd className="text-gray-900 dark:text-gray-100">
                  {new Date(alert.alert.triggered_at).toLocaleString()}
                </dd>
                <dt className="text-gray-500 dark:text-gray-400">Last Evaluated:</dt>
                <dd className="text-gray-900 dark:text-gray-100">
                  {new Date(alert.alert.last_evaluated_at).toLocaleString()}
                </dd>
                <dt className="text-gray-500 dark:text-gray-400">Mission:</dt>
                <dd className="text-gray-900 dark:text-gray-100">{alert.alert.mission_id}</dd>
                {alert.acknowledged && alert.acknowledged_at && (
                  <>
                    <dt className="text-gray-500 dark:text-gray-400">Acknowledged At:</dt>
                    <dd className="text-gray-900 dark:text-gray-100">
                      {new Date(alert.acknowledged_at).toLocaleString()}
                    </dd>
                  </>
                )}
              </dl>
            </div>

            {/* Trigger Contributors */}
            {alert.alert.trigger_contributors && alert.alert.trigger_contributors.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Trigger Data</h4>
                <div className="space-y-2">
                  {alert.alert.trigger_contributors.map((contributor, index) => (
                    <div key={index} className="p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm font-mono">
                      <div className="grid grid-cols-2 gap-1">
                        <span className="text-gray-500 dark:text-gray-400">Sensor:</span>
                        <span className="text-gray-900 dark:text-gray-100">{contributor.sensor_id}</span>
                        <span className="text-gray-500 dark:text-gray-400">Field:</span>
                        <span className="text-gray-900 dark:text-gray-100">{contributor.field_id}</span>
                        <span className="text-gray-500 dark:text-gray-400">Value:</span>
                        <span className="text-gray-900 dark:text-gray-100">{String(contributor.value)}</span>
                        <span className="text-gray-500 dark:text-gray-400">Threshold:</span>
                        <span className="text-gray-900 dark:text-gray-100">{contributor.threshold}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Unacknowledge Button (if acknowledged) */}
            {alert.acknowledged && onUnacknowledge && (
              <div className="pt-2">
                <button
                  onClick={handleAcknowledgeClick}
                  disabled={isAcknowledging}
                  className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 
                             dark:hover:text-gray-200 underline disabled:opacity-50"
                >
                  {isAcknowledging ? "Processing..." : "Remove Acknowledgment"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AlertCard;
