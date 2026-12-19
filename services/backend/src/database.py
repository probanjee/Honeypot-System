"""
Database Connection & Session Management for VIGILANCE Backend (Phase 4)
Asynchronous SQLAlchemy 2.0 with asyncpg (PostgreSQL) and aiosqlite (isolated testing).
"""

from contextlib import asynccontextmanager
from typing import AsyncGenerator
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    async_sessionmaker,
    AsyncSession,
    AsyncEngine
)
from sqlalchemy.pool import StaticPool
import structlog

from .config import settings

logger = structlog.get_logger(__name__)


def create_engine_from_url(url: str) -> AsyncEngine:
    """
    Creates an AsyncEngine configured for production (PostgreSQL) or testing (SQLite).
    """
    if "sqlite" in url:
        return create_async_engine(
            url,
            connect_args={"check_same_thread": False},
            poolclass=StaticPool if ":memory:" in url else None,
            echo=False
        )

    return create_async_engine(
        url,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_pre_ping=True,
        pool_recycle=3600,
        echo=False
    )


engine: AsyncEngine = create_engine_from_url(settings.database_url)

async_session_factory = async_sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
    class_=AsyncSession
)


def get_session_factory():
    """Dependency providing the async sessionmaker factory."""
    return async_session_factory


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency that yields an asynchronous database session per request.
    Rolls back automatically on unhandled exceptions and guarantees session closure.
    """
    async with async_session_factory() as session:
        try:
            yield session
        except Exception as exc:
            await session.rollback()
            logger.error("database_session_rollback", error=str(exc))
            raise
        finally:
            await session.close()


async def check_db_health(session: AsyncSession) -> bool:
    """Probes database connectivity by running a lightweight ping query."""
    try:
        result = await session.execute(text("SELECT 1"))
        return result.scalar() == 1
    except Exception as exc:
        logger.warning("database_healthcheck_failed", error=str(exc))
        return False


async def init_db() -> None:
    """Creates missing tables, migrates provenance columns on existing DBs, and seeds ops defaults."""
    from .models.base import Base
    from .models import attack as _attack_models  # noqa: F401
    from .models import ops as _ops_models  # noqa: F401
    from .services.ops_seed import seed_ops_defaults

    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

            dialect = conn.dialect.name
            provenance_cols = [
                ("sensor_id", "VARCHAR(64) NOT NULL DEFAULT 'nowhere-intranet'"),
                ("source_origin", "VARCHAR(64) NOT NULL DEFAULT 'intranet-web'"),
                ("pipeline_mode", "VARCHAR(32) NOT NULL DEFAULT 'kafka'"),
            ]
            if dialect == "sqlite":
                rows = (await conn.execute(text("PRAGMA table_info(attacks)"))).fetchall()
                existing = {row[1] for row in rows}
                for col, ddl in provenance_cols:
                    if col not in existing:
                        await conn.execute(text(f"ALTER TABLE attacks ADD COLUMN {col} {ddl}"))
            elif dialect == "postgresql":
                for col, ddl in provenance_cols:
                    await conn.execute(text(f"ALTER TABLE attacks ADD COLUMN IF NOT EXISTS {col} {ddl}"))

        async with async_session_factory() as session:
            await seed_ops_defaults(session)
        logger.info("database_initialized_and_seeded")
    except Exception as exc:
        logger.warning("database_init_skipped_or_failed", error=str(exc))
