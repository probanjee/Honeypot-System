"""
Canonical default seed data for tournaments, match servers, staff directory, and initial audit log.
Used idempotently on backend startup so all three applications share identical, consistent data.
"""

from datetime import datetime, timezone
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from ..models.ops import Tournament, MatchServer, StaffMember, AuditLog

TOKYO_BRACKET = {
    "quarterfinals": [
        {"teamA": "Nowhere Pro", "scoreA": 2, "teamB": "Sentinels", "scoreB": 1, "status": "FINAL"},
        {"teamA": "Fnatic", "scoreA": 2, "teamB": "Paper Rex", "scoreB": 0, "status": "FINAL"},
        {"teamA": "Team Liquid", "scoreA": 2, "teamB": "DRX", "scoreB": 1, "status": "FINAL"},
        {"teamA": "LOUD", "scoreA": 2, "teamB": "EDward Gaming", "scoreB": 1, "status": "FINAL"},
    ],
    "semifinals": [
        {"teamA": "Nowhere Pro", "scoreA": 2, "teamB": "Fnatic", "scoreB": 1, "status": "FINAL"},
        {"teamA": "Team Liquid", "scoreA": 2, "teamB": "LOUD", "scoreB": 1, "status": "FINAL"},
    ],
    "final": {
        "teamA": "Nowhere Pro",
        "scoreA": 2,
        "teamB": "Team Liquid",
        "scoreB": 1,
        "status": "LIVE",
        "note": "Map 4: Haven (In progress — first to 3 maps)",
    },
}

DEFAULT_TOURNAMENTS = [
    {
        "id": "trn-val-2026-inv",
        "title": "VALORANT Masters Tokyo: Champions Invitational",
        "game": "VALORANT",
        "game_slug": "valorant",
        "division": "VCT Global Circuit",
        "region": "APAC / Global",
        "format": "Double Elimination Bo3 / Bo5",
        "prize_usd": 500000,
        "prize_formatted": "$500,000 USD",
        "status": "LIVE",
        "teams_registered": 16,
        "current_match": "Grand Final: Nowhere Pro (2) vs Team Liquid (1)",
        "current_map": "Map 4: Haven [In Progress]",
        "viewers": "382,400",
        "accent_color": "#e5394f",
        "stream_video_id": "5W8f7m4X6lI",
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": "/images/banners/banner-valorant.jpg",
        "bracket_state": TOKYO_BRACKET,
    },
    {
        "id": "trn-bgmi-2026-bms",
        "title": "BGMI Pro Series (BMS) 2026: Season 1 Finals",
        "game": "BGMI",
        "game_slug": "bgmi",
        "division": "BMS Tier 1 India",
        "region": "India / South Asia",
        "format": "Battle Royale 16 Squads",
        "prize_usd": 120000,
        "prize_formatted": "₹1,00,00,000 INR ($120,000)",
        "status": "LIVE",
        "teams_registered": 32,
        "current_match": "Finals Day 3: Match 4 / 6 [Erangel]",
        "current_map": "Circle 5 • 8 Squads Left • Nowhere: 54 pts",
        "viewers": "254,100",
        "accent_color": "#d99b26",
        "stream_video_id": "y881t8ilMyc",
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": "/images/banners/banner-bgmi.jpg",
        "bracket_state": {},
    },
    {
        "id": "trn-ff-2026-ffws",
        "title": "Free Fire MAX World Series 2026: Spring Finals",
        "game": "Free Fire MAX",
        "game_slug": "freefire",
        "division": "APAC Mobile Circuit",
        "region": "Global / South Asia",
        "format": "Survival Battle Royale Bo8",
        "prize_usd": 150000,
        "prize_formatted": "$150,000 USD",
        "status": "REGISTRATION",
        "teams_registered": 19,
        "current_match": "APAC Qualifier Seeds Open (19/24 Slots)",
        "current_map": "Bermuda / Purgatory Rotation",
        "viewers": "0",
        "accent_color": "#f97316",
        "stream_video_id": "g2q6N_B9G5E",
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": "/images/banners/banner-freefire.jpg",
        "bracket_state": {},
    },
    {
        "id": "trn-efootball-2026-pro",
        "title": "eFootball Mobile Championship Pro",
        "game": "eFootball Mobile",
        "game_slug": "efootball",
        "division": "Global 1v1 Series",
        "region": "Global / Europe & Asia",
        "format": "64-Player Knockout Bo3",
        "prize_usd": 100000,
        "prize_formatted": "$100,000 USD",
        "status": "UPCOMING",
        "teams_registered": 64,
        "current_match": "Round of 64 Seeding Scheduled",
        "current_map": "Cross-region Online Qualifiers",
        "viewers": "0",
        "accent_color": "#58a6ff",
        "stream_video_id": "Vb1n1c3q_B0",
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": "/images/banners/banner-efootball.jpg",
        "bracket_state": {},
    },
    {
        "id": "trn-cs2-2026-clash",
        "title": "CS2 Premier Winter Major Cologne",
        "game": "Counter-Strike 2",
        "game_slug": "cs2",
        "division": "Tier 1 International",
        "region": "EU West / Cologne",
        "format": "Swiss Stage -> Single Elimination",
        "prize_usd": 1000000,
        "prize_formatted": "$1,000,000 USD",
        "status": "LIVE",
        "teams_registered": 16,
        "current_match": "Semifinal: Nowhere (16) vs FaZe Clan (12)",
        "current_map": "Decider: Mirage (Round 28)",
        "viewers": "516,700",
        "accent_color": "#30b868",
        "stream_video_id": "PkjC3a_u4u4",
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": None,
        "bracket_state": {},
    },
    {
        "id": "trn-apex-2026-s1",
        "title": "Apex Masters Spring Major 2026",
        "game": "Apex Legends",
        "game_slug": "apex",
        "division": "ALGS Partner Circuit",
        "region": "North America / EMEA",
        "format": "Match Point Finals (60 Pts)",
        "prize_usd": 250000,
        "prize_formatted": "$250,000 USD",
        "status": "LIVE",
        "teams_registered": 20,
        "current_match": "Match Point Finals: Storm Point (Match 5)",
        "current_map": "Nowhere: 64 pts (Match Point Eligible)",
        "viewers": "148,800",
        "accent_color": "#e5394f",
        "stream_video_id": "5W8f7m4X6lI",
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": None,
        "bracket_state": {},
    },
    {
        "id": "trn-codm-2026-world",
        "title": "Call of Duty: Warzone Global Gauntlet",
        "game": "Call of Duty",
        "game_slug": "cod",
        "division": "Global Invitational",
        "region": "Global / Americas",
        "format": "Custom Lobby 32 Trios",
        "prize_usd": 150000,
        "prize_formatted": "$150,000 USD",
        "status": "UPCOMING",
        "teams_registered": 32,
        "current_match": "Pre-Match Lobby Check-In",
        "current_map": "Al Mazrah • 32 Trios Ready",
        "viewers": "0",
        "accent_color": "#d99b26",
        "stream_video_id": None,
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": None,
        "bracket_state": {},
    },
    {
        "id": "trn-lol-2026-inv",
        "title": "League of Legends: Mid-Season Invitational",
        "game": "League of Legends",
        "game_slug": "lol",
        "division": "Global Championship",
        "region": "Global",
        "format": "Round Robin Playoff Bo5",
        "prize_usd": 750000,
        "prize_formatted": "$750,000 USD",
        "status": "REGISTRATION",
        "teams_registered": 12,
        "current_match": "Bracket Seeding & Roster Lock",
        "current_map": "Summoner's Rift",
        "viewers": "0",
        "accent_color": "#58a6ff",
        "stream_video_id": None,
        "stream_mode": "DEMO_HIGHLIGHT",
        "banner_image": None,
        "bracket_state": {},
    },
]

DEFAULT_SERVERS = [
    {
        "id": "NODE-FRA-01",
        "name": "Frankfurt CS2 Dedicated Cluster #01",
        "location": "Frankfurt, Germany",
        "game": "Counter-Strike 2",
        "ip": "194.154.78.12:27015",
        "tickrate": "128.0 Hz",
        "ping": "9ms",
        "cpu_load": "1.42 / 4.00",
        "cpu_percent": 35,
        "players": "10 / 10",
        "status": "ONLINE",
    },
    {
        "id": "NODE-DAL-02",
        "name": "Dallas Valorant Match Core #02",
        "location": "Dallas, TX, USA",
        "game": "VALORANT",
        "ip": "104.200.15.89:27016",
        "tickrate": "128.0 Hz",
        "ping": "14ms",
        "cpu_load": "2.10 / 4.00",
        "cpu_percent": 52,
        "players": "10 / 10",
        "status": "ONLINE",
    },
    {
        "id": "NODE-NRT-03",
        "name": "Tokyo Apex Compute Node #03",
        "location": "Tokyo, Japan",
        "game": "Apex Legends",
        "ip": "133.242.18.44:27017",
        "tickrate": "128.0 Hz",
        "ping": "18ms",
        "cpu_load": "3.45 / 4.00",
        "cpu_percent": 86,
        "players": "60 / 60",
        "status": "ONLINE",
    },
    {
        "id": "NODE-GRU-04",
        "name": "Sao Paulo Regional Node #04",
        "location": "Sao Paulo, Brazil",
        "game": "Counter-Strike 2",
        "ip": "177.18.99.120:27018",
        "tickrate": "128.0 Hz",
        "ping": "22ms",
        "cpu_load": "0.85 / 4.00",
        "cpu_percent": 21,
        "players": "10 / 10",
        "status": "ONLINE",
    },
]

DEFAULT_STAFF = [
    {
        "id": "stf-001",
        "name": "Marcus Kane",
        "role": "Head of Esports & Tournament Operations",
        "department": "Executive Operations",
        "email": "m.kane@nowhereesports.gg",
        "clearance": "LEVEL 5 (ROOT)",
        "badge": "NW-EXEC-001",
        "token_id": "YUBI-FIDO2-4812",
        "status": "Active",
    },
    {
        "id": "stf-002",
        "name": "Elena Rostova",
        "role": "Principal Anti-Cheat & Infrastructure Engineer",
        "department": "Server Engineering",
        "email": "e.rostova@nowhereesports.gg",
        "clearance": "LEVEL 4 (SYSADMIN)",
        "badge": "NW-ENG-042",
        "token_id": "YUBI-FIDO2-7390",
        "status": "Active",
    },
    {
        "id": "stf-003",
        "name": "Darius Thorne",
        "role": "Tournament Director — CS2 Division",
        "department": "Match Operations",
        "email": "d.thorne@nowhereesports.gg",
        "clearance": "LEVEL 3 (REFEREE)",
        "badge": "NW-OPS-118",
        "token_id": "YUBI-FIDO2-2154",
        "status": "Active",
    },
    {
        "id": "stf-004",
        "name": "Sarah Lin",
        "role": "Lead Broadcast & Production Engineer",
        "department": "Broadcast Ops",
        "email": "s.lin@nowhereesports.gg",
        "clearance": "LEVEL 3 (BROADCAST)",
        "badge": "NW-BC-029",
        "token_id": "YUBI-FIDO2-8643",
        "status": "Active",
    },
    {
        "id": "stf-005",
        "name": "Tomasz Novak",
        "role": "Network Operations & Bare-Metal Tech",
        "department": "NOC Infrastructure",
        "email": "t.novak@nowhereesports.gg",
        "clearance": "LEVEL 4 (INFRA)",
        "badge": "NW-NOC-088",
        "token_id": "YUBI-FIDO2-5907",
        "status": "Active",
    },
]


async def seed_ops_defaults(session: AsyncSession) -> None:
    """Seed canonical records idempotently whenever each table is empty."""
    now = datetime.now(timezone.utc)

    t_count = (await session.execute(select(func.count(Tournament.id)))).scalar_one()
    if t_count == 0:
        for item in DEFAULT_TOURNAMENTS:
            session.add(Tournament(**item, updated_at=now))

    s_count = (await session.execute(select(func.count(MatchServer.id)))).scalar_one()
    if s_count == 0:
        for item in DEFAULT_SERVERS:
            session.add(MatchServer(**item))

    st_count = (await session.execute(select(func.count(StaffMember.id)))).scalar_one()
    if st_count == 0:
        for item in DEFAULT_STAFF:
            session.add(StaffMember(**item))

    l_count = (await session.execute(select(func.count(AuditLog.id)))).scalar_one()
    if l_count == 0:
        session.add(
            AuditLog(
                id="log-init-001",
                timestamp=now,
                actor="SYSTEM",
                action="Canonical Ops Store Initialized",
                target="services/backend",
                source_ip="127.0.0.1",
                result="SUCCESS",
            )
        )

    await session.commit()
