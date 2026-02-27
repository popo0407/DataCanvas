"""Data Query Lambda handler.

Routes:
  POST /data/query          → Execute a data query (template + params)
  POST /data/query/preview  → Preview query result (limited rows)
"""
from __future__ import annotations

from common.auth_utils import (
    extract_user_from_event,
    get_http_method,
    parse_body,
)
from common.logger import get_logger
from common.response import handle_error, success
from functions.data_query.service import DataQueryService

logger = get_logger(__name__)


def handler(event: dict, context: object) -> dict:
    """Lambda entry point for /data resources."""
    try:
        method = get_http_method(event)
        resource = event.get("resource", "")
        user = extract_user_from_event(event)

        service = DataQueryService()

        if method == "POST" and resource.endswith("/preview"):
            body = parse_body(event)
            result = service.execute_query(body, user, preview=True)
            return success(result)

        if method == "POST":
            body = parse_body(event)
            result = service.execute_query(body, user, preview=False)
            return success(result)

        from common.response import error
        return error(405, "Method not allowed")

    except Exception as exc:
        return handle_error(exc)
