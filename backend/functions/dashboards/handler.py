"""Dashboards Lambda handler.

Routes:
  GET    /dashboards              → list dashboards for current user
  POST   /dashboards              → create dashboard
  GET    /dashboards/{id}         → get dashboard detail
  PUT    /dashboards/{id}         → update dashboard
  DELETE /dashboards/{id}         → delete dashboard
  POST   /dashboards/{id}/duplicate → duplicate dashboard
  PUT    /dashboards/{id}/view    → update lastViewedAt
  POST   /dashboards/{id}/share   → create share link
  GET    /shared/{token}          → resolve shared dashboard
"""
from __future__ import annotations

from common.auth_utils import (
    extract_user_from_event,
    get_http_method,
    get_path_param,
    get_query_params,
    parse_body,
)
from common.exceptions import NotFoundError, ValidationError
from common.logger import get_logger
from common.response import created, error, handle_error, no_content, success
from functions.dashboards.service import DashboardService

logger = get_logger(__name__)


def handler(event: dict, context: object) -> dict:
    """Lambda entry point for /dashboards and /shared resources."""
    try:
        method = get_http_method(event)
        resource = event.get("resource", "")
        user = extract_user_from_event(event)

        service = DashboardService()

        # --- Shared link (public, no auth required) ---
        if "/shared/" in resource:
            token = get_path_param(event, "token")
            result = service.get_shared_dashboard(token)
            return success(result)

        # --- Dashboard CRUD ---
        dashboard_id = get_path_param(event, "id", required=False)

        # POST /dashboards/{id}/duplicate
        if dashboard_id and resource.endswith("/duplicate") and method == "POST":
            result = service.duplicate_dashboard(dashboard_id, user)
            return created(result)

        # PUT /dashboards/{id}/view
        if dashboard_id and resource.endswith("/view") and method == "PUT":
            service.update_last_viewed(dashboard_id, user)
            return no_content()

        # POST /dashboards/{id}/share
        if dashboard_id and resource.endswith("/share") and method == "POST":
            body = parse_body(event)
            result = service.create_share_link(dashboard_id, user, body)
            return created(result)

        # GET /dashboards — list
        if not dashboard_id and method == "GET":
            params = get_query_params(event)
            result = service.list_dashboards(user, params)
            return success(result)

        # POST /dashboards — create
        if not dashboard_id and method == "POST":
            body = parse_body(event)
            result = service.create_dashboard(body, user)
            return created(result)

        # GET /dashboards/{id}
        if dashboard_id and method == "GET":
            result = service.get_dashboard(dashboard_id, user)
            return success(result)

        # PUT /dashboards/{id}
        if dashboard_id and method == "PUT":
            body = parse_body(event)
            result = service.update_dashboard(dashboard_id, body, user)
            return success(result)

        # DELETE /dashboards/{id}
        if dashboard_id and method == "DELETE":
            service.delete_dashboard(dashboard_id, user)
            return no_content()

        return error(405, "Method not allowed")

    except Exception as exc:
        return handle_error(exc)
