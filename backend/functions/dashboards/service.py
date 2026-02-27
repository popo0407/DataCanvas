"""Dashboard service – business logic for CRUD, sharing, duplication."""
from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone
from typing import Any

from common import dynamodb as db
from common.exceptions import ForbiddenError, NotFoundError, ValidationError
from common.logger import get_logger

logger = get_logger(__name__)

TABLE = "dashboards"
SHARE_TABLE = "shared-links"


class DashboardService:
    """Handles all dashboard business logic."""

    # ------------------------------------------------------------------
    # List
    # ------------------------------------------------------------------
    def list_dashboards(self, user: dict, params: dict) -> list[dict]:
        """Return dashboards owned by the current user.

        Queries the OwnerIndex GSI, sorted by lastViewedAt descending.
        """
        user_id = user["userId"]
        items = db.query_by_pk(
            TABLE,
            pk_name="ownerUserId",
            pk_value=user_id,
            index_name="OwnerIndex",
        )

        # Sort by lastViewedAt descending (most recent first)
        items.sort(key=lambda x: x.get("lastViewedAt", ""), reverse=True)

        # Strip heavy data fields from list response
        for item in items:
            item.pop("graphs", None)
            item.pop("numbers", None)
            item.pop("texts", None)

        return items

    # ------------------------------------------------------------------
    # Get detail
    # ------------------------------------------------------------------
    def get_dashboard(self, dashboard_id: str, user: dict) -> dict:
        """Return full dashboard detail."""
        item = db.get_item(TABLE, {"dashboardId": dashboard_id})
        if not item:
            raise NotFoundError("Dashboard", dashboard_id)
        self._check_access(item, user)
        return item

    # ------------------------------------------------------------------
    # Create
    # ------------------------------------------------------------------
    def create_dashboard(self, body: dict, user: dict) -> dict:
        """Create a new dashboard."""
        now = datetime.now(timezone.utc).isoformat()
        dashboard_id = f"db-{uuid.uuid4().hex[:12]}"

        item = {
            "dashboardId": dashboard_id,
            "title": body.get("title", "無題のダッシュボード"),
            "ownerUserId": user["userId"],
            "dataSource": body.get("dataSource", "snowflake"),
            "createdAt": now,
            "lastViewedAt": now,
            "parameters": body.get("parameters", {}),
            "graphs": body.get("graphs", []),
            "numbers": body.get("numbers", []),
            "texts": body.get("texts", []),
            "alertSettings": body.get("alertSettings", []),
            "autoRefresh": body.get("autoRefresh", {
                "enabled": False,
                "daysOfWeek": [],
                "times": [],
            }),
        }

        db.put_item(TABLE, item)
        logger.info("Dashboard created", extra={"dashboardId": dashboard_id, "userId": user["userId"]})
        return item

    # ------------------------------------------------------------------
    # Update
    # ------------------------------------------------------------------
    def update_dashboard(self, dashboard_id: str, body: dict, user: dict) -> dict:
        """Update an existing dashboard."""
        existing = db.get_item(TABLE, {"dashboardId": dashboard_id})
        if not existing:
            raise NotFoundError("Dashboard", dashboard_id)
        self._check_owner(existing, user)

        updatable_fields = [
            "title", "dataSource", "parameters", "graphs", "numbers",
            "texts", "alertSettings", "autoRefresh",
        ]
        for field in updatable_fields:
            if field in body:
                existing[field] = body[field]

        existing["updatedAt"] = datetime.now(timezone.utc).isoformat()
        db.put_item(TABLE, existing)
        logger.info("Dashboard updated", extra={"dashboardId": dashboard_id})
        return existing

    # ------------------------------------------------------------------
    # Delete
    # ------------------------------------------------------------------
    def delete_dashboard(self, dashboard_id: str, user: dict) -> None:
        """Delete a dashboard."""
        existing = db.get_item(TABLE, {"dashboardId": dashboard_id})
        if not existing:
            raise NotFoundError("Dashboard", dashboard_id)
        self._check_owner(existing, user)
        db.delete_item(TABLE, {"dashboardId": dashboard_id})
        logger.info("Dashboard deleted", extra={"dashboardId": dashboard_id})

    # ------------------------------------------------------------------
    # Duplicate
    # ------------------------------------------------------------------
    def duplicate_dashboard(self, dashboard_id: str, user: dict) -> dict:
        """Duplicate a dashboard under the current user."""
        original = db.get_item(TABLE, {"dashboardId": dashboard_id})
        if not original:
            raise NotFoundError("Dashboard", dashboard_id)
        self._check_access(original, user)

        now = datetime.now(timezone.utc).isoformat()
        new_id = f"db-{uuid.uuid4().hex[:12]}"

        new_item = {
            **original,
            "dashboardId": new_id,
            "title": f"{original['title']}（コピー）",
            "ownerUserId": user["userId"],
            "createdAt": now,
            "lastViewedAt": now,
        }

        db.put_item(TABLE, new_item)
        logger.info("Dashboard duplicated", extra={
            "originalId": dashboard_id, "newId": new_id,
        })
        return new_item

    # ------------------------------------------------------------------
    # Update last viewed
    # ------------------------------------------------------------------
    def update_last_viewed(self, dashboard_id: str, user: dict) -> None:
        """Touch lastViewedAt timestamp."""
        now = datetime.now(timezone.utc).isoformat()
        db.update_item(
            TABLE,
            key={"dashboardId": dashboard_id},
            update_expression="SET lastViewedAt = :t",
            expression_values={":t": now},
        )

    # ------------------------------------------------------------------
    # Sharing
    # ------------------------------------------------------------------
    def create_share_link(self, dashboard_id: str, user: dict, body: dict) -> dict:
        """Create a shareable link for a dashboard."""
        existing = db.get_item(TABLE, {"dashboardId": dashboard_id})
        if not existing:
            raise NotFoundError("Dashboard", dashboard_id)
        self._check_owner(existing, user)

        token = secrets.token_urlsafe(32)
        expires_hours = body.get("expiresInHours", 168)  # default 7 days
        now = datetime.now(timezone.utc)

        share_item = {
            "shareToken": token,
            "dashboardId": dashboard_id,
            "createdBy": user["userId"],
            "createdAt": now.isoformat(),
            "ttl": int(now.timestamp()) + (expires_hours * 3600),
        }

        db.put_item(SHARE_TABLE, share_item)
        logger.info("Share link created", extra={
            "dashboardId": dashboard_id, "token": token[:8] + "...",
        })
        return {"shareToken": token, "expiresInHours": expires_hours}

    def get_shared_dashboard(self, token: str) -> dict:
        """Resolve a share token to a dashboard."""
        share = db.get_item(SHARE_TABLE, {"shareToken": token})
        if not share:
            raise NotFoundError("Share link", token)

        dashboard = db.get_item(TABLE, {"dashboardId": share["dashboardId"]})
        if not dashboard:
            raise NotFoundError("Shared dashboard", share["dashboardId"])

        return dashboard

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _check_owner(item: dict, user: dict) -> None:
        """Ensure user is the owner of the dashboard."""
        if item["ownerUserId"] != user["userId"] and user.get("role") != "admin":
            raise ForbiddenError("You can only modify your own dashboards")

    @staticmethod
    def _check_access(item: dict, user: dict) -> None:
        """Ensure user can at least view the dashboard (owner or shared)."""
        # For now, all authenticated users can view any dashboard
        # In production, add sharing ACL check
        pass
