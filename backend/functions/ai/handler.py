"""AI Lambda handler.

Routes:
  POST /ai/suggest-templates  → Suggest templates from natural language
  POST /ai/generate-title     → Generate dashboard title
  POST /ai/chat               → Chat conversation for dashboard modification
"""
from __future__ import annotations

from common.auth_utils import (
    extract_user_from_event,
    get_http_method,
    parse_body,
)
from common.logger import get_logger
from common.response import error, handle_error, success
from functions.ai.service import AIService

logger = get_logger(__name__)


def handler(event: dict, context: object) -> dict:
    """Lambda entry point for /ai resources."""
    try:
        method = get_http_method(event)
        resource = event.get("resource", "")
        user = extract_user_from_event(event)

        if method != "POST":
            return error(405, "Method not allowed")

        service = AIService()
        body = parse_body(event)

        if resource.endswith("/suggest-templates"):
            result = service.suggest_templates(body, user)
            return success(result)

        if resource.endswith("/generate-title"):
            result = service.generate_title(body, user)
            return success(result)

        if resource.endswith("/chat"):
            result = service.chat(body, user)
            return success(result)

        return error(404, "Unknown AI endpoint")

    except Exception as exc:
        return handle_error(exc)
