"""
Root conftest.py for pytest configuration.
This file sets up the Python path so tests can import from shared/ and services/.
"""
import sys
from pathlib import Path

# Add project root to Python path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

# Also add services/odyssey-server for app imports
odyssey_server_path = project_root / "services" / "odyssey-server"
sys.path.insert(0, str(odyssey_server_path))
