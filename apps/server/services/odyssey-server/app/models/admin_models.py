"""
Admin API data models for Odyssey Server.
Defines Pydantic models for admin configuration operations.
"""

from pydantic import BaseModel, Field, validator
from typing import List, Optional, Any
from datetime import datetime

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..'))

from shared.models import validate_rsa_public_key


class ManagerConfig(BaseModel):
    """Manager configuration model."""
    id: str = Field(..., min_length=1, max_length=100)
    name: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., max_length=500)
    publicKey: str = Field(...)
    createdAt: Optional[datetime] = Field(None)
    updatedAt: Optional[datetime] = Field(None)

    @validator('publicKey')
    def validate_public_key(cls, v):
        """Validate RSA public key format using shared validation function."""
        return validate_rsa_public_key(v)

    class Config:
        allow_population_by_field_name = True


class PublisherConfig(BaseModel):
    """Publisher configuration model."""
    id: str = Field(..., min_length=1, max_length=100)
    name: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., max_length=500)
    sensorIds: List[str] = Field(...)
    publicKey: str = Field(...)
    createdAt: Optional[datetime] = Field(None)
    updatedAt: Optional[datetime] = Field(None)

    @validator('publicKey')
    def validate_public_key(cls, v):
        """Validate RSA public key format using shared validation function."""
        return validate_rsa_public_key(v)

    @validator('sensorIds')
    def validate_sensor_ids(cls, v):
        """Validate sensor IDs list."""
        if not v:
            raise ValueError('At least one sensor ID is required')
        return v

    class Config:
        allow_population_by_field_name = True


class BootstrapRequest(BaseModel):
    """Bootstrap request model."""
    manager: ManagerConfig


class ApiResponse(BaseModel):
    """Standard API response wrapper."""
    success: bool
    data: Optional[Any] = None
    error: Optional[dict] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class AdminErrorCodes:
    """Admin API error codes."""
    BOOTSTRAP_DISABLED = "BOOTSTRAP_DISABLED"
    BOOTSTRAP_TOKEN_INVALID = "BOOTSTRAP_TOKEN_INVALID"
    BOOTSTRAP_EXPIRED = "BOOTSTRAP_EXPIRED"
    MANAGER_NOT_FOUND = "MANAGER_NOT_FOUND"
    MANAGER_ALREADY_EXISTS = "MANAGER_ALREADY_EXISTS"
    PUBLISHER_NOT_FOUND = "PUBLISHER_NOT_FOUND"
    PUBLISHER_ALREADY_EXISTS = "PUBLISHER_ALREADY_EXISTS"
    INVALID_PUBLIC_KEY = "INVALID_PUBLIC_KEY"
    UNAUTHORIZED = "UNAUTHORIZED"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    CONFIG_FILE_ERROR = "CONFIG_FILE_ERROR"
