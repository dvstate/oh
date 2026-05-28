import React, { useState } from "react";
import { FiChevronDown, FiChevronRight } from "react-icons/fi";
import type { HealthData, HealthStatus } from "../../types";
import StatusIndicator from "../navigation/StatusIndicator";

interface HealthTableProps {
  data: HealthData[];
  className?: string;
}

interface HealthRowProps {
  item: HealthData;
  level: number;
  onToggle: (id: string) => void;
  expandedItems: Set<string>;
}

const HealthRow: React.FC<HealthRowProps> = ({
  item,
  level,
  onToggle,
  expandedItems,
}) => {
  const hasChildren = item.children && item.children.length > 0;
  const isExpanded = expandedItems.has(item.id);
  const indentClass = level > 0 ? `pl-${Math.min(level * 6, 24)}` : "";

  const handleToggle = () => {
    if (hasChildren) {
      onToggle(item.id);
    }
  };

  const formatValue = (value: string | number | undefined, unit?: string) => {
    if (value === undefined || value === null) return "-";
    return unit ? `${value} ${unit}` : value.toString();
  };

  const formatTimestamp = (timestamp: string) => {
    try {
      return new Date(timestamp).toLocaleString();
    } catch {
      return timestamp;
    }
  };

  return (
    <>
      <tr className="table-row">
        <td className={`${indentClass}`}>
          <div className="flex items-center space-x-2">
            {hasChildren && (
              <button
                onClick={handleToggle}
                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors duration-150"
                aria-label={isExpanded ? "Collapse" : "Expand"}
              >
                {isExpanded ? (
                  <FiChevronDown className="w-4 h-4 text-gray-500" />
                ) : (
                  <FiChevronRight className="w-4 h-4 text-gray-500" />
                )}
              </button>
            )}
            {!hasChildren && <div className="w-6" />}
            <span className="font-medium text-gray-900 dark:text-white">
              {item.name}
            </span>
          </div>
        </td>
        <td>
          <StatusIndicator status={item.status} showLabel />
        </td>
        <td className="text-gray-900 dark:text-white">
          {formatValue(item.value, item.unit)}
        </td>
        <td className="text-gray-500 dark:text-gray-400 text-sm">
          {item.message || "-"}
        </td>
        <td className="text-gray-500 dark:text-gray-400 text-sm">
          {formatTimestamp(item.timestamp)}
        </td>
      </tr>

      {/* Render children if expanded */}
      {hasChildren &&
        isExpanded &&
        item.children?.map((child) => (
          <HealthRow
            key={child.id}
            item={child}
            level={level + 1}
            onToggle={onToggle}
            expandedItems={expandedItems}
          />
        ))}
    </>
  );
};

const HealthTable: React.FC<HealthTableProps> = ({ data, className = "" }) => {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const handleToggle = (id: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedItems(newExpanded);
  };

  const handleExpandAll = () => {
    const allIds = new Set<string>();
    const collectIds = (items: HealthData[]) => {
      items.forEach((item) => {
        if (item.children && item.children.length > 0) {
          allIds.add(item.id);
          collectIds(item.children);
        }
      });
    };
    collectIds(data);
    setExpandedItems(allIds);
  };

  const handleCollapseAll = () => {
    setExpandedItems(new Set());
  };

  if (!data || data.length === 0) {
    return (
      <div className={`text-center py-8 ${className}`}>
        <p className="text-gray-500 dark:text-gray-400">
          No health data available
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Table Controls */}
      <div className="flex justify-between items-center mb-4">
        <div className="flex space-x-2">
          <button onClick={handleExpandAll} className="btn-secondary btn-sm">
            Expand All
          </button>
          <button onClick={handleCollapseAll} className="btn-secondary btn-sm">
            Collapse All
          </button>
        </div>
        <div className="text-sm text-gray-500 dark:text-gray-400">
          {data.length} item{data.length !== 1 ? "s" : ""}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="table">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th className="text-left">Component</th>
              <th className="text-left">Status</th>
              <th className="text-left">Value</th>
              <th className="text-left">Message</th>
              <th className="text-left">Last Updated</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
            {data.map((item) => (
              <HealthRow
                key={item.id}
                item={item}
                level={0}
                onToggle={handleToggle}
                expandedItems={expandedItems}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HealthTable;
