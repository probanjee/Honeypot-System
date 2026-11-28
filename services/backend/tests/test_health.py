"""
Tests for System Health Endpoint and Dependency Probing
"""

import pytest
from unittest.mock import patch, PropertyMock


@pytest.mark.asyncio
async def test_health_check_healthy(async_client):
    with patch("src.services.kafka_consumer.KafkaSSEConsumer.is_connected", new_callable=PropertyMock, return_value=True):
        response = await async_client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()

    assert data["status"] == "healthy"
    assert data["service"] == "vigilance-backend-api"
    assert data["components"]["database"]["status"] == "healthy"
    assert data["components"]["database"]["backend"] == "SQLite"
    assert "latency_ms" in data["components"]["database"]
    assert data["components"]["event_broadcaster"]["status"] == "healthy"
    assert data["components"]["kafka"]["status"] == "healthy"


@pytest.mark.asyncio
async def test_health_check_reports_kafka_outage_as_degraded(async_client):
    with patch("src.services.kafka_consumer.KafkaSSEConsumer.is_connected", new_callable=PropertyMock, return_value=False):
        response = await async_client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "degraded"
    assert data["components"]["kafka"]["status"] == "unhealthy"


@pytest.mark.asyncio
async def test_root_returns_service_links_without_claiming_dependency_health(async_client):
    response = await async_client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "available"
    assert data["endpoints"]["health"] == "/api/v1/health"
    assert "components" not in data


@pytest.mark.asyncio
async def test_health_check_database_unhealthy_returns_503(async_client):
    with patch("src.api.v1.health.check_db_health", return_value=False):
        response = await async_client.get("/api/v1/health")
        assert response.status_code == 503
        data = response.json()
        assert data["status"] == "unhealthy"
        assert data["components"]["database"]["status"] == "unhealthy"
