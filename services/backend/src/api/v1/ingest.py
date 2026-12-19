"""
Authenticated Direct HTTP Ingestion Endpoint (Kafka-less / Serverless Bridge).
Allows nowhere-intranet and synthetic probes to deliver validated RawAttackEvents
straight into the canonical DB and live SSE broadcast hub.
"""

import hmac
import ipaddress
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...database import get_db
from ...models.attack import Attack, AttackSignature
from ...models.ops import AuditLog
from ...schemas.attacks import AttackListItemResponse
from ...services.sse_broadcaster import SSEBroadcaster
from ..dependencies import get_event_broadcaster

router = APIRouter(tags=["Ingestion"])


class IngestRule(BaseModel):
    rule_id: str
    rule_name: str
    category: str
    weight: int = 10


class IngestSource(BaseModel):
    ip: str
    port: int = 0


class IngestDetection(BaseModel):
    severity_score: int = Field(ge=0, le=100)
    severity_level: Literal["INFORMATIONAL", "LOW", "MEDIUM", "HIGH", "CRITICAL"]
    matched_rules: List[IngestRule] = Field(default_factory=list)


class IngestRequest(BaseModel):
    method: str = "GET"
    path: str = "/"
    protocol: str = "HTTP/1.1"
    user_agent: Optional[str] = None


class IngestAttackPayload(BaseModel):
    event_id: uuid.UUID
    mongo_raw_id: str = Field(default_factory=lambda: uuid.uuid4().hex[:24])
    timestamp: Optional[datetime] = None
    source: IngestSource
    detection: IngestDetection
    request: IngestRequest
    sensor_id: str = Field(default="nowhere-intranet", max_length=64)
    source_origin: str = Field(default="intranet-web", max_length=64)
    pipeline_mode: str = Field(default="http-ingest", max_length=32)


def _classify_ip(ip_str: str) -> Dict[str, Any]:
    try:
        ip_obj = ipaddress.ip_address(ip_str.strip())
        is_private = ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved
    except ValueError:
        is_private = False

    if is_private:
        return {
            "is_private_ip": True,
            "geo_country": "Internal",
            "geo_country_code": "XX",
            "geo_city": "Private Network",
            "geo_latitude": None,
            "geo_longitude": None,
            "geoip_status": "PRIVATE_IP",
        }

    return {
        "is_private_ip": False,
        "geo_country": "Unknown",
        "geo_country_code": "XX",
        "geo_city": "Unknown",
        "geo_latitude": None,
        "geo_longitude": None,
        "geoip_status": "UNAVAILABLE",
    }


def _verify_sensor_secret(x_sensor_secret: Optional[str]) -> None:
    if not x_sensor_secret or not hmac.compare_digest(
        x_sensor_secret.encode("utf-8"),
        settings.sensor_ingest_secret.encode("utf-8"),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Sensor-Secret header",
        )


@router.post("/ingest", status_code=status.HTTP_201_CREATED, summary="Ingest Signed Sensor Event")
async def ingest_attack_event(
    payload: IngestAttackPayload,
    x_sensor_secret: Optional[str] = Header(None, alias="X-Sensor-Secret"),
    db: AsyncSession = Depends(get_db),
    broadcaster: SSEBroadcaster = Depends(get_event_broadcaster),
):
    _verify_sensor_secret(x_sensor_secret)

    now = datetime.now(timezone.utc)
    event_ts = payload.timestamp or now
    if event_ts.tzinfo is None:
        event_ts = event_ts.replace(tzinfo=timezone.utc)

    # Ensure ingested ID never collides with excluded `mongo_%` demo fixture prefix
    raw_id = payload.mongo_raw_id
    if raw_id.startswith("mongo_") or len(raw_id) < 4:
        raw_id = uuid.uuid4().hex[:24]

    geo = _classify_ip(payload.source.ip)
    primary_category = (
        payload.detection.matched_rules[0].category.upper()
        if payload.detection.matched_rules
        else "PROBING"
    )

    attack_values = {
        "id": payload.event_id,
        "mongo_raw_id": raw_id,
        "timestamp": event_ts,
        "ingested_at": now,
        "source_ip": payload.source.ip,
        "source_port": payload.source.port,
        "is_private_ip": geo["is_private_ip"],
        "http_method": payload.request.method[:10].upper(),
        "request_path": payload.request.path,
        "protocol": payload.request.protocol[:20],
        "primary_category": primary_category[:64],
        "severity_score": payload.detection.severity_score,
        "severity_level": payload.detection.severity_level,
        "user_agent": payload.request.user_agent,
        "detection_summary": {
            "matched_rule_count": len(payload.detection.matched_rules),
            "matched_rule_ids": [r.rule_id for r in payload.detection.matched_rules],
        },
        "processing_metadata": {
            "ingestion_service": "vigilance-backend-http-ingest",
            "ingestion_version": settings.service_version,
            "sensor_id": payload.sensor_id,
            "source_origin": payload.source_origin,
            "pipeline_mode": payload.pipeline_mode,
        },
        "geo_country": geo["geo_country"],
        "geo_country_code": geo["geo_country_code"],
        "geo_city": geo["geo_city"],
        "geo_latitude": Decimal(str(geo["geo_latitude"])) if geo["geo_latitude"] is not None else None,
        "geo_longitude": Decimal(str(geo["geo_longitude"])) if geo["geo_longitude"] is not None else None,
        "geoip_status": geo["geoip_status"],
        "sensor_id": payload.sensor_id,
        "source_origin": payload.source_origin,
        "pipeline_mode": payload.pipeline_mode,
        "schema_version": "1.0.0",
    }

    dialect = db.get_bind().dialect.name if db.get_bind() is not None else ""
    if dialect == "sqlite":
        stmt = sqlite_insert(Attack).values(**attack_values).on_conflict_do_nothing(index_elements=[Attack.id])
    else:
        stmt = pg_insert(Attack).values(**attack_values).on_conflict_do_nothing(index_elements=[Attack.id])

    result = await db.execute(stmt)
    if result.rowcount == 0:
        return {
            "status": "duplicate",
            "event_id": str(payload.event_id),
            "sensor_id": payload.sensor_id,
            "source_origin": payload.source_origin,
            "pipeline_mode": payload.pipeline_mode,
        }

    for rule in payload.detection.matched_rules:
        db.add(
            AttackSignature(
                id=uuid.uuid4(),
                attack_id=payload.event_id,
                signature_id=rule.rule_id[:64],
                rule_name=rule.rule_name[:255],
                category=rule.category[:64],
                weight=rule.weight,
                created_at=now,
            )
        )

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            timestamp=now,
            actor=payload.sensor_id,
            action=f"Event Ingested [{payload.detection.severity_level}]",
            target=f"{payload.request.method.upper()} {payload.request.path}"[:250],
            event_id=str(payload.event_id),
            source_ip=payload.source.ip[:64],
            result="INGESTED",
        )
    )

    await db.commit()

    persisted = (
        await db.execute(select(Attack).where(Attack.id == payload.event_id))
    ).scalar_one()
    sse_item = AttackListItemResponse.model_validate(persisted).model_dump(mode="json")
    delivered = await broadcaster.broadcast(sse_item)

    return {
        "status": "ingested",
        "event_id": str(payload.event_id),
        "sensor_id": payload.sensor_id,
        "source_origin": payload.source_origin,
        "pipeline_mode": payload.pipeline_mode,
        "persisted_at": now.isoformat(),
        "sse_subscribers_notified": delivered,
    }
