import React, { useEffect, useState } from "react";
import type { Server } from "../../../../types";
import { ActionButton, EmptyState } from "../../../ui";
import ServerCard from "./ServerCard";
import ServerModalEditor from "./ServerModalEditor";
import logger from "../../../../lib/logger";

interface ServerListEditorProps {
  servers: Server[];
  onChange: (servers: Server[]) => void;
}

const ServerListEditor: React.FC<ServerListEditorProps> = ({ servers, onChange }) => {
  const [localServers, setLocalServers] = useState<Server[]>(servers);
  const [showServerModalEditor, setShowServerModalEditor] = useState(false);
  const [serverBeingEditedIndex, setServerBeingEditedIndex] = useState<number | null>(null);

  // Only triggers when servers prop changes
  useEffect(() => {
    setLocalServers(servers);
  }, [servers]);

  // Only notify parent when local state actually changes
  useEffect(() => {
    // Only notify if localServers is different from the original servers prop
    if (JSON.stringify(localServers) !== JSON.stringify(servers)) {
      onChange(localServers);
    }
  }, [localServers, servers, onChange]);

  const handleServerListAddButton = () => {
    setServerBeingEditedIndex(null);
    setShowServerModalEditor(true);
  };

  const handleServerCardEdit = (index: number) => {
    setServerBeingEditedIndex(index);
    setShowServerModalEditor(true);
  };

  const handleServerCardDelete = (index: number) => {
    setLocalServers((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  };

  const handleServerModalEditorSave = (server: Server) => {
    if (serverBeingEditedIndex !== null) {
      logger.debug("Updating server at index:", {
        serverBeingEditedIndex,
        serverName: server.name,
        serverUrl: server.url,
      });
      setLocalServers((prev) => {
        const updated = [...prev];
        updated[serverBeingEditedIndex] = server;
        return updated;
      });
    } else {
      logger.debug("Saving new server:", { serverName: server.name, serverUrl: server.url });
      setLocalServers((prev) => [...prev, server]);
    }
    // Notify parent of the change to servers
    onChange(localServers);
  };

  const handleServerModalEditorClose = () => {
    setShowServerModalEditor(false);
    setServerBeingEditedIndex(null);
  };

  /* DRY: Included multiple times below */
  const serverModalEditor = (
    <ServerModalEditor
      server={serverBeingEditedIndex !== null ? localServers[serverBeingEditedIndex] : null}
      isOpen={showServerModalEditor}
      onClose={handleServerModalEditorClose}
      onSave={handleServerModalEditorSave}
      editMode={serverBeingEditedIndex !== null}
      existingServers={localServers}
    />
  );

  if (localServers.length === 0) {
    return (
      <>
        <EmptyState
          icon={
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01"
              />
            </svg>
          }
          title="No servers configured"
          description="Add servers to define Odyssey Health Server instances for this mission."
          action={{
            label: "Add Server",
            onClick: handleServerListAddButton,
          }}
        />
        {serverModalEditor} {/* DRY */}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-md font-medium text-gray-900 dark:text-white">Servers ({servers.length})</h4>
        <ActionButton variant="primary" size="sm" onClick={handleServerListAddButton}>
          <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Server
        </ActionButton>
      </div>
      <div className="space-y-3">
        {localServers.map((server, index) => (
          <ServerCard
            key={index}
            server={server}
            index={index}
            onEdit={() => handleServerCardEdit(index)}
            onDelete={() => handleServerCardDelete(index)}
          />
        ))}
      </div>
      {serverModalEditor} {/* DRY */}
    </div>
  );
};

export default ServerListEditor;
