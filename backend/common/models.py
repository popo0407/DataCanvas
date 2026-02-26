"""Pydantic models for request/response validation."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


# ============================================================
# Auth
# ============================================================
class LoginRequest(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: str
    name: str
    role: str  # 'admin' | 'user'


# ============================================================
# Dashboard
# ============================================================
class DashboardCreate(BaseModel):
    title: str
    dataSource: str = "snowflake"
    parameters: dict[str, Any] = Field(default_factory=dict)
    pages: list[dict[str, Any]] = Field(default_factory=list)
    autoRefresh: dict[str, Any] = Field(default_factory=lambda: {
        "enabled": False, "daysOfWeek": [], "times": []
    })


class DashboardUpdate(BaseModel):
    title: Optional[str] = None
    dataSource: Optional[str] = None
    parameters: Optional[dict[str, Any]] = None
    pages: Optional[list[dict[str, Any]]] = None
    autoRefresh: Optional[dict[str, Any]] = None


class ShareRequest(BaseModel):
    comment: str = ""


class DuplicateRequest(BaseModel):
    newTitle: Optional[str] = None
    parameterOverrides: dict[str, str] = Field(default_factory=dict)


# ============================================================
# Template
# ============================================================
class TemplateCreate(BaseModel):
    templateId: str
    templateName: str
    businessCategory: str
    description: str
    keywords: list[str] = Field(default_factory=list)
    sqlTemplate: str = ""
    availableColumns: list[dict[str, Any]] = Field(default_factory=list)
    availableCards: list[dict[str, Any]] = Field(default_factory=list)
    parameterSchema: list[dict[str, Any]] = Field(default_factory=list)


class TemplateUpdate(BaseModel):
    templateName: Optional[str] = None
    businessCategory: Optional[str] = None
    description: Optional[str] = None
    keywords: Optional[list[str]] = None
    sqlTemplate: Optional[str] = None
    availableColumns: Optional[list[dict[str, Any]]] = None
    availableCards: Optional[list[dict[str, Any]]] = None
    parameterSchema: Optional[list[dict[str, Any]]] = None


# ============================================================
# Data Query
# ============================================================
class ExecuteQueryRequest(BaseModel):
    params: dict[str, Any]
    dataSource: str = "snowflake"


class ExecuteQueryResponse(BaseModel):
    executionKey: str
    data: list[dict[str, Any]]
    columns: list[str]
    rowCount: int


# ============================================================
# AI
# ============================================================
class SuggestTemplatesRequest(BaseModel):
    userInput: str
    currentGraphs: list[str] = Field(default_factory=list)


class GenerateTitleRequest(BaseModel):
    graphs: list[dict[str, Any]]
    parameters: dict[str, Any] = Field(default_factory=dict)


class AIChatRequest(BaseModel):
    message: str
    dashboardState: dict[str, Any] = Field(default_factory=dict)
    conversationHistory: list[dict[str, str]] = Field(default_factory=list)


# ============================================================
# Admin
# ============================================================
class NotificationSettingRequest(BaseModel):
    email: str
    enabled: bool = True


class AutoRefreshUpdate(BaseModel):
    enabled: bool
    daysOfWeek: list[str] = Field(default_factory=list)
    times: list[str] = Field(default_factory=list)
