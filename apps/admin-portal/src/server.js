import crypto from 'crypto';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';

const BACKEND_API_URL = (process.env.BACKEND_API_URL || (IS_PROD ? '' : 'http://127.0.0.1:8000')).replace(/\/$/, '');
const INTRANET_URL = (process.env.INTRANET_URL || (IS_PROD ? 'https://owhere-esports-portal.vercel.app' : 'http://localhost:3000')).replace(/\/$/, '');
const SOC_RADAR_URL = (process.env.SOC_RADAR_URL || (IS_PROD ? 'https://vigilance-soc-radar.vercel.app' : 'http://localhost:5173')).replace(/\/$/, '');
const OPS_API_SECRET = process.env.OPS_API_SECRET || 'dev-vigilance-ops-secret-change-in-prod';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-admin-portal-session-secret-change-in-prod';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'nowhere-ops-2026';
const SESSION_COOKIE = 'nw_admin_session';

const TOURNAMENT_STATUSES = ['UPCOMING', 'REGISTRATION', 'LIVE', 'PAUSED', 'COMPLETED'];

// Multi-environment path discovery for views and static assets (Vercel serverless + local)
let viewsDir = path.join(__dirname, 'views');
if (!fs.existsSync(viewsDir)) {
  const candidates = [
    path.join(process.cwd(), 'apps', 'admin-portal', 'src', 'views'),
    path.join(process.cwd(), 'src', 'views'),
    path.join(process.cwd(), 'views'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      viewsDir = c;
      break;
    }
  }
}
app.set('view engine', 'ejs');
app.set('views', viewsDir);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const staticCandidates = [
  path.join(__dirname, '../public'),
  path.join(__dirname, 'public'),
  path.join(process.cwd(), 'apps', 'admin-portal', 'public'),
  path.join(process.cwd(), 'public'),
];
for (const s of staticCandidates) {
  if (fs.existsSync(s)) {
    app.use(express.static(s));
  }
}

// HMAC-signed operator session helpers
function parseCookies(req) {
  const cookies = {};
  const header = req.headers.cookie;
  if (!header) return cookies;
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      cookies[k] = decodeURIComponent(v);
    }
  });
  return cookies;
}

function signSession(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + 8 * 60 * 60 * 1000 }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function getOperator(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!data.u || !data.exp || data.exp < Date.now()) return null;
    return data.u;
  } catch {
    return null;
  }
}

function requireOperator(req, res, next) {
  if (getOperator(req)) {
    next();
    return;
  }
  if (req.path.startsWith('/api/')) {
    res.status(401).json({
      success: false,
      error: 'AuthenticationRequired',
      message: 'Operator sign-in required via /login.',
    });
    return;
  }
  res.redirect('/login');
}

async function fetchBackend(endpoint, options = {}) {
  if (!BACKEND_API_URL || (process.env.NODE_ENV === 'test' && !process.env.BACKEND_API_URL)) {
    return { ok: false, status: 0, data: null, error: 'Backend API unavailable in offline/test mode' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 3000);
  try {
    const headers = { Accept: 'application/json' };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.asOperator && OPS_API_SECRET) headers['X-Ops-Secret'] = OPS_API_SECRET;
    const resp = await fetch(`${BACKEND_API_URL}${endpoint}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      return { ok: false, status: resp.status, data, error: data?.detail || `HTTP ${resp.status}` };
    }
    return { ok: true, status: resp.status, data };
  } catch (err) {
    return { ok: false, status: 0, data: null, error: err?.message || 'Network error' };
  } finally {
    clearTimeout(timer);
  }
}

async function getBackendHealth() {
  const r = await fetchBackend('/api/v1/health', { timeoutMs: 2000 });
  if (!r.ok) {
    return { reachable: false, status: 'UNREACHABLE', label: 'SOC unreachable', tone: 'danger' };
  }
  const s = String(r.data?.status || '').toLowerCase();
  if (s === 'healthy') {
    return { reachable: true, status: 'HEALTHY', label: 'Systems operational', tone: 'live' };
  }
  return { reachable: true, status: s.toUpperCase() || 'DEGRADED', label: 'Backend degraded', tone: 'warn' };
}

// Attach global locals (live health, auth state, cross-app links) on every request
app.use(async (req, res, next) => {
  const operatorUser = getOperator(req);
  res.locals.operatorUser = operatorUser;
  res.locals.isOperator = Boolean(operatorUser);
  res.locals.intranetUrl = INTRANET_URL;
  res.locals.socRadarUrl = SOC_RADAR_URL;
  res.locals.statuses = TOURNAMENT_STATUSES;
  if (req.path.startsWith('/css/') || req.path.startsWith('/images/') || req.path === '/api/health') {
    next();
    return;
  }
  res.locals.backendHealth = await getBackendHealth();
  next();
});

// Authentication routes
app.get('/login', (req, res) => {
  res.render('pages/login', {
    error: null,
    nextUrl: typeof req.query.next === 'string' && req.query.next.startsWith('/') ? req.query.next : '/',
  });
});

app.post('/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const nextUrl = typeof req.body.next === 'string' && req.body.next.startsWith('/') ? req.body.next : '/';
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = signSession(username);
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800`
    );
    res.redirect(nextUrl);
    return;
  }
  res.status(401).render('pages/login', {
    error: 'Invalid operator credentials.',
    nextUrl,
  });
});

app.post('/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.redirect('/login');
});

// 1. Command Deck Overview
app.get('/', async (req, res) => {
  const isOperator = Boolean(res.locals.isOperator);
  const [summaryRes, trnRes, srvRes] = await Promise.all([
    fetchBackend('/api/v1/ops/summary'),
    fetchBackend('/api/v1/ops/tournaments'),
    fetchBackend('/api/v1/ops/servers', { asOperator: isOperator }),
  ]);

  const tournaments = trnRes.ok && Array.isArray(trnRes.data?.data) ? trnRes.data.data : [];
  const servers = srvRes.ok && Array.isArray(srvRes.data?.data) ? srvRes.data.data : [];
  const summary = summaryRes.ok && summaryRes.data ? summaryRes.data : null;

  res.render('pages/index', {
    stats: {
      activeTournaments: summary?.active_tournaments ?? tournaments.filter((t) => t.status === 'LIVE').length,
      totalTournaments: summary?.total_tournaments ?? tournaments.length,
      onlineServers: summary?.online_servers ?? servers.filter((s) => s.status === 'ONLINE').length,
      totalServers: summary?.total_servers ?? servers.length,
      totalAttacks: summary?.total_attacks ?? 0,
      probesSent: summary?.total_probes ?? 0,
    },
    tournaments,
    servers,
    backendError: !trnRes.ok ? (trnRes.error || 'Shared backend unreachable') : null,
  });
});

// 2. Tournaments Controller
app.get('/tournaments', async (req, res) => {
  const trnRes = await fetchBackend('/api/v1/ops/tournaments');
  res.render('pages/tournaments', {
    tournaments: trnRes.ok && Array.isArray(trnRes.data?.data) ? trnRes.data.data : [],
    backendError: !trnRes.ok ? (trnRes.error || 'Shared backend unreachable') : null,
  });
});

app.post('/tournaments', requireOperator, async (req, res) => {
  const { title, game, region, prize_pool, format, status } = req.body;
  const r = await fetchBackend('/api/v1/ops/tournaments', {
    method: 'POST',
    asOperator: true,
    body: {
      title: title || 'New Tournament',
      game: game || 'Counter-Strike 2',
      region: region || 'Global',
      prize_pool: prize_pool || '$250,000 USD',
      format: format || 'Single Elimination',
      status: TOURNAMENT_STATUSES.includes(status) ? status : 'UPCOMING',
    },
  });
  if (!r.ok) {
    res.status(r.status || 502).send(`Failed to create tournament: ${r.error}`);
    return;
  }
  res.redirect('/tournaments');
});

app.post('/tournaments/:id/delete', requireOperator, async (req, res) => {
  await fetchBackend(`/api/v1/ops/tournaments/${encodeURIComponent(req.params.id)}`, {
    method: 'DELETE',
    asOperator: true,
  });
  res.redirect('/tournaments');
});

app.post('/api/tournaments/:id/toggle', requireOperator, async (req, res) => {
  const r = await fetchBackend(`/api/v1/ops/tournaments/${encodeURIComponent(req.params.id)}/status`, {
    method: 'PATCH',
    asOperator: true,
    body: req.body?.status ? { status: req.body.status } : {},
  });
  if (!r.ok) {
    res.status(r.status || 502).json({ success: false, error: r.error || 'Backend unavailable' });
    return;
  }
  res.json({
    success: true,
    newStatus: r.data.newStatus,
    activeTournaments: r.data.activeTournaments,
  });
});

app.patch('/api/tournaments/:id/status', requireOperator, async (req, res) => {
  const r = await fetchBackend(`/api/v1/ops/tournaments/${encodeURIComponent(req.params.id)}/status`, {
    method: 'PATCH',
    asOperator: true,
    body: req.body?.status ? { status: req.body.status } : {},
  });
  if (!r.ok) {
    res.status(r.status || 502).json({ success: false, error: r.error || 'Backend unavailable' });
    return;
  }
  res.json({
    success: true,
    newStatus: r.data.newStatus,
    activeTournaments: r.data.activeTournaments,
  });
});

// 3. Match Server Fleet
app.get('/servers', async (req, res) => {
  const srvRes = await fetchBackend('/api/v1/ops/servers', { asOperator: Boolean(res.locals.isOperator) });
  res.render('pages/servers', {
    servers: srvRes.ok && Array.isArray(srvRes.data?.data) ? srvRes.data.data : [],
    backendError: !srvRes.ok ? (srvRes.error || 'Shared backend unreachable') : null,
  });
});

app.post('/api/servers/restart', requireOperator, async (req, res) => {
  const { serverId } = req.body;
  const r = await fetchBackend(`/api/v1/ops/servers/${encodeURIComponent(serverId || '')}/restart`, {
    method: 'POST',
    asOperator: true,
  });
  if (!r.ok) {
    res.status(r.status || 502).json({ success: false, error: r.error || 'Backend unavailable' });
    return;
  }
  res.json({ success: true, serverId, lastCycledAt: r.data.last_cycled_at });
});

// 4. Security & Threat Simulator
app.get('/security', async (req, res) => {
  const summaryRes = await fetchBackend('/api/v1/ops/summary');
  res.render('pages/security', {
    probesSent: summaryRes.ok ? (summaryRes.data?.total_probes ?? 0) : 0,
    totalAttacks: summaryRes.ok ? (summaryRes.data?.total_attacks ?? 0) : 0,
  });
});

app.post('/api/security/probe', requireOperator, async (req, res) => {
  const vector = String(req.body?.vector || 'SQL_INJECTION');
  let targetUrl = `${INTRANET_URL}/api/v1/tournaments`;
  let method = 'GET';
  const headers = {
    'User-Agent': 'Nowhere-Admin-Probe-Simulator/1.0',
    'X-Attack-Simulation': 'admin-portal',
    'X-Probe-Ack': 'true',
  };
  let body = undefined;
  let rule = 'SIG-PROBE-001';
  let severity = 'HIGH';

  if (vector === 'SQL_INJECTION') {
    targetUrl = `${INTRANET_URL}/api/v1/tournaments?search=` + encodeURIComponent("'; DROP TABLE matches;--");
    rule = 'SIG-SQLI-001';
    severity = 'HIGH';
  } else if (vector === 'COMMAND_INJECTION') {
    targetUrl = `${INTRANET_URL}/exec`;
    method = 'POST';
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ cmd: '; cat /etc/passwd && whoami' });
    rule = 'SIG-RCE-001';
    severity = 'CRITICAL';
  } else if (vector === 'PATH_TRAVERSAL') {
    targetUrl = `${INTRANET_URL}/.env`;
    rule = 'SIG-TRAV-001';
    severity = 'MEDIUM';
  } else if (vector === 'BRUTE_FORCE') {
    targetUrl = `${INTRANET_URL}/admin/login`;
    method = 'POST';
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = 'username=admin&password=Password123!';
    rule = 'SIG-AUTH-001';
    severity = 'MEDIUM';
  }

  let upstreamStatus = 0;
  let eventId = null;
  let ingestStatus = 'failed';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const fetchOptions = { method, headers, signal: controller.signal };
      if (body) fetchOptions.body = body;
      const upstream = await fetch(targetUrl, fetchOptions);
      upstreamStatus = upstream.status;
      eventId = upstream.headers.get('x-vigilance-event-id');
      ingestStatus = upstream.headers.get('x-vigilance-ingest-status') || 'unconfirmed';
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    res.status(502).json({
      success: false,
      ingested: false,
      vector,
      error: `Failed to reach Nowhere Portal sensor (${INTRANET_URL}): ${err?.message || 'network error'}`,
    });
    return;
  }

  const ingested = ingestStatus === 'ingested' || ingestStatus === 'duplicate';
  await fetchBackend('/api/v1/ops/logs', {
    method: 'POST',
    asOperator: true,
    body: {
      actor: res.locals.operatorUser || 'SYS_ADMIN',
      action: `Synthetic Probe [${vector}]`,
      target: targetUrl,
      event_id: eventId,
      source_ip: 'admin-portal',
      result: ingested ? 'CAPTURED' : 'UNCONFIRMED',
    },
  });

  const summaryRes = await fetchBackend('/api/v1/ops/summary');
  res.status(ingested ? 200 : 502).json({
    success: ingested,
    ingested,
    ingestStatus,
    upstreamStatus,
    totalProbes: summaryRes.ok ? (summaryRes.data?.total_probes ?? null) : null,
    vector,
    rule,
    severity,
    eventId,
    vigilanceUrl: SOC_RADAR_URL,
  });
});

// 5. Personnel & Access (Redacted unless operator)
app.get('/personnel', async (req, res) => {
  const staffRes = await fetchBackend('/api/v1/ops/staff', { asOperator: Boolean(res.locals.isOperator) });
  res.render('pages/personnel', {
    staff: staffRes.ok && Array.isArray(staffRes.data?.data) ? staffRes.data.data : [],
    redacted: !res.locals.isOperator,
    backendError: !staffRes.ok ? (staffRes.error || 'Shared backend unreachable') : null,
  });
});

// 6. Audit Logs (Redacted unless operator)
app.get('/logs', async (req, res) => {
  const logsRes = await fetchBackend('/api/v1/ops/logs?limit=100', { asOperator: Boolean(res.locals.isOperator) });
  res.render('pages/logs', {
    logs: logsRes.ok && Array.isArray(logsRes.data?.data) ? logsRes.data.data : [],
    redacted: !res.locals.isOperator,
    backendError: !logsRes.ok ? (logsRes.error || 'Shared backend unreachable') : null,
  });
});

// Health API
app.get('/api/health', async (_req, res) => {
  const backend = await getBackendHealth();
  res.json({
    status: backend.reachable ? 'ONLINE' : 'DEGRADED',
    service: 'nowhere-admin-portal',
    port: PORT,
    backend,
    timestamp: new Date().toISOString(),
  });
});

export default app;

if (process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'test') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[NOWHERE_ADMIN_PORTAL] Admin Operations Portal live on http://localhost:${PORT}`);
    console.log(`[NOWHERE_ADMIN_PORTAL] Backend API: ${BACKEND_API_URL || 'unconfigured'}`);
    console.log(`[NOWHERE_ADMIN_PORTAL] Linked to Public Site: ${INTRANET_URL}`);
    console.log(`[NOWHERE_ADMIN_PORTAL] Linked to VIGILANCE SOC: ${SOC_RADAR_URL}`);
  });
}
