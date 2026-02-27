"""Mock data generator for local development.

Generates realistic mock data matching each template's schema,
mirroring the frontend's genTemplateData patterns.
"""
from __future__ import annotations

import math
import random
from datetime import datetime, timedelta
from typing import Any


def generate_mock_data(
    template_id: str,
    parameters: dict,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Generate mock data for a given template.

    Args:
        template_id: Template identifier.
        parameters: Query parameters (used for date range, etc.).
        limit: Maximum rows to return.

    Returns:
        List of row dicts matching the template's column schema.
    """
    generator = _GENERATORS.get(template_id, _gen_daily_production)
    return generator(parameters, limit)


def _parse_date_range(params: dict) -> tuple[datetime, datetime, int]:
    """Extract start/end dates and day count from parameters."""
    start_str = params.get("start_date", "2026-02-16")
    end_str = params.get("end_date", "2026-02-22")
    try:
        start = datetime.strptime(start_str, "%Y-%m-%d")
        end = datetime.strptime(end_str, "%Y-%m-%d")
    except (ValueError, TypeError):
        start = datetime(2026, 2, 16)
        end = datetime(2026, 2, 22)
    days = max(1, (end - start).days + 1)
    return start, end, days


# ── Template-specific generators ──


def _gen_daily_production(params: dict, limit: int) -> list[dict]:
    """日別生産数 (t_daily_production)"""
    start, _, days = _parse_date_range(params)
    rows = []
    for i in range(min(days, limit)):
        d = start + timedelta(days=i)
        total = random.randint(800, 1200)
        defect = random.randint(5, 30)
        rows.append({
            "MK_DATE": d.strftime("%Y-%m-%d"),
            "MODEL_NO": params.get("model_no", "X1001"),
            "total_count": total,
            "total_good": total - defect,
            "total_defect": defect,
        })
    return rows


def _gen_defect_rate(params: dict, limit: int) -> list[dict]:
    """工程別不良率 (t_defect_rate)"""
    processes = ["工程1", "工程2", "工程3", "工程4", "工程5"]
    shifts = ["D", "N"] if not params.get("shift") or params.get("shift") == "ALL" else [params["shift"]]
    rows = []
    for proc in processes:
        for shift in shifts:
            total = random.randint(800, 1200)
            defect = random.randint(3, 40)
            rows.append({
                "STA_NO3": proc,
                "SHIFT": shift,
                "defect_rate": round(defect / total * 100, 2),
                "defect_count": defect,
                "total_count": total,
            })
            if len(rows) >= limit:
                return rows
    return rows


def _gen_trouble_count(params: dict, limit: int) -> list[dict]:
    """トラブル件数 (t_trouble_count)"""
    start, _, days = _parse_date_range(params)
    trouble_codes = ["TC01", "TC02", "TC03"]
    rows = []
    for i in range(min(days, limit)):
        d = start + timedelta(days=i)
        for code in random.sample(trouble_codes, k=random.randint(1, len(trouble_codes))):
            rows.append({
                "MK_DATE": d.strftime("%Y-%m-%d"),
                "SHIFT": random.choice(["D", "N"]),
                "TROUBLE_CODE": code,
                "trouble_count": random.randint(0, 5),
            })
            if len(rows) >= limit:
                return rows
    return rows


def _gen_quality_measurement(params: dict, limit: int) -> list[dict]:
    """工程別測定データ (t_quality_measurement)"""
    start, _, days = _parse_date_range(params)
    items = [
        ("M003", "切削径", 10.0, 10.5),
        ("M004", "加工速度", 20.0, 21.5),
        ("M005", "表面粗さ", 0.5, 0.8),
    ]
    rows = []
    for i in range(min(days, limit)):
        d = start + timedelta(days=i)
        for code, name, set_val, center in items:
            meas = round(center + random.uniform(-0.5, 0.5), 3)
            rows.append({
                "MK_DATE": d.strftime("%Y-%m-%d"),
                "ITEM_CODE": code,
                "ITEM_NAME": name,
                "avg_m1": meas,
                "avg_s1": set_val,
                "max_m1": round(meas + random.uniform(0, 0.3), 3),
                "min_m1": round(meas - random.uniform(0, 0.3), 3),
            })
            if len(rows) >= limit:
                return rows
    return rows


def _gen_quality_ratio(params: dict, limit: int) -> list[dict]:
    """良品/不良品 比率 (t_quality_ratio)"""
    shifts = ["D", "N"] if not params.get("shift") or params.get("shift") == "ALL" else [params["shift"]]
    rows = []
    for shift in shifts:
        good = random.randint(4000, 5000)
        defect = random.randint(200, 500)
        rows.append({
            "SHIFT": shift,
            "good_count": good,
            "defect_count": defect,
        })
    return rows


# Registry
_GENERATORS: dict[str, Any] = {
    "t_daily_production": _gen_daily_production,
    "t_defect_rate": _gen_defect_rate,
    "t_trouble_count": _gen_trouble_count,
    "t_quality_measurement": _gen_quality_measurement,
    "t_quality_ratio": _gen_quality_ratio,
}
