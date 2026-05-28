import React, { useState, useEffect } from "react";
import type { Sensor } from "../../../../types";
import { ActionButton, EmptyState } from "../../../ui";
import SensorCard from "./SensorCard";
import SensorModalEditor from "../sensors/SensorModalEditor";

interface SensorListEditorProps {
  sensors: Sensor[];
  onChange: (sensors: Sensor[]) => void;
}

const SensorListEditor: React.FC<SensorListEditorProps> = ({ sensors, onChange }) => {
  const [localSensors, setLocalSensors] = useState<Sensor[]>(sensors);
  const [showSensorModal, setShowSensorModal] = useState(false);
  const [editingSensorIndex, setEditingSensorIndex] = useState<number | null>(null);

  useEffect(() => {
    // Notify parent of the change to Sensors
    onChange(localSensors);
  }, [localSensors]);

  const handleSensorListAddButton = () => {
    setEditingSensorIndex(null);
    setShowSensorModal(true);
  };

  const handleSensorCardEditButton = (index: number) => {
    setEditingSensorIndex(index);
    setShowSensorModal(true);
  };

  const handleSensorCardDeleteButton = (index: number) => {
    setLocalSensors((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  };

  const handleSensorModalSave = (sensor: Sensor) => {
    if (editingSensorIndex !== null) {
      setLocalSensors((prev) => {
        const updated = [...prev];
        updated[editingSensorIndex] = sensor;
        return updated;
      });
    } else {
      // For new sensors, we need to add them to the list
      setLocalSensors((prev) => [...prev, sensor]);
    }
  };

  const handleSensorModalClose = () => {
    setShowSensorModal(false);
    setEditingSensorIndex(null);
  };

  /* DRY: Since SensorModal is conditionally included twice, store in a variable */
  const sensorModal = (
    <SensorModalEditor
      sensor={editingSensorIndex !== null ? sensors[editingSensorIndex] : null}
      isOpen={showSensorModal}
      onClose={handleSensorModalClose}
      onSave={handleSensorModalSave}
      editMode={editingSensorIndex !== null}
    />
  );

  if (sensors.length === 0) {
    return (
      <>
        <EmptyState
          icon={
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
              />
            </svg>
          }
          title="No sensors configured"
          description="Add sensors to define the data sources for this publisher."
          action={{
            label: "Add Sensor",
            onClick: handleSensorListAddButton,
          }}
        />
        {sensorModal} {/* DRY */}
      </>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-md font-medium text-gray-900 dark:text-white">Sensors ({sensors.length})</h4>
          <ActionButton variant="primary" size="sm" onClick={handleSensorListAddButton} type="button">
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Sensor
          </ActionButton>
        </div>

        <div className="grid grid-cols-1 gap-4 max-h-80 overflow-y-auto">
          {sensors.map((sensor, index) => (
            <SensorCard
              key={index}
              sensor={sensor}
              index={index}
              onEdit={() => handleSensorCardEditButton(index)}
              onDelete={() => handleSensorCardDeleteButton(index)}
            />
          ))}
        </div>
      </div>
      {sensorModal} {/* DRY */}
    </>
  );
};

export default SensorListEditor;
