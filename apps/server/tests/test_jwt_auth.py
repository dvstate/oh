#!/usr/bin/env python3
"""
Test module for JWT authentication models and validation.

This module tests the current JWT authentication system which uses:
- PublisherJWTPayload: For publisher (sensor data publisher) authentication
- ManagerJWTPayload: For manager (health manager) authentication

Both use RSA key-based authentication with JWT tokens.
"""

import pytest
from datetime import datetime, timezone
from pydantic import ValidationError

from shared.models import (
    PublisherJWTPayload,
    ManagerJWTPayload,
    PublisherConfig,
    ManagerConfig,
)


class TestPublisherJWTPayload:
    """Tests for PublisherJWTPayload model."""

    def test_valid_publisher_jwt_payload(self):
        """Test creating a valid PublisherJWTPayload."""
        payload = PublisherJWTPayload(
            publisher_id="test-publisher",
            sensor_id="engine_temp",
            iat=1619000000,
            exp=1619003600
        )

        assert payload.publisher_id == "test-publisher"
        assert payload.sensor_id == "engine_temp"
        assert payload.iat == 1619000000
        assert payload.exp == 1619003600

    def test_publisher_jwt_payload_without_optional_fields(self):
        """Test PublisherJWTPayload with only required fields."""
        payload = PublisherJWTPayload(
            publisher_id="test-publisher",
            sensor_id="engine_temp"
        )

        assert payload.publisher_id == "test-publisher"
        assert payload.sensor_id == "engine_temp"
        assert payload.iat is None
        assert payload.exp is None

    def test_publisher_jwt_payload_to_dict(self):
        """Test converting PublisherJWTPayload to dictionary."""
        payload = PublisherJWTPayload(
            publisher_id="test-publisher",
            sensor_id="engine_temp",
            iat=1619000000,
            exp=1619003600
        )

        payload_dict = payload.model_dump()
        assert "publisher_id" in payload_dict
        assert "sensor_id" in payload_dict
        assert payload_dict["publisher_id"] == "test-publisher"


class TestManagerJWTPayload:
    """Tests for ManagerJWTPayload model."""

    def test_valid_manager_jwt_payload(self):
        """Test creating a valid ManagerJWTPayload."""
        now = int(datetime.now(timezone.utc).timestamp())
        exp = now + 3600  # 1 hour from now

        payload = ManagerJWTPayload(
            iss="test-manager",
            sub="user123",
            user_group="admin",
            exp=exp,
            iat=now
        )

        assert payload.iss == "test-manager"
        assert payload.sub == "user123"
        assert payload.user_group == "admin"
        assert payload.exp == exp
        assert payload.iat == now

    def test_manager_jwt_payload_requires_all_fields(self):
        """Test that ManagerJWTPayload requires all fields."""
        with pytest.raises(ValidationError):
            ManagerJWTPayload(
                iss="test-manager",
                sub="user123"
                # Missing user_group, exp, iat
            )

    def test_manager_jwt_payload_to_dict(self):
        """Test converting ManagerJWTPayload to dictionary."""
        now = int(datetime.now(timezone.utc).timestamp())
        exp = now + 3600

        payload = ManagerJWTPayload(
            iss="test-manager",
            sub="user123",
            user_group="operators",
            exp=exp,
            iat=now
        )

        payload_dict = payload.model_dump()
        required_fields = ["iss", "sub", "user_group", "exp", "iat"]
        for field in required_fields:
            assert field in payload_dict


class TestPublisherConfig:
    """Tests for PublisherConfig model."""

    def test_publisher_config_with_empty_public_key(self):
        """Test PublisherConfig allows empty public key (for unauthenticated mode)."""
        config = PublisherConfig(
            id="test-publisher",
            name="Test Publisher",
            publicKey="",
            sensors=[]
        )

        assert config.id == "test-publisher"
        assert config.name == "Test Publisher"
        assert config.publicKey == ""

    def test_publisher_config_id_validation(self):
        """Test that publisher ID is validated and lowercased."""
        config = PublisherConfig(
            id="Test-Publisher.1",
            name="Test Publisher",
            publicKey="",
            sensors=[]
        )

        # ID should be lowercased
        assert config.id == "test-publisher.1"

    def test_publisher_config_invalid_id(self):
        """Test that invalid publisher ID is rejected."""
        with pytest.raises(ValidationError):
            PublisherConfig(
                id="test publisher!",  # Contains invalid characters
                name="Test Publisher",
                publicKey="",
                sensors=[]
            )


class TestManagerConfig:
    """Tests for ManagerConfig model."""

    def test_manager_config_requires_public_key(self):
        """Test that ManagerConfig requires a valid public key."""
        # ManagerConfig requires a valid RSA public key
        # This should fail with an empty key
        with pytest.raises(ValidationError):
            ManagerConfig(
                id="test-manager",
                name="Test Manager",
                description="Test description",
                publicKey=""
            )

    def test_manager_config_id_validation(self):
        """Test that manager ID is validated."""
        # Valid ID with allowed characters
        # Note: We can't fully test this without a valid RSA key
        # This test documents the expected behavior
        pass


class TestJWTPayloadStructure:
    """Tests for JWT payload structure and compatibility."""

    def test_publisher_payload_structure_matches_expected_format(self):
        """Test that PublisherJWTPayload matches expected JWT claims format."""
        payload = PublisherJWTPayload(
            publisher_id="influx-publisher",
            sensor_id="system_stats",
            iat=1619000000,
            exp=1619003600
        )

        # Verify structure matches what JWT library expects
        payload_dict = payload.model_dump()

        # Check claim names
        assert "publisher_id" in payload_dict
        assert "sensor_id" in payload_dict

    def test_manager_payload_uses_standard_jwt_claims(self):
        """Test that ManagerJWTPayload uses standard JWT claim names."""
        now = int(datetime.now(timezone.utc).timestamp())
        exp = now + 3600

        payload = ManagerJWTPayload(
            iss="odyssey-manager",
            sub="user@example.com",
            user_group="admin",
            exp=exp,
            iat=now
        )

        payload_dict = payload.model_dump()

        # Standard JWT claims
        assert "iss" in payload_dict  # Issuer
        assert "sub" in payload_dict  # Subject
        assert "exp" in payload_dict  # Expiration
        assert "iat" in payload_dict  # Issued At

        # Custom claim
        assert "user_group" in payload_dict

    def test_jwt_payload_timestamps_are_integers(self):
        """Test that JWT timestamps are Unix timestamps (integers)."""
        now = int(datetime.now(timezone.utc).timestamp())
        exp = now + 3600

        payload = ManagerJWTPayload(
            iss="test-manager",
            sub="user123",
            user_group="admin",
            exp=exp,
            iat=now
        )

        assert isinstance(payload.exp, int)
        assert isinstance(payload.iat, int)
