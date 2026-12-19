import React, { useState } from 'react';
import {
  Radio,
  History,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Inbox,
  AlertCircle,
} from 'lucide-react';
import type { AttackListItem } from '../../types/attacks';
import type { LiveAttackEvent, SSEConnectionStatus } from '../../types/stream';

interface LiveAttackFeedProps {
  liveAttacks: LiveAttackEvent[];
  historicalAttacks: AttackListItem[];
  loading: boolean;
  error: string | null;
  isStreamPaused: boolean;
  streamStatus?: SSEConnectionStatus;
  hasMore: boolean;
  canPrev: boolean;
  pageNumber: number;
  onNextPage: () => void;
  onPrevPage: () => void;
  onSelectAttack: (attack: AttackListItem) => void;
  filterBar?: React.ReactNode;
}

export const LiveAttackFeed: React.FC<LiveAttackFeedProps> = ({
  liveAttacks,
  historicalAttacks,
  loading,
  error,
  isStreamPaused,
  streamStatus = 'INITIALIZING',
  hasMore,
  canPrev,
  pageNumber,
  onNextPage,
  onPrevPage,
  onSelectAttack,
  filterBar,
}) => {
  const [selectedTab, setSelectedTab] = useState<'live' | 'history' | null>(null);
  const activeTab: 'live' | 'history' =
    selectedTab ?? (liveAttacks.length > 0 || historicalAttacks.length === 0 ? 'live' : 'history');

  const displayedAttacks = activeTab === 'live' ? liveAttacks : historicalAttacks;
  const liveEmptyState = isStreamPaused
    ? {
        title: 'Live feed is paused',
        description: 'Resume the feed to receive new detections.',
      }
    : streamStatus === 'CONNECTED'
      ? {
          title: 'No live detections yet',
          description: 'The stream is connected and waiting for the first event.',
        }
      : ['INITIALIZING', 'CONNECTING', 'RECONNECTING'].includes(streamStatus)
        ? {
            title: 'Connecting to live telemetry',
            description: 'New detections will appear here when the stream connects.',
          }
        : {
            title: 'Live stream unavailable',
            description: 'Check the browser SSE connection status above.',
          };

  const formatTimestamp = (ts: string) => {
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return ts;
    }
  };

  return (
    <section className="soc-panel" style={{ overflow: 'hidden' }}>
      {/* Header & Feed Mode Switcher */}
      <div className="soc-panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div className="soc-panel-title">Threat activity stream</div>

          <div className="soc-segmented">
            <button
              type="button"
              onClick={() => setSelectedTab('live')}
              className={`soc-seg-btn ${activeTab === 'live' ? 'active' : ''}`}
            >
              <Radio size={14} strokeWidth={1.5} />
              <span>Live Stream</span>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>
                {liveAttacks.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTab('history')}
              className={`soc-seg-btn ${activeTab === 'history' ? 'active' : ''}`}
            >
              <History size={14} strokeWidth={1.5} />
              <span>Historical Query</span>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>
                {historicalAttacks.length}
              </span>
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {activeTab === 'live' && isStreamPaused && (
            <span
              className="mono"
              style={{
                fontSize: '12px',
                color: 'var(--status-warning)',
                padding: '4px 8px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(229, 169, 60, 0.3)',
              }}
            >
              Feed paused — buffering incoming events
            </span>
          )}

          {activeTab === 'history' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Page {pageNumber}
              </span>
              <button
                type="button"
                onClick={onPrevPage}
                disabled={!canPrev || loading}
                className="soc-btn soc-btn-sm"
                title="Previous page"
              >
                <ChevronLeft size={14} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={onNextPage}
                disabled={!hasMore || loading}
                className="soc-btn soc-btn-sm"
                title="Next page"
              >
                <ChevronRight size={14} strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Optional Embedded Filter Toolbar */}
      {filterBar}

      {/* Error State */}
      {activeTab === 'history' && error && (
        <div
          style={{
            padding: '12px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            color: 'var(--severity-critical)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
          }}
        >
          <AlertCircle size={16} strokeWidth={1.5} style={{ flexShrink: 0 }} />
          <span>Error retrieving attack records: {error}</span>
        </div>
      )}

      {/* Attack Table */}
      <div style={{ overflowX: 'auto', maxHeight: '520px', overflowY: 'auto' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            textAlign: 'left',
            fontSize: '13px',
          }}
        >
          <thead>
            <tr
              style={{
                borderBottom: '1px solid var(--border-subtle)',
                color: 'var(--text-muted)',
                fontSize: '12px',
                fontWeight: 500,
                background: 'var(--bg-table-header)',
                position: 'sticky',
                top: 0,
                zIndex: 10,
              }}
            >
              <th style={{ padding: '12px 20px', fontWeight: 500 }}>Time</th>
              <th style={{ padding: '12px 16px', fontWeight: 500 }}>Severity</th>
              <th style={{ padding: '12px 16px', fontWeight: 500 }}>Source IP</th>
              <th style={{ padding: '12px 16px', fontWeight: 500 }}>Source</th>
              <th style={{ padding: '12px 16px', fontWeight: 500 }}>Geo location</th>
              <th style={{ padding: '12px 16px', fontWeight: 500 }}>Target request</th>
              <th style={{ padding: '12px 16px', fontWeight: 500 }}>Attack vector</th>
              <th style={{ padding: '12px 20px', fontWeight: 500, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && displayedAttacks.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)' }}
                >
                  Loading attack telemetry
                </td>
              </tr>
            ) : displayedAttacks.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)' }}
                >
                  <div role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <Inbox size={24} strokeWidth={1.5} color="var(--text-muted)" />
                    <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)' }}>
                      {activeTab === 'live'
                        ? liveEmptyState.title
                        : error
                          ? 'Attack history is unavailable'
                          : 'No matching historical events'}
                    </span>
                    <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {activeTab === 'live'
                        ? liveEmptyState.description
                        : error
                          ? 'Check the REST API connection above and refresh the history query.'
                          : 'Adjust the filters or time range to broaden the query results.'}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              displayedAttacks.map((attack) => {
                const isLive = 'is_live' in attack && Boolean((attack as LiveAttackEvent).is_live);
                return (
                  <tr
                    key={attack.id}
                    onClick={() => onSelectAttack(attack)}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      transition: 'background-color 150ms var(--ease)',
                      backgroundColor: isLive ? 'var(--accent-tint)' : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = isLive
                        ? 'var(--accent-tint)'
                        : 'transparent';
                    }}
                  >
                    <td className="mono" style={{ padding: '12px 20px', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {isLive && (
                          <span
                            title="Live event"
                            style={{
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              backgroundColor: 'var(--status-healthy)',
                              display: 'inline-block',
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <span>{formatTimestamp(attack.timestamp)}</span>
                      </div>
                    </td>

                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                      <span className={`badge-severity ${attack.severity_level}`}>
                        {attack.severity_level} ({attack.severity_score})
                      </span>
                    </td>

                    <td className="mono" style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                          {attack.source_ip}
                        </span>
                        {attack.is_private_ip && (
                          <span
                            style={{
                              fontSize: '11px',
                              padding: '2px 6px',
                              borderRadius: 'var(--radius-xs)',
                              background: 'var(--bg-raised)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            RFC1918
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span
                          className="mono"
                          style={{
                            fontSize: '11px',
                            color: attack.source_origin === 'admin-probe'
                              ? 'var(--severity-high)'
                              : 'var(--text-secondary)',
                          }}
                        >
                          {attack.source_origin || 'intranet-web'}
                        </span>
                        <span
                          className="mono"
                          style={{ fontSize: '11px', color: 'var(--text-muted)' }}
                          title={`Event ID: ${attack.id} | Sensor: ${attack.sensor_id || 'nowhere-intranet'}`}
                        >
                          {attack.id.slice(0, 8)}
                        </span>
                      </div>
                    </td>

                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {attack.is_private_ip ? (
                        <span style={{ color: 'var(--text-muted)' }}>Internal network</span>
                      ) : attack.geoip_status === 'UNAVAILABLE' ? (
                        <span style={{ color: 'var(--text-muted)' }}>GeoIP unavailable</span>
                      ) : attack.geo_country_code && attack.geo_country_code !== 'XX' ? (
                        `${attack.geo_city}, ${attack.geo_country_code}`
                      ) : (
                        'Unknown'
                      )}
                    </td>

                    <td
                      className="mono"
                      style={{
                        padding: '12px 16px',
                        maxWidth: '260px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <span style={{ color: 'var(--text-primary)', fontWeight: 500, marginRight: '8px' }}>
                        {attack.http_method}
                      </span>
                      <span style={{ color: 'var(--text-secondary)' }}>{attack.request_path}</span>
                    </td>

                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                      <span
                        className="mono"
                        style={{
                          fontSize: '12px',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-raised)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {attack.primary_category}
                      </span>
                    </td>

                    <td style={{ padding: '12px 20px', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAttack(attack);
                        }}
                        className="soc-btn soc-btn-sm"
                      >
                        <span>Details</span>
                        <ExternalLink size={12} strokeWidth={1.5} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
