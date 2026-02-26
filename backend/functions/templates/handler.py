"""Templates Lambda handler."""
from __future__ import annotations

from typing import Any

from common.auth_utils import get_http_method, get_path_param, get_resource_path
from common.exceptions import AppError
from common.logger import get_logger
from common.response import handle_error, success

from .service import TemplateService

logger = get_logger(__name__)
template_service = TemplateService()


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Route template requests."""
    try:
        method = get_http_method(event)
        resource = get_resource_path(event)

        # GET /api/templates
        if method == "GET" and "{id}" not in resource:
            templates = template_service.list_templates()
            return success(templates)

        # GET /api/templates/{id}
        if method == "GET" and "{id}" in resource:
            template_id = get_path_param(event, "id")
            template = template_service.get_template(template_id)
            return success(template)

        return success({"error": "Unknown template route"}, 404)

    except AppError as e:
        return handle_error(e)
    except Exception as e:
        logger.exception("Unexpected template error")
        return handle_error(e)
