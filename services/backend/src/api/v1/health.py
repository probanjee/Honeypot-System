"""
Health Check Route
Evaluates service liveness and upstream dependency health (PostgreSQL & Event Broadcaster).
"""

from datetime import datetime, timezone
import time
from fastapi import APIRouter, Depends, status, Response
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...database import get_db, check_db_health
from ...schemas.health import HealthResponse, ComponentHealth
from ..dependencies import get_event_broadcaster
from ...services.sse_broadcaster import SSEBroadcaster
from ...services.kafka_consumer import kafka_sse_consumer

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service and Dependency Health Check",
    description="Returns detailed health status of the API and its database connection."
)
async def get_health(
    response: Response,
    db: AsyncSession = Depends(get_db),
    broadcaster: SSEBroadcaster = Depends(get_event_broadcaster)
) -> HealthResponse:
    now = datetime.now(timezone.utc)
    components = {}

    # Probe the database bound to this request session so health reports the
    # actual driver in use (including SQLite in local development and tests).
    db_backend = db.get_bind().dialect.name
    db_backend_label = {
        "postgresql": "PostgreSQL",
        "sqlite": "SQLite",
    }.get(db_backend, db_backend.upper())
    start_t = time.perf_counter()
    is_db_healthy = await check_db_health(db)
    db_latency = (time.perf_counter() - start_t) * 1000.0

    if is_db_healthy:
        components["database"] = ComponentHealth(
            status="healthy",
            backend=db_backend_label,
            latency_ms=round(db_latency, 2),
            message=f"{db_backend_label} connection responsive"
        )
    else:
        components["database"] = ComponentHealth(
            status="unhealthy",
            backend=db_backend_label,
            latency_ms=round(db_latency, 2),
            message=f"{db_backend_label} ping query failed or timed out"
        )

    # Kafka health is based on the consumer's successful broker connection,
    # not merely on the retry task being alive.
    kafka_connected = kafka_sse_consumer.is_connected
    components["kafka"] = ComponentHealth(
        status="healthy" if kafka_connected else "unhealthy",
        message=("Kafka broker connection established" if kafka_connected
                 else "Kafka broker disconnected; reconnecting")
    )

    # Check SSE Broadcaster state
    broadcaster_running = getattr(broadcaster, "_running", True)
    components["event_broadcaster"] = ComponentHealth(
        status="healthy" if broadcaster_running else "degraded",
        message="In-memory SSE broadcast hub active"
    )

    # Determine overall status
    if not is_db_healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        overall_status = "unhealthy"
    elif not kafka_connected or not broadcaster_running:
        overall_status = "degraded"
    else:
        overall_status = "healthy"

    return HealthResponse(
        status=overall_status,
        service=settings.service_name,
        version=settings.service_version,
        timestamp=now,
        components=components
    )
