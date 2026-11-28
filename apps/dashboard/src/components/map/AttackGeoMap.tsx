/**
 * Geographic Attack Map
 * Visualizes approximate GeoIP attack locations using Leaflet & CartoDB tiles.
 * Only plots real non-private coordinates; never fabricates locations.
 */

import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Info, MapPinOff } from 'lucide-react';
import type { AttackListItem } from '../../types/attacks';
import type { SSEConnectionStatus } from '../../types/stream';

interface AttackGeoMapProps {
  attacks: AttackListItem[];
  onSelectAttack?: (attack: AttackListItem) => void;
  theme?: 'light' | 'dark';
  loading?: boolean;
  error?: string | null;
  streamStatus?: SSEConnectionStatus;
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: '#e5484d',
  HIGH: '#e5953c',
  MEDIUM: '#c9b43b',
  LOW: '#4cc38a',
  INFORMATIONAL: '#5b9bd5',
};

export const AttackGeoMap: React.FC<AttackGeoMapProps> = ({
  attacks,
  onSelectAttack,
  theme = 'dark',
  loading = false,
  error = null,
  streamStatus = 'INITIALIZING',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayersRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const validGeoAttacks = useMemo(
    () =>
      attacks.filter((a) => {
        if (a.is_private_ip) return false;
        if (a.geo_latitude === null || a.geo_longitude === null) return false;
        const lat = Number(a.geo_latitude);
        const lon = Number(a.geo_longitude);
        return !isNaN(lat) && !isNaN(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
      }),
    [attacks]
  );

  const plottedCount = validGeoAttacks.length;
  const hasNoAttackEvents = attacks.length === 0;
  const hasOnlyPrivateSources = attacks.length > 0 && attacks.every((attack) => attack.is_private_ip);

  let emptyStateTitle = 'No public GeoIP locations';
  let emptyStateDescription = 'GeoIP coordinates are missing for the loaded events. Check the enrichment service status.';

  if (loading && hasNoAttackEvents) {
    emptyStateTitle = 'Loading attack origins';
    emptyStateDescription = 'Recent telemetry is being loaded from the attack archive.';
  } else if (error && hasNoAttackEvents) {
    emptyStateTitle = 'Attack history is unavailable';
    emptyStateDescription = 'Check the REST API connection above. The map will update when the service responds.';
  } else if (hasNoAttackEvents && streamStatus === 'CONNECTED') {
    emptyStateTitle = 'No attack events received yet';
    emptyStateDescription = 'The map will populate when an event with a public GeoIP location arrives.';
  } else if (hasNoAttackEvents && ['INITIALIZING', 'CONNECTING', 'RECONNECTING'].includes(streamStatus)) {
    emptyStateTitle = 'Connecting to live telemetry';
    emptyStateDescription = 'Public GeoIP origins will appear here after the stream connects and events arrive.';
  } else if (hasNoAttackEvents) {
    emptyStateTitle = 'Live telemetry is disconnected';
    emptyStateDescription = 'Check the browser SSE status above. The map will update after the stream reconnects.';
  } else if (hasOnlyPrivateSources) {
    emptyStateDescription = 'All loaded events use private network addresses and are intentionally excluded from the map.';
  }

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [20, 0],
        zoom: 2,
        minZoom: 2,
        maxZoom: 12,
        zoomControl: true,
        attributionControl: false,
      });

      tileLayersRef.current = L.layerGroup().addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
        tileLayersRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const tileGroup = tileLayersRef.current;
    if (!tileGroup) return;

    tileGroup.clearLayers();

    const cartoKey = import.meta.env.VITE_CARTO_API_KEY || 'cb1_54jp_1_3545f77ce8554eefb8ed91dc';
    const isLight = theme === 'light';

    if (cartoKey) {
      const tilePath = isLight ? 'rastertiles/voyager' : 'dark_all';
      L.tileLayer(`https://{s}.basemaps.cartocdn.com/${tilePath}/{z}/{x}/{y}.png?key=${cartoKey}`, {
        maxZoom: 19,
        subdomains: 'abcd',
        attribution: '&copy; CARTO &copy; OpenStreetMap contributors',
      }).addTo(tileGroup);
    } else if (isLight) {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(tileGroup);
    } else {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 }
      ).addTo(tileGroup);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 }
      ).addTo(tileGroup);
    }
  }, [theme]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markersLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const bounds = L.latLngBounds([]);
    const strokeCol = theme === 'light' ? '#ffffff' : '#141415';

    validGeoAttacks.forEach((attack) => {
      const lat = Number(attack.geo_latitude);
      const lon = Number(attack.geo_longitude);
      const color = SEVERITY_COLORS[attack.severity_level] || '#e5394f';
      const radius = Math.max(6, Math.min(13, 6 + (attack.severity_score / 100) * 7));

      const marker = L.circleMarker([lat, lon], {
        radius,
        fillColor: color,
        color: strokeCol,
        weight: 1.5,
        opacity: 0.95,
        fillOpacity: 0.8,
      });

      const popupHtml = `
        <div style="font-family: var(--font-sans); padding: 4px; min-width: 210px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
            <span class="mono" style="font-weight: 500; color: var(--text-primary); font-size: 13px;">${attack.source_ip}</span>
            <span style="background: ${color}; color: #141415; font-weight: 500; font-size: 11px; padding: 2px 6px; border-radius: 4px;">
              ${attack.severity_level} (${attack.severity_score})
            </span>
          </div>
          <div style="font-size: 12px; color: var(--text-secondary); line-height: 1.5;">
            <div>Location: ${attack.geo_city}, ${attack.geo_country} (${attack.geo_country_code})</div>
            <div>Vector: ${attack.primary_category}</div>
            <div class="mono" style="font-size: 12px; color: var(--text-primary); margin-top: 2px;">${attack.http_method} ${attack.request_path}</div>
            <div class="mono" style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">
              ${new Date(attack.timestamp).toUTCString()}
            </div>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);

      if (onSelectAttack) {
        marker.on('click', () => {
          onSelectAttack(attack);
        });
      }

      layerGroup.addLayer(marker);
      bounds.extend([lat, lon]);
    });

    if (validGeoAttacks.length > 0 && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 6 });
    }
  }, [validGeoAttacks, onSelectAttack, theme]);

  return (
    <div
      className="soc-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        height: '100%',
      }}
    >
      <div className="soc-panel-header">
        <div className="soc-panel-title">Global Attack Surface</div>
        <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          {plottedCount} plotted
        </span>
      </div>

      <div style={{ position: 'relative', flex: 1, minHeight: '340px' }}>
        <div
          ref={mapContainerRef}
          style={{
            height: '100%',
            minHeight: '340px',
            width: '100%',
            backgroundColor: 'var(--bg-deep)',
          }}
        />

        {plottedCount === 0 && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: 'absolute',
              inset: 'auto 16px 16px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 16px',
              textAlign: 'left',
              zIndex: 400,
              pointerEvents: 'none',
            }}
          >
            <MapPinOff size={18} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                {emptyStateTitle}
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                {emptyStateDescription}
              </p>
            </div>
          </div>
        )}
      </div>

      <div
        style={{
          padding: '12px 20px',
          background: 'var(--bg-deep)',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '8px',
          fontSize: '12px',
          color: 'var(--text-muted)',
        }}
      >
        <Info size={14} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <span>
          Plotted locations are approximate regional GeoIP resolutions derived from public routing tables. RFC 1918 private IPs are bypassed to avoid misleading geographic markers.
        </span>
      </div>
    </div>
  );
};
