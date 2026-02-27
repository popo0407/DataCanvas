"""Data Query service.

Handles SQL template lookup, parameter binding, and execution
via either the DB connector Lambda (production) or mock data (local dev).

Architecture:
  1. Look up template by templateId → get sqlTemplate
  2. Expand Mustache-style conditionals ({{#param}}...{{/param}})
  3. On production: invoke DB connector Lambda with {sql, params, dataSource}
  4. On mock mode: return generated mock data matching the template schema
"""
from __future__ import annotations

import json
import re
import uuid
from typing import Any

import boto3

from common.config import get_config
from common import dynamodb as db
from common.exceptions import NotFoundError, ValidationError
from common.logger import get_logger
from functions.data_query.mock_client import generate_mock_data

logger = get_logger(__name__)

TEMPLATE_TABLE = "templates"


class DataQueryService:
    """Orchestrates data query execution."""

    def __init__(self) -> None:
        self._cfg = get_config()

    def execute_query(
        self, body: dict, user: dict, *, preview: bool = False
    ) -> dict[str, Any]:
        """Execute a data query.

        Args:
            body: Request body containing templateId, parameters, dataSource.
            user: Authenticated user info.
            preview: If True, limit rows returned.

        Returns:
            {data, columns, rowCount, executionId}
        """
        template_id = body.get("templateId")
        if not template_id:
            raise ValidationError("templateId is required")

        parameters = body.get("parameters", {})
        data_source = body.get("dataSource", "snowflake")

        # 1. Look up template
        template = db.get_item(TEMPLATE_TABLE, {"templateId": template_id})
        if not template:
            raise NotFoundError("Template", template_id)

        # 2. If mock mode, return generated data
        if self._cfg.use_mock_data:
            return self._execute_mock(template, parameters, preview)

        # 3. Production: expand SQL, invoke DB connector Lambda
        sql_template = template.get("sqlTemplate", "")
        expanded_sql = self._expand_sql(sql_template, parameters)

        return self._invoke_db_connector(
            sql=expanded_sql,
            params=parameters,
            data_source=data_source,
            columns=template.get("availableColumns", []),
            preview=preview,
        )

    def _execute_mock(
        self,
        template: dict,
        parameters: dict,
        preview: bool,
    ) -> dict[str, Any]:
        """Return mock data matching template columns."""
        template_id = template["templateId"]
        columns = template.get("availableColumns", [])
        limit = 10 if preview else 100

        data = generate_mock_data(template_id, parameters, limit)

        return {
            "data": data,
            "columns": [
                {"key": c["key"], "displayName": c["displayName"], "type": c.get("type", "string"), "unit": c.get("unit")}
                for c in columns
            ],
            "rowCount": len(data),
            "executionId": f"mock-{uuid.uuid4().hex[:8]}",
        }

    def _expand_sql(self, sql_template: str, params: dict) -> str:
        """Expand Mustache-style conditionals in SQL.

        {{#param_name}}SQL_FRAGMENT{{/param_name}} is included
        only if param_name is present and truthy in params.
        """
        def _replace_conditional(match: re.Match) -> str:
            param_name = match.group(1)
            fragment = match.group(2)
            if params.get(param_name):
                return fragment.strip()
            return ""

        # Pattern: {{#name}}...{{/name}}
        pattern = r"\{\{#(\w+)\}\}(.*?)\{\{/\1\}\}"
        expanded = re.sub(pattern, _replace_conditional, sql_template, flags=re.DOTALL)

        # Clean up extra whitespace lines
        lines = [line for line in expanded.split("\n") if line.strip()]
        return "\n".join(lines)

    def _invoke_db_connector(
        self,
        sql: str,
        params: dict,
        data_source: str,
        columns: list[dict],
        preview: bool,
    ) -> dict[str, Any]:
        """Invoke the external DB connector Lambda.

        The DB connector Lambda handles the actual Snowflake/Oracle connection.
        It receives: {sql, params, dataSource, limit}
        It returns:  {data, rowCount}
        """
        lambda_client = boto3.client("lambda", region_name=self._cfg.aws_region)

        payload = {
            "sql": sql,
            "params": params,
            "dataSource": data_source,
            "limit": 10 if preview else 10000,
        }

        # DB connector Lambda name
        function_name = f"{self._cfg.dynamodb_table_prefix}db-connector"

        logger.info("Invoking DB connector", extra={
            "function": function_name,
            "dataSource": data_source,
            "preview": preview,
        })

        response = lambda_client.invoke(
            FunctionName=function_name,
            InvocationType="RequestResponse",
            Payload=json.dumps(payload),
        )

        result_payload = json.loads(response["Payload"].read())

        if "errorMessage" in result_payload:
            raise RuntimeError(f"DB connector error: {result_payload['errorMessage']}")

        data = result_payload.get("data", [])
        return {
            "data": data,
            "columns": [
                {"key": c["key"], "displayName": c["displayName"], "type": c.get("type", "string"), "unit": c.get("unit")}
                for c in columns
            ],
            "rowCount": result_payload.get("rowCount", len(data)),
            "executionId": result_payload.get("executionId", f"exec-{uuid.uuid4().hex[:8]}"),
        }
