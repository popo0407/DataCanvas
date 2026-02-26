"""Template service - CRUD operations for graph templates."""
from __future__ import annotations

from typing import Any

from common.dynamodb import get_item, scan_all
from common.exceptions import NotFoundError
from common.logger import get_logger

logger = get_logger(__name__)

TABLE = "templates"


class TemplateService:
    """Template retrieval service."""

    def list_templates(self) -> list[dict[str, Any]]:
        """Return all templates."""
        items = scan_all(TABLE)
        # Remove sqlTemplate from list response for security
        result = []
        for item in items:
            t = {**item}
            t.pop("sqlTemplate", None)
            result.append(t)
        return result

    def get_template(self, template_id: str) -> dict[str, Any]:
        """Return a single template by ID."""
        item = get_item(TABLE, {"templateId": template_id})
        if not item:
            raise NotFoundError("Template", template_id)
        return item
