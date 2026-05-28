import React from "react";
import { useStore } from "@nanostores/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { settingsState, settingsActions } from "../../stores/settings";
import { GeneralSettingsSchema } from "../../lib/schemas";
import type { GeneralSettings as GeneralSettingsType } from "../../types";
import { FiClock, FiRotateCcw } from "react-icons/fi";

const GeneralSettings: React.FC = () => {
  const { settings, isLoading, hasUnsavedChanges } = useStore(settingsState);
  const [error, setError] = React.useState<string | null>(null);
  const [isResetting, setIsResetting] = React.useState(false);

  const {
    register,
    formState: { errors },
    watch,
    reset,
  } = useForm<GeneralSettingsType>({
    resolver: zodResolver(GeneralSettingsSchema),
    defaultValues: settings.general,
  });

  // Watch all form values for changes
  const watchedValues = watch();
  const initialLoadRef = React.useRef(true);
  const lastSettingsRef = React.useRef(settings.general);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">General Settings</h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Configure general application preferences. Settings are automatically saved to your account.
        </p>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Error</h3>
              <div className="mt-2 text-sm text-red-700 dark:text-red-300">
                <p>{error}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GeneralSettings;
