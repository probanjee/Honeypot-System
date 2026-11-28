import React, { useState } from 'react';
import { Header } from './components/layout/Header';
import { SummaryCards } from './components/analytics/SummaryCards';
import { SeverityCharts } from './components/analytics/SeverityCharts';
import { AttackGeoMap } from './components/map/AttackGeoMap';
import { AttackFiltersBar } from './components/attacks/AttackFilters';
import { LiveAttackFeed } from './components/attacks/LiveAttackFeed';
import { AttackDetailModal } from './components/attacks/AttackDetailModal';
import { useHealth } from './hooks/useHealth';
import { useAnalytics } from './hooks/useAnalytics';
import { useAttacks } from './hooks/useAttacks';
import { useSSEStream } from './hooks/useSSEStream';
import type { AttackListItem } from './types/attacks';

export const App: React.FC = () => {
  const { isBackendReachable, status: backendStatus, components: healthComponents, checkHealth } = useHealth();

  const {
    summary,
    windowOption,
    changeWindow,
    loading: analyticsLoading,
    error: analyticsError,
    lastUpdated,
    refresh: refreshAnalytics,
  } = useAnalytics('24h');

  const {
    attacks: historicalAttacks,
    filters,
    updateFilters,
    resetFilters,
    nextPage,
    prevPage,
    hasMore,
    canPrev,
    pageNumber,
    loading: attacksLoading,
    error: attacksError,
    refresh: refreshAttacks,
  } = useAttacks({ limit: 20 });

  const {
    liveAttacks,
    streamState,
    isPaused: isStreamPaused,
    togglePause: onTogglePause,
  } = useSSEStream(200);

  const [selectedAttack, setSelectedAttack] = useState<AttackListItem | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('vigilance_theme') as 'light' | 'dark') || 'dark';
  });

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('vigilance_theme', next);
      return next;
    });
  };

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([checkHealth(), refreshAnalytics(), refreshAttacks()]);
    setIsRefreshing(false);
  };

  const wasBackendReachable = React.useRef(isBackendReachable);
  React.useEffect(() => {
    if (!wasBackendReachable.current && isBackendReachable) {
      refreshAttacks();
    }
    wasBackendReachable.current = isBackendReachable;
  }, [isBackendReachable, refreshAttacks]);

  const combinedMapAttacks = React.useMemo(() => {
    const map = new Map<string, AttackListItem>();
    liveAttacks.forEach((a) => map.set(a.id, a));
    historicalAttacks.forEach((a) => {
      if (!map.has(a.id)) map.set(a.id, a);
    });
    return Array.from(map.values());
  }, [liveAttacks, historicalAttacks]);

  return (
    <div className="soc-shell">
      <Header
        backendReachable={isBackendReachable}
        backendStatus={backendStatus}
        databaseBackend={healthComponents.database?.backend}
        databaseStatus={healthComponents.database?.status}
        kafkaStatus={healthComponents.kafka?.status}
        streamStatus={streamState.status}
        lastUpdated={lastUpdated}
        isStreamPaused={isStreamPaused}
        onTogglePause={onTogglePause}
        onRefreshAll={handleRefreshAll}
        isRefreshing={isRefreshing}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <SummaryCards
        summary={summary}
        loading={analyticsLoading}
        error={analyticsError}
        windowOption={windowOption}
        onChangeWindow={changeWindow}
      />

      <div className="soc-analytics-grid">
        <AttackGeoMap
          attacks={combinedMapAttacks}
          onSelectAttack={(attack) => setSelectedAttack(attack)}
          theme={theme}
          loading={attacksLoading}
          error={attacksError}
          streamStatus={streamState.status}
        />
        <SeverityCharts summary={summary} loading={analyticsLoading} error={analyticsError} />
      </div>

      <LiveAttackFeed
        liveAttacks={liveAttacks}
        historicalAttacks={historicalAttacks}
        loading={attacksLoading}
        error={attacksError}
        isStreamPaused={isStreamPaused}
        streamStatus={streamState.status}
        hasMore={hasMore}
        canPrev={canPrev}
        pageNumber={pageNumber}
        onNextPage={nextPage}
        onPrevPage={prevPage}
        onSelectAttack={(attack) => setSelectedAttack(attack)}
        filterBar={
          <AttackFiltersBar
            filters={filters}
            onUpdateFilters={updateFilters}
            onResetFilters={resetFilters}
          />
        }
      />

      <AttackDetailModal
        attack={selectedAttack}
        onClose={() => setSelectedAttack(null)}
      />
    </div>
  );
};

export default App;
