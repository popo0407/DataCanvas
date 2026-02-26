"""Custom exception definitions."""
from __future__ import annotations


class AppError(Exception):
    """Base application error."""

    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class NotFoundError(AppError):
    """Resource not found."""

    def __init__(self, resource: str, resource_id: str) -> None:
        super().__init__(f"{resource} '{resource_id}' not found", 404)


class ValidationError(AppError):
    """Input validation error."""

    def __init__(self, message: str) -> None:
        super().__init__(message, 400)


class ForbiddenError(AppError):
    """Access denied."""

    def __init__(self, message: str = "Access denied") -> None:
        super().__init__(message, 403)


class UnauthorizedError(AppError):
    """Authentication required."""

    def __init__(self, message: str = "Authentication required") -> None:
        super().__init__(message, 401)
