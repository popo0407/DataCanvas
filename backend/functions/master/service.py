"""Master data service.

For v1.0, master data is served from in-memory definitions
(matching the frontend mockData.ts). In production, these would
come from Snowflake/Oracle master tables via the DB connector Lambda.
"""
from __future__ import annotations

from typing import Any

from common.config import get_config
from common.logger import get_logger

logger = get_logger(__name__)

# -- Static master data (mirrors frontend/src/data/mockData.ts) --

MASTER_STA1 = [
    {"value": "A", "label": "工場A"},
    {"value": "B", "label": "工場B"},
    {"value": "C", "label": "工場C"},
]

MASTER_STA2: dict[str, list[dict[str, str]]] = {
    "A": [
        {"value": "A-L1", "label": "ラインA-1"},
        {"value": "A-L2", "label": "ラインA-2"},
        {"value": "A-L3", "label": "ラインA-3"},
    ],
    "B": [
        {"value": "B-L1", "label": "ラインB-1"},
        {"value": "B-L2", "label": "ラインB-2"},
    ],
    "C": [
        {"value": "C-L1", "label": "ラインC-1"},
        {"value": "C-L2", "label": "ラインC-2"},
        {"value": "C-L3", "label": "ラインC-3"},
        {"value": "C-L4", "label": "ラインC-4"},
    ],
}

MASTER_STA3 = [
    {"value": "P1", "label": "工程1（投入）"},
    {"value": "P2", "label": "工程2（加工）"},
    {"value": "P3", "label": "工程3（検査）"},
    {"value": "P4", "label": "工程4（組付）"},
    {"value": "P5", "label": "工程5（完成）"},
]

# Measurement items by process (sta_no3)
MEASUREMENT_ITEMS: dict[str, list[dict[str, str]]] = {
    "P1": [
        {"value": "M001", "label": "投入重量"},
        {"value": "M002", "label": "投入温度"},
    ],
    "P2": [
        {"value": "M003", "label": "切削径"},
        {"value": "M004", "label": "加工速度"},
        {"value": "M005", "label": "表面粗さ"},
    ],
    "P3": [
        {"value": "M006", "label": "外径寸法"},
        {"value": "M007", "label": "内径寸法"},
        {"value": "M008", "label": "硬度"},
    ],
    "P4": [
        {"value": "M009", "label": "トルク値"},
        {"value": "M010", "label": "圧入荷重"},
    ],
    "P5": [
        {"value": "M011", "label": "最終検査値"},
        {"value": "M012", "label": "出荷重量"},
    ],
}


class MasterService:
    """Provides master hierarchy data."""

    def get_sta1(self) -> list[dict[str, str]]:
        """Return factory (sta_no1) list."""
        return MASTER_STA1

    def get_sta2(self, sta1: str) -> list[dict[str, str]]:
        """Return line (sta_no2) list filtered by factory."""
        if not sta1:
            # Return all lines flattened
            result = []
            for lines in MASTER_STA2.values():
                result.extend(lines)
            return result
        return MASTER_STA2.get(sta1, [])

    def get_sta3(self) -> list[dict[str, str]]:
        """Return process (sta_no3) list."""
        return MASTER_STA3

    def get_measurement_items(self, sta_no3: str) -> list[dict[str, str]]:
        """Return measurement items for a process (dependent_ref)."""
        if not sta_no3:
            return []
        return MEASUREMENT_ITEMS.get(sta_no3, [])

    def search(self, body: dict[str, Any]) -> list[dict[str, str]]:
        """Search master data (e.g., model/part search).

        For v1.0, returns mock results. In production, this would
        query Snowflake master tables.
        """
        query = body.get("query", "").lower()
        master_type = body.get("type", "")

        # Mock model/part data
        mock_models = [
            {"value": "X1001", "label": "X1001 - モデルA"},
            {"value": "X1005", "label": "X1005 - モデルB"},
            {"value": "X2010", "label": "X2010 - モデルC"},
            {"value": "Y3001", "label": "Y3001 - モデルD"},
            {"value": "Y3005", "label": "Y3005 - モデルE"},
        ]

        if not query:
            return mock_models[:5]

        return [m for m in mock_models if query in m["value"].lower() or query in m["label"].lower()]
