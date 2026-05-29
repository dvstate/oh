import React, { useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import logger from "../../../lib/logger";

// Global modal counter for handling nested modals
let activeModalCount = 0;

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  showCloseButton?: boolean;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = "md", showCloseButton = true }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  // Prevent body scroll when modal is open - MUST run before early return!
  useEffect(() => {
    if (isOpen) {
      activeModalCount++;
      logger.debug("Modal opened", { activeModalCount });
      if (activeModalCount === 1) {
        // Only add class when first modal opens
        document.body.classList.add("modal-open");
        logger.debug("Added modal-open class to body");
      }
    }

    return () => {
      // This cleanup needs to run when isOpen changes from true to false
      if (activeModalCount > 0) {
        activeModalCount--;
        logger.debug("Modal cleanup", { activeModalCount });
        if (activeModalCount === 0) {
          // Only remove class when last modal closes
          document.body.classList.remove("modal-open");
          logger.debug("Removed modal-open class from body");
        }
      }
    };
  }, [isOpen]);

  // Handle escape key ONLY - no focus management
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  // Handle backdrop click
  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  // Check if modal should render
  if (!isOpen) return null;

  const sizeClasses = {
    sm: "max-w-md",
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
  };

  // Ensure we always have a portal target
  const portalTarget = typeof window !== "undefined" ? document.getElementById("modal-root") || document.body : null;

  // If no portal target is available (e.g., during SSR), return null
  if (!portalTarget) {
    logger.error("Could not find a valid portal target for Modal");
    return null;
  }

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm overflow-y-auto h-full w-full z-50 flex items-center justify-center p-4"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        ref={modalRef}
        className={`relative w-full ${sizeClasses[size]} bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 max-h-[90vh] overflow-hidden`}
        tabIndex={-1}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700">
          <h3 id="modal-title" className="text-lg font-semibold text-gray-900 dark:text-white">
            {title}
          </h3>
          {showCloseButton && (
            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors"
              aria-label="Close modal"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-100px)]">{children}</div>
      </div>
    </div>,
    portalTarget,
  );
};

export default Modal;
