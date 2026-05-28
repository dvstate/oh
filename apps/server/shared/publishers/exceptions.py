"""
Publisher-specific exceptions for the Odyssey Health system.
"""


class PublisherError(Exception):
    """Base exception for all publisher-related errors."""
    pass


class KeyLoadError(PublisherError):
    """Raised when RSA private key cannot be loaded or is invalid."""
    pass


class AuthenticationError(PublisherError):
    """Raised when JWT authentication fails."""
    pass


class NetworkError(PublisherError):
    """Raised when network communication fails."""
    pass


class ServerError(PublisherError):
    """Raised when the Odyssey Server returns an error response."""
    pass
