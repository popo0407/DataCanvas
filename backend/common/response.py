"""API Gateway response helpers."""
from __future__ import annotations

import json
from typing import Any

from common.exceptions import AppError

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
}


def success(body: Any, status_code: int = 200) -> dict:
    """Return a successful API Gateway response."""
    return {
        "statusCode": status_code,
        "headers": {**CORS_HEADERS, "Content-Type": "application/json"},
        "body": json.dumps(body, ensure_ascii=False, default=str),
    }


def created(body: Any) -> dict:
    """Return a 201 Created response."""
    return success(body, 201)


def no_content() -> dict:
    """Return a 204 No Content response."""
    return {
        "statusCode": 204,
        "headers": CORS_HEADERS,
        "body": "",
    }


def error(status_code: int, message: str) -> dict:
    """Return an error API Gateway response."""
    return {
        "statusCode": status_code,
        "headers": {**CORS_HEADERS, "Content-Type": "application/json"},
        "body": json.dumps({"message": message}, ensure_ascii=False),
    }


def handle_error(exc: Exception) -> dict:
    """Convert an exception to an API Gateway error response."""
    if isinstance(exc, AppError):
        return error(exc.status_code, exc.message)
    return error(500, str(exc))
