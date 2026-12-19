/**
 * VIGILANCE Nowhere Esports Intranet - REST API Routes
 * Proxies canonical shared operations data from services/backend with
 * unified fallback fixtures when running offline or in unit tests.
 */

import { Router, Request, Response } from 'express';
import {
  FALLBACK_TOURNAMENTS,
  FALLBACK_STAFF,
  fetchSharedOps,
  getOperatorUsername,
  redactStaffList,
  requireOpsAuth,
  type CanonicalTournament,
  type CanonicalStaffMember,
} from '../services/opsClient.js';

export const apiRouter = Router();

export const MOCK_API_TOURNAMENTS = FALLBACK_TOURNAMENTS;

function filterTournaments(list: CanonicalTournament[], gameFilter: string, statusFilter: string): CanonicalTournament[] {
  let out = list;
  if (gameFilter && gameFilter !== 'all') {
    out = out.filter(
      (t) =>
        t.game.toLowerCase().includes(gameFilter) ||
        (t.game_slug && t.game_slug.toLowerCase() === gameFilter)
    );
  }
  if (statusFilter && statusFilter !== 'all') {
    const normalized =
      statusFilter === 'live_now' || statusFilter === 'active' ? 'live' : statusFilter;
    out = out.filter((t) => t.status.toLowerCase() === normalized);
  }
  return out;
}

// GET /api/v1/tournaments - List canonical tournaments
apiRouter.get('/v1/tournaments', async (req: Request, res: Response) => {
  const gameFilter = ((req.query.game as string) || '').toLowerCase().trim();
  const statusFilter = ((req.query.status as string) || '').toLowerCase().trim();

  const qs = new URLSearchParams();
  if (gameFilter && gameFilter !== 'all') qs.set('game', gameFilter);
  if (statusFilter && statusFilter !== 'all') {
    qs.set('status', statusFilter === 'live_now' || statusFilter === 'active' ? 'LIVE' : statusFilter.toUpperCase());
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const remote = await fetchSharedOps<{ status: string; count: number; data: CanonicalTournament[] }>(
    `/tournaments${suffix}`
  );

  if (remote.ok && remote.data?.data) {
    res.json({
      status: 'success',
      source: 'shared-backend',
      count: remote.data.data.length,
      data: remote.data.data,
    });
    return;
  }

  const list = filterTournaments(FALLBACK_TOURNAMENTS, gameFilter, statusFilter);
  res.json({
    status: 'success',
    source: 'fallback-snapshot',
    count: list.length,
    data: list,
  });
});

// GET /api/v1/tournaments/:id - Single tournament detail
apiRouter.get('/v1/tournaments/:id', async (req: Request, res: Response) => {
  const remote = await fetchSharedOps<{ status: string; data: CanonicalTournament }>(
    `/tournaments/${encodeURIComponent(String(req.params.id))}`
  );
  if (remote.ok && remote.data?.data) {
    res.json({ status: 'success', source: 'shared-backend', data: remote.data.data });
    return;
  }
  if (remote.status === 404) {
    res.status(404).json({
      status: 'error',
      error: 'TournamentNotFound',
      message: `No tournament found with identifier '${req.params.id}'`,
    });
    return;
  }

  const tournament = FALLBACK_TOURNAMENTS.find((t) => t.id === req.params.id);
  if (!tournament) {
    res.status(404).json({
      status: 'error',
      error: 'TournamentNotFound',
      message: `No tournament found with identifier '${req.params.id}'`,
    });
    return;
  }
  res.json({
    status: 'success',
    source: 'fallback-snapshot',
    data: tournament,
  });
});

// POST /api/v1/tournaments - Create tournament (Decoy API trap stays 401)
apiRouter.post('/v1/tournaments', (_req: Request, res: Response) => {
  res.status(401).json({
    status: 'error',
    error: 'AuthenticationRequired',
    message: 'Bearer authorization token with tournament:write scope is required.',
  });
});

// GET /api/v1/staff - List staff (redacted unless authenticated operator)
apiRouter.get('/v1/staff', async (req: Request, res: Response) => {
  const isOperator = Boolean(getOperatorUsername(req));
  const remote = await fetchSharedOps<{ status: string; redacted?: boolean; data: CanonicalStaffMember[] }>(
    '/staff',
    { asOperator: isOperator }
  );
  if (remote.ok && remote.data?.data) {
    res.json({
      status: 'success',
      source: 'shared-backend',
      redacted: !isOperator,
      count: remote.data.data.length,
      data: remote.data.data,
    });
    return;
  }

  const list = redactStaffList(FALLBACK_STAFF, isOperator);
  res.json({
    status: 'success',
    source: 'fallback-snapshot',
    redacted: !isOperator,
    count: list.length,
    data: list,
  });
});

// GET /api/v1/staff/:id - Single staff detail (redacted unless authenticated operator)
apiRouter.get('/v1/staff/:id', async (req: Request, res: Response) => {
  const isOperator = Boolean(getOperatorUsername(req));
  const remote = await fetchSharedOps<{ status: string; data: CanonicalStaffMember[] }>(
    '/staff',
    { asOperator: isOperator }
  );
  const pool = remote.ok && remote.data?.data ? remote.data.data : redactStaffList(FALLBACK_STAFF, isOperator);
  const member = pool.find((s) => s.id === req.params.id);
  if (!member) {
    res.status(404).json({
      status: 'error',
      error: 'StaffNotFound',
      message: `Staff member '${req.params.id}' does not exist in roster.`,
    });
    return;
  }
  res.json({
    status: 'success',
    redacted: !isOperator,
    data: member,
  });
});

// Operator-authenticated proxy endpoints for /control
apiRouter.post('/v1/ops/tournaments', requireOpsAuth, async (req: Request, res: Response) => {
  const remote = await fetchSharedOps('/tournaments', {
    method: 'POST',
    body: req.body,
    asOperator: true,
  });
  if (!remote.ok) {
    res.status(remote.status || 502).json({
      status: 'error',
      message: remote.error || 'Shared backend unavailable.',
    });
    return;
  }
  res.status(201).json(remote.data);
});

apiRouter.patch('/v1/ops/tournaments/:id/status', requireOpsAuth, async (req: Request, res: Response) => {
  const remote = await fetchSharedOps(`/tournaments/${encodeURIComponent(String(req.params.id))}/status`, {
    method: 'PATCH',
    body: req.body || {},
    asOperator: true,
  });
  if (!remote.ok) {
    res.status(remote.status || 502).json({
      status: 'error',
      message: remote.error || 'Shared backend unavailable.',
    });
    return;
  }
  res.json(remote.data);
});

apiRouter.post('/v1/ops/servers/:id/restart', requireOpsAuth, async (req: Request, res: Response) => {
  const remote = await fetchSharedOps(`/servers/${encodeURIComponent(String(req.params.id))}/restart`, {
    method: 'POST',
    asOperator: true,
  });
  if (!remote.ok) {
    res.status(remote.status || 502).json({
      status: 'error',
      message: remote.error || 'Shared backend unavailable.',
    });
    return;
  }
  res.json(remote.data);
});
