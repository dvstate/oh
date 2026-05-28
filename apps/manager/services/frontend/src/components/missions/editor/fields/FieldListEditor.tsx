import React, { useEffect, useState } from "react";
import type { Field } from "../../../../types";
import { ActionButton, EmptyState } from "../../../ui";
import FieldRow from "./FieldRow";
import FieldModalEditor from "./FieldModalEditor";
import logger from "../../../../lib/logger";

interface FieldListEditorProps {
  fields: Field[];
  onChange: (fields: Field[]) => void;
}

const FieldListEditor: React.FC<FieldListEditorProps> = ({ fields, onChange }) => {
  const [localFields, setLocalFields] = useState<Field[]>(fields);
  const [showFieldModalEditor, setShowFieldModalEditor] = useState(false);
  const [fieldBeingEditedIndex, setFieldBeingEditedIndex] = useState<number | null>(null);

  // Only triggers when fields prop changes
  useEffect(() => {
    setLocalFields(fields);
  }, [fields]);

  // Only notify parent when local state actually changes
  useEffect(() => {
    // Only notify if localFields is different from the original fields prop
    if (JSON.stringify(localFields) !== JSON.stringify(fields)) {
      onChange(localFields);
    }
  }, [localFields, fields, onChange]);

  const handleFieldListAddButton = () => {
    setFieldBeingEditedIndex(null);
    setShowFieldModalEditor(true);
  };

  const handleFieldRowEdit = (index: number) => {
    setFieldBeingEditedIndex(index);
    setShowFieldModalEditor(true);
  };

  const handleFieldRowDelete = (index: number) => {
    setLocalFields((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  };

  const handleFieldModalEditorSave = (field: Field) => {
    if (fieldBeingEditedIndex !== null) {
      logger.debug("Updating field at index:", { fieldBeingEditedIndex, fieldId: field.id, fieldName: field.name });
      setLocalFields((prev) => {
        const updated = [...prev];
        updated[fieldBeingEditedIndex] = field;
        return updated;
      });
    } else {
      logger.debug("Saving new field:", { fieldId: field.id, fieldName: field.name });
      setLocalFields((prev) => [...prev, field]);
    }
    // Notify parent of the change to fields
    onChange(localFields);
  };

  const handleFieldModalEditorClose = () => {
    setShowFieldModalEditor(false);
    setFieldBeingEditedIndex(null);
  };

  // Get existing field IDs for validation
  const existingFieldIds = localFields.map((field) => field.id);

  /* DRY: Included multiple times below */
  const fieldModalEditor = (
    <FieldModalEditor
      field={fieldBeingEditedIndex !== null ? localFields[fieldBeingEditedIndex] : null}
      isOpen={showFieldModalEditor}
      onClose={handleFieldModalEditorClose}
      onSave={handleFieldModalEditorSave}
      editMode={fieldBeingEditedIndex !== null}
      existingFieldIds={existingFieldIds}
    />
  );

  if (localFields.length === 0) {
    return (
      <>
        <EmptyState
          icon={
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          }
          title="No fields configured"
          description="Add fields to define the data structure for this sensor."
          action={{
            label: "Add Field",
            onClick: handleFieldListAddButton,
          }}
        />
        {fieldModalEditor} {/* DRY */}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-md font-medium text-gray-900 dark:text-white">Fields ({fields.length})</h4>
        <ActionButton variant="primary" size="sm" onClick={handleFieldListAddButton}>
          <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Field
        </ActionButton>
      </div>
      <div className="space-y-3">
        {localFields.map((field, index) => (
          <FieldRow
            key={field.id}
            field={field}
            index={index}
            onEdit={() => handleFieldRowEdit(index)}
            onDelete={() => handleFieldRowDelete(index)}
          />
        ))}
      </div>
      {fieldModalEditor} {/* DRY */}
    </div>
  );
};

export default FieldListEditor;
