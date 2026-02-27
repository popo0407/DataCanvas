"""Pytest configuration and shared fixtures."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent))

# Set test environment before importing app modules
os.environ["ENVIRONMENT"] = "test"
os.environ["USE_MOCK_DATA"] = "true"
os.environ["DYNAMODB_TABLE_PREFIX"] = "hint-test-"
os.environ["AWS_REGION"] = "ap-northeast-1"
os.environ["BEDROCK_REGION"] = "us-west-2"
os.environ["LOG_LEVEL"] = "WARNING"


@pytest.fixture(autouse=True)
def _reset_singletons():
    """Reset singletons between tests."""
    from common.config import reset_config
    from common.dynamodb import reset_resource
    reset_config()
    reset_resource()
    yield
    reset_config()
    reset_resource()


@pytest.fixture()
def mock_user_admin() -> dict[str, Any]:
    """Return a mock admin user."""
    return {
        "userId": "test-admin-001",
        "username": "admin-user",
        "role": "admin",
    }


@pytest.fixture()
def mock_user_normal() -> dict[str, Any]:
    """Return a mock normal user."""
    return {
        "userId": "test-user-001",
        "username": "normal-user",
        "role": "user",
    }


def make_api_event(
    method: str = "GET",
    resource: str = "/",
    path_params: dict | None = None,
    query_params: dict | None = None,
    body: Any = None,
    user_id: str = "test-user-001",
    username: str = "test-user",
    role: str = "user",
) -> dict[str, Any]:
    """Helper to build an API Gateway proxy event for testing."""
    return {
        "httpMethod": method,
        "resource": resource,
        "pathParameters": path_params or {},
        "queryStringParameters": query_params or {},
        "body": json.dumps(body) if body else None,
        "headers": {"Content-Type": "application/json"},
        "requestContext": {
            "authorizer": {
                "claims": {
                    "sub": user_id,
                    "cognito:username": username,
                    "custom:role": role,
                }
            }
        },
    }
