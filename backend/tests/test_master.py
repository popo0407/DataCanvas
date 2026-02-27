"""Unit tests for Master Lambda."""
from __future__ import annotations

import json
import pytest

from tests.conftest import make_api_event


class TestMasterHandler:
    """Tests for master/handler.py route handling."""

    def test_get_sta1(self):
        from functions.master.handler import handler

        event = make_api_event(method="GET", resource="/master/sta1")
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert isinstance(body, list)
        assert len(body) == 3
        assert body[0]["value"] == "A"
        assert body[0]["label"] == "工場A"

    def test_get_sta2_with_filter(self):
        from functions.master.handler import handler

        event = make_api_event(
            method="GET",
            resource="/master/sta2",
            query_params={"sta1": "A"},
        )
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert isinstance(body, list)
        assert len(body) == 3
        assert all("A-" in item["value"] for item in body)

    def test_get_sta2_returns_empty_for_unknown(self):
        from functions.master.handler import handler

        event = make_api_event(
            method="GET",
            resource="/master/sta2",
            query_params={"sta1": "Z"},
        )
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert body == []

    def test_get_sta3(self):
        from functions.master.handler import handler

        event = make_api_event(method="GET", resource="/master/sta3")
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert len(body) == 5
        assert body[0]["value"] == "P1"

    def test_get_measurement_items(self):
        from functions.master.handler import handler

        event = make_api_event(
            method="GET",
            resource="/master/measurement-items",
            query_params={"sta_no3": "P2"},
        )
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert len(body) == 3
        assert body[0]["value"] == "M003"

    def test_get_measurement_items_missing_param(self):
        from functions.master.handler import handler

        event = make_api_event(
            method="GET",
            resource="/master/measurement-items",
        )
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert body == []

    def test_search(self):
        from functions.master.handler import handler

        event = make_api_event(
            method="POST",
            resource="/master/search",
            body={"query": "X1", "type": "model"},
        )
        result = handler(event, None)

        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert isinstance(body, list)
        assert any("X1001" in item["value"] for item in body)
