import React, { useMemo, useState, useEffect } from "react";
import { FiCheck, FiX, FiClock, FiAlertTriangle, FiChevronDown, FiChevronUp } from "react-icons/fi";
import type { HealthCheck } from "../../types";
import type { RuleConditionResult, RuleResult } from "../../lib/odyssey-health-client";

interface HealthCheckRowProps {
  healthCheck: HealthCheck;
  serverName: string;
  value: boolean | number | string | null;
  timestamp: string | null;
  sensorDataTimestamp: string | null;
  ruleEvaluation?: string | null;
  ruleResults?: RuleResult[] | null;
}

// Format operator for display
const formatOperator = (operator: string): string => {
  switch (operator) {
    case "GreaterThan":
      return ">";
    case "GreaterThanOrEqual":
      return "≥";
    case "LessThan":
      return "<";
    case "LessThanOrEqual":
      return "≤";
    case "EqualTo":
      return "=";
    case "NotEqualTo":
      return "≠";
    default:
      return operator;
  }
};

// Format value for display (handles booleans, numbers, strings)
const formatValue = (value: number | string | boolean | null): string => {
  if (value === null) {
    return "missing";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    // Format numbers with reasonable precision
    return Number.isInteger(value) ? value.toString() : value.toFixed(2);
  }
  return String(value);
};

const formatDuration = (seconds?: number | null): string => {
  if (!seconds) return "";
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
};

const formatRateUnit = (unit?: string | null): string => {
  switch (unit) {
    case "PER_MINUTE":
      return "/min";
    case "PER_HOUR":
      return "/hr";
    default:
      return "/sec";
  }
};

const formatMeasurement = (condition: RuleConditionResult): string | null => {
  if (!condition.measurementType) {
    return null;
  }

  const window = formatDuration(condition.measurementWindowSeconds);
  switch (condition.measurementType) {
    case "ROLLING_AVERAGE":
      return `avg ${window}`;
    case "RATE_OF_CHANGE":
      return `rate ${window} ${formatRateUnit(condition.measurementRateUnit)}`;
    case "MIN":
      return `min ${window}`;
    case "MAX":
      return `max ${window}`;
    case "DELTA":
      return `delta ${window}`;
    case "COUNT":
      return `count ${window}`;
    default:
      return condition.measurementType;
  }
};

const formatMeasurementMeta = (condition: RuleConditionResult): string | null => {
  if (!condition.measurementType || condition.sampleCount === undefined || condition.sampleCount === null) {
    return null;
  }
  return `n=${condition.sampleCount}`;
};

// Get status color classes
const getStatusColorClasses = (status: string): string => {
  switch (status) {
    case "HEALTHY":
      return "text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800";
    case "DEGRADED":
      return "text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800";
    case "WARNING":
      return "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800";
    case "CRITICAL":
      return "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800";
    default:
      return "text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/20 border-gray-200 dark:border-gray-800";
  }
};

const HealthCheckRow: React.FC<HealthCheckRowProps> = ({
  healthCheck,
  serverName,
  value,
  timestamp,
  sensorDataTimestamp,
  ruleEvaluation,
  ruleResults,
}) => {
  // Configuration constants
  const STALE_THRESHOLD_SECONDS = 30;

  // Expand/collapse state
  const [isExpanded, setIsExpanded] = useState(false);

  // Force re-render every second to update age display
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Parse timestamp - fix malformed timestamps with both timezone and Z suffix
  const parseTimestamp = (timestamp: string): Date => {
    // Remove Z suffix if timezone offset is present (e.g., "+00:00Z" -> "+00:00")
    const cleanedTimestamp = timestamp.replace(/([+-]\d{2}:\d{2})Z$/, "$1");
    return new Date(cleanedTimestamp);
  };

  // Calculate staleness (recalculates every second due to tick)
  const isStale = useMemo(() => {
    if (!sensorDataTimestamp) return true;
    const parsedDate = parseTimestamp(sensorDataTimestamp);
    if (isNaN(parsedDate.getTime())) return true; // Invalid date
    const age = Date.now() - parsedDate.getTime();
    return age > STALE_THRESHOLD_SECONDS * 1000;
  }, [sensorDataTimestamp, tick]);

  // Calculate age in human-readable format (recalculates every second due to tick)
  const ageDisplay = useMemo(() => {
    if (!sensorDataTimestamp) return "No data";
    const parsedDate = parseTimestamp(sensorDataTimestamp);
    if (isNaN(parsedDate.getTime())) return "Invalid timestamp";
    const age = Math.floor((Date.now() - parsedDate.getTime()) / 1000);
    if (age < 0) return "Future timestamp";
    if (age < 60) return `${age}s ago`;
    if (age < 3600) return `${Math.floor(age / 60)}m ago`;
    return `${Math.floor(age / 3600)}h ago`;
  }, [sensorDataTimestamp, tick]);

  // Check if we have rule details to show
  const hasRuleDetails = ruleResults && ruleResults.length > 0;

  // Toggle expand state
  const handleToggle = () => {
    if (hasRuleDetails) {
      setIsExpanded(!isExpanded);
    }
  };

  // Render status-based visualizations
  const renderValue = () => {
    if (value === null) {
      return (
        <div className="flex items-center space-x-2 text-gray-400">
          <FiAlertTriangle className="w-5 h-5" />
          <span className="text-sm">No data</span>
        </div>
      );
    }

    const status = typeof value === "string" ? value : "UNKNOWN";

    switch (status) {
      case "HEALTHY":
        return (
          <div className="flex items-center space-x-2 text-green-600 dark:text-green-400">
            <FiCheck className="w-6 h-6 font-bold" strokeWidth={3} />
            <span className="text-sm font-medium">Healthy</span>
          </div>
        );
      case "DEGRADED":
        return (
          <div className="flex items-center space-x-2 text-yellow-600 dark:text-yellow-400">
            <FiAlertTriangle className="w-5 h-5" />
            <span className="text-sm font-medium">Degraded</span>
          </div>
        );
      case "WARNING":
        return (
          <div className="flex items-center space-x-2 text-orange-600 dark:text-orange-400">
            <FiAlertTriangle className="w-5 h-5" />
            <span className="text-sm font-medium">Warning</span>
          </div>
        );
      case "CRITICAL":
        return (
          <div className="flex items-center space-x-2 text-red-600 dark:text-red-400">
            <FiX className="w-6 h-6 font-bold" strokeWidth={3} />
            <span className="text-sm font-medium">Critical</span>
          </div>
        );
      default:
        return (
          <div className="flex items-center space-x-2 text-gray-500 dark:text-gray-400">
            <FiAlertTriangle className="w-5 h-5" />
            <span className="text-sm font-medium">Unknown</span>
          </div>
        );
    }
  };

  return (
    <div
      className={`
        bg-white dark:bg-gray-800 
        border border-gray-200 dark:border-gray-700 rounded-lg
        ${isStale ? "border-yellow-400 dark:border-yellow-600" : ""}
        ${hasRuleDetails ? "cursor-pointer" : ""}
        transition-all duration-200
      `}
    >
      {/* Main Row - Always Visible */}
      <div
        className={`
          flex items-center justify-between p-4
          ${hasRuleDetails ? "hover:bg-gray-50 dark:hover:bg-gray-700/50" : ""}
        `}
        onClick={handleToggle}
      >
        {/* Left side - Info */}
        <div className="flex-1 min-w-0 mr-4">
          <div className="flex items-center space-x-2 mb-1">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{serverName}</span>
            <span className="text-xs text-gray-400">•</span>
            <span
              className={`
              text-xs font-medium flex items-center space-x-1
              ${isStale ? "text-yellow-600 dark:text-yellow-400" : "text-gray-500 dark:text-gray-400"}
            `}
            >
              {isStale && <FiClock className="w-3 h-3" />}
              <span>{ageDisplay}</span>
            </span>
            {hasRuleDetails && (
              <>
                <span className="text-xs text-gray-400">•</span>
                <span className="text-xs text-blue-500 dark:text-blue-400">Click for details</span>
              </>
            )}
          </div>
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{healthCheck.prettyName}</h4>
          <p className="text-xs text-gray-600 dark:text-gray-400 truncate">{healthCheck.prettyDesc}</p>
        </div>

        {/* Right side - Value and Expand Icon */}
        <div className="flex items-center space-x-3 flex-shrink-0">
          {renderValue()}
          {hasRuleDetails && (
            <div className="text-gray-400 dark:text-gray-500">
              {isExpanded ? <FiChevronUp className="w-5 h-5" /> : <FiChevronDown className="w-5 h-5" />}
            </div>
          )}
        </div>
      </div>

      {/* Expanded Rule Details */}
      {isExpanded && hasRuleDetails && (
        <div className="border-t border-gray-200 dark:border-gray-700 p-4 bg-gray-50 dark:bg-gray-900/50">
          {/* Rule Evaluation Type */}
          {ruleEvaluation && (
            <div className="mb-3">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Rule Evaluation:
              </span>
              <span className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">{ruleEvaluation}</span>
            </div>
          )}

          {/* Rule Results */}
          <div className="space-y-3">
            {ruleResults!.map((rule, ruleIndex) => (
              <div key={ruleIndex} className={`border rounded-lg p-3 ${getStatusColorClasses(rule.resultStatus)}`}>
                {/* Rule Header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-medium">Rule {ruleIndex + 1}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/50 dark:bg-black/20">
                      {rule.resultStatus}
                    </span>
                    {rule.ruleMatched && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                        matched
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">Logic: {rule.conditionLogic}</span>
                </div>

                {/* Condition Results */}
                <div className="space-y-2">
                  {rule.conditionResults.map((condition, condIndex) => (
                    <div
                      key={condIndex}
                      className="flex items-center justify-between text-sm bg-white/50 dark:bg-black/20 rounded p-2"
                    >
                      <div className="flex items-center space-x-2 flex-1 min-w-0">
                        {/* Pass/Fail Indicator */}
                        {condition.passed ? (
                          <FiCheck className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0" />
                        ) : (
                          <FiX className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
                        )}

                        {/* Condition Expression */}
                        <div className="flex items-center space-x-1 text-xs font-mono truncate">
                          <span className="text-gray-600 dark:text-gray-400">{condition.sensorId}</span>
                          <span className="text-gray-400">.</span>
                          <span className="text-gray-800 dark:text-gray-200">{condition.fieldId}</span>
                          {formatMeasurement(condition) && (
                            <span className="text-teal-600 dark:text-teal-400 px-1">
                              {formatMeasurement(condition)}
                            </span>
                          )}
                          <span className="text-blue-600 dark:text-blue-400 font-bold px-1">
                            {formatOperator(condition.operator)}
                          </span>
                          <span className="text-purple-600 dark:text-purple-400">
                            {formatValue(condition.expectedValue)}
                          </span>
                        </div>
                      </div>

                      {/* Actual Value */}
                      <div className="flex items-center space-x-2 flex-shrink-0 ml-4">
                        <span className="text-xs text-gray-500 dark:text-gray-400">Actual:</span>
                        <span
                          className={`text-sm font-mono font-medium ${
                            condition.passed ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300"
                          }`}
                        >
                          {formatValue(condition.actualValue)}
                        </span>
                        {formatMeasurementMeta(condition) && (
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {formatMeasurementMeta(condition)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

HealthCheckRow.displayName = "HealthCheckRow";

export default HealthCheckRow;
