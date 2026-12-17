import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Box, Compass, Layers } from 'lucide-react';
import type { NetworkEdge, PublicIncident } from '../services/api';
import type { RoadNode, RouteOption } from '../types';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface TrafficMap2DProps {
  nodes: RoadNode[];
  edges: NetworkEdge[];
  incidents: PublicIncident[];
  routes?: RouteOption[];
  selectedRouteId?: string;
  originNode?: RoadNode | null;
  destinationNode?: RoadNode | null;
  heightClass?: string;
}

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_CENTER: [number, number] = [72.8686, 19.0653]; // Mumbai (BKC / Central)
const DEFAULT_ZOOM = 13.8;
const PITCH_3D = 55;
const BEARING_3D = -18;

const CORRIDOR_SOURCE = 'smartroute-corridors';
const ALT_ROUTES_SOURCE = 'smartroute-alt-routes';
const SELECTED_ROUTE_SOURCE = 'smartroute-selected-route';

function congestionColor(c: number): string {
  if (c >= 0.7) return '#EF4444';
  if (c >= 0.48) return '#F59E0B';
  return '#10B981';
}

function severityColor(sev: string): string {
  if (sev === 'critical') return '#EF4444';
  if (sev === 'high') return '#F97316';
  if (sev === 'medium') return '#F59E0B';
  return '#2563EB';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function TrafficMap2D({
  nodes,
  edges,
  incidents,
  routes = [],
  selectedRouteId,
  originNode,
  destinationNode,
  heightClass = 'h-[500px]',
}: TrafficMap2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [is3D, setIs3D] = useState(true);
  const [styleLoaded, setStyleLoaded] = useState(false);

  const is3DRef = useRef(is3D);
  is3DRef.current = is3D;

  const apply3DState = (map: maplibregl.Map, enable3D: boolean) => {
    try {
      const style = map.getStyle();
      for (const layer of style?.layers ?? []) {
        if (layer.type === 'fill-extrusion' && map.getLayer(layer.id)) {
          map.setLayoutProperty(layer.id, 'visibility', enable3D ? 'visible' : 'none');
        }
      }
    } catch {
      // Ignore if style is mid-transition
    }

    map.easeTo({
      pitch: enable3D ? PITCH_3D : 0,
      bearing: enable3D ? BEARING_3D : 0,
      duration: 600,
    });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = new maplibregl.Map({
      container,
      style: OPENFREEMAP_STYLE_URL,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: PITCH_3D,
      bearing: BEARING_3D,
      maxPitch: 70,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }),
      'top-right'
    );

    const setupCustomLayers = () => {
      if (map.getSource(CORRIDOR_SOURCE)) {
        setStyleLoaded(true);
        return;
      }

      const style = map.getStyle();
      const layers = style?.layers ?? [];

      // Find first symbol label layer so routes sit cleanly beneath street/landmark labels
      const firstLabelLayerId = layers.find(
        (l: maplibregl.LayerSpecification) =>
          l.type === 'symbol' &&
          Boolean((l.layout as Record<string, unknown> | undefined)?.['text-field'])
      )?.id;

      // Configure OpenFreeMap Liberty's native 3D buildings layer safely (never invent heights)
      try {
        if (map.getLayer('building-3d')) {
          map.setLayerZoomRange('building-3d', 13, 24);
          map.setFilter('building-3d', [
            'all',
            ['!', ['has', 'hide_3d']],
            ['has', 'render_height'],
            ['>', ['get', 'render_height'], 0],
          ]);
          map.setPaintProperty('building-3d', 'fill-extrusion-color', '#CBD5E1');
          map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.85);
          map.setLayoutProperty(
            'building-3d',
            'visibility',
            is3DRef.current ? 'visible' : 'none'
          );
        }
      } catch {
        // Keep OpenFreeMap's default building-3d layer untouched if expression fails
      }

      // Add GeoJSON sources for corridors & routes
      map.addSource(CORRIDOR_SOURCE, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addSource(ALT_ROUTES_SOURCE, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addSource(SELECTED_ROUTE_SOURCE, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer(
        {
          id: 'smartroute-corridors-layer',
          type: 'line',
          source: CORRIDOR_SOURCE,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['get', 'width'],
            'line-opacity': ['get', 'opacity'],
          },
        },
        firstLabelLayerId
      );

      map.addLayer(
        {
          id: 'smartroute-alt-routes-layer',
          type: 'line',
          source: ALT_ROUTES_SOURCE,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#64748B',
            'line-width': 4,
            'line-opacity': 0.8,
            'line-dasharray': [2, 1.5],
          },
        },
        firstLabelLayerId
      );

      map.addLayer(
        {
          id: 'smartroute-selected-casing',
          type: 'line',
          source: SELECTED_ROUTE_SOURCE,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#FFFFFF',
            'line-width': 9,
            'line-opacity': 0.95,
          },
        },
        firstLabelLayerId
      );

      map.addLayer(
        {
          id: 'smartroute-selected-line',
          type: 'line',
          source: SELECTED_ROUTE_SOURCE,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#2563EB',
            'line-width': 5.5,
            'line-opacity': 1,
          },
        },
        firstLabelLayerId
      );

      map.on('click', 'smartroute-corridors-layer', (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0];
        if (!feat?.properties) return;
        const p = feat.properties as {
          roadName: string;
          distanceKm: number;
          congestionPct: number;
        };
        new maplibregl.Popup({ offset: 12 })
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="font-size:12px;">
              <strong>${escapeHtml(p.roadName)}</strong><br/>
              Distance: ${p.distanceKm} km<br/>
              Simulated congestion: <strong>${p.congestionPct}%</strong>
            </div>`
          )
          .addTo(map);
      });

      map.on('mouseenter', 'smartroute-corridors-layer', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'smartroute-corridors-layer', () => {
        map.getCanvas().style.cursor = '';
      });

      setStyleLoaded(true);
    };

    // style.load fires immediately once style JSON is parsed (even while tiles stream in)
    map.on('style.load', setupCustomLayers);
    map.on('load', setupCustomLayers);

    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setStyleLoaded(false);
    };
  }, []);

  const toggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    if (mapRef.current && styleLoaded) {
      apply3DState(mapRef.current, next);
    }
  };

  const focusMumbai3D = () => {
    const map = mapRef.current;
    if (!map) return;
    setIs3D(true);
    apply3DState(map, true);
    map.easeTo({
      center: [72.8686, 19.0653], // BKC Mumbai 3D skyline
      zoom: 15.2,
      pitch: PITCH_3D,
      bearing: BEARING_3D,
      duration: 750,
    });
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded || !map.getSource(CORRIDOR_SOURCE)) return;

    const nodeMap = new Map<string, RoadNode>(nodes.map((n) => [n.id, n]));

    const corridorFeatures = edges
      .map((edge) => {
        const from = nodeMap.get(edge.from);
        const to = nodeMap.get(edge.to);
        if (!from || !to) return null;
        return {
          type: 'Feature' as const,
          properties: {
            roadName: edge.roadName,
            distanceKm: edge.distanceKm,
            congestionPct: Math.round(edge.effectiveCongestion * 100),
            color: congestionColor(edge.effectiveCongestion),
            width: routes.length > 0 ? 3 : 4.5,
            opacity: routes.length > 0 ? 0.35 : 0.78,
          },
          geometry: {
            type: 'LineString' as const,
            coordinates: [
              [from.coordinates.lng, from.coordinates.lat],
              [to.coordinates.lng, to.coordinates.lat],
            ],
          },
        };
      })
      .filter((f): f is NonNullable<typeof f> => f !== null);

    (map.getSource(CORRIDOR_SOURCE) as maplibregl.GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: corridorFeatures,
    });

    const selected =
      routes.find((r) => r.id === selectedRouteId) ??
      routes.find((r) => r.isRecommended) ??
      routes[0];

    const altFeatures = routes
      .filter((r) => r.id !== selected?.id)
      .map((r) => ({
        type: 'Feature' as const,
        properties: { label: r.label },
        geometry: {
          type: 'LineString' as const,
          coordinates: r.coordinates.map(([lat, lng]) => [lng, lat]),
        },
      }));

    (map.getSource(ALT_ROUTES_SOURCE) as maplibregl.GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: altFeatures,
    });

    (map.getSource(SELECTED_ROUTE_SOURCE) as maplibregl.GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: selected
        ? [
            {
              type: 'Feature',
              properties: { label: selected.label },
              geometry: {
                type: 'LineString',
                coordinates: selected.coordinates.map(([lat, lng]) => [lng, lat]),
              },
            },
          ]
        : [],
    });

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const inc of incidents) {
      if (inc.status !== 'active') continue;
      const color = severityColor(inc.severity);
      const el = document.createElement('div');
      el.style.width = inc.severity === 'critical' ? '16px' : '13px';
      el.style.height = inc.severity === 'critical' ? '16px' : '13px';
      el.style.borderRadius = '9999px';
      el.style.backgroundColor = color;
      el.style.border = '2.5px solid #FFFFFF';
      el.style.boxShadow = '0 2px 8px rgba(11,18,32,0.35)';
      el.style.cursor = 'pointer';

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: '250px' }).setHTML(
        `<div style="font-size:12px;line-height:1.45;">
          <div style="color:${color};font-weight:700;text-transform:uppercase;font-size:10px;">
            ${escapeHtml(inc.category.replace('_', ' '))} • ${escapeHtml(inc.languageName)}
          </div>
          <div style="font-weight:600;margin:2px 0;color:#0B1220;">${escapeHtml(inc.title)}</div>
          <div style="color:#475569;">${escapeHtml(inc.description)}</div>
          <div style="color:#64748B;margin-top:4px;font-size:11px;">${escapeHtml(inc.locationName)}</div>
        </div>`
      );

      markersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([inc.coordinates.lng, inc.coordinates.lat])
          .setPopup(popup)
          .addTo(map)
      );
    }

    const start = originNode ?? selected?.nodes[0];
    const end = destinationNode ?? selected?.nodes[selected.nodes.length - 1];

    if (start) {
      const el = document.createElement('div');
      el.style.width = '18px';
      el.style.height = '18px';
      el.style.borderRadius = '9999px';
      el.style.backgroundColor = '#0B1220';
      el.style.border = '3px solid #FFFFFF';
      el.style.boxShadow = '0 3px 10px rgba(11,18,32,0.4)';
      markersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([start.coordinates.lng, start.coordinates.lat])
          .setPopup(
            new maplibregl.Popup({ offset: 14 }).setHTML(
              `<div style="font-size:12px;"><strong>Start:</strong> ${escapeHtml(start.name)}</div>`
            )
          )
          .addTo(map)
      );
    }

    if (end) {
      const el = document.createElement('div');
      el.style.width = '18px';
      el.style.height = '18px';
      el.style.borderRadius = '9999px';
      el.style.backgroundColor = '#10B981';
      el.style.border = '3px solid #FFFFFF';
      el.style.boxShadow = '0 3px 10px rgba(16,185,129,0.45)';
      markersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([end.coordinates.lng, end.coordinates.lat])
          .setPopup(
            new maplibregl.Popup({ offset: 14 }).setHTML(
              `<div style="font-size:12px;"><strong>Destination:</strong> ${escapeHtml(end.name)}</div>`
            )
          )
          .addTo(map)
      );
    }

    if (selected && selected.coordinates.length >= 2) {
      const bounds = new maplibregl.LngLatBounds();
      for (const [lat, lng] of selected.coordinates) {
        bounds.extend([lng, lat]);
      }
      map.fitBounds(bounds, {
        padding: { top: 60, bottom: 70, left: 50, right: 50 },
        maxZoom: 14.5,
        pitch: is3DRef.current ? PITCH_3D : 0,
        bearing: is3DRef.current ? BEARING_3D : 0,
        duration: 700,
      });
    }
  }, [nodes, edges, incidents, routes, selectedRouteId, originNode, destinationNode, styleLoaded]);

  return (
    <div
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm`}
    >
      <div ref={containerRef} className="w-full h-full" />

      <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggle3D}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-sm border border-slate-200 text-xs font-semibold text-[#0B1220] shadow-sm hover:bg-slate-50 transition"
          title={is3D ? 'Switch to 2D flat view' : 'Switch to 3D buildings view (55° pitch)'}
        >
          {is3D ? (
            <>
              <Box className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>3D Buildings</span>
            </>
          ) : (
            <>
              <Layers className="w-3.5 h-3.5 text-slate-600" />
              <span>2D View</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={focusMumbai3D}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 backdrop-blur-sm border border-slate-200 text-xs font-medium text-slate-600 shadow-sm hover:text-[#0B1220] hover:bg-slate-50 transition"
          title="Zoom into Mumbai 3D buildings"
        >
          <Compass className="w-3.5 h-3.5 text-[#06B6D4]" />
          <span className="hidden sm:inline">Mumbai 3D</span>
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-3 text-slate-600 shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" /> Clear
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Moderate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> Heavy
        </span>
        <span className="text-slate-400">• OpenFreeMap 3D • Simulated traffic</span>
      </div>
    </div>
  );
}
