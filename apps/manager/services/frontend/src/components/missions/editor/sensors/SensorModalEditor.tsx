import React, { useState } from "react";
import type { Sensor, Field, Tag } from "../../../../types";
import { Modal } from "../../../ui";
import SensorForm from "./SensorForm";

interface SensorModalEditorProps {
  sensor: Sensor | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (sensor: Sensor) => void;
  editMode: boolean;
  existingSensorIds?: string[];
}

const SensorModalEditor: React.FC<SensorModalEditorProps> = ({
  sensor,
  isOpen,
  onClose,
  onSave,
  editMode,
  existingSensorIds = [],
}) => {
  const handleSensorFormSave = (sensor: Sensor) => {
    // Pass the saved sensor up to parent
    onSave(sensor);
    // Tell the parent to close this modal
    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={editMode ? "Edit Sensor" : "Add Sensor"} size="xl">
        <SensorForm
          sensor={sensor}
          onSave={handleSensorFormSave}
          onCancel={onClose}
          existingSensorIds={existingSensorIds}
          editMode={editMode}
        />
      </Modal>
    </>
  );
};

export default SensorModalEditor;
