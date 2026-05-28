import React, { useEffect, useState } from "react";
import type { Tag } from "../../../../types";
import { ActionButton, EmptyState } from "../../../ui";
import TagRow from "./TagRow";
import TagModalEditor from "./TagModalEditor";
import logger from "../../../../lib/logger";

interface TagListEditorProps {
  tags: Tag[];
  onChange: (tags: Tag[]) => void;
}

const TagListEditor: React.FC<TagListEditorProps> = ({ tags, onChange }) => {
  const [localTags, setLocalTags] = useState<Tag[]>(tags);
  const [showTagModalEditor, setShowTagModalEditor] = useState(false);
  const [tagBeingEditedIndex, setTagBeingEditedIndex] = useState<number | null>(null);

  // Only triggers when tags prop changes
  useEffect(() => {
    setLocalTags(tags);
  }, [tags]);

  // Only notify parent when local state actually changes
  useEffect(() => {
    // Only notify if localTags is different from the original tags prop
    if (JSON.stringify(localTags) !== JSON.stringify(tags)) {
      onChange(localTags);
    }
  }, [localTags, tags, onChange]);

  const handleTagListAddButton = () => {
    setTagBeingEditedIndex(null);
    setShowTagModalEditor(true);
  };

  const handleTagRowEdit = (index: number) => {
    setTagBeingEditedIndex(index);
    setShowTagModalEditor(true);
  };

  const handleTagRowDelete = (index: number) => {
    setLocalTags((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  };

  const handleTagModalEditorSave = (tag: Tag) => {
    if (tagBeingEditedIndex !== null) {
      logger.debug("Updating tag at index:", { tagBeingEditedIndex, tagId: tag.id, tagName: tag.name });
      setLocalTags((prev) => {
        const updated = [...prev];
        updated[tagBeingEditedIndex] = tag;
        return updated;
      });
    } else {
      logger.debug("Saving new tag:", { tagId: tag.id, tagName: tag.name });
      setLocalTags((prev) => [...prev, tag]);
    }
    // Notify parent of the change to tags
    onChange(localTags);
  };

  const handleTagModalEditorClose = () => {
    setShowTagModalEditor(false);
    setTagBeingEditedIndex(null);
  };

  // Get existing tag IDs for validation
  const existingTagIds = localTags.map((tag) => tag.id);

  /* DRY: Included multiple times below */
  const tagModalEditor = (
    <TagModalEditor
      tag={tagBeingEditedIndex !== null ? localTags[tagBeingEditedIndex] : null}
      isOpen={showTagModalEditor}
      onClose={handleTagModalEditorClose}
      onSave={handleTagModalEditorSave}
      editMode={tagBeingEditedIndex !== null}
      existingTagIds={existingTagIds}
    />
  );

  if (localTags.length === 0) {
    return (
      <>
        <EmptyState
          icon={
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a1.994 1.994 0 01-1.414.586H7a4 4 0 01-4-4V7a4 4 0 014-4z"
              />
            </svg>
          }
          title="No tags configured"
          description="Add tags to define metadata categories for this sensor."
          action={{
            label: "Add Tag",
            onClick: handleTagListAddButton,
          }}
        />
        {tagModalEditor} {/* DRY */}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-md font-medium text-gray-900 dark:text-white">Tags ({tags.length})</h4>
        <ActionButton variant="primary" size="sm" onClick={handleTagListAddButton}>
          <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Tag
        </ActionButton>
      </div>
      <div className="space-y-3">
        {localTags.map((tag, index) => (
          <TagRow
            key={tag.id}
            tag={tag}
            index={index}
            onEdit={() => handleTagRowEdit(index)}
            onDelete={() => handleTagRowDelete(index)}
          />
        ))}
      </div>
      {tagModalEditor} {/* DRY */}
    </div>
  );
};

export default TagListEditor;
