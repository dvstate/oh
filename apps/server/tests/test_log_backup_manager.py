#!/usr/bin/env python3
"""
Comprehensive test suite for the LogBackupManager class.

This test suite validates all functionality including:
- Core backup operations
- Timestamped backups with timezone support
- LogGroup processing
- JSON configuration file handling
- Error conditions and edge cases
- File pattern matching (glob and regex)
- Original file deletion functionality
"""

import os
import json
import tempfile
import tarfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch, MagicMock

# Import the module under test directly
import sys
import importlib.util

# Load the module directly to avoid shared package dependencies
module_path = os.path.join(os.path.dirname(__file__), '..', 'shared', 'utils', 'log_backup_manager.py')
spec = importlib.util.spec_from_file_location("log_backup_manager", module_path)
log_backup_manager = importlib.util.module_from_spec(spec)
spec.loader.exec_module(log_backup_manager)

# Import classes and functions
LogBackupManager = log_backup_manager.LogBackupManager
LogGroup = log_backup_manager.LogGroup
BackupResult = log_backup_manager.BackupResult
create_log_backup = log_backup_manager.create_log_backup
create_timestamped_log_backup = log_backup_manager.create_timestamped_log_backup


class TestLogGroup(unittest.TestCase):
    """Test cases for the LogGroup data class."""
    
    def test_valid_log_group_creation(self):
        """Test creating a valid LogGroup from dictionary."""
        data = {
            "group": "test_group",
            "input_paths": ["*.log", "/var/log/*.log"],
            "output_dir": "/backups"
        }
        
        log_group = LogGroup.from_dict(data)
        
        self.assertEqual(log_group.group, "test_group")
        self.assertEqual(log_group.input_paths, ["*.log", "/var/log/*.log"])
        self.assertEqual(log_group.output_dir, "/backups")
    
    def test_log_group_with_whitespace_trimming(self):
        """Test that whitespace is properly trimmed."""
        data = {
            "group": "  test_group  ",
            "input_paths": ["*.log"],
            "output_dir": "  /backups  "
        }
        
        log_group = LogGroup.from_dict(data)
        
        self.assertEqual(log_group.group, "test_group")
        self.assertEqual(log_group.output_dir, "/backups")
    
    def test_invalid_log_group_not_dict(self):
        """Test error when data is not a dictionary."""
        with self.assertRaises(ValueError) as context:
            LogGroup.from_dict("not a dict")
        
        self.assertIn("must be a dictionary", str(context.exception))
    
    def test_missing_required_fields(self):
        """Test error when required fields are missing."""
        test_cases = [
            {},  # All fields missing
            {"group": "test"},  # Missing input_paths and output_dir
            {"group": "test", "input_paths": ["*.log"]},  # Missing output_dir
            {"input_paths": ["*.log"], "output_dir": "/backups"},  # Missing group
        ]
        
        for data in test_cases:
            with self.assertRaises(ValueError) as context:
                LogGroup.from_dict(data)
            self.assertIn("Missing required field", str(context.exception))
    
    def test_invalid_group_name(self):
        """Test error with invalid group names."""
        test_cases = [
            {"group": "", "input_paths": ["*.log"], "output_dir": "/backups"},
            {"group": "   ", "input_paths": ["*.log"], "output_dir": "/backups"},
            {"group": 123, "input_paths": ["*.log"], "output_dir": "/backups"},
        ]
        
        for data in test_cases:
            with self.assertRaises(ValueError) as context:
                LogGroup.from_dict(data)
            self.assertIn("Group name must be", str(context.exception))
    
    def test_invalid_input_paths(self):
        """Test error with invalid input_paths."""
        test_cases = [
            {"group": "test", "input_paths": [], "output_dir": "/backups"},  # Empty list
            {"group": "test", "input_paths": "not a list", "output_dir": "/backups"},  # Not a list
            {"group": "test", "input_paths": [123], "output_dir": "/backups"},  # Non-string in list
        ]
        
        for data in test_cases:
            with self.assertRaises(ValueError) as context:
                LogGroup.from_dict(data)
            self.assertIn("input_paths must be", str(context.exception))
    
    def test_invalid_output_dir(self):
        """Test error with invalid output_dir."""
        test_cases = [
            {"group": "test", "input_paths": ["*.log"], "output_dir": ""},
            {"group": "test", "input_paths": ["*.log"], "output_dir": "   "},
            {"group": "test", "input_paths": ["*.log"], "output_dir": 123},
        ]
        
        for data in test_cases:
            with self.assertRaises(ValueError) as context:
                LogGroup.from_dict(data)
            self.assertIn("output_dir must be", str(context.exception))


class TestLogBackupManager(unittest.TestCase):
    """Test cases for the LogBackupManager class."""
    
    def setUp(self):
        """Set up test fixtures."""
        self.manager = LogBackupManager()
        self.temp_dir = tempfile.mkdtemp()
        self.test_files = []
        
        # Create some test log files
        for i in range(3):
            test_file = os.path.join(self.temp_dir, f"test_{i}.log")
            with open(test_file, 'w') as f:
                f.write(f"Test log content {i}\n" * 10)
            self.test_files.append(test_file)
        
        # Create a test file with different extension
        other_file = os.path.join(self.temp_dir, "test.txt")
        with open(other_file, 'w') as f:
            f.write("Not a log file\n")
        self.test_files.append(other_file)
    
    def tearDown(self):
        """Clean up test fixtures."""
        import shutil
        shutil.rmtree(self.temp_dir, ignore_errors=True)
    
    def test_timestamp_generation_utc(self):
        """Test UTC timestamp generation."""
        timestamp, tz_offset = self.manager._generate_timestamp(use_local_time=False)
        
        # Verify format
        self.assertRegex(timestamp, r'^\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}$')
        self.assertEqual(tz_offset, "Z")
    
    def test_timestamp_generation_local_time(self):
        """Test local time timestamp generation."""
        timestamp, tz_offset = self.manager._generate_timestamp(use_local_time=True)
        
        # Verify format
        self.assertRegex(timestamp, r'^\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}$')
        # Timezone offset should be either Z or P/M followed by digits
        self.assertRegex(tz_offset, r'^(Z|[PM]\d{2,4})$')
    
    def test_expand_file_patterns_glob(self):
        """Test file pattern expansion with glob patterns."""
        # Change to temp directory for testing
        original_cwd = os.getcwd()
        os.chdir(self.temp_dir)
        
        try:
            patterns = ["*.log"]
            matched_files = self.manager._expand_file_patterns(patterns)
            
            # Should match the 3 .log files
            self.assertEqual(len(matched_files), 3)
            for file_path in matched_files:
                self.assertTrue(file_path.endswith('.log'))
        finally:
            os.chdir(original_cwd)
    
    def test_expand_file_patterns_specific_files(self):
        """Test file pattern expansion with specific file paths."""
        patterns = [self.test_files[0], self.test_files[1]]
        matched_files = self.manager._expand_file_patterns(patterns)
        
        self.assertEqual(len(matched_files), 2)
        self.assertIn(self.test_files[0], matched_files)
        self.assertIn(self.test_files[1], matched_files)
    
    def test_calculate_total_size(self):
        """Test total size calculation."""
        total_size = self.manager._calculate_total_size(self.test_files[:2])
        
        # Should be greater than 0
        self.assertGreater(total_size, 0)
        
        # Verify against actual file sizes
        expected_size = sum(os.path.getsize(f) for f in self.test_files[:2])
        self.assertEqual(total_size, expected_size)
    
    def test_create_backup_success(self):
        """Test successful backup creation."""
        output_path = os.path.join(self.temp_dir, "backup.tar.gz")
        
        result = self.manager.create_backup(
            paths=self.test_files[:2],
            output_path=output_path,
            delete_originals=False
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_processed, 2)
        self.assertGreater(result.original_size_bytes, 0)
        self.assertGreater(result.compressed_size_bytes, 0)
        self.assertEqual(result.backup_file_path, output_path)
        self.assertEqual(result.files_deleted, 0)
        
        # Verify backup file exists and is valid
        self.assertTrue(os.path.exists(output_path))
        
        # Verify tar file contents
        with tarfile.open(output_path, 'r:gz') as tar:
            names = tar.getnames()
            self.assertEqual(len(names), 2)
    
    def test_create_backup_with_deletion(self):
        """Test backup creation with original file deletion."""
        # Create copies of test files to avoid affecting other tests
        temp_files = []
        for i, original_file in enumerate(self.test_files[:2]):
            temp_file = os.path.join(self.temp_dir, f"temp_copy_{i}.log")
            with open(original_file, 'r') as src, open(temp_file, 'w') as dst:
                dst.write(src.read())
            temp_files.append(temp_file)
        
        output_path = os.path.join(self.temp_dir, "backup_with_deletion.tar.gz")
        
        result = self.manager.create_backup(
            paths=temp_files,
            output_path=output_path,
            delete_originals=True
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_deleted, 2)
        
        # Verify original files are deleted
        for temp_file in temp_files:
            self.assertFalse(os.path.exists(temp_file))
        
        # Verify backup file exists
        self.assertTrue(os.path.exists(output_path))
    
    def test_create_backup_no_files_matched(self):
        """Test backup creation when no files match patterns."""
        result = self.manager.create_backup(
            paths=["nonexistent_*.log"],
            output_path=os.path.join(self.temp_dir, "backup.tar.gz"),
            delete_originals=False
        )
        
        self.assertFalse(result.success)
        self.assertIn("No files matched", result.message)
    
    def test_create_backup_empty_paths(self):
        """Test backup creation with empty paths list."""
        result = self.manager.create_backup(
            paths=[],
            output_path=os.path.join(self.temp_dir, "backup.tar.gz"),
            delete_originals=False
        )
        
        self.assertFalse(result.success)
        self.assertIn("No input paths provided", result.message)
    
    def test_create_backup_empty_output_path(self):
        """Test backup creation with empty output path."""
        result = self.manager.create_backup(
            paths=self.test_files[:1],
            output_path="",
            delete_originals=False
        )
        
        self.assertFalse(result.success)
        self.assertIn("No output path provided", result.message)
    
    def test_create_backup_creates_output_directory(self):
        """Test that backup creation creates output directory if it doesn't exist."""
        nested_dir = os.path.join(self.temp_dir, "nested", "backup", "dir")
        output_path = os.path.join(nested_dir, "backup.tar.gz")
        
        result = self.manager.create_backup(
            paths=self.test_files[:1],
            output_path=output_path,
            delete_originals=False
        )
        
        self.assertTrue(result.success)
        self.assertTrue(os.path.exists(output_path))
        self.assertTrue(os.path.isdir(nested_dir))
    
    def test_create_timestamped_backup(self):
        """Test timestamped backup creation."""
        result = self.manager.create_timestamped_backup(
            paths=self.test_files[:2],
            output_dir=self.temp_dir,
            base_name="test_backup",
            delete_originals=False,
            use_local_time=False
        )
        
        self.assertTrue(result.success)
        self.assertIsNotNone(result.timestamp_used)
        self.assertEqual(result.timezone_offset, "Z")
        
        # Verify filename format
        expected_pattern = r"test_backup_\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-Z\.tar\.gz$"
        self.assertRegex(os.path.basename(result.backup_file_path), expected_pattern)
    
    def test_create_timestamped_backup_local_time(self):
        """Test timestamped backup with local time."""
        result = self.manager.create_timestamped_backup(
            paths=self.test_files[:1],
            output_dir=self.temp_dir,
            base_name="local_backup",
            delete_originals=False,
            use_local_time=True
        )
        
        self.assertTrue(result.success)
        self.assertIsNotNone(result.timestamp_used)
        self.assertIsNotNone(result.timezone_offset)
        
        # Timezone offset should be valid format
        self.assertRegex(result.timezone_offset, r'^(Z|[PM]\d{2,4})$')
    
    def test_create_timestamped_backup_empty_base_name(self):
        """Test timestamped backup with empty base name."""
        result = self.manager.create_timestamped_backup(
            paths=self.test_files[:1],
            output_dir=self.temp_dir,
            base_name="",
            delete_originals=False
        )
        
        self.assertFalse(result.success)
        self.assertIn("Base name cannot be empty", result.message)
    
    def test_create_timestamped_backup_empty_output_dir(self):
        """Test timestamped backup with empty output directory."""
        result = self.manager.create_timestamped_backup(
            paths=self.test_files[:1],
            output_dir="",
            base_name="test",
            delete_originals=False
        )
        
        self.assertFalse(result.success)
        self.assertIn("Output directory cannot be empty", result.message)
    
    def test_backup_log_group(self):
        """Test backup from LogGroup object."""
        log_group = LogGroup(
            group="test_group",
            input_paths=self.test_files[:2],
            output_dir=self.temp_dir
        )
        
        result = self.manager.backup_log_group(
            log_group=log_group,
            delete_originals=False,
            use_local_time=False
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_processed, 2)
        
        # Verify filename contains group name
        filename = os.path.basename(result.backup_file_path)
        self.assertTrue(filename.startswith("test_group_"))
    
    def test_backup_log_group_invalid_object(self):
        """Test backup with invalid LogGroup object."""
        result = self.manager.backup_log_group(
            log_group="not a LogGroup",
            delete_originals=False
        )
        
        self.assertFalse(result.success)
        self.assertIn("Invalid LogGroup object", result.message)
    
    def test_backup_from_config_single_group(self):
        """Test backup from config file with single LogGroup."""
        config_data = {
            "group": "single_group",
            "input_paths": self.test_files[:2],
            "output_dir": self.temp_dir
        }
        
        config_file = os.path.join(self.temp_dir, "single_config.json")
        with open(config_file, 'w') as f:
            json.dump(config_data, f)
        
        results = self.manager.backup_from_config(
            config_path=config_file,
            delete_originals=False,
            use_local_time=False
        )
        
        self.assertEqual(len(results), 1)
        self.assertTrue(results[0].success)
        self.assertEqual(results[0].files_processed, 2)
    
    def test_backup_from_config_multiple_groups(self):
        """Test backup from config file with multiple LogGroups."""
        config_data = [
            {
                "group": "group_1",
                "input_paths": [self.test_files[0]],
                "output_dir": self.temp_dir
            },
            {
                "group": "group_2",
                "input_paths": [self.test_files[1]],
                "output_dir": self.temp_dir
            }
        ]
        
        config_file = os.path.join(self.temp_dir, "multi_config.json")
        with open(config_file, 'w') as f:
            json.dump(config_data, f)
        
        results = self.manager.backup_from_config(
            config_path=config_file,
            delete_originals=False,
            use_local_time=False
        )
        
        self.assertEqual(len(results), 2)
        self.assertTrue(all(r.success for r in results))
        self.assertEqual(results[0].files_processed, 1)
        self.assertEqual(results[1].files_processed, 1)
    
    def test_backup_from_config_file_not_found(self):
        """Test backup from non-existent config file."""
        results = self.manager.backup_from_config(
            config_path="nonexistent_config.json",
            delete_originals=False
        )
        
        self.assertEqual(len(results), 1)
        self.assertFalse(results[0].success)
        self.assertIn("Config file not found", results[0].message)
    
    def test_backup_from_config_invalid_json(self):
        """Test backup from config file with invalid JSON."""
        config_file = os.path.join(self.temp_dir, "invalid_config.json")
        with open(config_file, 'w') as f:
            f.write("{ invalid json }")
        
        results = self.manager.backup_from_config(
            config_path=config_file,
            delete_originals=False
        )
        
        self.assertEqual(len(results), 1)
        self.assertFalse(results[0].success)
        self.assertIn("Invalid JSON", results[0].message)
    
    def test_backup_from_config_empty_path(self):
        """Test backup from config with empty path."""
        results = self.manager.backup_from_config(
            config_path="",
            delete_originals=False
        )
        
        self.assertEqual(len(results), 1)
        self.assertFalse(results[0].success)
        self.assertIn("Config file path cannot be empty", results[0].message)
    
    def test_backup_from_config_invalid_structure(self):
        """Test backup from config with invalid structure."""
        config_file = os.path.join(self.temp_dir, "invalid_structure.json")
        with open(config_file, 'w') as f:
            json.dump("not an object or array", f)
        
        results = self.manager.backup_from_config(
            config_path=config_file,
            delete_originals=False
        )
        
        self.assertEqual(len(results), 1)
        self.assertFalse(results[0].success)
        self.assertIn("must contain a LogGroup object", results[0].message)
    
    def test_backup_from_config_partial_failure(self):
        """Test backup from config with some groups failing."""
        config_data = [
            {
                "group": "valid_group",
                "input_paths": [self.test_files[0]],
                "output_dir": self.temp_dir
            },
            {
                "group": "invalid_group",
                "input_paths": [],  # Invalid: empty input_paths
                "output_dir": self.temp_dir
            }
        ]
        
        config_file = os.path.join(self.temp_dir, "partial_config.json")
        with open(config_file, 'w') as f:
            json.dump(config_data, f)
        
        results = self.manager.backup_from_config(
            config_path=config_file,
            delete_originals=False
        )
        
        self.assertEqual(len(results), 2)
        self.assertTrue(results[0].success)
        self.assertFalse(results[1].success)


class TestConvenienceFunctions(unittest.TestCase):
    """Test cases for convenience functions."""
    
    def setUp(self):
        """Set up test fixtures."""
        self.temp_dir = tempfile.mkdtemp()
        self.test_file = os.path.join(self.temp_dir, "test.log")
        with open(self.test_file, 'w') as f:
            f.write("Test log content\n")
    
    def tearDown(self):
        """Clean up test fixtures."""
        import shutil
        shutil.rmtree(self.temp_dir, ignore_errors=True)
    
    def test_create_log_backup_function(self):
        """Test the create_log_backup convenience function."""
        output_path = os.path.join(self.temp_dir, "backup.tar.gz")
        
        result = create_log_backup(
            paths=[self.test_file],
            output_path=output_path,
            delete_originals=False
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_processed, 1)
        self.assertTrue(os.path.exists(output_path))
    
    def test_create_timestamped_log_backup_function(self):
        """Test the create_timestamped_log_backup convenience function."""
        result = create_timestamped_log_backup(
            paths=[self.test_file],
            output_dir=self.temp_dir,
            base_name="test_backup",
            delete_originals=False,
            use_local_time=False
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_processed, 1)
        self.assertEqual(result.timezone_offset, "Z")
        self.assertTrue(os.path.exists(result.backup_file_path))


class TestEdgeCases(unittest.TestCase):
    """Test cases for edge cases and error conditions."""
    
    def setUp(self):
        """Set up test fixtures."""
        self.manager = LogBackupManager()
        self.temp_dir = tempfile.mkdtemp()
    
    def tearDown(self):
        """Clean up test fixtures."""
        import shutil
        shutil.rmtree(self.temp_dir, ignore_errors=True)
    
    def test_backup_with_permission_denied(self):
        """Test backup when output directory is not writable."""
        # This test may not work on all systems, so we'll skip if we can't set permissions
        try:
            restricted_dir = os.path.join(self.temp_dir, "restricted")
            os.makedirs(restricted_dir)
            os.chmod(restricted_dir, 0o444)  # Read-only
            
            test_file = os.path.join(self.temp_dir, "test.log")
            with open(test_file, 'w') as f:
                f.write("test content")
            
            output_path = os.path.join(restricted_dir, "backup.tar.gz")
            
            result = self.manager.create_backup(
                paths=[test_file],
                output_path=output_path,
                delete_originals=False
            )
            
            # Should fail due to permission denied
            self.assertFalse(result.success)
            
        except (OSError, PermissionError):
            # Skip test if we can't set permissions
            self.skipTest("Cannot test permission denied on this system")
        finally:
            # Restore permissions for cleanup
            try:
                os.chmod(restricted_dir, 0o755)
            except:
                pass
    
    def test_backup_with_very_long_filename(self):
        """Test backup with very long base name."""
        long_name = "a" * 200  # Very long name
        
        test_file = os.path.join(self.temp_dir, "test.log")
        with open(test_file, 'w') as f:
            f.write("test content")
        
        result = self.manager.create_timestamped_backup(
            paths=[test_file],
            output_dir=self.temp_dir,
            base_name=long_name,
            delete_originals=False
        )
        
        # Should handle long names gracefully
        # (behavior may vary by filesystem)
        if result.success:
            self.assertTrue(os.path.exists(result.backup_file_path))
    
    def test_backup_empty_files(self):
        """Test backup of empty files."""
        empty_file = os.path.join(self.temp_dir, "empty.log")
        with open(empty_file, 'w') as f:
            pass  # Create empty file
        
        result = self.manager.create_backup(
            paths=[empty_file],
            output_path=os.path.join(self.temp_dir, "backup.tar.gz"),
            delete_originals=False
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_processed, 1)
        self.assertEqual(result.original_size_bytes, 0)
    
    def test_backup_with_special_characters_in_filename(self):
        """Test backup with special characters in filenames."""
        special_file = os.path.join(self.temp_dir, "test file with spaces & symbols!.log")
        with open(special_file, 'w') as f:
            f.write("test content")
        
        result = self.manager.create_backup(
            paths=[special_file],
            output_path=os.path.join(self.temp_dir, "backup.tar.gz"),
            delete_originals=False
        )
        
        self.assertTrue(result.success)
        self.assertEqual(result.files_processed, 1)


if __name__ == '__main__':
    # Create a test suite with all test cases
    test_suite = unittest.TestSuite()
    
    # Add all test classes
    test_classes = [
        TestLogGroup,
        TestLogBackupManager,
        TestConvenienceFunctions,
        TestEdgeCases
    ]
    
    for test_class in test_classes:
        tests = unittest.TestLoader().loadTestsFromTestCase(test_class)
        test_suite.addTests(tests)
    
    # Run the tests
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(test_suite)
    
    # Print summary
    print(f"\n{'='*60}")
    print("TEST SUMMARY")
    print(f"{'='*60}")
    print(f"Tests run: {result.testsRun}")
    print(f"Failures: {len(result.failures)}")
    print(f"Errors: {len(result.errors)}")
    print(f"Success rate: {((result.testsRun - len(result.failures) - len(result.errors)) / result.testsRun * 100):.1f}%")
    
    if result.failures:
        print(f"\nFAILURES:")
        for test, traceback in result.failures:
            error_msg = traceback.split('AssertionError: ')[-1].split('\n')[0]
            print(f"- {test}: {error_msg}")
    
    if result.errors:
        print(f"\nERRORS:")
        for test, traceback in result.errors:
            error_msg = traceback.split('\n')[-2]
            print(f"- {test}: {error_msg}")
    
    if not result.failures and not result.errors:
        print("\n🎉 All tests passed! The LogBackupManager is working correctly.")
    else:
        print(f"\n⚠️  Some tests failed. Please review the issues above.")
    
    # Exit with appropriate code
    exit(0 if result.wasSuccessful() else 1)
