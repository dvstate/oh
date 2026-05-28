import React from "react";
import type { Server } from "../../../../types";
import { Modal } from "../../../ui";
import ServerForm from "./ServerForm";

interface ServerModalEditorProps {
  server: Server | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (server: Server) => void;
  editMode: boolean;
  existingServers?: Server[];
}

const ServerModalEditor: React.FC<ServerModalEditorProps> = ({
  server,
  isOpen,
  onClose,
  onSave,
  editMode,
  existingServers,
}) => {
  const handleSave = (server: Server) => {
    // Tell the parent to save the server
    onSave(server);
    // Tell the parent to close this modal
    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={editMode ? "Edit Server" : "Add Server"} size="lg">
        <ServerForm
          server={server}
          onSave={handleSave}
          onCancel={onClose}
          editMode={editMode}
          existingServers={existingServers}
        />
      </Modal>
    </>
  );
};

export default ServerModalEditor;
