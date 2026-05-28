"""
Admin service for Odyssey Server.
Handles CRUD operations for managers and publishers configuration.
"""

import json
import logging
import os
import shutil
from datetime import datetime
from typing import List, Optional, Dict, Any

from app.core.config import settings
from app.models.admin_models import ManagerConfig, PublisherConfig, AdminErrorCodes


logger = logging.getLogger(__name__)


class AdminService:
    """Service for admin configuration operations."""
    
    def __init__(self):
        self.managers_file = settings.managers_config_file
        self.publishers_file = settings.publisher_config_file
    
    # Manager Operations
    
    async def get_managers(self) -> List[ManagerConfig]:
        """Get all configured managers."""
        try:
            managers_data = self._read_config_file(self.managers_file)
            return [ManagerConfig(**manager) for manager in managers_data]
        except Exception as e:
            logger.error(f"Error reading managers: {e}")
            raise
    
    async def get_manager(self, manager_id: str) -> ManagerConfig:
        """Get specific manager by ID."""
        managers = await self.get_managers()
        for manager in managers:
            if manager.id == manager_id:
                return manager
        raise ValueError(f"Manager with ID '{manager_id}' not found")
    
    async def create_manager(self, manager: ManagerConfig) -> ManagerConfig:
        """Create new manager configuration."""
        try:
            # Check if manager already exists
            try:
                await self.get_manager(manager.id)
                raise ValueError(f"Manager with ID '{manager.id}' already exists")
            except ValueError as e:
                if "not found" not in str(e):
                    raise
            
            # Add timestamps
            now = datetime.utcnow()
            manager.createdAt = now
            manager.updatedAt = now
            
            # Read existing managers
            managers_data = self._read_config_file(self.managers_file)
            
            # Add new manager
            manager_dict = manager.dict(by_alias=True)
            managers_data.append(manager_dict)
            
            # Write back to file
            self._write_config_file(self.managers_file, managers_data)
            
            logger.info(f"Created manager: {manager.id}")
            return manager
            
        except Exception as e:
            logger.error(f"Error creating manager: {e}")
            raise
    
    async def update_manager(self, manager_id: str, manager: ManagerConfig) -> ManagerConfig:
        """Update existing manager configuration."""
        try:
            # Ensure the manager exists
            await self.get_manager(manager_id)
            
            # Update timestamp
            manager.updatedAt = datetime.utcnow()
            
            # Read existing managers
            managers_data = self._read_config_file(self.managers_file)
            
            # Find and update manager
            for i, existing_manager in enumerate(managers_data):
                if existing_manager.get('id') == manager_id:
                    # Preserve creation timestamp
                    if 'createdAt' in existing_manager:
                        manager.createdAt = datetime.fromisoformat(existing_manager['createdAt'].replace('Z', '+00:00'))
                    managers_data[i] = manager.dict(by_alias=True)
                    break
            
            # Write back to file
            self._write_config_file(self.managers_file, managers_data)
            
            logger.info(f"Updated manager: {manager_id}")
            return manager
            
        except Exception as e:
            logger.error(f"Error updating manager: {e}")
            raise
    
    async def delete_manager(self, manager_id: str) -> bool:
        """Delete manager configuration."""
        try:
            # Ensure the manager exists
            await self.get_manager(manager_id)
            
            # Read existing managers
            managers_data = self._read_config_file(self.managers_file)
            
            # Remove manager
            managers_data = [m for m in managers_data if m.get('id') != manager_id]
            
            # Write back to file
            self._write_config_file(self.managers_file, managers_data)
            
            logger.info(f"Deleted manager: {manager_id}")
            return True
            
        except Exception as e:
            logger.error(f"Error deleting manager: {e}")
            raise
    
    # Publisher Operations
    
    async def get_publishers(self) -> List[PublisherConfig]:
        """Get all configured publishers."""
        try:
            publishers_data = self._read_config_file(self.publishers_file)
            return [PublisherConfig(**publisher) for publisher in publishers_data]
        except Exception as e:
            logger.error(f"Error reading publishers: {e}")
            raise
    
    async def get_publisher(self, publisher_id: str) -> PublisherConfig:
        """Get specific publisher by ID."""
        publishers = await self.get_publishers()
        for publisher in publishers:
            if publisher.id == publisher_id:
                return publisher
        raise ValueError(f"Publisher with ID '{publisher_id}' not found")
    
    async def create_publisher(self, publisher: PublisherConfig) -> PublisherConfig:
        """Create new publisher configuration."""
        try:
            # Check if publisher already exists
            try:
                await self.get_publisher(publisher.id)
                raise ValueError(f"Publisher with ID '{publisher.id}' already exists")
            except ValueError as e:
                if "not found" not in str(e):
                    raise
            
            # Add timestamps
            now = datetime.utcnow()
            publisher.createdAt = now
            publisher.updatedAt = now
            
            # Read existing publishers
            publishers_data = self._read_config_file(self.publishers_file)
            
            # Add new publisher
            publisher_dict = publisher.dict(by_alias=True)
            publishers_data.append(publisher_dict)
            
            # Write back to file
            self._write_config_file(self.publishers_file, publishers_data)
            
            logger.info(f"Created publisher: {publisher.id}")
            return publisher
            
        except Exception as e:
            logger.error(f"Error creating publisher: {e}")
            raise
    
    async def update_publisher(self, publisher_id: str, publisher: PublisherConfig) -> PublisherConfig:
        """Update existing publisher configuration."""
        try:
            # Ensure the publisher exists
            await self.get_publisher(publisher_id)
            
            # Update timestamp
            publisher.updatedAt = datetime.utcnow()
            
            # Read existing publishers
            publishers_data = self._read_config_file(self.publishers_file)
            
            # Find and update publisher
            for i, existing_publisher in enumerate(publishers_data):
                if existing_publisher.get('id') == publisher_id:
                    # Preserve creation timestamp
                    if 'createdAt' in existing_publisher:
                        publisher.createdAt = datetime.fromisoformat(existing_publisher['createdAt'].replace('Z', '+00:00'))
                    publishers_data[i] = publisher.dict(by_alias=True)
                    break
            
            # Write back to file
            self._write_config_file(self.publishers_file, publishers_data)
            
            logger.info(f"Updated publisher: {publisher_id}")
            return publisher
            
        except Exception as e:
            logger.error(f"Error updating publisher: {e}")
            raise
    
    async def delete_publisher(self, publisher_id: str) -> bool:
        """Delete publisher configuration."""
        try:
            # Ensure the publisher exists
            await self.get_publisher(publisher_id)
            
            # Read existing publishers
            publishers_data = self._read_config_file(self.publishers_file)
            
            # Remove publisher
            publishers_data = [p for p in publishers_data if p.get('id') != publisher_id]
            
            # Write back to file
            self._write_config_file(self.publishers_file, publishers_data)
            
            logger.info(f"Deleted publisher: {publisher_id}")
            return True
            
        except Exception as e:
            logger.error(f"Error deleting publisher: {e}")
            raise
    
    # File Operations
    
    def _read_config_file(self, file_path: str) -> List[dict]:
        """Safely read JSON configuration file."""
        try:
            if not os.path.exists(file_path):
                # Create empty file if it doesn't exist
                os.makedirs(os.path.dirname(file_path), exist_ok=True)
                with open(file_path, 'w') as f:
                    json.dump([], f)
                return []
            
            with open(file_path, 'r') as f:
                data = json.load(f)
                return data if isinstance(data, list) else []
                
        except Exception as e:
            logger.error(f"Error reading config file {file_path}: {e}")
            raise
    
    def _write_config_file(self, file_path: str, data: List[dict]):
        """Atomically write JSON configuration file with backup."""
        try:
            # Ensure directory exists
            os.makedirs(os.path.dirname(file_path), exist_ok=True)
            
            # Create backup if file exists
            backup_file = None
            if os.path.exists(file_path):
                backup_file = file_path + '.backup'
                shutil.copy2(file_path, backup_file)
            
            # Write to temporary file first
            temp_file = file_path + '.tmp'
            with open(temp_file, 'w') as f:
                json.dump(data, f, indent=2, default=str)
            
            # Atomic move
            os.rename(temp_file, file_path)
            
            # Remove backup on success
            if backup_file and os.path.exists(backup_file):
                os.remove(backup_file)
                
        except Exception as e:
            # Restore from backup if available
            backup_file = file_path + '.backup'
            if backup_file and os.path.exists(backup_file):
                shutil.copy2(backup_file, file_path)
                os.remove(backup_file)
            
            # Clean up temp file
            temp_file = file_path + '.tmp'
            if os.path.exists(temp_file):
                os.remove(temp_file)
            
            logger.error(f"Error writing config file {file_path}: {e}")
            raise
    
    def _validate_public_key(self, publicKey: str) -> bool:
        """Validate RSA public key format."""
        if not publicKey:
            return False

        if not publicKey.startswith('-----BEGIN PUBLIC KEY-----'):
            return False

        if not publicKey.endswith('-----END PUBLIC KEY-----'):
            return False
        
        return True
