"""Integration tests for the local FastAPI server."""
from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from local_server import app


@pytest.fixture()
def client():
    """Create a test client."""
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_health(client):
    async with client as c:
        response = await c.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


@pytest.mark.asyncio
async def test_get_sta1(client):
    async with client as c:
        response = await c.get("/api/master/sta1")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) == 3


@pytest.mark.asyncio
async def test_get_sta2_with_filter(client):
    async with client as c:
        response = await c.get("/api/master/sta2", params={"sta1": "B"})
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert all("B-" in item["value"] for item in data)


@pytest.mark.asyncio
async def test_get_sta3(client):
    async with client as c:
        response = await c.get("/api/master/sta3")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 5


@pytest.mark.asyncio
async def test_get_measurement_items(client):
    async with client as c:
        response = await c.get("/api/master/measurement-items", params={"sta_no3": "P3"})
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 3


@pytest.mark.asyncio
async def test_search_master(client):
    async with client as c:
        response = await c.post("/api/master/search", json={"query": "X1", "type": "model"})
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
