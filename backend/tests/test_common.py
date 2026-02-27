"""Unit tests for common modules."""
from __future__ import annotations

import json
import pytest
from unittest.mock import MagicMock, patch


class TestConfig:
    """Tests for common/config.py."""

    def test_default_values(self):
        from common.config import get_config
        cfg = get_config()
        assert cfg.environment == "test"
        assert cfg.use_mock_data is True
        assert cfg.dynamodb_table_prefix == "hint-test-"

    def test_table_name(self):
        from common.config import get_config
        cfg = get_config()
        assert cfg.table_name("dashboards") == "hint-test-dashboards"
        assert cfg.table_name("templates") == "hint-test-templates"


class TestAuthUtils:
    """Tests for common/auth_utils.py."""

    def test_extract_user(self):
        from common.auth_utils import extract_user_from_event
        event = {
            "requestContext": {
                "authorizer": {
                    "claims": {
                        "sub": "u001",
                        "cognito:username": "testuser",
                        "custom:role": "admin",
                    }
                }
            }
        }
        user = extract_user_from_event(event)
        assert user["userId"] == "u001"
        assert user["username"] == "testuser"
        assert user["role"] == "admin"

    def test_extract_user_no_claims_raises(self):
        from common.auth_utils import extract_user_from_event
        from common.exceptions import UnauthorizedError
        with pytest.raises(UnauthorizedError):
            extract_user_from_event({"requestContext": {}})

    def test_require_admin_with_user_dict(self):
        from common.auth_utils import require_admin
        user = {"userId": "u001", "username": "admin", "role": "admin"}
        result = require_admin(user)
        assert result["role"] == "admin"

    def test_require_admin_forbids_non_admin(self):
        from common.auth_utils import require_admin
        from common.exceptions import ForbiddenError
        user = {"userId": "u001", "username": "user", "role": "user"}
        with pytest.raises(ForbiddenError):
            require_admin(user)

    def test_parse_body(self):
        from common.auth_utils import parse_body
        event = {"body": '{"key": "value"}'}
        assert parse_body(event) == {"key": "value"}

    def test_parse_body_none(self):
        from common.auth_utils import parse_body
        assert parse_body({"body": None}) == {}

    def test_get_path_param(self):
        from common.auth_utils import get_path_param
        event = {"pathParameters": {"id": "abc123"}}
        assert get_path_param(event, "id") == "abc123"

    def test_get_path_param_optional(self):
        from common.auth_utils import get_path_param
        event = {"pathParameters": {}}
        assert get_path_param(event, "id", required=False) == ""

    def test_get_path_param_required_raises(self):
        from common.auth_utils import get_path_param
        from common.exceptions import ValidationError
        event = {"pathParameters": {}}
        with pytest.raises(ValidationError):
            get_path_param(event, "id")


class TestResponse:
    """Tests for common/response.py."""

    def test_success(self):
        from common.response import success
        result = success({"key": "value"})
        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert body["key"] == "value"

    def test_created(self):
        from common.response import created
        result = created({"id": "123"})
        assert result["statusCode"] == 201

    def test_error(self):
        from common.response import error
        result = error(404, "Not found")
        assert result["statusCode"] == 404
        body = json.loads(result["body"])
        assert body["message"] == "Not found"

    def test_cors_headers(self):
        from common.response import success
        result = success({})
        assert "Access-Control-Allow-Origin" in result["headers"]


class TestExceptions:
    """Tests for common/exceptions.py."""

    def test_not_found_error(self):
        from common.exceptions import NotFoundError
        e = NotFoundError("Template", "t_001")
        assert e.status_code == 404
        assert "Template" in str(e)

    def test_validation_error(self):
        from common.exceptions import ValidationError
        e = ValidationError("Field is required")
        assert e.status_code == 400

    def test_forbidden_error(self):
        from common.exceptions import ForbiddenError
        e = ForbiddenError("Not allowed")
        assert e.status_code == 403
