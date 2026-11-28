import React from 'react';
import { AlertCircle } from 'lucide-react';
import type { SummaryAnalytics, TimeWindowOption } from '../../types/analytics';

interface SummaryCardsProps {
  summary: SummaryAnalytics | null;
  loading: boolean;
  error: string | null;
  windowOption: TimeWindowOption;
  onChangeWindow: (w: TimeWindowOption) => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({
  summary,
  loading,
  error,
  windowOption,
  onChangeWindow,
}) => {
  const criticalCount = summary?.severity_breakdown?.['CRITICAL'] || 0;
  const highCount = summary?.severity_breakdown?.['HIGH'] || 0;
  const highAndCritical = criticalCount + highCount;
  const metricsUnavailable = !summary && (loading || Boolean(error));
  const topCategory = summary?.top_categories?.[0]?.category || 'None yet';
  const topCategoryCount = summary?.top_categories?.[0]?.count || 0;

  return (
    <section style={{ marginBottom: '24px' }}>
      {/* Window Selector Toolbar */}
      <div className="soc-stat-toolbar">
        <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)' }}>
          Aggregation window
        </span>

        <div className="soc-segmented" role="tablist" aria-label="Analytics time window">
          {(['1h', '24h', '7d'] as TimeWindowOption[]).map((w) => (
            <button
              key={w}
              type="button"
              role="tab"
              aria-selected={windowOption === w}
              onClick={() => onChangeWindow(w)}
              className={`soc-seg-btn ${windowOption === w ? 'active' : ''}`}
            >
              {w === '1h' ? 'Last 1 Hour' : w === '24h' ? 'Last 24 Hours' : 'Last 7 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="soc-error-banner" style={{ marginBottom: '16px' }}>
          <AlertCircle size={16} strokeWidth={1.5} style={{ flexShrink: 0 }} />
          <span>Error loading analytical metrics: {error}</span>
        </div>
      )}

      {/* Stat Cards Row */}
      <div className="soc-stat-grid">
        <div className="soc-stat-card">
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Total attacks detected
          </div>
          <div
            className="mono"
            style={{
              fontSize: '28px',
              fontWeight: 500,
              lineHeight: 1,
              color: 'var(--text-primary)',
            }}
          >
            {metricsUnavailable ? '—' : (summary?.total_attacks ?? 0).toLocaleString()}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {metricsUnavailable ? (error ? 'Metrics unavailable' : 'Loading metrics') : `Selected ${windowOption} window`}
          </div>
        </div>

        <div className="soc-stat-card">
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            High &amp; critical severity
          </div>
          <div
            className="mono"
            style={{
              fontSize: '28px',
              fontWeight: 500,
              lineHeight: 1,
              color: highAndCritical > 0 ? 'var(--severity-critical)' : 'var(--text-primary)',
            }}
          >
            {metricsUnavailable ? '—' : highAndCritical.toLocaleString()}
          </div>
          <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {metricsUnavailable ? 'Severity breakdown unavailable' : `Critical ${criticalCount} · High ${highCount}`}
          </div>
        </div>

        <div className="soc-stat-card">
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Distinct source IPs
          </div>
          <div
            className="mono"
            style={{
              fontSize: '28px',
              fontWeight: 500,
              lineHeight: 1,
              color: 'var(--text-primary)',
            }}
          >
            {metricsUnavailable ? '—' : (summary?.distinct_sources_count ?? 0).toLocaleString()}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {metricsUnavailable ? 'Source count unavailable' : 'Unique origin network endpoints'}
          </div>
        </div>

        <div className="soc-stat-card">
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Top vector
          </div>
          <div
            className="mono"
            title={topCategory}
            style={{
              fontSize: topCategory.length > 14 ? '18px' : '22px',
              fontWeight: 500,
              lineHeight: 1.2,
              color: topCategoryCount > 0 ? 'var(--accent)' : 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {metricsUnavailable ? '—' : topCategory}
          </div>
          <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {metricsUnavailable ? 'Category data unavailable' : topCategoryCount > 0 ? `${topCategoryCount} detections` : 'No category logged'}
          </div>
        </div>
      </div>
    </section>
  );
};
