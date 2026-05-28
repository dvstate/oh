"""
Standalone Log Backup Manager for creating compressed backups of log files.

This module provides a comprehensive solution for backing up log files with support for:
- Glob pattern matching for file selection
- Timestamped backup files with timezone awareness
- JSON configuration file processing
- Optional deletion of original files after backup
- Detailed operation reporting

The class is completely self-contained and uses only Python standard library,
making it portable across different projects.
"""

import os
import json
import glob
import tarfile
from datetime import datetime, timezone
from dataclasses import dataclass
from typing import List, Optional, Dict, Any, Union


@dataclass
class LogGroup:
    """
    Represents a named group of log files to be backed up together.
    
    Attributes:
        group: Name identifier for the log group
        input_paths: List of file paths/patterns to include in backup
        output_dir: Directory where the backup file will be created
    """
    group: str
    input_paths: List[str]
    output_dir: str
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> 'LogGroup':
        """
        Create LogGroup from dictionary data with validation.
        
        Args:
            data: Dictionary containing group, input_paths, and output_dir keys
            
        Returns:
            LogGroup instance
            
        Raises:
            ValueError: If required fields are missing or invalid
        """
        if not isinstance(data, dict):
            raise ValueError("LogGroup data must be a dictionary")
            
        required_fields = ['group', 'input_paths', 'output_dir']
        for field in required_fields:
            if field not in data:
                raise ValueError(f"Missing required field: {field}")
                
        group = data['group']
        input_paths = data['input_paths']
        output_dir = data['output_dir']
        
        # Validate group name
        if not isinstance(group, str) or not group.strip():
            raise ValueError("Group name must be a non-empty string")
            
        # Validate input_paths
        if not isinstance(input_paths, list) or not input_paths:
            raise ValueError("input_paths must be a non-empty list")
            
        for path in input_paths:
            if not isinstance(path, str):
                raise ValueError("All input_paths must be strings")
                
        # Validate output_dir
        if not isinstance(output_dir, str) or not output_dir.strip():
            raise ValueError("output_dir must be a non-empty string")
            
        return cls(
            group=group.strip(),
            input_paths=input_paths,
            output_dir=output_dir.strip()
        )


@dataclass
class BackupResult:
    """
    Contains the results and metadata from a backup operation.
    
    Attributes:
        success: Whether the backup operation completed successfully
        message: Human-readable description of the operation result
        files_processed: Number of files included in the backup
        original_size_bytes: Total size of original files before compression
        compressed_size_bytes: Size of the compressed backup file
        backup_file_path: Full path to the created backup file
        files_deleted: Number of original files deleted (if delete_originals=True)
        timestamp_used: The timestamp string used in the filename
        timezone_offset: The timezone offset indicator (Z, P05, M08, etc.)
    """
    success: bool
    message: str
    files_processed: int = 0
    original_size_bytes: int = 0
    compressed_size_bytes: int = 0
    backup_file_path: Optional[str] = None
    files_deleted: int = 0
    timestamp_used: Optional[str] = None
    timezone_offset: Optional[str] = None


class LogBackupManager:
    """
    Manages the backup and optional deletion of log files.
    
    This class provides four main functions with increasing levels of abstraction:
    1. create_backup() - Core backup functionality
    2. create_timestamped_backup() - Adds automatic timestamping
    3. backup_log_group() - Processes LogGroup objects
    4. backup_from_config() - Processes JSON configuration files
    
    All functions support optional deletion of original files and provide detailed
    operation results including file counts, sizes, and error information.
    """    
    def _generate_timestamp(self, use_local_time: bool = False) -> tuple[str, str]:
        """
        Generate timezone-aware timestamp for filenames.
        
        Args:
            use_local_time: If True, use local timezone; if False, use UTC
            
        Returns:
            Tuple of (timestamp_string, timezone_offset)
            
        Examples:
            UTC: ("2025-09-02-22-15-30", "Z")
            EST: ("2025-09-02-17-15-30", "M05")
            CET: ("2025-09-02-23-15-30", "P01")
        """
        if use_local_time:
            dt = datetime.now()
            # Get local timezone offset
            utc_offset = dt.astimezone().utcoffset()
            offset_seconds = int(utc_offset.total_seconds())
            offset_hours = offset_seconds // 3600
            offset_minutes = abs(offset_seconds % 3600) // 60
            
            # Format timezone offset
            if offset_hours == 0 and offset_minutes == 0:
                tz_suffix = "Z"
            else:
                sign = "P" if offset_hours >= 0 else "M"
                abs_hours = abs(offset_hours)
                if offset_minutes == 0:
                    tz_suffix = f"{sign}{abs_hours:02d}"
                else:
                    tz_suffix = f"{sign}{abs_hours:02d}{offset_minutes:02d}"
        else:
            dt = datetime.now(timezone.utc)
            tz_suffix = "Z"
        
        timestamp = dt.strftime("%Y-%m-%d-%H-%M-%S")
        return timestamp, tz_suffix
    
    def _expand_file_patterns(self, patterns: List[str]) -> List[str]:
        """
        Expand file patterns using glob matching.
        
        Args:
            patterns: List of glob file patterns
            
        Returns:
            List of actual file paths that match the patterns
        """
        matched_files = []
        
        for pattern in patterns:
            try:
                # Use glob pattern matching
                glob_matches = glob.glob(pattern, recursive=True)
                if glob_matches:
                    matched_files.extend(glob_matches)
                        
            except Exception:
                # Silently continue on pattern errors
                pass
        
        # Remove duplicates and ensure files exist
        unique_files = []
        for file_path in set(matched_files):
            if os.path.isfile(file_path):
                unique_files.append(file_path)
        
        return sorted(unique_files)
    
    def _calculate_total_size(self, file_paths: List[str]) -> int:
        """Calculate total size of files in bytes."""
        total_size = 0
        for file_path in file_paths:
            try:
                total_size += os.path.getsize(file_path)
            except OSError:
                # Silently continue on file size errors
                pass
        return total_size
    
    def _delete_files(self, file_paths: List[str]) -> int:
        """
        Delete the specified files.
        
        Args:
            file_paths: List of file paths to delete
            
        Returns:
            Number of files successfully deleted
        """
        deleted_count = 0
        for file_path in file_paths:
            try:
                os.remove(file_path)
                deleted_count += 1
            except OSError:
                # Silently continue on deletion errors
                pass
        return deleted_count
    
    def create_backup(self, paths: List[str], output_path: str, 
                     delete_originals: bool = False) -> BackupResult:
        """
        Create a tar.gz backup of files matching the specified path patterns.
        
        This is the core backup function that handles file pattern matching,
        compression, and optional deletion of original files.
        
        Args:
            paths: List of file paths/patterns to include in backup
            output_path: Full path where the backup file should be created
            delete_originals: If True, delete original files after successful backup
            
        Returns:
            BackupResult containing operation details and status
        """
        try:
            # Validate inputs
            if not paths:
                return BackupResult(
                    success=False,
                    message="No input paths provided"
                )
            
            if not output_path:
                return BackupResult(
                    success=False,
                    message="No output path provided"
                )
            
            # Ensure output directory exists
            output_dir = os.path.dirname(output_path)
            if output_dir and not os.path.exists(output_dir):
                try:
                    os.makedirs(output_dir, exist_ok=True)
                except OSError as e:
                    return BackupResult(
                        success=False,
                        message=f"Failed to create output directory {output_dir}: {e}"
                    )
            
            # Expand file patterns to actual file paths
            file_paths = self._expand_file_patterns(paths)
            
            if not file_paths:
                return BackupResult(
                    success=False,
                    message="No files matched the specified patterns"
                )
            
            # Calculate original file sizes
            original_size = self._calculate_total_size(file_paths)
            
            # Create tar.gz backup
            try:
                with tarfile.open(output_path, 'w:gz') as tar:
                    for file_path in file_paths:
                        try:
                            # Add file to archive with relative path
                            arcname = os.path.basename(file_path)
                            tar.add(file_path, arcname=arcname)
                        except Exception:
                            # Silently continue on file addition errors
                            pass
                            
            except Exception as e:
                return BackupResult(
                    success=False,
                    message=f"Failed to create backup archive: {e}"
                )
            
            # Get compressed file size
            try:
                compressed_size = os.path.getsize(output_path)
            except OSError:
                compressed_size = 0
            
            # Delete original files if requested
            files_deleted = 0
            if delete_originals:
                files_deleted = self._delete_files(file_paths)
            
            success_message = (
                f"Backup completed successfully. "
                f"Files: {len(file_paths)}, "
                f"Original size: {original_size:,} bytes, "
                f"Compressed size: {compressed_size:,} bytes"
            )
            
            if files_deleted > 0:
                success_message += f", Files deleted: {files_deleted}"
            
            return BackupResult(
                success=True,
                message=success_message,
                files_processed=len(file_paths),
                original_size_bytes=original_size,
                compressed_size_bytes=compressed_size,
                backup_file_path=output_path,
                files_deleted=files_deleted
            )
            
        except Exception as e:
            error_message = f"Backup operation failed: {e}"
            return BackupResult(
                success=False,
                message=error_message
            )
    
    def create_timestamped_backup(self, paths: List[str], output_dir: str, 
                                 base_name: str, delete_originals: bool = False,
                                 use_local_time: bool = False) -> BackupResult:
        """
        Create a timestamped backup with automatic filename generation.
        
        This function generates a filename by combining the base name with a
        timezone-aware timestamp in the format: {base_name}_{timestamp}-{tz}.tar.gz
        
        Args:
            paths: List of file paths/patterns to include in backup
            output_dir: Directory where the backup file should be created
            base_name: Base name for the backup file (before timestamp)
            delete_originals: If True, delete original files after successful backup
            use_local_time: If True, use local timezone; if False, use UTC
            
        Returns:
            BackupResult containing operation details and status
        """
        try:
            # Validate inputs
            if not base_name or not base_name.strip():
                return BackupResult(
                    success=False,
                    message="Base name cannot be empty"
                )
            
            if not output_dir or not output_dir.strip():
                return BackupResult(
                    success=False,
                    message="Output directory cannot be empty"
                )
            
            # Generate timestamp
            timestamp, tz_offset = self._generate_timestamp(use_local_time)
            
            # Create filename
            filename = f"{base_name.strip()}_{timestamp}-{tz_offset}.tar.gz"
            output_path = os.path.join(output_dir.strip(), filename)
            
            # Call core backup function
            result = self.create_backup(paths, output_path, delete_originals)
            
            # Add timestamp information to result
            if result.success:
                result.timestamp_used = timestamp
                result.timezone_offset = tz_offset
            
            return result
            
        except Exception as e:
            error_message = f"Timestamped backup failed: {e}"
            return BackupResult(
                success=False,
                message=error_message
            )
    
    def backup_log_group(self, log_group: LogGroup, 
                        delete_originals: bool = False,
                        use_local_time: bool = False) -> BackupResult:
        """
        Create a backup from a LogGroup configuration object.
        
        This function validates the LogGroup object and creates a timestamped
        backup using the group name as the base filename.
        
        Args:
            log_group: LogGroup object containing backup configuration
            delete_originals: If True, delete original files after successful backup
            use_local_time: If True, use local timezone; if False, use UTC
            
        Returns:
            BackupResult containing operation details and status
        """
        try:
            # Validate LogGroup object first
            if not isinstance(log_group, LogGroup):
                return BackupResult(
                    success=False,
                    message="Invalid LogGroup object provided"
                )
            
            # Use timestamped backup with group name as base
            return self.create_timestamped_backup(
                paths=log_group.input_paths,
                output_dir=log_group.output_dir,
                base_name=log_group.group,
                delete_originals=delete_originals,
                use_local_time=use_local_time
            )
            
        except Exception as e:
            error_message = f"Log group backup failed: {e}"
            return BackupResult(
                success=False,
                message=error_message
            )
    
    def backup_from_config(self, config_path: str, 
                          delete_originals: bool = False,
                          use_local_time: bool = False) -> List[BackupResult]:
        """
        Create backups from a JSON configuration file.
        
        The configuration file can contain either a single LogGroup object or
        an array of LogGroup objects. This function automatically detects the
        format and processes accordingly.
        
        Args:
            config_path: Path to the JSON configuration file
            delete_originals: If True, delete original files after successful backup
            use_local_time: If True, use local timezone; if False, use UTC
            
        Returns:
            List of BackupResult objects, one for each LogGroup processed
        """
        try:
            # Validate config file path
            if not config_path or not config_path.strip():
                return [BackupResult(
                    success=False,
                    message="Config file path cannot be empty"
                )]
            
            config_path = config_path.strip()
            
            if not os.path.isfile(config_path):
                return [BackupResult(
                    success=False,
                    message=f"Config file not found: {config_path}"
                )]
            
            # Load and parse JSON configuration
            try:
                with open(config_path, 'r', encoding='utf-8') as f:
                    config_data = json.load(f)
            except json.JSONDecodeError as e:
                return [BackupResult(
                    success=False,
                    message=f"Invalid JSON in config file: {e}"
                )]
            except Exception as e:
                return [BackupResult(
                    success=False,
                    message=f"Failed to read config file: {e}"
                )]
            
            # Determine if config contains single LogGroup or array
            results = []
            
            if isinstance(config_data, list):
                # Array of LogGroup objects
                for i, group_data in enumerate(config_data):
                    try:
                        log_group = LogGroup.from_dict(group_data)
                        result = self.backup_log_group(
                            log_group=log_group,
                            delete_originals=delete_originals,
                            use_local_time=use_local_time
                        )
                        results.append(result)
                        
                    except Exception as e:
                        error_result = BackupResult(
                            success=False,
                            message=f"Failed to process log group {i}: {e}"
                        )
                        results.append(error_result)
                        
            elif isinstance(config_data, dict):
                # Single LogGroup object
                try:
                    log_group = LogGroup.from_dict(config_data)
                    result = self.backup_log_group(
                        log_group=log_group,
                        delete_originals=delete_originals,
                        use_local_time=use_local_time
                    )
                    results.append(result)
                    
                except Exception as e:
                    error_result = BackupResult(
                        success=False,
                        message=f"Failed to process log group: {e}"
                    )
                    results.append(error_result)
                    
            else:
                return [BackupResult(
                    success=False,
                    message="Config file must contain a LogGroup object or array of LogGroup objects"
                )]
            
            return results
            
        except Exception as e:
            error_message = f"Config file backup failed: {e}"
            return [BackupResult(
                success=False,
                message=error_message
            )]


# Convenience functions for direct usage
def create_log_backup(paths: List[str], output_path: str, 
                     delete_originals: bool = False) -> BackupResult:
    """
    Convenience function to create a backup without instantiating the class.
    
    Args:
        paths: List of file paths/patterns to include in backup
        output_path: Full path where the backup file should be created
        delete_originals: If True, delete original files after successful backup
        
    Returns:
        BackupResult containing operation details and status
    """
    manager = LogBackupManager()
    return manager.create_backup(paths, output_path, delete_originals)


def create_timestamped_log_backup(paths: List[str], output_dir: str, base_name: str,
                                 delete_originals: bool = False,
                                 use_local_time: bool = False) -> BackupResult:
    """
    Convenience function to create a timestamped backup without instantiating the class.
    
    Args:
        paths: List of file paths/patterns to include in backup
        output_dir: Directory where the backup file should be created
        base_name: Base name for the backup file (before timestamp)
        delete_originals: If True, delete original files after successful backup
        use_local_time: If True, use local timezone; if False, use UTC
        
    Returns:
        BackupResult containing operation details and status
    """
    manager = LogBackupManager()
    return manager.create_timestamped_backup(paths, output_dir, base_name, 
                                           delete_originals, use_local_time)
