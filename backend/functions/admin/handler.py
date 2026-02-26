"""Admin Lambda handler.

Routes:
  GET    /admin/templates           → list all templates (admin)
  POST   /admin/templates           → create template (admin)
  PUT    /admin/templates/{id}      → update template (admin)
  DELETE /admin/templates/{id}      → delete template (admin)
  GET    /admin/users               → list users (admin)
  PUT    /admin/users/{id}          → update user role (admin)
  GET    /admin/cooccurrence        → get co-occurrence data
  PUT    /admin/cooccurrence        → update co-occurrence data
  GET    /admin/auto-refresh        → list auto-refresh configs
  PUT    /admin/auto-refresh/{id}   → update auto-refresh config
"""
from __future__ import annotations

from common.auth_utils import (
    extract_user_from_event,
    get_http_method,
    get_path_param,
    parse_body,
    require_admin,
)
from common.logger import get_logger
from common.response import created, error, handle_error, no_content, success
from functions.admin.service import AdminService

logger = get_logger(__name__)


def handler(event: dict, context: object) -> dict:
    """Lambda entry point for /admin resources."""
    try:
        method = get_http_method(event)
        resource = event.get("resource", "")
        user = extract_user_from_event(event)

        # All admin endpoints require admin role
        require_admin(user)

        service = AdminService()

        # --- Template management ---
        if "/admin/templates" in resource:
            template_id = get_path_param(event, "id", required=False)

            if not template_id and method == "GET":
                return success(service.list_templates())

            if not template_id and method == "POST":
                body = parse_body(event)
                result = service.create_template(body)
                return created(result)

            if template_id and method == "PUT":
                body = parse_body(event)
                result = service.update_template(template_id, body)
                return success(result)

            if template_id and method == "DELETE":
                service.delete_template(template_id)
                return no_content()

        # --- User management ---
        if "/admin/users" in resource:
            user_id = get_path_param(event, "id", required=False)

            if not user_id and method == "GET":
                return success(service.list_users())

            if user_id and method == "PUT":
                body = parse_body(event)
                result = service.update_user_role(user_id, body)
                return success(result)

        # --- Co-occurrence data ---
        if "/admin/cooccurrence" in resource:
            if method == "GET":
                return success(service.get_cooccurrence())

            if method == "PUT":
                body = parse_body(event)
                result = service.update_cooccurrence(body)
                return success(result)

        # --- Auto-refresh management ---
        if "/admin/auto-refresh" in resource:
            dashboard_id = get_path_param(event, "id", required=False)

            if not dashboard_id and method == "GET":
                return success(service.list_auto_refresh())

            if dashboard_id and method == "PUT":
                body = parse_body(event)
                result = service.update_auto_refresh(dashboard_id, body)
                return success(result)

        return error(405, "Method not allowed")

    except Exception as exc:
        return handle_error(exc)
