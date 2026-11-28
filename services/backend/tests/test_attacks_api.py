"""
Tests for Attack Queries, Filters, Details, and Signature Endpoints
"""

import pytest
import uuid


@pytest.mark.asyncio
async def test_filter_by_severity_level(async_client, seed_attacks):
    response = await async_client.get("/api/v1/attacks?severity=CRITICAL")
    assert response.status_code == 200
    data = response.json()
    items = data["items"]
    assert len(items) > 0
    for item in items:
        assert item["severity_level"] == "CRITICAL"


@pytest.mark.asyncio
async def test_filter_by_score_range(async_client, seed_attacks):
    response = await async_client.get("/api/v1/attacks?min_score=50&max_score=70")
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) > 0
    for item in items:
        assert 50 <= item["severity_score"] <= 70


@pytest.mark.asyncio
async def test_filter_by_country_code(async_client, seed_attacks):
    # Test case insensitive
    response = await async_client.get("/api/v1/attacks?country=us")
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) > 0
    for item in items:
        assert item["geo_country_code"] == "US"


@pytest.mark.asyncio
async def test_filter_by_source_ip(async_client, seed_attacks):
    target_ip = seed_attacks[0].source_ip
    response = await async_client.get(f"/api/v1/attacks?source_ip={target_ip}")
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) > 0
    for item in items:
        assert item["source_ip"] == target_ip


@pytest.mark.asyncio
async def test_filter_by_signature_rule_name(async_client, seed_attacks):
    response = await async_client.get("/api/v1/attacks?signature=Signature%20Rule%200")
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == str(seed_attacks[0].id)


@pytest.mark.asyncio
async def test_filter_values_treat_sql_injection_payloads_as_data(async_client, seed_attacks):
    source_ip_payload = "198.51.100.10' OR 1=1 --"
    signature_payload = "' UNION SELECT * FROM attacks --"

    source_response = await async_client.get(
        "/api/v1/attacks",
        params={"source_ip": source_ip_payload, "limit": 100},
    )
    signature_response = await async_client.get(
        "/api/v1/attacks",
        params={"signature": signature_payload, "limit": 100},
    )
    all_response = await async_client.get("/api/v1/attacks?limit=100")

    assert source_response.status_code == 200
    assert source_response.json()["items"] == []
    assert signature_response.status_code == 200
    assert signature_response.json()["items"] == []
    assert all_response.status_code == 200
    assert len(all_response.json()["items"]) == len(seed_attacks)


@pytest.mark.asyncio
async def test_sort_parameter_rejects_sql_payload(async_client):
    response = await async_client.get(
        "/api/v1/attacks",
        params={"sort": "desc; DROP TABLE attacks;--"},
    )
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_known_seed_demo_rows_are_excluded_from_soc_queries(async_client, seed_attacks, test_db_session):
    demo_attack = seed_attacks[0]
    demo_attack.mongo_raw_id = "mongo_demo_generated_sample"
    await test_db_session.commit()

    list_response = await async_client.get("/api/v1/attacks?limit=100")
    detail_response = await async_client.get(f"/api/v1/attacks/{demo_attack.id}")
    analytics_response = await async_client.get("/api/v1/analytics/summary?window=24h")

    assert list_response.status_code == 200
    assert len(list_response.json()["items"]) == len(seed_attacks) - 1
    assert all(item["id"] != str(demo_attack.id) for item in list_response.json()["items"])
    assert detail_response.status_code == 404
    assert analytics_response.status_code == 200
    assert analytics_response.json()["total_attacks"] == len(seed_attacks) - 1


@pytest.mark.asyncio
async def test_get_attack_details_success(async_client, seed_attacks):
    target = seed_attacks[0]
    response = await async_client.get(f"/api/v1/attacks/{target.id}")
    assert response.status_code == 200
    data = response.json()

    assert data["id"] == str(target.id)
    assert data["source_ip"] == target.source_ip
    assert data["primary_category"] == target.primary_category
    assert data["severity_score"] == target.severity_score
    assert len(data["signatures"]) > 0
    assert data["signatures"][0]["signature_id"] == "SIG-RULE-00"


@pytest.mark.asyncio
async def test_get_attack_details_not_found(async_client):
    random_id = uuid.uuid4()
    response = await async_client.get(f"/api/v1/attacks/{random_id}")
    assert response.status_code == 404
    assert f"'{random_id}' not found" in response.json()["detail"]


@pytest.mark.asyncio
async def test_get_attack_details_invalid_uuid(async_client):
    response = await async_client.get("/api/v1/attacks/not-a-valid-uuid")
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_get_attack_signatures_endpoint(async_client, seed_attacks):
    target = seed_attacks[1]
    response = await async_client.get(f"/api/v1/attacks/{target.id}/signatures")
    assert response.status_code == 200
    sigs = response.json()
    assert isinstance(sigs, list)
    assert len(sigs) == 1
    assert sigs[0]["signature_id"] == "SIG-RULE-01"


@pytest.mark.asyncio
async def test_get_attack_signatures_not_found(async_client):
    random_id = uuid.uuid4()
    response = await async_client.get(f"/api/v1/attacks/{random_id}/signatures")
    assert response.status_code == 404
