#!/bin/bash

# Stop the Astro/React frontend development server

set -e

# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$PROJECT_ROOT/.frontend.pid"

echo "Stopping frontend development server..."

# Function to kill process by port
kill_by_port() {
    local port=$1
    local pid=$(lsof -ti:$port 2>/dev/null || true)
    
    if [ -n "$pid" ]; then
        echo "   Found process $pid on port $port"
        kill -TERM $pid 2>/dev/null || {
            echo "   ⚠️  Failed to terminate gracefully, forcing kill..."
            kill -KILL $pid 2>/dev/null || true
        }
        
        # Wait for process to terminate
        local count=0
        while kill -0 $pid 2>/dev/null && [ $count -lt 10 ]; do
            sleep 0.5
            count=$((count + 1))
        done
        
        if kill -0 $pid 2>/dev/null; then
            echo "   ❌ Failed to stop process $pid"
            return 1
        else
            echo "   ✅ Process $pid stopped"
            return 0
        fi
    else
        return 1
    fi
}

# Try to stop using PID file first
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if kill -0 $PID 2>/dev/null; then
        echo "   Stopping frontend process (PID: $PID)"
        kill -TERM $PID 2>/dev/null || {
            echo "   ⚠️  Failed to terminate gracefully, forcing kill..."
            kill -KILL $PID 2>/dev/null || true
        }
        
        # Wait for process to terminate
        count=0
        while kill -0 $PID 2>/dev/null && [ $count -lt 10 ]; do
            sleep 0.5
            count=$((count + 1))
        done
        
        if kill -0 $PID 2>/dev/null; then
            echo "   ❌ Failed to stop frontend process"
        else
            echo "   ✅ Frontend process stopped"
        fi
    else
        echo "   ℹ️  PID file exists but process $PID is not running"
    fi
    rm -f "$PID_FILE"
else
    echo "   ℹ️  No PID file found at $PID_FILE"
fi

# Also try to kill any process on port 6500 (frontend port)
echo "   Checking for processes on port 6500..."
if kill_by_port 6500; then
    echo "   ✅ Stopped process on port 6500"
else
    echo "   ℹ️  No process found on port 6500"
fi

# Kill any remaining node processes running in the frontend directory
echo "   Checking for remaining frontend Node.js processes..."
for pid in $(ps aux | grep -E "node.*services/frontend" | grep -v grep | awk '{print $2}' 2>/dev/null || true); do
    if [ -n "$pid" ]; then
        echo "   Stopping orphaned frontend process (PID: $pid)"
        kill -TERM $pid 2>/dev/null || kill -KILL $pid 2>/dev/null || true
    fi
done

echo "✅ Frontend cleanup complete"
