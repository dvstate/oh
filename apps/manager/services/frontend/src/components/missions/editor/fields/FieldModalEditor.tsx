import React from "react";
import type { Field } from "../../../../types";
import { Modal } from "../../../ui";
import FieldForm from "./FieldForm";

interface FieldModalEditorProps {
  field: Field | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (field: Field) => void;
  editMode: boolean;
  existingFieldIds?: string[];
}

const FieldModalEditor: React.FC<FieldModalEditorProps> = ({
  field,
  isOpen,
  onClose,
  onSave,
  editMode,
  existingFieldIds = [],
}) => {
  const handleSave = (field: Field) => {
    // Tell the parent to save the field
    onSave(field);
    // Tell the parent to close this modal
    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={editMode ? "Edit Field" : "Add Field"} size="lg">
        <FieldForm
          initialData={field || undefined}
          onSave={handleSave}
          onCancel={onClose}
          existingFieldIds={existingFieldIds}
        />
      </Modal>
    </>
  );
};

export default FieldModalEditor;
