import React from 'react';
import { Sun, Moon } from 'lucide-react';

interface ThemeToggleProps {
  theme: 'light' | 'dark';
  onToggle: () => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onToggle }) => {
  const isLight = theme === 'light';

  return (
    <button
      onClick={onToggle}
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label="Toggle light and dark theme"
      title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      className="soc-segmented"
      style={{
        cursor: 'pointer',
        height: '32px',
        padding: '3px',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          height: '24px',
          padding: '0 8px',
          borderRadius: 'var(--radius-xs)',
          fontSize: '12px',
          fontWeight: 500,
          background: !isLight ? 'var(--bg-surface)' : 'transparent',
          color: !isLight ? 'var(--text-primary)' : 'var(--text-muted)',
          border: !isLight ? '1px solid var(--border-strong)' : '1px solid transparent',
        }}
      >
        <Moon size={13} strokeWidth={1.5} />
        <span>Dark</span>
      </span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          height: '24px',
          padding: '0 8px',
          borderRadius: 'var(--radius-xs)',
          fontSize: '12px',
          fontWeight: 500,
          background: isLight ? 'var(--bg-surface)' : 'transparent',
          color: isLight ? 'var(--text-primary)' : 'var(--text-muted)',
          border: isLight ? '1px solid var(--border-strong)' : '1px solid transparent',
        }}
      >
        <Sun size={13} strokeWidth={1.5} />
        <span>Light</span>
      </span>
    </button>
  );
};
