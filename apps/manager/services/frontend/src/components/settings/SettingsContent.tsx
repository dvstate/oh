import React from "react";
import { useStore } from "@nanostores/react";
import { settingsState } from "../../stores/settings";
import GeneralSettings from "./GeneralSettings";
import HealthCheckRepositorySection from "./HealthCheckRepositorySection";
import ImportExportSettings from "./ImportExportSettings";

const SettingsContent: React.FC = () => {
  const { activeSection } = useStore(settingsState);

  const renderContent = () => {
    switch (activeSection) {
      case "general":
        return <GeneralSettings />;
      case "health-checks":
        return <HealthCheckRepositorySection />;
      case "import-export":
        return <ImportExportSettings />;
      default:
        return <GeneralSettings />;
    }
  };

  return <div className="w-full">{renderContent()}</div>;
};

export default SettingsContent;
