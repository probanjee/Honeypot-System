import React from 'react';
import {
  RefreshCw,
  Pause,
  Play,
  ExternalLink,
} from 'lucide-react';
import type { SSEConnectionStatus } from '../../types/stream';
import { ThemeToggle } from './ThemeToggle';
import { VigilanceLogo } from './VigilanceLogo';

interface HeaderProps {
  backendReachable: boolean;
  backendStatus?: string;
  databaseBackend?: string;
  databaseStatus?: string;
  kafkaStatus?: string;
  streamStatus: SSEConnectionStatus;
  lastUpdated: Date | null;
  isStreamPaused: boolean;
  onTogglePause: () => void;
  onRefreshAll: () => void;
  isRefreshing?: boolean;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  backendReachable,
  backendStatus = 'UNKNOWN',
  databaseBackend = 'Database',
  databaseStatus = 'unknown',
  kafkaStatus = 'unknown',
  streamStatus,
  lastUpdated,
  isStreamPaused,
  onTogglePause,
  onRefreshAll,
  isRefreshing = false,
  theme = 'dark',
  onToggleTheme,
}) => {
  const formatTime = (date: Date | null) => {
    if (!date) return 'Never';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const dependencyConnection = (value?: string) => {
    if (!value || value.toLowerCase() === 'unknown') return 'CONNECTING';
    const normalized = value.toLowerCase();
    if (normalized === 'unreachable') return 'UNREACHABLE';
    return normalized === 'healthy' ? 'CONNECTED' : 'DISCONNECTED';
  };
  const restConnection = backendStatus === 'UNKNOWN'
    ? 'CONNECTING'
    : backendReachable
      ? 'CONNECTED'
      : 'DISCONNECTED';
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const intranetUrl =
    (import.meta.env.VITE_INTRANET_URL || '').trim() ||
    (import.meta.env.DEV || isLocalHost
      ? 'http://localhost:3000/'
      : 'https://owhere-esports-portal.vercel.app/');
  const adminPortalUrl =
    (import.meta.env.VITE_ADMIN_PORTAL_URL || '').trim() ||
    (import.meta.env.DEV || isLocalHost
      ? 'http://localhost:3001/'
      : 'https://honeypot-system-rho.vercel.app/');
  const isDemoMode = String(import.meta.env.VITE_DEMO_MODE || '').toLowerCase() === 'true';

  return (
    <header className="soc-header">
      <div className="soc-brand">
        <VigilanceLogo size={28} theme={theme} />
        <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h1 className="soc-brand-title">VIGILANCE</h1>
          {isDemoMode && (
            <span
              className="mono"
              style={{
                fontSize: '10px',
                padding: '2px 6px',
                borderRadius: 'var(--radius-xs)',
                background: 'var(--bg-raised)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              Read-only demo
            </span>
          )}
        </div>
          <p className="soc-brand-sub">Nowhere Esports threat telemetry</p>
        </div>
      </div>

      <div className="soc-telemetry-strip">
        <div className="soc-telemetry-item">
          <span>REST API:</span>
          <span className={`status-dot ${restConnection}`} />
          <span className="mono" style={{ color: 'var(--text-primary)' }}>
            {restConnection === 'DISCONNECTED' ? 'UNREACHABLE' : restConnection}
          </span>
        </div>

        <span className="soc-telemetry-divider" aria-hidden="true" />

        <div className="soc-telemetry-item">
          <span>{databaseBackend}:</span>
          <span className={`status-dot ${dependencyConnection(databaseStatus)}`} />
          <span className="mono" style={{ color: 'var(--text-primary)' }}>
            {dependencyConnection(databaseStatus)}
          </span>
        </div>

        <span className="soc-telemetry-divider" aria-hidden="true" />

        <div className="soc-telemetry-item">
          <span>Kafka:</span>
          <span className={`status-dot ${dependencyConnection(kafkaStatus)}`} />
          <span className="mono" style={{ color: 'var(--text-primary)' }}>
            {dependencyConnection(kafkaStatus)}
          </span>
        </div>

        <span className="soc-telemetry-divider" aria-hidden="true" />

        <div className="soc-telemetry-item">
          <span>Browser SSE:</span>
          <span className={`status-dot ${streamStatus}`} />
          <span className="mono" style={{ color: 'var(--text-primary)' }}>
            {streamStatus}
          </span>
        </div>

        <span className="soc-telemetry-divider" aria-hidden="true" />

        <div className="soc-telemetry-item">
          <span style={{ color: 'var(--text-muted)' }}>Updated:</span>
          <span className="mono" style={{ color: 'var(--text-secondary)' }}>
            {formatTime(lastUpdated)}
          </span>
        </div>
      </div>

      <div className="soc-header-actions">
        <a
          href={intranetUrl}
          target="_blank"
          rel="noreferrer"
          className="soc-btn"
          title="Open Nowhere Esports Portal"
        >
          <span>NC Intranet</span>
          <ExternalLink size={14} strokeWidth={1.5} color="var(--text-muted)" />
        </a>

        <a
          href={adminPortalUrl}
          target="_blank"
          rel="noreferrer"
          className="soc-btn"
          title="Open Admin Operations Console"
        >
          <span>Admin Ops</span>
          <ExternalLink size={14} strokeWidth={1.5} color="var(--text-muted)" />
        </a>

        {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} />}

        <button
          type="button"
          onClick={onTogglePause}
          className={`soc-btn ${isStreamPaused ? 'soc-btn-primary' : ''}`}
          title={isStreamPaused ? 'Resume live updates' : 'Pause live updates'}
        >
          {isStreamPaused ? (
            <>
              <Play size={14} strokeWidth={1.5} />
              <span>Resume Feed</span>
            </>
          ) : (
            <>
              <Pause size={14} strokeWidth={1.5} />
              <span>Pause Feed</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onRefreshAll}
          disabled={isRefreshing}
          className="soc-btn"
          title="Refresh analytics and attack history"
        >
          <RefreshCw
            size={14}
            strokeWidth={1.5}
            className={isRefreshing ? 'spin-icon' : ''}
          />
          <span>Refresh</span>
        </button>
      </div>
    </header>
  );
};
