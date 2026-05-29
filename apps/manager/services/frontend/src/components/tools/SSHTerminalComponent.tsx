import React, { useState, useEffect, useRef, useCallback } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { authActions } from "../../stores/auth";
import logger from "../../lib/logger";
import type { SSHClientMessage, SSHServerMessage, SSHConnectionStatus } from "@odyssey/shared";
import "@xterm/xterm/css/xterm.css";

type ConnectionState = SSHConnectionStatus;

const SSHTerminalComponent: React.FC = () => {
  // Connection parameters from URL
  const [serverIp, setServerIp] = useState<string>("");
  const [serverPort, setServerPort] = useState<string>("22");
  const [sshUsername, setSshUsername] = useState<string>("");
  const [sshPassword, setSshPassword] = useState<string>("");

  // Connection state
  const [connectionState, setConnectionState] = useState<ConnectionState>("disconnected");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Refs
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInstance = useRef<Terminal | null>(null);
  const fitAddon = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Parse URL parameters on mount
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const server = urlParams.get("server");
    const port = urlParams.get("port");
    const username = urlParams.get("username");

    if (server) setServerIp(server);
    if (port) setServerPort(port);
    if (username) setSshUsername(username);
  }, []);

  // Initialize terminal
  useEffect(() => {
    if (!terminalRef.current || terminalInstance.current) return;

    const terminal = new Terminal({
      cursorBlink: true,
      cursorStyle: "block",
      fontSize: 14,
      fontFamily: '"Fira Code", "Cascadia Code", Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: "#1e1e1e",
        foreground: "#d4d4d4",
        cursor: "#ffffff",
        cursorAccent: "#000000",
        selectionBackground: "#264f78",
        black: "#000000",
        red: "#cd3131",
        green: "#0dbc79",
        yellow: "#e5e510",
        blue: "#2472c8",
        magenta: "#bc3fbc",
        cyan: "#11a8cd",
        white: "#e5e5e5",
        brightBlack: "#666666",
        brightRed: "#f14c4c",
        brightGreen: "#23d18b",
        brightYellow: "#f5f543",
        brightBlue: "#3b8eea",
        brightMagenta: "#d670d6",
        brightCyan: "#29b8db",
        brightWhite: "#ffffff",
      },
      allowProposedApi: true,
    });

    const fit = new FitAddon();
    const webLinks = new WebLinksAddon();

    terminal.loadAddon(fit);
    terminal.loadAddon(webLinks);

    terminal.open(terminalRef.current);
    fit.fit();

    terminalInstance.current = terminal;
    fitAddon.current = fit;

    // Handle terminal input - send to WebSocket
    terminal.onData((data: string) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        const message: SSHClientMessage = { type: "data", data };
        wsRef.current.send(JSON.stringify(message));
      }
    });

    // Handle window resize
    const handleResize = () => {
      if (fitAddon.current && terminalInstance.current) {
        fitAddon.current.fit();
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const message: SSHClientMessage = {
            type: "resize",
            cols: terminalInstance.current.cols,
            rows: terminalInstance.current.rows,
          };
          wsRef.current.send(JSON.stringify(message));
        }
      }
    };

    window.addEventListener("resize", handleResize);

    // Display welcome message
    terminal.writeln("Welcome to Odyssey SSH Terminal");
    terminal.writeln("Enter connection details and click Connect to start.");
    terminal.writeln("");

    return () => {
      window.removeEventListener("resize", handleResize);
      terminal.dispose();
      terminalInstance.current = null;
      fitAddon.current = null;
    };
  }, []);

  // Connect to SSH server
  const connect = useCallback(() => {
    if (!serverIp || !sshUsername || !sshPassword) {
      setErrorMessage("Please fill in all required fields");
      return;
    }

    // Get JWT token
    const authService = authActions.getAuthService();
    const token = authService.getToken();

    if (!token) {
      setErrorMessage("Authentication required - please log in first");
      return;
    }

    setErrorMessage("");
    setConnectionState("connecting");
    setStatusMessage("Establishing connection...");

    // Clear terminal and show connection info
    if (terminalInstance.current) {
      terminalInstance.current.clear();
      terminalInstance.current.writeln(`Connecting to ${serverIp}:${serverPort} as ${sshUsername}...`);
      terminalInstance.current.writeln("");
    }

    // Construct WebSocket URL
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsHost = window.location.host;
    const wsUrl = `${protocol}//${wsHost}/api/ssh/ws?server=${encodeURIComponent(serverIp)}&port=${encodeURIComponent(
      serverPort,
    )}&username=${encodeURIComponent(sshUsername)}&token=${encodeURIComponent(token)}`;

    logger.websocket("Connecting to SSH WebSocket", wsHost, {
      server: serverIp,
      port: serverPort,
      username: sshUsername,
    });

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        logger.websocket("SSH WebSocket connected", wsHost);
        setConnectionState("authenticating");
        setStatusMessage("Authenticating...");

        // Send password for authentication
        const authMessage: SSHClientMessage = { type: "auth", password: sshPassword };
        ws.send(JSON.stringify(authMessage));

        // Clear password from state for security
        setSshPassword("");
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as SSHServerMessage;

          switch (message.type) {
            case "status":
              handleStatusMessage(message);
              break;
            case "data":
              if (terminalInstance.current && message.data) {
                terminalInstance.current.write(message.data);
              }
              break;
            case "error":
              handleErrorMessage(message);
              break;
          }
        } catch (error) {
          logger.error("Failed to parse SSH message", error instanceof Error ? error : new Error(String(error)));
        }
      };

      ws.onerror = (error) => {
        logger.websocket("SSH WebSocket error", wsHost, { error });
        setErrorMessage("WebSocket connection error");
        setConnectionState("disconnected");
      };

      ws.onclose = (event) => {
        logger.websocket("SSH WebSocket closed", wsHost, {
          code: event.code,
          reason: event.reason,
        });

        if (terminalInstance.current && connectionState === "ready") {
          terminalInstance.current.writeln("");
          terminalInstance.current.writeln("\r\n[Connection closed]");
        }

        setConnectionState("disconnected");
        setStatusMessage("");
        wsRef.current = null;
      };
    } catch (error) {
      logger.error("Failed to create SSH WebSocket", error instanceof Error ? error : new Error(String(error)));
      setErrorMessage(`Connection failed: ${error instanceof Error ? error.message : "Unknown error"}`);
      setConnectionState("disconnected");
    }
  }, [serverIp, serverPort, sshUsername, sshPassword, connectionState]);

  // Handle status messages (narrowed type for status messages)
  const handleStatusMessage = (message: Extract<SSHServerMessage, { type: "status" }>) => {
    setStatusMessage(message.message || "");

    switch (message.status) {
      case "connecting":
        setConnectionState("connecting");
        break;
      case "authenticating":
        setConnectionState("authenticating");
        break;
      case "ready":
        setConnectionState("ready");
        if (terminalInstance.current) {
          terminalInstance.current.clear();
          // Send initial terminal size
          if (fitAddon.current) {
            fitAddon.current.fit();
            const resizeMessage: SSHClientMessage = {
              type: "resize",
              cols: terminalInstance.current.cols,
              rows: terminalInstance.current.rows,
            };
            wsRef.current?.send(JSON.stringify(resizeMessage));
          }
          terminalInstance.current.focus();
        }
        break;
      case "disconnected":
        setConnectionState("disconnected");
        break;
    }
  };

  // Handle error messages (narrowed type for error messages)
  const handleErrorMessage = (message: Extract<SSHServerMessage, { type: "error" }>) => {
    setErrorMessage(message.error || "Unknown error");
    if (terminalInstance.current) {
      terminalInstance.current.writeln(`\r\n\x1b[31mError: ${message.error}\x1b[0m`);
    }
  };

  // Disconnect from SSH server
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close(1000, "User disconnected");
      wsRef.current = null;
    }
    setConnectionState("disconnected");
    setStatusMessage("");

    if (terminalInstance.current) {
      terminalInstance.current.writeln("\r\n[Disconnected by user]");
    }
  }, []);

  // Get connection status indicator color
  const getStatusColor = () => {
    switch (connectionState) {
      case "ready":
        return "bg-green-500";
      case "connecting":
      case "authenticating":
        return "bg-yellow-500";
      default:
        return "bg-red-500";
    }
  };

  // Get connection status text
  const getStatusText = () => {
    switch (connectionState) {
      case "ready":
        return "Connected";
      case "connecting":
        return "Connecting...";
      case "authenticating":
        return "Authenticating...";
      default:
        return "Disconnected";
    }
  };

  const isConnected = connectionState === "ready";
  const isConnecting = connectionState === "connecting" || connectionState === "authenticating";

  return (
    <div className="w-full h-full bg-white dark:bg-gray-900 flex flex-col">
      {/* Control Panel */}
      <div className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* Server IP */}
          <div className="flex items-center gap-2">
            <label htmlFor="server-ip" className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Server:
            </label>
            <input
              id="server-ip"
              type="text"
              value={serverIp}
              onChange={(e) => setServerIp(e.target.value)}
              disabled={isConnected || isConnecting}
              placeholder="192.168.1.100"
              className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 w-40"
            />
          </div>

          {/* Port */}
          <div className="flex items-center gap-2">
            <label htmlFor="server-port" className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Port:
            </label>
            <input
              id="server-port"
              type="text"
              value={serverPort}
              onChange={(e) => setServerPort(e.target.value)}
              disabled={isConnected || isConnecting}
              placeholder="22"
              className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 w-20"
            />
          </div>

          {/* Username */}
          <div className="flex items-center gap-2">
            <label htmlFor="ssh-username" className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Username:
            </label>
            <input
              id="ssh-username"
              type="text"
              value={sshUsername}
              onChange={(e) => setSshUsername(e.target.value)}
              disabled={isConnected || isConnecting}
              placeholder="root"
              className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 w-32"
            />
          </div>

          {/* Password (only shown when disconnected) */}
          {!isConnected && !isConnecting && (
            <div className="flex items-center gap-2">
              <label htmlFor="ssh-password" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Password:
              </label>
              <input
                id="ssh-password"
                type="password"
                value={sshPassword}
                onChange={(e) => setSshPassword(e.target.value)}
                placeholder="••••••••"
                onKeyDown={(e) => e.key === "Enter" && connect()}
                className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 w-40"
              />
            </div>
          )}

          {/* Connect/Disconnect Button */}
          <div className="flex items-center gap-2">
            {!isConnected && !isConnecting && (
              <button
                onClick={connect}
                disabled={!serverIp || !sshUsername || !sshPassword}
                className="px-4 py-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white text-sm rounded-md transition-colors"
              >
                Connect
              </button>
            )}

            {isConnecting && (
              <button
                disabled
                className="px-4 py-1 bg-yellow-500 text-white text-sm rounded-md flex items-center gap-2"
              >
                <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span>
                Connecting...
              </button>
            )}

            {isConnected && (
              <button
                onClick={disconnect}
                className="px-4 py-1 bg-red-600 hover:bg-red-700 text-white text-sm rounded-md transition-colors"
              >
                Disconnect
              </button>
            )}
          </div>

          {/* Connection Status */}
          <div className="flex items-center gap-2 ml-auto">
            <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
            <span className="text-sm text-gray-600 dark:text-gray-400">{getStatusText()}</span>
          </div>
        </div>

        {/* Status Message */}
        {statusMessage && <div className="mt-2 text-sm text-blue-600 dark:text-blue-400">{statusMessage}</div>}

        {/* Error Display */}
        {errorMessage && (
          <div className="mt-2 p-2 bg-red-100 dark:bg-red-900 border border-red-300 dark:border-red-700 rounded-md">
            <p className="text-sm text-red-700 dark:text-red-300">{errorMessage}</p>
          </div>
        )}
      </div>

      {/* Terminal Container */}
      <div className="flex-1 p-2 bg-[#1e1e1e] min-h-0">
        <div ref={terminalRef} className="w-full h-full" />
      </div>
    </div>
  );
};

export default SSHTerminalComponent;
