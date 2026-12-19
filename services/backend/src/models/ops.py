"""
Canonical Operations Models shared across Nowhere Esports Intranet, Admin Portal, and Vigilance.
"""

import uuid
from datetime import datetime
from typing import Any, Dict, Optional

from sqlalchemy import DateTime, Integer, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class Tournament(Base):
    __tablename__ = "tournaments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    game: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    game_slug: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    division: Mapped[str] = mapped_column(String(120), nullable=False, default="Pro Division")
    region: Mapped[str] = mapped_column(String(120), nullable=False, default="Global")
    format: Mapped[str] = mapped_column(String(120), nullable=False, default="Double Elimination")
    prize_usd: Mapped[int] = mapped_column(Integer, nullable=False, default=100000)
    prize_formatted: Mapped[str] = mapped_column(String(120), nullable=False, default="$100,000 USD")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="UPCOMING", index=True)
    teams_registered: Mapped[int] = mapped_column(Integer, nullable=False, default=16)
    current_match: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    current_map: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    viewers: Mapped[str] = mapped_column(String(40), nullable=False, default="0")
    accent_color: Mapped[str] = mapped_column(String(16), nullable=False, default="#e5394f")
    stream_video_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    stream_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="DEMO_HIGHLIGHT")
    banner_image: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    bracket_state: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=func.now())


class MatchServer(Base):
    __tablename__ = "match_servers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    game: Mapped[str] = mapped_column(String(80), nullable=False)
    ip: Mapped[str] = mapped_column(String(64), nullable=False)
    tickrate: Mapped[str] = mapped_column(String(32), nullable=False, default="128.0 Hz")
    ping: Mapped[str] = mapped_column(String(32), nullable=False, default="14ms")
    cpu_load: Mapped[str] = mapped_column(String(32), nullable=False, default="1.00 / 4.00")
    cpu_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    players: Mapped[str] = mapped_column(String(32), nullable=False, default="0 / 10")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ONLINE")
    last_cycled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class StaffMember(Base):
    __tablename__ = "staff_members"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    role: Mapped[str] = mapped_column(String(160), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(160), nullable=False)
    clearance: Mapped[str] = mapped_column(String(64), nullable=False)
    badge: Mapped[str] = mapped_column(String(64), nullable=False)
    token_id: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Active")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=func.now(), index=True)
    actor: Mapped[str] = mapped_column(String(80), nullable=False)
    action: Mapped[str] = mapped_column(String(200), nullable=False)
    target: Mapped[str] = mapped_column(String(255), nullable=False)
    event_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    source_ip: Mapped[str] = mapped_column(String(64), nullable=False, default="127.0.0.1")
    result: Mapped[str] = mapped_column(String(32), nullable=False, default="SUCCESS")


class TeamRegistration(Base):
    __tablename__ = "team_registrations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    tournament_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    game: Mapped[str] = mapped_column(String(80), nullable=False)
    team_name: Mapped[str] = mapped_column(String(160), nullable=False)
    region: Mapped[str] = mapped_column(String(120), nullable=False)
    captain_tag: Mapped[str] = mapped_column(String(120), nullable=False)
    contact_email: Mapped[str] = mapped_column(String(160), nullable=False)
    roster_list: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=func.now())
