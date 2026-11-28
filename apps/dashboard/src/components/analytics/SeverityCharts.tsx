import React from 'react';
import type { SummaryAnalytics } from '../../types/analytics';

interface SeverityChartsProps {
  summary: SummaryAnalytics | null;
  loading: boolean;
  error?: string | null;
}

const SEVERITY_CONFIG: Array<{ key: string; label: string; color: string }> = [
  { key: 'CRITICAL', label: 'Critical', color: 'var(--severity-critical)' },
  { key: 'HIGH', label: 'High', color: 'var(--severity-high)' },
  { key: 'MEDIUM', label: 'Medium', color: 'var(--severity-medium)' },
  { key: 'LOW', label: 'Low', color: 'var(--severity-low)' },
  { key: 'INFORMATIONAL', label: 'Info', color: 'var(--severity-info)' },
];

export const SeverityCharts: React.FC<SeverityChartsProps> = ({ summary, loading, error = null }) => {
  const total = summary?.total_attacks || 0;
  const metricsUnavailable = !summary && (loading || Boolean(error));
  const breakdown = summary?.severity_breakdown || {};
  const topCategories = summary?.top_categories?.slice(0, 5) || [];

  const severityRows = SEVERITY_CONFIG.map((cfg) => {
    const count = breakdown[cfg.key] || 0;
    const share = total > 0 ? (count / total) * 100 : 0;
    return {
      ...cfg,
      count,
      share,
      percentage: share.toFixed(1),
    };
  });

  const maxCategoryCount =
    topCategories.length > 0 ? Math.max(...topCategories.map((c) => c.count), 1) : 1;

  return (
    <div
      className="soc-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div className="soc-panel-header">
        <div className="soc-panel-title">Severity &amp; vector breakdown</div>
        <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          {metricsUnavailable ? '— events' : `${total.toLocaleString()} events`}
        </span>
      </div>

      <div
        className="soc-panel-body"
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '24px',
          flex: 1,
        }}
      >
        {/* Part 1: Severity Share Bar + Table */}
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)' }}>
              Severity distribution
            </span>
          </div>

          {loading && !summary ? (
            <div style={{ padding: '24px 0', color: 'var(--text-muted)', fontSize: '13px' }} role="status">
              Loading severity metrics
            </div>
          ) : error && !summary ? (
            <div style={{ padding: '24px 0', color: 'var(--text-muted)', fontSize: '13px' }} role="status">
              Severity metrics are unavailable. Check the REST API connection above.
            </div>
          ) : (
            <>
              {/* Single Proportional Stacked Share Bar */}
              <div
                style={{
                  display: 'flex',
                  width: '100%',
                  height: '8px',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  background: 'var(--chart-track)',
                  gap: total > 0 ? '2px' : 0,
                  marginBottom: '12px',
                }}
                aria-hidden="true"
              >
                {total > 0 &&
                  severityRows.map((row) =>
                    row.count > 0 ? (
                      <div
                        key={row.key}
                        style={{
                          width: `${row.share}%`,
                          height: '100%',
                          backgroundColor: row.color,
                        }}
                      />
                    ) : null
                  )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {severityRows.map((row) => (
                  <div
                    key={row.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '13px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          backgroundColor: row.color,
                          display: 'inline-block',
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                    </div>
                    <div className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                      <span>{metricsUnavailable ? '—' : row.count.toLocaleString()}</span>
                      <span style={{ color: 'var(--text-muted)', marginLeft: '8px' }}>
                        {metricsUnavailable ? '—' : `${row.percentage}%`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Part 2: Ranked Attack Categories */}
        <div style={{ paddingTop: '16px', borderTop: '1px solid var(--border-subtle)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)' }}>
              Top attack vectors
            </span>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>By frequency</span>
          </div>

          {loading && !summary ? (
            <div style={{ padding: '16px 0', color: 'var(--text-muted)', fontSize: '13px' }} role="status">
              Loading categories
            </div>
          ) : error && !summary ? (
            <div style={{ padding: '16px 0', color: 'var(--text-muted)', fontSize: '13px' }} role="status">
              Attack vectors are unavailable until analytics reconnect.
            </div>
          ) : topCategories.length === 0 ? (
            <div style={{ padding: '16px 0', color: 'var(--text-muted)', fontSize: '13px' }}>
              No classified attack categories yet
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {topCategories.map((cat, idx) => {
                const widthPercent = Math.max(4, (cat.count / maxCategoryCount) * 100);
                return (
                  <div key={cat.category} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '12px',
                      }}
                    >
                      <span className="mono" style={{ color: 'var(--text-primary)' }}>
                        {cat.category}
                      </span>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>
                        {cat.count.toLocaleString()}
                      </span>
                    </div>

                    <div
                      style={{
                        width: '100%',
                        height: '4px',
                        backgroundColor: 'var(--chart-track)',
                        borderRadius: '2px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${widthPercent}%`,
                          height: '100%',
                          backgroundColor: idx === 0 ? 'var(--accent)' : 'var(--text-muted)',
                          borderRadius: '2px',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
