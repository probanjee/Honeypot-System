import React, { useEffect, useState } from 'react';
import {
  X,
  Server,
  Globe,
  Database,
  AlertOctagon,
} from 'lucide-react';
import type { AttackDetail, AttackListItem } from '../../types/attacks';
import { vigilanceApi } from '../../services/api';

interface AttackDetailModalProps {
  attack: AttackListItem | null;
  onClose: () => void;
}

export const AttackDetailModal: React.FC<AttackDetailModalProps> = ({ attack, onClose }) => {
  const [detail, setDetail] = useState<AttackDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attack) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [attack, onClose]);

  useEffect(() => {
    if (!attack) {
      setDetail(null);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);

    vigilanceApi
      .getAttackDetail(attack.id)
      .then((data) => {
        if (isMounted) setDetail(data);
      })
      .catch((err) => {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to fetch detailed record');
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [attack]);

  if (!attack) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--modal-backdrop)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="incidentDetailTitle"
        style={{
          width: '100%',
          maxWidth: '760px',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--bg-surface)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="soc-panel-header"
          style={{
            background: 'var(--bg-deep)',
            padding: '16px 20px',
          }}
        >
          <div>
            <h3 id="incidentDetailTitle" style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)' }}>
              Incident detail forensics
            </h3>
            <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              UUID: {attack.id}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className={`badge-severity ${attack.severity_level}`}>
              {attack.severity_level} ({attack.severity_score}/100)
            </span>
            <button
              type="button"
              onClick={onClose}
              className="soc-btn soc-btn-sm"
              aria-label="Close modal"
            >
              <X size={15} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {error && (
            <div className="soc-error-banner">
              Error retrieving detailed attributes: {error}
            </div>
          )}

          {/* Section 1: Network & Origin Metadata */}
          <div>
            <h4
              style={{
                fontSize: '13px',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Server size={15} strokeWidth={1.5} color="var(--text-muted)" />
              <span>Network &amp; ingress telemetry</span>
            </h4>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px',
                padding: '16px',
                background: 'var(--bg-deep)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Source IP address</span>
                <p className="mono" style={{ fontSize: '13px', fontWeight: 500, marginTop: '4px', color: 'var(--text-primary)' }}>
                  {attack.source_ip}:{attack.source_port}
                  {attack.is_private_ip && (
                    <span
                      style={{
                        marginLeft: '8px',
                        fontSize: '11px',
                        padding: '2px 6px',
                        borderRadius: 'var(--radius-xs)',
                        background: 'var(--bg-raised)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      RFC1918 Private
                    </span>
                  )}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Target honeypot ingress</span>
                <p className="mono" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {attack.http_method} {attack.request_path}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Detection timestamp</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {new Date(attack.timestamp).toUTCString()}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Canonical ingestion time</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {new Date(attack.ingested_at).toUTCString()}
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: GeoIP Location */}
          <div>
            <h4
              style={{
                fontSize: '13px',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Globe size={15} strokeWidth={1.5} color="var(--text-muted)" />
              <span>GeoIP routing intelligence</span>
            </h4>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '12px',
                padding: '16px',
                background: 'var(--bg-deep)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Country / region</span>
                <p style={{ fontSize: '13px', fontWeight: 500, marginTop: '4px', color: 'var(--text-primary)' }}>
                  {attack.geo_country} ({attack.geo_country_code || 'XX'})
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>City</span>
                <p style={{ fontSize: '13px', fontWeight: 500, marginTop: '4px', color: 'var(--text-primary)' }}>
                  {attack.geo_city || 'Unknown'}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Coordinates</span>
                <p className="mono" style={{ fontSize: '12px', marginTop: '4px', color: 'var(--text-secondary)' }}>
                  {attack.geo_latitude !== null && attack.geo_longitude !== null
                    ? `${Number(attack.geo_latitude).toFixed(4)}°, ${Number(attack.geo_longitude).toFixed(4)}°`
                    : 'Unavailable'}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>GeoIP status</span>
                <p
                  className="mono"
                  style={{
                    fontSize: '12px',
                    fontWeight: 500,
                    marginTop: '4px',
                    color: attack.geoip_status === 'ENRICHED' ? 'var(--status-healthy)' : 'var(--text-muted)',
                  }}
                >
                  {attack.geoip_status}
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Matched Signatures */}
          <div>
            <h4
              style={{
                fontSize: '13px',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <AlertOctagon size={15} strokeWidth={1.5} color="var(--text-muted)" />
              <span>
                Detection rules triggered (
                {detail?.signatures?.length ?? (detail?.detection_summary?.matched_rule_count ?? 1)})
              </span>
            </h4>

            {loading && !detail ? (
              <div style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '13px' }}>
                Loading signature associations
              </div>
            ) : detail?.signatures && detail.signatures.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {detail.signatures.map((sig) => (
                  <div
                    key={sig.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      background: 'var(--bg-deep)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-lg)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="mono" style={{ fontSize: '12px', fontWeight: 500, color: 'var(--accent)' }}>
                          {sig.signature_id}
                        </span>
                        <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                          {sig.rule_name}
                        </span>
                      </div>
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Category: {sig.category}
                      </span>
                    </div>

                    <div className="mono" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--severity-high)' }}>
                      +{sig.weight}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  padding: '12px 16px',
                  background: 'var(--bg-deep)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)',
                  fontSize: '13px',
                  color: 'var(--text-secondary)',
                }}
              >
                Primary vector: <span className="mono" style={{ color: 'var(--text-primary)' }}>{attack.primary_category}</span> (Score {attack.severity_score})
              </div>
            )}
          </div>

          {/* Section 4: Forensic Reference */}
          <div>
            <h4
              style={{
                fontSize: '13px',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Database size={15} strokeWidth={1.5} color="var(--text-muted)" />
              <span>Forensic evidence record</span>
            </h4>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px',
                padding: '16px',
                background: 'var(--bg-deep)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Event ID</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '4px', wordBreak: 'break-all' }}>
                  {detail?.id || attack.id}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sensor / origin</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '4px' }}>
                  {detail?.sensor_id || attack.sensor_id || 'nowhere-intranet'} / {detail?.source_origin || attack.source_origin || 'intranet-web'}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Pipeline mode</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {detail?.pipeline_mode || attack.pipeline_mode || 'kafka'}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>MongoDB raw ID</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '4px' }}>
                  {detail?.mongo_raw_id || 'Pending'}
                </p>
              </div>

              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Schema version</span>
                <p className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {detail?.schema_version || '1.0.0'}
                </p>
              </div>

              {detail?.user_agent && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>User-Agent</span>
                  <p className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', wordBreak: 'break-all' }}>
                    {detail.user_agent}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 20px',
            background: 'var(--bg-deep)',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button type="button" onClick={onClose} className="soc-btn">
            Close Panel
          </button>
        </div>
      </div>
    </div>
  );
};
