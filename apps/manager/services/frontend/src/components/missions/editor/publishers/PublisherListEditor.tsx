import React, { useEffect, useState } from "react";
import type { Publisher } from "../../../../types";
import { ActionButton, EmptyState } from "../../../ui";
import PublisherCard from "./PublisherCard";
import PublisherModalEditor from "./PublisherModalEditor";
import logger from "../../../../lib/logger";

interface PublisherListEditorProps {
  publishers: Publisher[];
  serverIndex?: number; // Optional, in case we need to know which server this list belongs to
  onChange: (publishers: Publisher[], serverIndex?: number) => void;
}

const PublisherListEditor: React.FC<PublisherListEditorProps> = ({ publishers, serverIndex, onChange }) => {
  const [localPublishers, setLocalPublishers] = useState<Publisher[]>(publishers);
  const [showPublisherModalEditor, setShowPublisherModalEditor] = useState(false);
  const [publisherBeingEditedIndex, setPublisherBeingEditedIndex] = useState<number | null>(null);

  // Only triggers when publishers prop changes
  useEffect(() => {
    setLocalPublishers(publishers);
  }, [publishers]);

  // Only notify parent when local state actually changes
  useEffect(() => {
    // Only notify if localPublishers is different from the original publishers prop
    if (JSON.stringify(localPublishers) !== JSON.stringify(publishers)) {
      onChange(localPublishers, serverIndex);
    }
  }, [localPublishers, publishers, serverIndex, onChange]);

  const handlePublisherListAddButton = () => {
    setPublisherBeingEditedIndex(null);
    setShowPublisherModalEditor(true);
  };

  const handlePublisherCardEdit = (index: number) => {
    setPublisherBeingEditedIndex(index);
    setShowPublisherModalEditor(true);
  };

  const handlePublisherCardDelete = (index: number) => {
    setLocalPublishers((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  };

  const handlePublisherModalEditorSave = (publisher: Publisher) => {
    if (publisherBeingEditedIndex !== null) {
      logger.debug("Updating publisher at index", {
        publisherBeingEditedIndex,
        publisherId: publisher.id,
        publisherName: publisher.name,
      });
      setLocalPublishers((prev) => {
        const updated = [...prev];
        updated[publisherBeingEditedIndex] = publisher!;
        return updated;
      });
    } else {
      logger.debug("Saving new publisher", {
        publisherId: publisher.id,
        publisherName: publisher.name,
      });
      setLocalPublishers((prev) => [...prev, publisher!]);
      logger.debug("Updated publishers list", { publisherCount: localPublishers.length + 1 });
    }
    // Notify parent of the change to Publishers
    onChange(localPublishers, serverIndex);
  };

  const handlePublisherModalEditorClose = () => {
    setShowPublisherModalEditor(false);
    setPublisherBeingEditedIndex(null);
  };

  /* DRY: Included multiple times below */
  const publisherModalEditor = (
    <PublisherModalEditor
      publisher={publisherBeingEditedIndex !== null ? localPublishers[publisherBeingEditedIndex] : null}
      isOpen={showPublisherModalEditor}
      onClose={handlePublisherModalEditorClose}
      onSave={handlePublisherModalEditorSave}
      editMode={publisherBeingEditedIndex !== null}
      existingPublishers={localPublishers}
    />
  );

  if (localPublishers.length === 0) {
    return (
      <>
        <EmptyState
          icon={
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V6a2 2 0 00-2-2M9 12l2 2 4-4"
              />
            </svg>
          }
          title="No publishers configured"
          description="Add publishers to define data sources for this server."
          action={{
            label: "Add Publisher",
            onClick: handlePublisherListAddButton,
          }}
        />
        {publisherModalEditor} {/* DRY */}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-md font-medium text-gray-900 dark:text-white">Publishers ({publishers.length})</h4>
        <ActionButton variant="primary" size="sm" onClick={handlePublisherListAddButton}>
          <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Publisher
        </ActionButton>
      </div>
      <div className="space-y-3">
        {localPublishers.map((publisher, index) => (
          <PublisherCard
            key={index}
            publisher={publisher}
            index={index}
            onEdit={() => handlePublisherCardEdit(index)}
            onDelete={() => handlePublisherCardDelete(index)}
          />
        ))}
      </div>
      {publisherModalEditor} {/* DRY */}
    </div>
  );
};

export default PublisherListEditor;
