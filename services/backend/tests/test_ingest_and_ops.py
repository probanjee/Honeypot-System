"""
Integration tests for signed HTTP ingest bridge (/api/v1/ingest) and shared operations API (/api/v1/ops/*).
"""

import uuid
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.services.ops_seed import seed_ops_defaults


@pytest.mark.asyncio
async def test_ingest_requires_sensor_secret(async_client: AsyncClient):
    payload = {
        "event_id": str(uuid.uuid4()),
        "source": {"ip": "127.0.0.1", "port": 51234},
        "detection": {"severity_score": 70, "severity_level": "HIGH", "matched_rules": []},
        "request": {"method": "GET", "path": "/.env"},
    }
    res = await async_client.post("/api/v1/ingest", json=payload)
    assert res.status_code == 401

    bad = await async_client.post(
        "/api/v1/ingest",
        json=payload,
        headers={"X-Sensor-Secret": "wrong-secret"},
    )
    assert bad.status_code == 401


@pytest.mark.asyncio
async def test_ingest_persists_with_provenance_and_is_idempotent(async_client: AsyncClient):
    event_id = str(uuid.uuid4())
    payload = {
        "event_id": event_id,
        "mongo_raw_id": "mongo_should_be_rewritten",
        "source": {"ip": "127.0.0.1", "port": 54321},
        "detection": {
            "severity_score": 85,
            "severity_level": "HIGH",
            "matched_rules": [
                {
                    "rule_id": "SIG-SQLI-001",
                    "rule_name": "SQL Injection Probe",
                    "category": "SQL_INJECTION",
                    "weight": 35,
                }
            ],
        },
        "request": {"method": "GET", "path": "/api/v1/tournaments?search=UNION", "user_agent": "Nowhere-Admin-Probe-Simulator/1.0"},
        "sensor_id": "nowhere-intranet",
        "source_origin": "admin-probe",
        "pipeline_mode": "http-ingest",
    }

    res = await async_client.post(
        "/api/v1/ingest",
        json=payload,
        headers={"X-Sensor-Secret": settings.sensor_ingest_secret},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "ingested"
    assert body["event_id"] == event_id
    assert body["source_origin"] == "admin-probe"

    # Duplicate replay is idempotent
    dup = await async_client.post(
        "/api/v1/ingest",
        json=payload,
        headers={"X-Sensor-Secret": settings.sensor_ingest_secret},
    )
    assert dup.status_code == 201
    assert dup.json()["status"] == "duplicate"

    # Event appears in canonical /api/v1/attacks list and carries provenance fields
    listing = await async_client.get("/api/v1/attacks?limit=10")
    assert listing.status_code == 200
    items = listing.json()["items"]
    match = next((x for x in items if x["id"] == event_id), None)
    assert match is not None
    assert match["sensor_id"] == "nowhere-intranet"
    assert match["source_origin"] == "admin-probe"
    assert match["pipeline_mode"] == "http-ingest"


@pytest.mark.asyncio
async def test_ops_redaction_crud_status_cycle_and_registration(
    async_client: AsyncClient, test_db_session: AsyncSession
):
    await seed_ops_defaults(test_db_session)

    # Public staff/servers/logs redact private values
    pub_staff = await async_client.get("/api/v1/ops/staff")
    assert pub_staff.status_code == 200
    assert pub_staff.json()["redacted"] is True
    assert pub_staff.json()["data"][0]["email"] == "Restricted"

    pub_servers = await async_client.get("/api/v1/ops/servers")
    assert pub_servers.status_code == 200
    assert pub_servers.json()["data"][0]["ip"] == "Private endpoint"

    # Operator secret reveals full fields
    op_headers = {"X-Ops-Secret": settings.ops_api_secret}
    op_staff = await async_client.get("/api/v1/ops/staff", headers=op_headers)
    assert op_staff.status_code == 200
    assert op_staff.json()["redacted"] is False
    assert "@nowhereesports.gg" in op_staff.json()["data"][0]["email"]

    # Unauthorized mutation rejected
    no_auth = await async_client.post(
        "/api/v1/ops/tournaments",
        json={"title": "Test Cup", "game": "VALORANT"},
    )
    assert no_auth.status_code == 401

    # Authorized create, status transition cycle (including back to UPCOMING), and delete
    created = await async_client.post(
        "/api/v1/ops/tournaments",
        json={"title": "Persistence Cup", "game": "VALORANT", "status": "UPCOMING"},
        headers=op_headers,
    )
    assert created.status_code == 201
    trn_id = created.json()["data"]["id"]

    # Explicit status jump + cycle back to UPCOMING
    s_live = await async_client.patch(
        f"/api/v1/ops/tournaments/{trn_id}/status",
        json={"status": "COMPLETED"},
        headers=op_headers,
    )
    assert s_live.status_code == 200
    assert s_live.json()["newStatus"] == "COMPLETED"

    s_cycle = await async_client.patch(
        f"/api/v1/ops/tournaments/{trn_id}/status",
        json={},
        headers=op_headers,
    )
    assert s_cycle.status_code == 200
    assert s_cycle.json()["newStatus"] == "UPCOMING"

    # Team registration increments teams_registered
    reg = await async_client.post(
        "/api/v1/ops/registrations",
        json={
            "tournament_id": trn_id,
            "game": "VALORANT",
            "team_name": "Nowhere Test Squad",
            "region": "APAC",
            "captain_tag": "Tester",
            "contact_email": "example@yourmail.com",
            "roster_list": "P1,P2,P3,P4,P5",
        },
    )
    assert reg.status_code == 201

    trn_get = await async_client.get(f"/api/v1/ops/tournaments/{trn_id}")
    assert trn_get.json()["data"]["teams_registered"] == 1

    # Summary derives live counts
    summary = await async_client.get("/api/v1/ops/summary")
    assert summary.status_code == 200
    assert summary.json()["total_tournaments"] == 9

    deleted = await async_client.delete(f"/api/v1/ops/tournaments/{trn_id}", headers=op_headers)
    assert deleted.status_code == 200
