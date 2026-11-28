import React, { useState } from 'react';
import { Filter, Search, RotateCcw } from 'lucide-react';
import type { AttackFilters, SeverityLevel } from '../../types/attacks';

interface AttackFiltersProps {
  filters: AttackFilters;
  onUpdateFilters: (newFilters: Partial<AttackFilters>) => void;
  onResetFilters: () => void;
}

export const AttackFiltersBar: React.FC<AttackFiltersProps> = ({
  filters,
  onUpdateFilters,
  onResetFilters,
}) => {
  const [ipInput, setIpInput] = useState(filters.source_ip || '');
  const [countryInput, setCountryInput] = useState(filters.country || '');
  const [sigInput, setSigInput] = useState(filters.signature || '');

  const handleIpSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateFilters({ source_ip: ipInput.trim() || undefined });
  };

  const handleCountryChange = (val: string) => {
    const clean = val.toUpperCase().slice(0, 2);
    setCountryInput(clean);
    onUpdateFilters({ country: clean || undefined });
  };

  const handleReset = () => {
    setIpInput('');
    setCountryInput('');
    setSigInput('');
    onResetFilters();
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        padding: '12px 20px',
        background: 'var(--bg-deep)',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      {/* Left: Filter Controls */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: 'var(--text-muted)',
            marginRight: '4px',
          }}
          aria-hidden="true"
        >
          <Filter size={15} strokeWidth={1.5} />
        </span>

        <select
          aria-label="Filter by severity"
          value={filters.severity || ''}
          onChange={(e) =>
            onUpdateFilters({ severity: (e.target.value as SeverityLevel) || undefined })
          }
          className="soc-input"
          style={{ minWidth: '140px' }}
        >
          <option value="">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
          <option value="INFORMATIONAL">Informational</option>
        </select>

        <form onSubmit={handleIpSearch} style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              aria-label="Filter by source IP"
              placeholder="Search source IP"
              value={ipInput}
              onChange={(e) => setIpInput(e.target.value)}
              className="soc-input mono"
              style={{ paddingRight: '32px', width: '180px' }}
            />
            <button
              type="submit"
              aria-label="Submit source IP filter"
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: 0,
              }}
            >
              <Search size={14} strokeWidth={1.5} />
            </button>
          </div>
        </form>

        <input
          type="text"
          aria-label="Filter by country code"
          placeholder="Country (DE)"
          value={countryInput}
          maxLength={2}
          onChange={(e) => handleCountryChange(e.target.value)}
          className="soc-input mono"
          style={{ width: '124px' }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <label
            htmlFor="minScoreInput"
            style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
          >
            Min score
          </label>
          <input
            id="minScoreInput"
            type="number"
            min={0}
            max={100}
            placeholder="0"
            value={filters.min_score !== undefined ? filters.min_score : ''}
            onChange={(e) => {
              const val = e.target.value ? parseInt(e.target.value, 10) : undefined;
              onUpdateFilters({ min_score: val });
            }}
            className="soc-input mono"
            style={{ width: '68px' }}
          />
        </div>

        <input
          type="text"
          aria-label="Filter by signature ID"
          placeholder="Signature ID"
          value={sigInput}
          onChange={(e) => {
            setSigInput(e.target.value);
            onUpdateFilters({ signature: e.target.value.trim() || undefined });
          }}
          className="soc-input mono"
          style={{ width: '148px' }}
        />
      </div>

      {/* Right: Sort & Reset */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <select
          aria-label="Sort order"
          value={filters.sort || 'desc'}
          onChange={(e) => onUpdateFilters({ sort: e.target.value as 'desc' | 'asc' })}
          className="soc-input"
        >
          <option value="desc">Newest first</option>
          <option value="asc">Oldest first</option>
        </select>

        <select
          aria-label="Page size"
          value={filters.limit || 20}
          onChange={(e) => onUpdateFilters({ limit: parseInt(e.target.value, 10) })}
          className="soc-input"
        >
          <option value={10}>10 / page</option>
          <option value={20}>20 / page</option>
          <option value={50}>50 / page</option>
        </select>

        <button type="button" onClick={handleReset} className="soc-btn" title="Reset all filters">
          <RotateCcw size={14} strokeWidth={1.5} />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
};
