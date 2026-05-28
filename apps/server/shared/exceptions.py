"""
Custom exception classes for the Odyssey Health system.
Provides specific exceptions for different error conditions.
"""


class OdysseyHealthException(Exception):
    """Base exception class for Odyssey Health system"""
    pass


class RedisConnectionError(OdysseyHealthException):
    """Raised when Redis connection fails or is not available"""
    pass


class AuthenticationError(OdysseyHealthException):
    """Raised when authentication fails"""
    pass


class AuthorizationError(OdysseyHealthException):
    """Raised when user lacks required permissions"""
    pass


class UserNotFoundError(OdysseyHealthException):
    """Raised when a user account is not found"""
    pass


class UserAlreadyExistsError(OdysseyHealthException):
    """Raised when attempting to create a user that already exists"""
    pass


class MissionNotFoundError(OdysseyHealthException):
    """Raised when a mission is not found"""
    pass


class MissionAlreadyExistsError(OdysseyHealthException):
    """Raised when attempting to create a mission that already exists"""
    pass


class PublisherNotFoundError(OdysseyHealthException):
    """Raised when a publisher configuration is not found"""
    pass


class PublisherSecurityError(OdysseyHealthException):
    """Raised when publisher security validation fails"""
    pass


class ConfigurationError(OdysseyHealthException):
    """Raised when configuration is invalid or missing"""
    pass


class ValidationError(OdysseyHealthException):
    """Raised when data validation fails"""
    pass
