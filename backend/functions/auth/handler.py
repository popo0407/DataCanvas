"""Auth Lambda handler - login / logout / me."""
from __future__ import annotations

from typing import Any

from common.auth_utils import (
    extract_user_from_event,
    get_http_method,
    get_resource_path,
    parse_body,
)
from common.exceptions import AppError
from common.logger import get_logger
from common.response import handle_error, success

from .service import AuthService

logger = get_logger(__name__)
auth_service = AuthService()


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Route auth requests."""
    try:
        method = get_http_method(event)
        resource = get_resource_path(event)

        logger.info(
            f"Auth request: {method} {resource}",
            extra={"action": "auth_request"},
        )

        # POST /api/auth/login
        if resource.endswith("/login") and method == "POST":
            body = parse_body(event)
            result = auth_service.login(
                username=body.get("username", ""),
                password=body.get("password", ""),
            )
            return success(result)

        # GET /api/auth/me
        if resource.endswith("/me") and method == "GET":
            user = extract_user_from_event(event)
            result = auth_service.get_current_user(user["userId"])
            return success(result)

        # POST /api/auth/logout
        if resource.endswith("/logout") and method == "POST":
            return success({"message": "Logged out"})

        return success({"error": "Unknown auth route"}, 404)

    except AppError as e:
        logger.warning(f"Auth error: {e.message}", extra={"action": "auth_error"})
        return handle_error(e)
    except Exception as e:
        logger.exception("Unexpected auth error")
        return handle_error(e)
