import React, { useState, useMemo } from "react";
import { FiChevronDown, FiChevronRight, FiCopy } from "react-icons/fi";

interface JSONViewerProps {
  data: any;
  collapseAll?: boolean;
  maxDepth?: number;
  showTypes?: boolean;
  showCopy?: boolean;
  showObjectLabel?: boolean;
  alternateRowColors?: boolean;
  className?: string;
}

interface JSONRowProps {
  keyName: string;
  value: any;
  depth: number;
  isLast: boolean;
  parentPath: string;
  expandedPaths: Set<string>;
  onToggleExpand: (path: string) => void;
  showTypes: boolean;
  showCopy: boolean;
  showObjectLabel: boolean;
  alternateRowColors: boolean;
  maxDepth: number;
}

const JSONViewer: React.FC<JSONViewerProps> = ({
  data,
  collapseAll = false,
  maxDepth = 10,
  showTypes = true,
  showCopy = true,
  showObjectLabel = true,
  alternateRowColors = true,
  className = "",
}) => {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => {
    if (collapseAll) {
      return new Set();
    }
    // By default, expand all levels (or first level if collapseAll is not specified)
    const initialExpanded = new Set<string>();

    const expandAllPaths = (obj: any, currentPath: string = "root", currentDepth: number = 0) => {
      if (currentDepth >= maxDepth || !obj || typeof obj !== "object") {
        return;
      }

      initialExpanded.add(currentPath);

      const entries = Array.isArray(obj) ? obj.map((item, index) => [index, item]) : Object.entries(obj);
      entries.forEach(([key, value]) => {
        if (value && typeof value === "object") {
          expandAllPaths(value, `${currentPath}.${key}`, currentDepth + 1);
        }
      });
    };

    if (data && typeof data === "object") {
      expandAllPaths(data);
    }

    return initialExpanded;
  });

  const handleToggleExpand = (path: string) => {
    setExpandedPaths((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(path)) {
        newSet.delete(path);
      } else {
        newSet.add(path);
      }
      return newSet;
    });
  };

  const handleCopyValue = async (value: any) => {
    try {
      const textToCopy = typeof value === "string" ? value : JSON.stringify(value, null, 2);
      await navigator.clipboard.writeText(textToCopy);
    } catch (err) {
      // Fallback for older browsers
      console.warn("Failed to copy to clipboard:", err);
    }
  };

  const renderRows = (obj: any, depth: number = 0, parentPath: string = "root"): React.ReactNode[] => {
    if (depth > maxDepth) {
      return [
        <JSONRow
          key={`${parentPath}-max-depth`}
          keyName="..."
          value="[Max depth reached]"
          depth={depth}
          isLast={true}
          parentPath={parentPath}
          expandedPaths={expandedPaths}
          onToggleExpand={handleToggleExpand}
          showTypes={showTypes}
          showCopy={showCopy}
          showObjectLabel={showObjectLabel}
          alternateRowColors={alternateRowColors}
          maxDepth={maxDepth}
        />,
      ];
    }

    if (obj === null || obj === undefined) {
      return [];
    }

    if (typeof obj !== "object") {
      return [];
    }

    const entries = Array.isArray(obj) ? obj.map((item, index) => [index, item]) : Object.entries(obj);

    return entries.map(([key, value], index) => {
      const isLast = index === entries.length - 1;
      const currentPath = `${parentPath}.${key}`;

      return (
        <JSONRow
          key={currentPath}
          keyName={Array.isArray(obj) ? `[${key}]` : String(key)}
          value={value}
          depth={depth}
          isLast={isLast}
          parentPath={currentPath}
          expandedPaths={expandedPaths}
          onToggleExpand={handleToggleExpand}
          showTypes={showTypes}
          showCopy={showCopy}
          showObjectLabel={showObjectLabel}
          alternateRowColors={alternateRowColors}
          maxDepth={maxDepth}
        />
      );
    });
  };

  if (data === null || data === undefined) {
    return (
      <div
        className={`bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 ${className}`}
      >
        <p className="text-gray-500 dark:text-gray-400 text-center">No data to display</p>
      </div>
    );
  }

  return (
    <div
      className={`bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden ${className}`}
    >
      <div className="overflow-x-auto max-w-full">
        <table className="min-w-full table-fixed">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider w-1/3">
                Key
              </th>
              <th
                className={`px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider ${
                  showCopy ? "w-1/2" : "w-2/3"
                }`}
              >
                Value
              </th>
              {showCopy && (
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider w-16">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">{renderRows(data, 0, "root")}</tbody>
        </table>
      </div>
    </div>
  );
};

const JSONRow: React.FC<JSONRowProps> = ({
  keyName,
  value,
  depth,
  isLast,
  parentPath,
  expandedPaths,
  onToggleExpand,
  showTypes,
  showCopy,
  showObjectLabel,
  alternateRowColors,
  maxDepth,
}) => {
  const isExpandable = value !== null && typeof value === "object";
  const isExpanded = expandedPaths.has(parentPath);
  const isArray = Array.isArray(value);

  const getValueDisplay = () => {
    if (value === null) return { display: "null", type: "null", color: "text-gray-500 dark:text-gray-400" };
    if (value === undefined)
      return { display: "undefined", type: "undefined", color: "text-gray-500 dark:text-gray-400" };

    switch (typeof value) {
      case "string":
        return { display: `"${value}"`, type: "string", color: "text-blue-600 dark:text-blue-400" };
      case "number":
        return { display: String(value), type: "number", color: "text-green-600 dark:text-green-400" };
      case "boolean":
        return { display: String(value), type: "boolean", color: "text-purple-600 dark:text-purple-400" };
      case "object":
        if (isArray) {
          const count = value.length;
          return {
            display: showObjectLabel ? `Array (${count} item${count !== 1 ? "s" : ""})` : "",
            type: "array",
            color: "text-orange-600 dark:text-orange-400",
          };
        } else {
          const count = Object.keys(value).length;
          return {
            display: showObjectLabel ? `Object (${count} propert${count !== 1 ? "ies" : "y"})` : "",
            type: "object",
            color: "text-indigo-600 dark:text-indigo-400",
          };
        }
      default:
        return { display: String(value), type: typeof value, color: "text-gray-900 dark:text-gray-100" };
    }
  };

  const valueInfo = getValueDisplay();
  const indentationLevel = depth * 20;

  const handleCopyValue = async () => {
    try {
      const textToCopy = typeof value === "string" ? value : JSON.stringify(value, null, 2);
      await navigator.clipboard.writeText(textToCopy);
    } catch (err) {
      console.warn("Failed to copy to clipboard:", err);
    }
  };

  const rowBgClass =
    alternateRowColors && depth % 2 === 1 ? "bg-gray-25 dark:bg-gray-800/50" : "bg-white dark:bg-gray-800";

  const renderChildRows = () => {
    if (!isExpandable || !isExpanded || depth >= maxDepth) {
      return null;
    }

    const entries = isArray ? value.map((item: any, index: number) => [index, item]) : Object.entries(value);

    return entries.map((entry, index) => {
      const [key, childValue] = entry;
      const isLastChild = index === entries.length - 1;
      const childPath = `${parentPath}.${key}`;

      return (
        <JSONRow
          key={childPath}
          keyName={isArray ? `[${key}]` : String(key)}
          value={childValue}
          depth={depth + 1}
          isLast={isLastChild}
          parentPath={childPath}
          expandedPaths={expandedPaths}
          onToggleExpand={onToggleExpand}
          showTypes={showTypes}
          showCopy={showCopy}
          showObjectLabel={showObjectLabel}
          alternateRowColors={alternateRowColors}
          maxDepth={maxDepth}
        />
      );
    });
  };

  return (
    <>
      <tr className={`${rowBgClass} hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors duration-150`}>
        <td className="px-4 py-2 text-sm">
          <div className="flex items-center min-w-0" style={{ paddingLeft: `${indentationLevel}px` }}>
            {isExpandable && (
              <button
                onClick={() => onToggleExpand(parentPath)}
                className="mr-2 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors duration-150 flex-shrink-0"
                aria-label={isExpanded ? "Collapse" : "Expand"}
              >
                {isExpanded ? (
                  <FiChevronDown className="w-3 h-3 text-gray-600 dark:text-gray-400" />
                ) : (
                  <FiChevronRight className="w-3 h-3 text-gray-600 dark:text-gray-400" />
                )}
              </button>
            )}
            {!isExpandable && <div className="w-6 mr-2 flex-shrink-0" />}
            <span className="font-mono text-gray-900 dark:text-gray-100 truncate">{keyName}</span>
          </div>
        </td>
        <td className="px-4 py-2 text-sm">
          <div className="flex items-center min-w-0">
            <span className={`font-mono ${valueInfo.color} break-all`}>{valueInfo.display}</span>
            {showTypes && (
              <span className="ml-2 px-2 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 flex-shrink-0">
                {valueInfo.type}
              </span>
            )}
          </div>
        </td>
        {showCopy && (
          <td className="px-4 py-2 text-sm">
            <button
              onClick={handleCopyValue}
              className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors duration-150"
              title="Copy value"
            >
              <FiCopy className="w-3 h-3 text-gray-500 dark:text-gray-400" />
            </button>
          </td>
        )}
      </tr>
      {renderChildRows()}
    </>
  );
};

export default JSONViewer;
