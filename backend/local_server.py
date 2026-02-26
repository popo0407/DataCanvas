"""Local development server.

FastAPI application that mirrors the API Gateway routing,
calling Lambda handlers directly. Runs with uvicorn on port 8000.

Usage:
    cd backend
    uvicorn local_server:app --reload --port 8000

Environment:
    USE_MOCK_DATA=true      → AI returns mock, data_query returns generated data
    USE_MOCK_DATA=false     → Calls real DynamoDB/Bedrock; only Snowflake/Oracle mocked
    DYNAMODB_TABLE_PREFIX   → Table name prefix (default: hint-dev-)
    AWS_REGION              → DynamoDB region (default: ap-northeast-1)
    BEDROCK_REGION          → Bedrock region (default: us-west-2)
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# Ensure backend package is on the path
sys.path.insert(0, str(Path(__file__).parent))

app = FastAPI(
    title="HINT Dashboard API (Local)",
    version="1.0.0-local",
    description="Local dev server for HINT AI Dashboard system",
)

# CORS for frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ──────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────

def _build_event(
    request: Request,
    method: str,
    resource: str,
    path_params: dict | None = None,
    body: Any = None,
    query_params: dict | None = None,
    user_id: str = "local-user-001",
    username: str = "dev-user",
    role: str = "admin",
) -> dict:
    """Build an API Gateway proxy event from a FastAPI request."""
    return {
        "httpMethod": method,
        "resource": resource,
        "pathParameters": path_params or {},
        "queryStringParameters": query_params or {},
        "body": json.dumps(body) if body else None,
        "headers": dict(request.headers),
        "requestContext": {
            "authorizer": {
                "claims": {
                    "sub": user_id,
                    "cognito:username": username,
                    "custom:role": role,
                }
            }
        },
    }


def _lambda_response(result: dict) -> JSONResponse:
    """Convert Lambda proxy response to FastAPI JSONResponse."""
    status_code = result.get("statusCode", 200)
    body = result.get("body", "{}")
    if isinstance(body, str):
        body = json.loads(body)
    return JSONResponse(content=body, status_code=status_code)


# ──────────────────────────────────────────────
# Auth routes
# ──────────────────────────────────────────────

@app.post("/api/login")
async def login(request: Request):
    from functions.auth.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/login", body=body)
    return _lambda_response(handler(event, None))


@app.get("/api/me")
async def get_me(request: Request):
    from functions.auth.handler import handler
    event = _build_event(request, "GET", "/me")
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# Dashboard routes
# ──────────────────────────────────────────────

@app.get("/api/dashboards")
async def list_dashboards(request: Request):
    from functions.dashboards.handler import handler
    event = _build_event(request, "GET", "/dashboards", query_params=dict(request.query_params))
    return _lambda_response(handler(event, None))


@app.post("/api/dashboards")
async def create_dashboard(request: Request):
    from functions.dashboards.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/dashboards", body=body)
    return _lambda_response(handler(event, None))


@app.get("/api/dashboards/{dashboard_id}")
async def get_dashboard(dashboard_id: str, request: Request):
    from functions.dashboards.handler import handler
    event = _build_event(request, "GET", "/dashboards/{id}", path_params={"id": dashboard_id})
    return _lambda_response(handler(event, None))


@app.put("/api/dashboards/{dashboard_id}")
async def update_dashboard(dashboard_id: str, request: Request):
    from functions.dashboards.handler import handler
    body = await request.json()
    event = _build_event(request, "PUT", "/dashboards/{id}", path_params={"id": dashboard_id}, body=body)
    return _lambda_response(handler(event, None))


@app.delete("/api/dashboards/{dashboard_id}")
async def delete_dashboard(dashboard_id: str, request: Request):
    from functions.dashboards.handler import handler
    event = _build_event(request, "DELETE", "/dashboards/{id}", path_params={"id": dashboard_id})
    return _lambda_response(handler(event, None))


@app.post("/api/dashboards/{dashboard_id}/duplicate")
async def duplicate_dashboard(dashboard_id: str, request: Request):
    from functions.dashboards.handler import handler
    event = _build_event(request, "POST", "/dashboards/{id}/duplicate", path_params={"id": dashboard_id})
    return _lambda_response(handler(event, None))


@app.put("/api/dashboards/{dashboard_id}/view")
async def update_view(dashboard_id: str, request: Request):
    from functions.dashboards.handler import handler
    event = _build_event(request, "PUT", "/dashboards/{id}/view", path_params={"id": dashboard_id})
    return _lambda_response(handler(event, None))


@app.post("/api/dashboards/{dashboard_id}/share")
async def share_dashboard(dashboard_id: str, request: Request):
    from functions.dashboards.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/dashboards/{id}/share", path_params={"id": dashboard_id}, body=body)
    return _lambda_response(handler(event, None))


@app.get("/api/shared/{token}")
async def get_shared(token: str, request: Request):
    from functions.dashboards.handler import handler
    event = _build_event(request, "GET", "/shared/{token}", path_params={"token": token})
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# Template routes
# ──────────────────────────────────────────────

@app.get("/api/templates")
async def list_templates(request: Request):
    from functions.templates.handler import handler
    event = _build_event(request, "GET", "/templates")
    return _lambda_response(handler(event, None))


@app.get("/api/templates/{template_id}")
async def get_template(template_id: str, request: Request):
    from functions.templates.handler import handler
    event = _build_event(request, "GET", "/templates/{id}", path_params={"id": template_id})
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# Master data routes
# ──────────────────────────────────────────────

@app.get("/api/master/sta1")
async def get_sta1(request: Request):
    from functions.master.handler import handler
    event = _build_event(request, "GET", "/master/sta1")
    return _lambda_response(handler(event, None))


@app.get("/api/master/sta2")
async def get_sta2(request: Request):
    from functions.master.handler import handler
    event = _build_event(request, "GET", "/master/sta2", query_params=dict(request.query_params))
    return _lambda_response(handler(event, None))


@app.get("/api/master/sta3")
async def get_sta3(request: Request):
    from functions.master.handler import handler
    event = _build_event(request, "GET", "/master/sta3")
    return _lambda_response(handler(event, None))


@app.get("/api/master/measurement-items")
async def get_measurement_items(request: Request):
    from functions.master.handler import handler
    event = _build_event(request, "GET", "/master/measurement-items", query_params=dict(request.query_params))
    return _lambda_response(handler(event, None))


@app.post("/api/master/search")
async def search_master(request: Request):
    from functions.master.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/master/search", body=body)
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# Data query routes
# ──────────────────────────────────────────────

@app.post("/api/data/query")
async def execute_query(request: Request):
    from functions.data_query.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/data/query", body=body)
    return _lambda_response(handler(event, None))


@app.post("/api/data/query/preview")
async def preview_query(request: Request):
    from functions.data_query.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/data/query/preview", body=body)
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# AI routes
# ──────────────────────────────────────────────

@app.post("/api/ai/suggest-templates")
async def suggest_templates(request: Request):
    from functions.ai.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/ai/suggest-templates", body=body)
    return _lambda_response(handler(event, None))


@app.post("/api/ai/generate-title")
async def generate_title(request: Request):
    from functions.ai.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/ai/generate-title", body=body)
    return _lambda_response(handler(event, None))


@app.post("/api/ai/chat")
async def ai_chat(request: Request):
    from functions.ai.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/ai/chat", body=body)
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# Admin routes
# ──────────────────────────────────────────────

@app.get("/api/admin/templates")
async def admin_list_templates(request: Request):
    from functions.admin.handler import handler
    event = _build_event(request, "GET", "/admin/templates")
    return _lambda_response(handler(event, None))


@app.post("/api/admin/templates")
async def admin_create_template(request: Request):
    from functions.admin.handler import handler
    body = await request.json()
    event = _build_event(request, "POST", "/admin/templates", body=body)
    return _lambda_response(handler(event, None))


@app.put("/api/admin/templates/{template_id}")
async def admin_update_template(template_id: str, request: Request):
    from functions.admin.handler import handler
    body = await request.json()
    event = _build_event(request, "PUT", "/admin/templates/{id}", path_params={"id": template_id}, body=body)
    return _lambda_response(handler(event, None))


@app.delete("/api/admin/templates/{template_id}")
async def admin_delete_template(template_id: str, request: Request):
    from functions.admin.handler import handler
    event = _build_event(request, "DELETE", "/admin/templates/{id}", path_params={"id": template_id})
    return _lambda_response(handler(event, None))


@app.get("/api/admin/users")
async def admin_list_users(request: Request):
    from functions.admin.handler import handler
    event = _build_event(request, "GET", "/admin/users")
    return _lambda_response(handler(event, None))


@app.put("/api/admin/users/{user_id}")
async def admin_update_user(user_id: str, request: Request):
    from functions.admin.handler import handler
    body = await request.json()
    event = _build_event(request, "PUT", "/admin/users/{id}", path_params={"id": user_id}, body=body)
    return _lambda_response(handler(event, None))


@app.get("/api/admin/cooccurrence")
async def admin_get_cooccurrence(request: Request):
    from functions.admin.handler import handler
    event = _build_event(request, "GET", "/admin/cooccurrence")
    return _lambda_response(handler(event, None))


@app.put("/api/admin/cooccurrence")
async def admin_update_cooccurrence(request: Request):
    from functions.admin.handler import handler
    body = await request.json()
    event = _build_event(request, "PUT", "/admin/cooccurrence", body=body)
    return _lambda_response(handler(event, None))


@app.get("/api/admin/auto-refresh")
async def admin_list_auto_refresh(request: Request):
    from functions.admin.handler import handler
    event = _build_event(request, "GET", "/admin/auto-refresh")
    return _lambda_response(handler(event, None))


@app.put("/api/admin/auto-refresh/{dashboard_id}")
async def admin_update_auto_refresh(dashboard_id: str, request: Request):
    from functions.admin.handler import handler
    body = await request.json()
    event = _build_event(request, "PUT", "/admin/auto-refresh/{id}", path_params={"id": dashboard_id}, body=body)
    return _lambda_response(handler(event, None))


# ──────────────────────────────────────────────
# Health check
# ──────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok", "environment": "local"}


# ──────────────────────────────────────────────
# Startup
# ──────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    # Set defaults for local dev
    os.environ.setdefault("ENVIRONMENT", "local")
    os.environ.setdefault("USE_MOCK_DATA", "true")
    os.environ.setdefault("DYNAMODB_TABLE_PREFIX", "hint-dev-")
    os.environ.setdefault("AWS_REGION", "ap-northeast-1")
    os.environ.setdefault("BEDROCK_REGION", "us-west-2")
    os.environ.setdefault("LOG_LEVEL", "DEBUG")

    uvicorn.run("local_server:app", host="0.0.0.0", port=8000, reload=True)
