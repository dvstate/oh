#!/usr/bin/env python3
"""
Basic tests for the Odyssey Health Publisher class.
These tests verify core functionality without requiring a running server.
"""

import asyncio
import sys
import os
import tempfile
import shutil
from pathlib import Path
from unittest.mock import AsyncMock, patch

# Add the project root to the Python path
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..'))

from shared.publishers import Publisher, generate_key_pair, PublishResult
from shared.publishers.exceptions import KeyLoadError


def test_key_generation():
    """Test RSA key pair generation."""
    print("Testing key generation...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        
        # Generate key pair
        private_key_path, public_key_path = generate_key_pair(
            publisher_id, 
            keys_dir=temp_dir
        )
        
        # Verify files exist
        assert Path(private_key_path).exists(), "Private key file not created"
        assert Path(public_key_path).exists(), "Public key file not created"
        
        # Verify file permissions on private key (Unix systems)
        if os.name != 'nt':  # Not Windows
            stat = Path(private_key_path).stat()
            permissions = oct(stat.st_mode)[-3:]
            assert permissions == '600', f"Private key permissions should be 600, got {permissions}"
        
        print("✅ Key generation test passed")


def test_publisher_initialization():
    """Test Publisher initialization with valid and invalid keys."""
    print("Testing publisher initialization...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        
        # Generate key pair
        private_key_path, _ = generate_key_pair(publisher_id, keys_dir=temp_dir)
        
        # Test successful initialization
        try:
            publisher = Publisher(
                server_url="http://localhost:8000",
                publisher_id=publisher_id,
                private_key_path=private_key_path
            )
            
            # Test public key extraction
            public_key = publisher.get_public_key()
            assert public_key.startswith("-----BEGIN PUBLIC KEY-----"), "Invalid public key format"
            assert public_key.endswith("-----END PUBLIC KEY-----\n"), "Invalid public key format"
            
            print("✅ Publisher initialization test passed")
            
        except Exception as e:
            print(f"❌ Publisher initialization failed: {e}")
            raise


def test_invalid_key_handling():
    """Test handling of invalid or missing private keys."""
    print("Testing invalid key handling...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        # Test missing key file
        try:
            Publisher(
                server_url="http://localhost:8000",
                publisher_id="test_publisher",
                private_key_path=os.path.join(temp_dir, "nonexistent.pem")
            )
            assert False, "Should have raised KeyLoadError for missing key"
        except KeyLoadError:
            print("✅ Missing key file handled correctly")
        
        # Test invalid key file
        invalid_key_path = Path(temp_dir) / "invalid.pem"
        with open(invalid_key_path, 'w') as f:
            f.write("This is not a valid PEM key")
        
        try:
            Publisher(
                server_url="http://localhost:8000",
                publisher_id="test_publisher",
                private_key_path=str(invalid_key_path)
            )
            assert False, "Should have raised KeyLoadError for invalid key"
        except KeyLoadError:
            print("✅ Invalid key file handled correctly")


def test_jwt_token_generation():
    """Test JWT token generation."""
    print("Testing JWT token generation...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        private_key_path, _ = generate_key_pair(publisher_id, keys_dir=temp_dir)
        
        publisher = Publisher(
            server_url="http://localhost:8000",
            publisher_id=publisher_id,
            private_key_path=private_key_path
        )
        
        # Generate token
        token = publisher._generate_jwt_token("test_sensor")
        
        # Basic token validation
        assert isinstance(token, str), "Token should be a string"
        assert len(token) > 100, "Token seems too short"
        assert token.count('.') == 2, "JWT should have 3 parts separated by dots"
        
        print("✅ JWT token generation test passed")


async def test_publish_data_validation():
    """Test input validation for publish_data method."""
    print("Testing publish data validation...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        private_key_path, _ = generate_key_pair(publisher_id, keys_dir=temp_dir)
        
        publisher = Publisher(
            server_url="http://localhost:8000",
            publisher_id=publisher_id,
            private_key_path=private_key_path
        )
        
        # Test empty sensor ID
        result = await publisher.publish_data("", [("value", 42)])
        assert not result.success, "Should fail with empty sensor ID"
        assert result.error_code == "INVALID_SENSOR_ID", f"Expected INVALID_SENSOR_ID, got {result.error_code}"
        
        # Test empty fields
        result = await publisher.publish_data("test_sensor", [])
        assert not result.success, "Should fail with empty fields"
        assert result.error_code == "INVALID_FIELDS", f"Expected INVALID_FIELDS, got {result.error_code}"
        
        await publisher.close()
        print("✅ Publish data validation test passed")


async def test_mock_http_success():
    """Test successful HTTP publishing with mocked response."""
    print("Testing mock HTTP success...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        private_key_path, _ = generate_key_pair(publisher_id, keys_dir=temp_dir)
        
        publisher = Publisher(
            server_url="http://localhost:8000",
            publisher_id=publisher_id,
            private_key_path=private_key_path
        )
        
        # Mock successful HTTP response
        mock_response = AsyncMock()
        mock_response.status_code = 200
        mock_response.json = lambda: {"status": "success"}
        
        with patch('httpx.AsyncClient.post', return_value=mock_response):
            result = await publisher.publish_data(
                sensor_id="test_sensor",
                fields=[("temperature", 23.5)],
                tags=[("location", "test")]
            )
            
            assert result.success, f"Expected success, got: {result.message}"
            assert result.status_code == 200, f"Expected status 200, got {result.status_code}"
            assert "success" in result.message.lower(), f"Expected success message, got: {result.message}"
        
        await publisher.close()
        print("✅ Mock HTTP success test passed")


async def test_mock_http_errors():
    """Test HTTP error handling with mocked responses."""
    print("Testing mock HTTP errors...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        private_key_path, _ = generate_key_pair(publisher_id, keys_dir=temp_dir)
        
        publisher = Publisher(
            server_url="http://localhost:8000",
            publisher_id=publisher_id,
            private_key_path=private_key_path
        )
        
        # Test 401 Unauthorized
        mock_response = AsyncMock()
        mock_response.status_code = 401
        
        with patch('httpx.AsyncClient.post', return_value=mock_response):
            result = await publisher.publish_data("test_sensor", [("value", 42)])
            assert not result.success, "Should fail with 401"
            assert result.error_code == "AUTHENTICATION_FAILED", f"Expected AUTHENTICATION_FAILED, got {result.error_code}"
        
        # Test 403 Forbidden
        mock_response.status_code = 403
        
        with patch('httpx.AsyncClient.post', return_value=mock_response):
            result = await publisher.publish_data("test_sensor", [("value", 42)])
            assert not result.success, "Should fail with 403"
            assert result.error_code == "ACCESS_FORBIDDEN", f"Expected ACCESS_FORBIDDEN, got {result.error_code}"
        
        await publisher.close()
        print("✅ Mock HTTP errors test passed")


def test_setup_info():
    """Test setup information display."""
    print("Testing setup info display...")
    
    with tempfile.TemporaryDirectory() as temp_dir:
        publisher_id = "test_publisher"
        private_key_path, _ = generate_key_pair(publisher_id, keys_dir=temp_dir)
        
        publisher = Publisher(
            server_url="http://localhost:8000",
            publisher_id=publisher_id,
            private_key_path=private_key_path
        )
        
        # Capture print output
        import io
        from contextlib import redirect_stdout
        
        output = io.StringIO()
        with redirect_stdout(output):
            publisher.print_setup_info()
        
        output_text = output.getvalue()
        
        # Verify output contains expected information
        assert publisher_id in output_text, "Publisher ID not in output"
        assert "http://localhost:8000" in output_text, "Server URL not in output"
        assert "BEGIN PUBLIC KEY" in output_text, "Public key not in output"
        
        print("✅ Setup info test passed")


async def run_all_tests():
    """Run all tests."""
    print("Odyssey Health Publisher Tests")
    print("=" * 50)
    
    try:
        # Synchronous tests
        test_key_generation()
        test_publisher_initialization()
        test_invalid_key_handling()
        test_jwt_token_generation()
        test_setup_info()
        
        # Asynchronous tests
        await test_publish_data_validation()
        await test_mock_http_success()
        await test_mock_http_errors()
        
        print("\n" + "=" * 50)
        print("✅ All tests passed!")
        
    except Exception as e:
        print(f"\n❌ Test failed: {e}")
        raise


if __name__ == "__main__":
    # Run the tests
    asyncio.run(run_all_tests())
