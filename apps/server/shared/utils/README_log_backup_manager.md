# LogBackupManager - Comprehensive Log File Backup Solution

A standalone, portable Python class for creating compressed backups of log files with advanced features including regex pattern matching, timezone-aware timestamping, JSON configuration support, and optional file deletion.

## Features

- **Standalone Design**: Uses only Python standard library - no external dependencies
- **Pattern Matching**: Supports both glob patterns (`*.log`) and regex patterns for flexible file selection
- **Timezone-Aware Timestamps**: UTC or local time with clear timezone indicators in filenames
- **JSON Configuration**: Process single LogGroup objects or arrays from configuration files
- **Optional File Deletion**: Safely delete original files after successful backup
- **Comprehensive Reporting**: Detailed operation results including file counts, sizes, and compression ratios
- **Robust Error Handling**: Clear error messages and graceful failure handling
- **DRY Architecture**: Four functions with increasing levels of abstraction

## Quick Start

```python
from log_backup_manager import LogBackupManager

# Create manager instance
manager = LogBackupManager()

# Simple backup
result = manager.create_backup(
    paths=["*.log", "/var/log/app/*.log"],
    output_path="/backups/logs_backup.tar.gz"
)

if result.success:
    print(f"Backup successful: {result.files_processed} files, {result.compressed_size_bytes} bytes")
else:
    print(f"Backup failed: {result.message}")
```

## Architecture Overview

The LogBackupManager provides four main functions with increasing levels of abstraction:

1. **`create_backup()`** - Core backup functionality
2. **`create_timestamped_backup()`** - Adds automatic timestamping
3. **`backup_log_group()`** - Processes LogGroup objects
4. **`backup_from_config()`** - Processes JSON configuration files

## Data Models

### LogGroup

Represents a named group of log files to be backed up together.

```python
@dataclass
class LogGroup:
    group: str              # Name identifier for the log group
    input_paths: List[str]  # List of file paths/patterns to include
    output_dir: str         # Directory where backup file will be created
```

**JSON Format:**

```json
{
  "group": "application_logs",
  "input_paths": ["*.log", "/app/logs/*.log"],
  "output_dir": "/backups"
}
```

### BackupResult

Contains comprehensive results and metadata from backup operations.

```python
@dataclass
class BackupResult:
    success: bool                           # Operation success status
    message: str                           # Human-readable result description
    files_processed: int = 0               # Number of files included in backup
    original_size_bytes: int = 0           # Total size before compression
    compressed_size_bytes: int = 0         # Size of compressed backup file
    backup_file_path: Optional[str] = None # Full path to created backup
    files_deleted: int = 0                 # Number of original files deleted
    timestamp_used: Optional[str] = None   # Timestamp string used in filename
    timezone_offset: Optional[str] = None  # Timezone offset (Z, P05, M08, etc.)
```

## API Reference

### LogBackupManager Class

#### Constructor

```python
LogBackupManager(log_level: str = "INFO")
```

**Parameters:**

- `log_level`: Logging level (DEBUG, INFO, WARNING, ERROR)

#### Core Methods

### 1. create_backup()

Core backup function that handles file pattern matching, compression, and optional deletion.

```python
def create_backup(self, paths: List[str], output_path: str,
                 delete_originals: bool = False) -> BackupResult
```

**Parameters:**

- `paths`: List of file paths/patterns to include in backup
- `output_path`: Full path where the backup file should be created
- `delete_originals`: If True, delete original files after successful backup

**Returns:** `BackupResult` with operation details

**Example:**

```python
result = manager.create_backup(
    paths=["*.log", "/var/log/app/*.log"],
    output_path="/backups/manual_backup.tar.gz",
    delete_originals=False
)
```

### 2. create_timestamped_backup()

Creates a backup with automatic timezone-aware timestamp in filename.

```python
def create_timestamped_backup(self, paths: List[str], output_dir: str,
                             base_name: str, delete_originals: bool = False,
                             use_local_time: bool = False) -> BackupResult
```

**Parameters:**

- `paths`: List of file paths/patterns to include in backup
- `output_dir`: Directory where the backup file should be created
- `base_name`: Base name for the backup file (before timestamp)
- `delete_originals`: If True, delete original files after successful backup
- `use_local_time`: If True, use local timezone; if False, use UTC

**Returns:** `BackupResult` with operation details and timestamp information

**Filename Format:** `{base_name}_{YYYY-MM-DD-HH-mm-ss}-{timezone}.tar.gz`

**Examples:**

```python
# UTC timestamp (default)
result = manager.create_timestamped_backup(
    paths=["*.log"],
    output_dir="/backups",
    base_name="app_logs"
)
# Creates: app_logs_2025-09-02-22-15-30-Z.tar.gz

# Local timezone timestamp
result = manager.create_timestamped_backup(
    paths=["*.log"],
    output_dir="/backups",
    base_name="app_logs",
    use_local_time=True
)
# Creates: app_logs_2025-09-02-17-15-30-M05.tar.gz (if EST)
```

### 3. backup_log_group()

Creates a backup from a LogGroup configuration object.

```python
def backup_log_group(self, log_group: LogGroup,
                    delete_originals: bool = False,
                    use_local_time: bool = False) -> BackupResult
```

**Parameters:**

- `log_group`: LogGroup object containing backup configuration
- `delete_originals`: If True, delete original files after successful backup
- `use_local_time`: If True, use local timezone; if False, use UTC

**Returns:** `BackupResult` with operation details

**Example:**

```python
log_group = LogGroup(
    group="application_logs",
    input_paths=["*.log", "/app/logs/*.log"],
    output_dir="/backups"
)

result = manager.backup_log_group(log_group, delete_originals=True)
```

### 4. backup_from_config()

Creates backups from a JSON configuration file containing single LogGroup or array of LogGroups.

```python
def backup_from_config(self, config_path: str,
                      delete_originals: bool = False,
                      use_local_time: bool = False) -> List[BackupResult]
```

**Parameters:**

- `config_path`: Path to the JSON configuration file
- `delete_originals`: If True, delete original files after successful backup
- `use_local_time`: If True, use local timezone; if False, use UTC

**Returns:** List of `BackupResult` objects, one for each LogGroup processed

**Example:**

```python
results = manager.backup_from_config(
    config_path="log_groups.json",
    delete_originals=True,
    use_local_time=False
)

for result in results:
    if result.success:
        print(f"✓ Backup successful: {result.backup_file_path}")
    else:
        print(f"✗ Backup failed: {result.message}")
```

## Configuration File Formats

### Single LogGroup

```json
{
  "group": "application_logs",
  "input_paths": ["*.log", "/app/logs/*.log"],
  "output_dir": "/backups"
}
```

### Multiple LogGroups

```json
[
  {
    "group": "application_logs",
    "input_paths": ["*.log", "/app/logs/*.log"],
    "output_dir": "/backups"
  },
  {
    "group": "system_logs",
    "input_paths": ["/var/log/syslog*", "/var/log/auth.log"],
    "output_dir": "/backups/system"
  }
]
```

## File Pattern Matching

The LogBackupManager supports flexible file pattern matching:

### Glob Patterns (Recommended)

```python
patterns = [
    "*.log",                    # All .log files in current directory
    "**/*.log",                 # All .log files recursively
    "/var/log/*.log",           # All .log files in specific directory
    "/app/logs/app_*.log",      # Files matching specific pattern
]
```

### Regex Patterns (Advanced)

If a glob pattern matches no files, the system attempts regex matching:

```python
patterns = [
    r".*\.log$",                # All files ending in .log
    r"app_\d{4}-\d{2}-\d{2}\.log",  # Date-formatted log files
]
```

## Timezone Support

### Timezone Offset Format

The system uses a compact, filename-safe timezone format:

- **UTC/Zulu**: `Z` (e.g., `2025-09-02-22-15-30-Z`)
- **Positive Offset**: `P##` or `P####`
  - `P01` = UTC+1 (CET)
  - `P0530` = UTC+5:30 (IST)
- **Negative Offset**: `M##` or `M####`
  - `M05` = UTC-5 (EST)
  - `M08` = UTC-8 (PST)

### Examples

```python
# UTC (default)
result = manager.create_timestamped_backup(
    paths=["*.log"],
    output_dir="/backups",
    base_name="logs"
)
# Filename: logs_2025-09-02-22-15-30-Z.tar.gz

# Local timezone
result = manager.create_timestamped_backup(
    paths=["*.log"],
    output_dir="/backups",
    base_name="logs",
    use_local_time=True
)
# Filename: logs_2025-09-02-17-15-30-M05.tar.gz (if EST)
```

## Convenience Functions

For simple use cases without class instantiation:

```python
from log_backup_manager import create_log_backup, create_timestamped_log_backup

# Simple backup
result = create_log_backup(
    paths=["*.log"],
    output_path="/backups/simple.tar.gz"
)

# Timestamped backup
result = create_timestamped_log_backup(
    paths=["*.log"],
    output_dir="/backups",
    base_name="logs"
)
```

## Error Handling

The LogBackupManager provides comprehensive error handling with clear messages:

```python
result = manager.create_backup(paths=[], output_path="")

if not result.success:
    print(f"Error: {result.message}")
    # Output: "Error: No input paths provided"
```

### Common Error Scenarios

- **No files matched patterns**: Returns failure with descriptive message
- **Invalid output path**: Creates directories if possible, fails gracefully if not
- **Permission denied**: Clear error message about access issues
- **Invalid JSON config**: Detailed JSON parsing error information
- **Missing LogGroup fields**: Specific validation error messages

## Performance Considerations

### Compression

- Uses Python's built-in `tarfile` with gzip compression
- Provides compression ratio reporting
- Handles empty files gracefully

### Memory Usage

- Processes files individually to minimize memory footprint
- No loading of entire file contents into memory
- Efficient for large numbers of files

### File Operations

- Atomic operations where possible
- Creates backup before deleting originals (if requested)
- Validates file existence before processing

## Best Practices

### 1. Test Patterns First

```python
# Test without deletion first
result = manager.create_backup(
    paths=["*.log"],
    output_path="/backups/test.tar.gz",
    delete_originals=False  # Test first!
)
```

### 2. Use Specific Patterns

```python
# Good: Specific patterns
patterns = ["/app/logs/*.log", "/app/logs/*.txt"]

# Avoid: Overly broad patterns
patterns = ["**/*"]  # Could match too many files
```

### 3. Validate Results

```python
result = manager.create_backup(paths, output_path)

if result.success:
    print(f"Backup created: {result.backup_file_path}")
    print(f"Files: {result.files_processed}")
    print(f"Original size: {result.original_size_bytes:,} bytes")
    print(f"Compressed size: {result.compressed_size_bytes:,} bytes")

    if result.files_deleted > 0:
        print(f"Deleted {result.files_deleted} original files")
else:
    print(f"Backup failed: {result.message}")
```

### 4. Use Configuration Files for Complex Setups

```python
# Create reusable configuration
config = [
    {
        "group": "app_logs",
        "input_paths": ["/app/logs/*.log"],
        "output_dir": "/backups/daily"
    },
    {
        "group": "error_logs",
        "input_paths": ["/app/logs/error*.log"],
        "output_dir": "/backups/errors"
    }
]

# Save and reuse
with open("backup_config.json", "w") as f:
    json.dump(config, f, indent=2)

# Process configuration
results = manager.backup_from_config("backup_config.json")
```

## Integration Examples

### Cron Job Integration

```python
#!/usr/bin/env python3
"""Daily log backup script"""

import sys
from log_backup_manager import LogBackupManager

def main():
    manager = LogBackupManager(log_level="INFO")

    # Daily backup with cleanup
    result = manager.create_timestamped_backup(
        paths=["/var/log/app/*.log"],
        output_dir="/backups/daily",
        base_name="app_logs",
        delete_originals=True,
        use_local_time=False  # Use UTC for consistency
    )

    if result.success:
        print(f"Daily backup successful: {result.backup_file_path}")
        sys.exit(0)
    else:
        print(f"Daily backup failed: {result.message}")
        sys.exit(1)

if __name__ == "__main__":
    main()
```

### Log Rotation Integration

```python
"""Integration with log rotation"""

def rotate_logs():
    manager = LogBackupManager()

    # Backup before rotation
    result = manager.create_timestamped_backup(
        paths=["/app/logs/current.log"],
        output_dir="/app/logs/archive",
        base_name="rotated_log",
        delete_originals=True  # Remove after backup
    )

    if result.success:
        # Create new log file
        open("/app/logs/current.log", "w").close()
        return True
    else:
        print(f"Log rotation backup failed: {result.message}")
        return False
```

### Monitoring Integration

```python
"""Integration with monitoring systems"""

def backup_with_monitoring():
    manager = LogBackupManager()

    result = manager.create_timestamped_backup(
        paths=["*.log"],
        output_dir="/backups",
        base_name="monitored_logs"
    )

    # Send metrics to monitoring system
    metrics = {
        "backup_success": result.success,
        "files_processed": result.files_processed,
        "original_size_mb": result.original_size_bytes / (1024 * 1024),
        "compressed_size_mb": result.compressed_size_bytes / (1024 * 1024),
        "compression_ratio": (1 - result.compressed_size_bytes / result.original_size_bytes) * 100 if result.original_size_bytes > 0 else 0
    }

    # send_metrics_to_monitoring_system(metrics)
    return result
```

## Troubleshooting

### Common Issues

1. **No files matched patterns**

   - Verify file paths exist
   - Check pattern syntax
   - Use absolute paths when possible

2. **Permission denied errors**

   - Ensure read access to source files
   - Ensure write access to output directory
   - Check directory creation permissions

3. **Large file handling**

   - Monitor disk space for output directory
   - Consider splitting large backups
   - Use appropriate compression settings

4. **Timezone issues**
   - Use UTC for consistency across systems
   - Verify local timezone detection
   - Test timestamp generation

### Debug Mode

```python
# Enable debug logging for troubleshooting
manager = LogBackupManager(log_level="DEBUG")

result = manager.create_backup(paths, output_path)
# Will show detailed pattern matching and file processing information
```

## License and Portability

This module is completely self-contained and uses only Python standard library components, making it highly portable across different Python environments and projects. No external dependencies are required.

The code follows Python best practices and is compatible with Python 3.7+.
