"""Cognito token verification and user extraction utilities."""
from __future__ import annotations

import json
from typing import Any

from common.config import get_config
from common.exceptions import UnauthorizedError, ForbiddenError
from common.logger import get_logger

logger = get_logger(__name__)


def extract_user_from_event(event: dict[str, Any]) -> dict[str, Any]:
    """Extract user information from API Gateway event with Cognito Authorizer.

    Returns:
        dict with keys: userId, username, role
    """
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("claims", {})
    )
    if not claims:
        raise UnauthorizedError("No authorization claims found")

    user_id = claims.get("sub", "")
    username = claims.get("cognito:username", "")
    role = claims.get("custom:role", "user")

    if not user_id:
        raise UnauthorizedError("Invalid token: missing sub claim")

    return {
        "userId": user_id,
        "username": username,
        "role": role,
    }


def require_admin(user_or_event: dict[str, Any]) -> dict[str, Any]:
    """Verify admin role.

    Accepts either a user dict (with 'role' key) or an API Gateway event.
    Raises ForbiddenError if user is not admin.
    """
    if "role" in user_or_event:
        user = user_or_event
    else:
        user = extract_user_from_event(user_or_event)
    if user["role"] != "admin":
        raise ForbiddenError("Admin privileges required")
    return user


def parse_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse JSON body from API Gateway event."""
    body = event.get("body")
    if not body:
        return {}
    if isinstance(body, str):
        return json.loads(body)
    return body


def get_path_param(event: dict[str, Any], name: str, *, required: bool = True) -> str:
    """Get a path parameter from the event."""
    params = event.get("pathParameters") or {}
    value = params.get(name, "")
    if not value and required:
        from common.exceptions import ValidationError
        raise ValidationError(f"Missing path parameter: {name}")
    return value


def get_query_params(event: dict[str, Any]) -> dict[str, str]:
    """Get query string parameters from the event."""
    return event.get("queryStringParameters") or {}


def get_http_method(event: dict[str, Any]) -> str:
    """Get the HTTP method from the event."""
    return event.get("httpMethod", "GET").upper()


def get_resource_path(event: dict[str, Any]) -> str:
    """Get the resource path from the event."""
    return event.get("resource", "")
