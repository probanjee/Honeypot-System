

import { useState, useEffect, useCallback } from 'react';
import { ApiError, vigilanceApi } from '../services/api';

interface HealthComponent {
  status: string;
  backend?: string;
  pool_size?: number;
  active_subscribers?: number;
}

export interface HealthState {
  isBackendReachable: boolean;
  status: string;
  version: string;
  components: {
    database?: HealthComponent;
    kafka?: HealthComponent;
    event_broadcaster?: HealthComponent;
    [key: string]: HealthComponent | undefined;
  };
  lastChecked: Date | null;
  error: string | null;
}

export function useHealth(pollIntervalMs: number = 30000) {
  const [health, setHealth] = useState<HealthState>({
    isBackendReachable: false,
    status: 'UNKNOWN',
    version: '0.0.0',
    components: {},
    lastChecked: null,
    error: null,
  });

  const checkHealth = useCallback(async () => {
    try {
      const data = await vigilanceApi.getHealth();
      setHealth({
        isBackendReachable: true,
        status: data?.status ? data.status.toUpperCase() : 'UNKNOWN',
        version: data?.version || '1.0.0',
        components: (data?.components || {}) as HealthState['components'],
        lastChecked: new Date(),
        error: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend unreachable';
      if (err instanceof ApiError) {
        const payload = typeof err.data === 'object' && err.data !== null
          ? err.data as { status?: string; version?: string; components?: Record<string, HealthComponent> }
          : null;
        setHealth({
          isBackendReachable: true,
          status: payload?.status?.toUpperCase() || 'RESPONDING',
          version: payload?.version || '1.0.0',
          components: payload?.components || {},
          lastChecked: new Date(),
          error: msg,
        });
        return;
      }
      setHealth((prev) => ({
        ...prev,
        isBackendReachable: false,
        status: 'DOWN',
        components: {
          database: { status: 'unreachable', backend: prev.components.database?.backend || 'Database' },
          kafka: { status: 'unreachable' },
          event_broadcaster: { status: 'unreachable' },
        },
        lastChecked: new Date(),
        error: msg,
      }));
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, pollIntervalMs);
    return () => clearInterval(interval);
  }, [checkHealth, pollIntervalMs]);

  return {
    ...health,
    checkHealth,
  };
}
