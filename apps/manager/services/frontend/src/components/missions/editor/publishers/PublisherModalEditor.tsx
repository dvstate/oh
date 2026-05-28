import React, { useState, useEffect } from "react";
import type { Publisher, Sensor } from "../../../../types";
import { Modal } from "../../../ui";
import PublisherForm from "./PublisherForm";
import { config } from "zod/v4-mini";

interface PublisherModalEditorProps {
  publisher: Publisher | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (publisher: Publisher) => void;
  editMode: boolean;
  existingPublishers?: Publisher[];
}

const PublisherModalEditor: React.FC<PublisherModalEditorProps> = ({
  publisher,
  isOpen,
  onClose,
  onSave,
  editMode,
  existingPublishers,
}) => {
  const handleSave = (publisher: Publisher) => {
    // Tell the parent to save the publisher
    onSave(publisher);
    // Tell the parent to close this modal
    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={editMode ? "Edit Publisher" : "Add Publisher"} size="xl">
        <PublisherForm
          publisher={publisher}
          onSave={handleSave}
          onCancel={onClose}
          editMode={editMode}
          existingPublishers={existingPublishers}
        />
      </Modal>
    </>
  );
};

export default PublisherModalEditor;
