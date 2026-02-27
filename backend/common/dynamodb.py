"""DynamoDB generic repository helper."""
from __future__ import annotations

from typing import Any

import boto3
from boto3.dynamodb.conditions import Key

from common.config import get_config
from common.logger import get_logger

logger = get_logger(__name__)

_dynamodb_resource = None


def _get_resource():
    global _dynamodb_resource
    if _dynamodb_resource is None:
        cfg = get_config()
        _dynamodb_resource = boto3.resource("dynamodb", region_name=cfg.aws_region)
    return _dynamodb_resource


def reset_resource() -> None:
    """Reset DynamoDB resource (for testing)."""
    global _dynamodb_resource
    _dynamodb_resource = None


def set_resource(resource) -> None:
    """Override DynamoDB resource (for local server / testing)."""
    global _dynamodb_resource
    _dynamodb_resource = resource


def get_table(table_short_name: str):
    """Get a DynamoDB Table object by short name (e.g. 'dashboards')."""
    cfg = get_config()
    full_name = cfg.table_name(table_short_name)
    return _get_resource().Table(full_name)


def put_item(table_short_name: str, item: dict[str, Any]) -> None:
    """Put a single item into a DynamoDB table."""
    table = get_table(table_short_name)
    table.put_item(Item=item)
    logger.debug("put_item", extra={"action": "put_item", "table": table_short_name})


def get_item(table_short_name: str, key: dict[str, Any]) -> dict[str, Any] | None:
    """Get a single item by primary key."""
    table = get_table(table_short_name)
    resp = table.get_item(Key=key)
    return resp.get("Item")


def delete_item(table_short_name: str, key: dict[str, Any]) -> None:
    """Delete a single item by primary key."""
    table = get_table(table_short_name)
    table.delete_item(Key=key)
    logger.debug("delete_item", extra={"action": "delete_item", "table": table_short_name})


def update_item(
    table_short_name: str,
    key: dict[str, Any],
    update_expression: str,
    expression_values: dict[str, Any],
    expression_names: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Update an item with an update expression."""
    table = get_table(table_short_name)
    kwargs: dict[str, Any] = {
        "Key": key,
        "UpdateExpression": update_expression,
        "ExpressionAttributeValues": expression_values,
        "ReturnValues": "ALL_NEW",
    }
    if expression_names:
        kwargs["ExpressionAttributeNames"] = expression_names
    resp = table.update_item(**kwargs)
    return resp.get("Attributes", {})


def query_by_pk(
    table_short_name: str,
    pk_name: str,
    pk_value: str,
    *,
    index_name: str | None = None,
    scan_forward: bool = True,
    limit: int | None = None,
) -> list[dict[str, Any]]:
    """Query items by partition key (optionally on a GSI)."""
    table = get_table(table_short_name)
    kwargs: dict[str, Any] = {
        "KeyConditionExpression": Key(pk_name).eq(pk_value),
        "ScanIndexForward": scan_forward,
    }
    if index_name:
        kwargs["IndexName"] = index_name
    if limit:
        kwargs["Limit"] = limit
    resp = table.query(**kwargs)
    return resp.get("Items", [])


def scan_all(table_short_name: str) -> list[dict[str, Any]]:
    """Scan and return all items in a table (use sparingly)."""
    table = get_table(table_short_name)
    items: list[dict[str, Any]] = []
    resp = table.scan()
    items.extend(resp.get("Items", []))
    while "LastEvaluatedKey" in resp:
        resp = table.scan(ExclusiveStartKey=resp["LastEvaluatedKey"])
        items.extend(resp.get("Items", []))
    return items
