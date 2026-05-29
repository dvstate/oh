import React from "react";
import type { HealthStatus } from "../../types";

interface StatusIndicatorProps {
  status: HealthStatus;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  size = "md",
  showLabel = false,
  className = "",
}) => {
  const sizeClasses = {
    sm: "w-2 h-2",
    md: "w-3 h-3",
    lg: "w-4 h-4",
  };

  const statusClasses = {
    healthy: "bg-health-healthy",
    warning: "bg-health-warning",
    critical: "bg-health-critical",
    unknown: "bg-health-unknown",
  };

  const statusLabels = {
    healthy: "Healthy",
    warning: "Warning",
    critical: "Critical",
    unknown: "Unknown",
  };

  const pulseClass = status === "critical" ? "animate-pulse" : "";

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <div
        className={`
          ${sizeClasses[size]} 
          ${statusClasses[status]} 
          ${pulseClass}
          rounded-full
        `}
        title={`System Status: ${statusLabels[status]}`}
      />
      {showLabel && (
        <span
          className={`text-sm font-medium ${
            status === "healthy"
              ? "text-health-healthy"
              : status === "warning"
                ? "text-health-warning"
                : status === "critical"
                  ? "text-health-critical"
                  : "text-health-unknown"
          }`}
        >
          {statusLabels[status]}
        </span>
      )}
    </div>
  );
};

export default StatusIndicator;
