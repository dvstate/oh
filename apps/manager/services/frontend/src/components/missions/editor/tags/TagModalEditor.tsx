import React from "react";
import type { Tag } from "../../../../types";
import { Modal } from "../../../ui";
import TagForm from "./TagForm";

interface TagModalEditorProps {
  tag: Tag | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (tag: Tag) => void;
  editMode: boolean;
  existingTagIds?: string[];
}

const TagModalEditor: React.FC<TagModalEditorProps> = ({
  tag,
  isOpen,
  onClose,
  onSave,
  editMode,
  existingTagIds = [],
}) => {
  const handleSave = (tag: Tag) => {
    // Tell the parent to save the tag
    onSave(tag);
    // Tell the parent to close this modal
    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={editMode ? "Edit Tag" : "Add Tag"} size="lg">
        <TagForm
          initialData={tag || undefined}
          onSave={handleSave}
          onCancel={onClose}
          existingTagIds={existingTagIds}
        />
      </Modal>
    </>
  );
};

export default TagModalEditor;
