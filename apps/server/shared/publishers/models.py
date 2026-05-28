"""
Data models for the Publisher module.
"""

from typing import Optional, Dict, Any
from pydantic import BaseModel, Field


class PublishResult(BaseModel):
    """Result of a sensor data publish operation."""
    
    success: bool = Field(..., description="Whether the publish operation succeeded")
    status_code: Optional[int] = Field(None, description="HTTP status code from server response")
    message: str = Field(..., description="Success message or error description")
    error_code: Optional[str] = Field(None, description="Error code for failed operations")
    response_data: Optional[Dict[str, Any]] = Field(None, description="Additional response data from server")
    
    @classmethod
    def success_result(cls, message: str = "Data published successfully", status_code: int = 200, response_data: Optional[Dict[str, Any]] = None) -> "PublishResult":
        """Create a successful publish result."""
        return cls(
            success=True,
            status_code=status_code,
            message=message,
            response_data=response_data
        )
    
    @classmethod
    def error_result(cls, message: str, error_code: Optional[str] = None, status_code: Optional[int] = None, response_data: Optional[Dict[str, Any]] = None) -> "PublishResult":
        """Create a failed publish result."""
        return cls(
            success=False,
            status_code=status_code,
            message=message,
            error_code=error_code,
            response_data=response_data
        )
