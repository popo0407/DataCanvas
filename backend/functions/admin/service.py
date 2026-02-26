"""Admin service – template CRUD, user management, co-occurrence, auto-refresh."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from common import dynamodb as db
from common.exceptions import NotFoundError, ValidationError
from common.logger import get_logger

logger = get_logger(__name__)

TEMPLATE_TABLE = "templates"
USER_TABLE = "users"
COOCCURRENCE_TABLE = "cooccurrence"
DASHBOARD_TABLE = "dashboards"


class AdminService:
    """Admin-only operations."""

    # ------------------------------------------------------------------
    # Template CRUD
    # ------------------------------------------------------------------
    def list_templates(self) -> list[dict[str, Any]]:
        """Return all templates including sqlTemplate (admin view)."""
        return db.scan_all(TEMPLATE_TABLE)

    def create_template(self, body: dict) -> dict:
        """Create a new template."""
        template_id = body.get("templateId") or f"t_{uuid.uuid4().hex[:12]}"
        now = datetime.now(timezone.utc).isoformat()

        item = {
            "templateId": template_id,
            "templateName": body.get("templateName", ""),
            "businessCategory": body.get("businessCategory", ""),
            "description": body.get("description", ""),
            "keywords": body.get("keywords", []),
            "sqlTemplate": body.get("sqlTemplate", ""),
            "availableColumns": body.get("availableColumns", []),
            "parameterSchema": body.get("parameterSchema", []),
            "createdAt": now,
            "updatedAt": now,
        }

        if not item["templateName"]:
            raise ValidationError("templateName is required")

        db.put_item(TEMPLATE_TABLE, item)
        logger.info("Template created", extra={"templateId": template_id})
        return item

    def update_template(self, template_id: str, body: dict) -> dict:
        """Update an existing template."""
        existing = db.get_item(TEMPLATE_TABLE, {"templateId": template_id})
        if not existing:
            raise NotFoundError("Template", template_id)

        updatable = [
            "templateName", "businessCategory", "description",
            "keywords", "sqlTemplate", "availableColumns", "parameterSchema",
        ]
        for field in updatable:
            if field in body:
                existing[field] = body[field]

        existing["updatedAt"] = datetime.now(timezone.utc).isoformat()
        db.put_item(TEMPLATE_TABLE, existing)
        logger.info("Template updated", extra={"templateId": template_id})
        return existing

    def delete_template(self, template_id: str) -> None:
        """Delete a template."""
        existing = db.get_item(TEMPLATE_TABLE, {"templateId": template_id})
        if not existing:
            raise NotFoundError("Template", template_id)
        db.delete_item(TEMPLATE_TABLE, {"templateId": template_id})
        logger.info("Template deleted", extra={"templateId": template_id})

    # ------------------------------------------------------------------
    # User management
    # ------------------------------------------------------------------
    def list_users(self) -> list[dict[str, Any]]:
        """Return all users."""
        users = db.scan_all(USER_TABLE)
        # Strip sensitive fields
        for u in users:
            u.pop("passwordHash", None)
        return users

    def update_user_role(self, user_id: str, body: dict) -> dict:
        """Update a user's role."""
        role = body.get("role")
        if role not in ("admin", "user"):
            raise ValidationError("role must be 'admin' or 'user'")

        result = db.update_item(
            USER_TABLE,
            key={"userId": user_id},
            update_expression="SET #r = :role, updatedAt = :now",
            expression_values={
                ":role": role,
                ":now": datetime.now(timezone.utc).isoformat(),
            },
            expression_names={"#r": "role"},
        )
        logger.info("User role updated", extra={"userId": user_id, "newRole": role})
        return result

    # ------------------------------------------------------------------
    # Co-occurrence data
    # ------------------------------------------------------------------
    def get_cooccurrence(self) -> list[dict[str, Any]]:
        """Return all co-occurrence records."""
        return db.scan_all(COOCCURRENCE_TABLE)

    def update_cooccurrence(self, body: dict) -> dict:
        """Increment co-occurrence count for a template pair."""
        template_a = body.get("templateA", "")
        template_b = body.get("templateB", "")
        if not template_a or not template_b:
            raise ValidationError("templateA and templateB are required")

        # Normalize order (alphabetical) to avoid duplicates
        if template_a > template_b:
            template_a, template_b = template_b, template_a

        # Atomic increment
        result = db.update_item(
            COOCCURRENCE_TABLE,
            key={"templateA": template_a, "templateB": template_b},
            update_expression="ADD #c :inc",
            expression_values={":inc": 1},
            expression_names={"#c": "count"},
        )
        return result

    # ------------------------------------------------------------------
    # Auto-refresh management
    # ------------------------------------------------------------------
    def list_auto_refresh(self) -> list[dict[str, Any]]:
        """Return dashboards with auto-refresh enabled."""
        all_dashboards = db.scan_all(DASHBOARD_TABLE)
        return [
            {
                "dashboardId": d["dashboardId"],
                "title": d.get("title", ""),
                "ownerUserId": d.get("ownerUserId", ""),
                "autoRefresh": d.get("autoRefresh", {}),
            }
            for d in all_dashboards
            if d.get("autoRefresh", {}).get("enabled")
        ]

    def update_auto_refresh(self, dashboard_id: str, body: dict) -> dict:
        """Update auto-refresh settings for a dashboard."""
        existing = db.get_item(DASHBOARD_TABLE, {"dashboardId": dashboard_id})
        if not existing:
            raise NotFoundError("Dashboard", dashboard_id)

        auto_refresh = body.get("autoRefresh", {})
        result = db.update_item(
            DASHBOARD_TABLE,
            key={"dashboardId": dashboard_id},
            update_expression="SET autoRefresh = :ar, updatedAt = :now",
            expression_values={
                ":ar": auto_refresh,
                ":now": datetime.now(timezone.utc).isoformat(),
            },
        )
        logger.info("Auto-refresh updated", extra={"dashboardId": dashboard_id})
        return result
