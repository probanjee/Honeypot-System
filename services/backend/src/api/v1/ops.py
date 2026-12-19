"""
Canonical Shared Operations API (/api/v1/ops/*).
Single source of truth for tournaments, match servers, staff directory, registrations, and audit logs.
Public GET routes redact sensitive infrastructure/PII fields unless valid X-Ops-Secret is provided.
"""

import hmac
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...database import get_db
from ...models.attack import Attack
from ...models.ops import AuditLog, MatchServer, StaffMember, TeamRegistration, Tournament
from ...repositories.attack_repo import _exclude_sample_data

router = APIRouter(prefix="/ops", tags=["Operations"])

TOURNAMENT_STATUS_CYCLE = ["UPCOMING", "REGISTRATION", "LIVE", "PAUSED", "COMPLETED"]
VALID_STATUSES = set(TOURNAMENT_STATUS_CYCLE)


def _is_operator(x_ops_secret: Optional[str]) -> bool:
    if not x_ops_secret:
        return False
    return hmac.compare_digest(
        x_ops_secret.encode("utf-8"),
        settings.ops_api_secret.encode("utf-8"),
    )


def _require_operator(x_ops_secret: Optional[str]) -> None:
    if not _is_operator(x_ops_secret):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Operator authorization required",
        )


def _serialize_tournament(t: Tournament) -> Dict[str, Any]:
    return {
        "id": t.id,
        "title": t.title,
        "game": t.game,
        "game_slug": t.game_slug,
        "division": t.division,
        "region": t.region,
        "format": t.format,
        "prize_usd": t.prize_usd,
        "prize_pool": t.prize_formatted,
        "prize_formatted": t.prize_formatted,
        "status": t.status,
        "status_label": t.status.replace("_", " ").title(),
        "teams_registered": t.teams_registered,
        "current_match": t.current_match,
        "current_map": t.current_map,
        "viewers": t.viewers,
        "accent_color": t.accent_color,
        "stream_video_id": t.stream_video_id,
        "stream_mode": t.stream_mode,
        "banner_image": t.banner_image,
        "bracket_state": t.bracket_state or {},
        "updated_at": t.updated_at.isoformat() if t.updated_at else None,
    }


def _serialize_server(s: MatchServer, include_private: bool) -> Dict[str, Any]:
    return {
        "id": s.id,
        "name": s.name,
        "location": s.location,
        "game": s.game,
        "ip": s.ip if include_private else "Private endpoint",
        "tickrate": s.tickrate,
        "ping": s.ping,
        "cpuLoad": s.cpu_load,
        "cpu_load": s.cpu_load,
        "cpuPercent": s.cpu_percent,
        "cpu_percent": s.cpu_percent,
        "players": s.players,
        "status": s.status,
        "last_cycled_at": s.last_cycled_at.isoformat() if s.last_cycled_at else None,
    }


def _serialize_staff(m: StaffMember, include_private: bool) -> Dict[str, Any]:
    return {
        "id": m.id,
        "name": m.name,
        "role": m.role,
        "department": m.department,
        "email": m.email if include_private else "Restricted",
        "clearance": m.clearance if include_private else "Staff",
        "badge": m.badge if include_private else "Redacted",
        "tokenId": m.token_id if include_private else "Redacted",
        "token_id": m.token_id if include_private else "Redacted",
        "status": m.status,
    }


class TournamentCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    game: str = Field(min_length=2, max_length=80)
    region: str = Field(default="Global", max_length=120)
    prize_pool: str = Field(default="$250,000 USD", max_length=120)
    format: str = Field(default="Double Elimination", max_length=120)
    division: str = Field(default="Pro Division", max_length=120)
    status: Literal["UPCOMING", "REGISTRATION", "LIVE", "PAUSED", "COMPLETED"] = "UPCOMING"


class TournamentStatusUpdate(BaseModel):
    status: Optional[Literal["UPCOMING", "REGISTRATION", "LIVE", "PAUSED", "COMPLETED"]] = None


class TeamRegistrationCreate(BaseModel):
    tournament_id: str = Field(min_length=1, max_length=64)
    game: str = Field(min_length=1, max_length=80)
    team_name: str = Field(min_length=1, max_length=160)
    region: str = Field(min_length=1, max_length=120)
    captain_tag: str = Field(min_length=1, max_length=120)
    contact_email: str = Field(min_length=3, max_length=160)
    roster_list: str = Field(default="", max_length=1000)


class AuditLogCreate(BaseModel):
    actor: str = Field(default="SYS_ADMIN", max_length=80)
    action: str = Field(min_length=1, max_length=200)
    target: str = Field(min_length=1, max_length=255)
    event_id: Optional[str] = Field(default=None, max_length=64)
    source_ip: str = Field(default="127.0.0.1", max_length=64)
    result: str = Field(default="SUCCESS", max_length=32)


@router.get("/summary", summary="Derived Operations & Security Summary KPIs")
async def get_ops_summary(db: AsyncSession = Depends(get_db)):
    active_t = (
        await db.execute(select(func.count(Tournament.id)).where(Tournament.status == "LIVE"))
    ).scalar_one()
    total_t = (await db.execute(select(func.count(Tournament.id)))).scalar_one()
    online_s = (
        await db.execute(select(func.count(MatchServer.id)).where(MatchServer.status == "ONLINE"))
    ).scalar_one()
    total_s = (await db.execute(select(func.count(MatchServer.id)))).scalar_one()
    total_attacks = (
        await db.execute(select(func.count(Attack.id)).where(_exclude_sample_data()))
    ).scalar_one()
    total_probes = (
        await db.execute(
            select(func.count(Attack.id)).where(
                _exclude_sample_data(),
                Attack.source_origin == "admin-probe",
            )
        )
    ).scalar_one()
    audit_count = (await db.execute(select(func.count(AuditLog.id)))).scalar_one()

    return {
        "active_tournaments": active_t,
        "total_tournaments": total_t,
        "online_servers": online_s,
        "total_servers": total_s,
        "total_attacks": total_attacks,
        "total_probes": total_probes,
        "audit_log_count": audit_count,
    }


@router.get("/tournaments", summary="List Canonical Tournaments")
async def list_tournaments(
    game: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    q: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Tournament)
    if game and game.upper() != "ALL":
        stmt = stmt.where(
            or_(
                Tournament.game.ilike(f"%{game}%"),
                Tournament.game_slug.ilike(f"%{game}%"),
            )
        )
    if status_filter and status_filter.upper() != "ALL":
        stmt = stmt.where(Tournament.status == status_filter.upper())
    if q:
        stmt = stmt.where(
            or_(
                Tournament.title.ilike(f"%{q}%"),
                Tournament.game.ilike(f"%{q}%"),
                Tournament.region.ilike(f"%{q}%"),
            )
        )
    rows = (await db.execute(stmt.order_by(Tournament.updated_at.desc(), Tournament.title.asc()))).scalars().all()
    data = [_serialize_tournament(t) for t in rows]
    return {"status": "success", "count": len(data), "data": data}


@router.get("/tournaments/{tournament_id}", summary="Get Single Tournament")
async def get_tournament(tournament_id: str, db: AsyncSession = Depends(get_db)):
    t = (await db.execute(select(Tournament).where(Tournament.id == tournament_id))).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")
    return {"status": "success", "data": _serialize_tournament(t)}


@router.post("/tournaments", status_code=status.HTTP_201_CREATED, summary="Create Tournament (Operator)")
async def create_tournament(
    payload: TournamentCreate,
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    _require_operator(x_ops_secret)
    digits = re.sub(r"[^0-9]", "", payload.prize_pool)
    prize_usd = int(digits) if digits else 0
    slug = re.sub(r"[^a-z0-9]+", "", payload.game.lower())[:12] or "esports"
    new_id = f"trn-{slug[:4]}-{uuid.uuid4().hex[:6]}"
    now = datetime.now(timezone.utc)

    t = Tournament(
        id=new_id,
        title=payload.title,
        game=payload.game,
        game_slug=slug,
        division=payload.division,
        region=payload.region,
        format=payload.format,
        prize_usd=prize_usd,
        prize_formatted=payload.prize_pool,
        status=payload.status,
        teams_registered=0,
        current_match="Schedule pending",
        current_map="TBD",
        viewers="0",
        accent_color="#e5394f",
        stream_mode="DEMO_HIGHLIGHT",
        updated_at=now,
    )
    db.add(t)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            timestamp=now,
            actor="SYS_ADMIN",
            action=f"Registered Tournament {new_id}",
            target=payload.title,
            source_ip="internal",
            result="SUCCESS",
        )
    )
    await db.commit()
    await db.refresh(t)
    return {"status": "success", "data": _serialize_tournament(t)}


@router.patch("/tournaments/{tournament_id}/status", summary="Transition Tournament Status (Operator)")
async def update_tournament_status(
    tournament_id: str,
    payload: TournamentStatusUpdate,
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    _require_operator(x_ops_secret)
    t = (await db.execute(select(Tournament).where(Tournament.id == tournament_id))).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    if payload.status:
        new_status = payload.status
    else:
        idx = TOURNAMENT_STATUS_CYCLE.index(t.status) if t.status in VALID_STATUSES else 0
        new_status = TOURNAMENT_STATUS_CYCLE[(idx + 1) % len(TOURNAMENT_STATUS_CYCLE)]

    now = datetime.now(timezone.utc)
    old_status = t.status
    t.status = new_status
    t.updated_at = now
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            timestamp=now,
            actor="SYS_ADMIN",
            action=f"Status {old_status} -> {new_status}",
            target=tournament_id,
            source_ip="internal",
            result="SUCCESS",
        )
    )
    await db.commit()
    active_count = (
        await db.execute(select(func.count(Tournament.id)).where(Tournament.status == "LIVE"))
    ).scalar_one()
    return {
        "status": "success",
        "newStatus": new_status,
        "activeTournaments": active_count,
        "data": _serialize_tournament(t),
    }


@router.delete("/tournaments/{tournament_id}", summary="Archive Tournament (Operator)")
async def delete_tournament(
    tournament_id: str,
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    _require_operator(x_ops_secret)
    t = (await db.execute(select(Tournament).where(Tournament.id == tournament_id))).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    title = t.title
    await db.delete(t)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            timestamp=datetime.now(timezone.utc),
            actor="SYS_ADMIN",
            action=f"Archived Tournament {tournament_id}",
            target=title,
            source_ip="internal",
            result="SUCCESS",
        )
    )
    await db.commit()
    return {"status": "success", "deleted": tournament_id}


@router.get("/servers", summary="List Match Server Fleet")
async def list_servers(
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    priv = _is_operator(x_ops_secret)
    rows = (await db.execute(select(MatchServer).order_by(MatchServer.id.asc()))).scalars().all()
    return {"status": "success", "redacted": not priv, "data": [_serialize_server(s, priv) for s in rows]}


@router.post("/servers/{server_id}/restart", summary="Cycle Match Server (Operator)")
async def restart_server(
    server_id: str,
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    _require_operator(x_ops_secret)
    srv = (await db.execute(select(MatchServer).where(MatchServer.id == server_id))).scalar_one_or_none()
    if not srv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server node not found")

    now = datetime.now(timezone.utc)
    srv.last_cycled_at = now
    srv.status = "ONLINE"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            timestamp=now,
            actor="SYS_ADMIN",
            action="128-Tick Cycle",
            target=server_id,
            source_ip="internal",
            result="SUCCESS",
        )
    )
    await db.commit()
    return {"status": "success", "serverId": server_id, "last_cycled_at": now.isoformat()}


@router.get("/staff", summary="List Staff Directory (Redacted unless Operator)")
async def list_staff(
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    priv = _is_operator(x_ops_secret)
    rows = (await db.execute(select(StaffMember).order_by(StaffMember.id.asc()))).scalars().all()
    return {"status": "success", "redacted": not priv, "data": [_serialize_staff(m, priv) for m in rows]}


@router.get("/logs", summary="List Persisted Audit Logs (Operator)")
async def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    priv = _is_operator(x_ops_secret)
    rows = (
        await db.execute(select(AuditLog).order_by(AuditLog.timestamp.desc()).limit(limit))
    ).scalars().all()
    data = [
        {
            "id": l.id,
            "time": l.timestamp.strftime("%Y-%m-%d %H:%M:%S") if l.timestamp else "",
            "timestamp": l.timestamp.isoformat() if l.timestamp else "",
            "user": l.actor if priv else "REDACTED",
            "actor": l.actor if priv else "REDACTED",
            "action": l.action,
            "target": l.target,
            "event_id": l.event_id,
            "ip": l.source_ip if priv else "Private",
            "result": l.result,
        }
        for l in rows
    ]
    return {"status": "success", "redacted": not priv, "data": data}


@router.post("/logs", status_code=status.HTTP_201_CREATED, summary="Append Audit Log Entry (Operator)")
async def append_audit_log(
    payload: AuditLogCreate,
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    _require_operator(x_ops_secret)
    entry = AuditLog(
        id=str(uuid.uuid4()),
        timestamp=datetime.now(timezone.utc),
        actor=payload.actor,
        action=payload.action,
        target=payload.target,
        event_id=payload.event_id,
        source_ip=payload.source_ip,
        result=payload.result,
    )
    db.add(entry)
    await db.commit()
    return {"status": "success", "id": entry.id}


@router.post("/registrations", status_code=status.HTTP_201_CREATED, summary="Register Team Roster")
async def create_registration(
    payload: TeamRegistrationCreate,
    db: AsyncSession = Depends(get_db),
):
    t = (
        await db.execute(select(Tournament).where(Tournament.id == payload.tournament_id))
    ).scalar_one_or_none()
    if t:
        t.teams_registered = (t.teams_registered or 0) + 1
        t.updated_at = datetime.now(timezone.utc)

    reg = TeamRegistration(
        id=str(uuid.uuid4()),
        tournament_id=payload.tournament_id,
        game=payload.game,
        team_name=payload.team_name,
        region=payload.region,
        captain_tag=payload.captain_tag,
        contact_email=payload.contact_email,
        roster_list=payload.roster_list,
        created_at=datetime.now(timezone.utc),
    )
    db.add(reg)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            timestamp=datetime.now(timezone.utc),
            actor=payload.captain_tag,
            action="Team Registered",
            target=f"{payload.team_name} -> {payload.tournament_id}",
            source_ip="public-form",
            result="SUCCESS",
        )
    )
    await db.commit()
    return {"status": "success", "registration_id": reg.id, "tournament_id": payload.tournament_id}


@router.get("/registrations", summary="List Team Registrations (Operator)")
async def list_registrations(
    x_ops_secret: Optional[str] = Header(None, alias="X-Ops-Secret"),
    db: AsyncSession = Depends(get_db),
):
    _require_operator(x_ops_secret)
    rows = (
        await db.execute(select(TeamRegistration).order_by(TeamRegistration.created_at.desc()).limit(200))
    ).scalars().all()
    return {
        "status": "success",
        "data": [
            {
                "id": r.id,
                "tournament_id": r.tournament_id,
                "game": r.game,
                "team_name": r.team_name,
                "region": r.region,
                "captain_tag": r.captain_tag,
                "contact_email": r.contact_email,
                "roster_list": r.roster_list,
                "created_at": r.created_at.isoformat() if r.created_at else "",
            }
            for r in rows
        ],
    }
