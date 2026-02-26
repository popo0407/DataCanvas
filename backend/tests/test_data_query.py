"""Unit tests for Data Query mock client."""
from __future__ import annotations


class TestMockClient:
    """Tests for data_query/mock_client.py."""

    def test_daily_production(self):
        from functions.data_query.mock_client import generate_mock_data

        data = generate_mock_data("t_daily_production", {"start_date": "2026-02-16", "end_date": "2026-02-22"}, 100)
        assert len(data) == 7  # 7 days
        assert "MK_DATE" in data[0]
        assert "total_count" in data[0]
        assert "total_good" in data[0]
        assert "total_defect" in data[0]

    def test_defect_rate(self):
        from functions.data_query.mock_client import generate_mock_data

        data = generate_mock_data("t_defect_rate", {}, 100)
        assert len(data) > 0
        assert "STA_NO3" in data[0]
        assert "defect_rate" in data[0]

    def test_trouble_count(self):
        from functions.data_query.mock_client import generate_mock_data

        data = generate_mock_data("t_trouble_count", {"start_date": "2026-02-16", "end_date": "2026-02-18"}, 100)
        assert len(data) > 0
        assert "trouble_count" in data[0]

    def test_quality_measurement(self):
        from functions.data_query.mock_client import generate_mock_data

        data = generate_mock_data("t_quality_measurement", {"start_date": "2026-02-16", "end_date": "2026-02-18"}, 100)
        assert len(data) > 0
        assert "avg_m1" in data[0]
        assert "avg_s1" in data[0]

    def test_quality_ratio(self):
        from functions.data_query.mock_client import generate_mock_data

        data = generate_mock_data("t_quality_ratio", {}, 100)
        assert len(data) > 0
        assert "good_count" in data[0]
        assert "defect_count" in data[0]

    def test_unknown_template_falls_back(self):
        from functions.data_query.mock_client import generate_mock_data

        data = generate_mock_data("t_unknown", {}, 10)
        assert len(data) > 0  # Falls back to daily production
