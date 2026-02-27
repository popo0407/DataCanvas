"""Master data Lambda handler."""
from __future__ import annotations

from typing import Any

from common.auth_utils import get_http_method, get_query_params, get_resource_path, parse_body
from common.exceptions import AppError
from common.logger import get_logger
from common.response import handle_error, success

from .service import MasterService

logger = get_logger(__name__)
master_service = MasterService()


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Route master data requests."""
    try:
        method = get_http_method(event)
        resource = get_resource_path(event)
        params = get_query_params(event)

        # GET /api/master/sta1
        if resource.endswith("/sta1"):
            return success(master_service.get_sta1())

        # GET /api/master/sta2?sta1=X
        if resource.endswith("/sta2"):
            sta1 = params.get("sta1", "")
            return success(master_service.get_sta2(sta1))

        # GET /api/master/sta3
        if resource.endswith("/sta3"):
            return success(master_service.get_sta3())

        # GET /api/master/measurement-items?sta_no3=X
        if "measurement-items" in resource:
            sta_no3 = params.get("sta_no3", "")
            return success(master_service.get_measurement_items(sta_no3))

        # POST /api/master/search
        if resource.endswith("/search") and method == "POST":
            body = parse_body(event)
            return success(master_service.search(body))

        return success({"error": "Unknown master route"}, 404)

    except AppError as e:
        return handle_error(e)
    except Exception as e:
        logger.exception("Unexpected master error")
        return handle_error(e)
