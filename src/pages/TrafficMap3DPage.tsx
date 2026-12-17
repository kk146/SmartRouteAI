import { useEffect, useState } from 'react';
import { Activity, AlertOctagon, Layers, Navigation } from 'lucide-react';
import { CityScene3D } from '../components/CityScene3D';
import { TrafficMap2D } from '../components/TrafficMap2D';
import { api, type NetworkEdge, type PublicIncident } from '../services/api';
import type { RoadNode, RouteOption } from '../types';

export function TrafficMap3DPage() {
  const [nodes, setNodes] = useState<RoadNode[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [incidents, setIncidents] = useState<PublicIncident[]>([]);
  const [previewRoute, setPreviewRoute] = useState<RouteOption | null>(null);
  const [show2DSplit, setShow2DSplit] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getRoadNetwork(),
      api.getIncidents({ status: 'active' }),
      api.planRoutes({ originId: 'iit_powai', destinationId: 'csmt', travelMode: 'car' }),
    ])
      .then(([net, inc, routeRes]) => {
        setNodes(net.nodes);
        setEdges(net.edges);
        setIncidents(inc.incidents);
        setPreviewRoute(routeRes.routes[0] ?? null);
      })
      .catch(() => {});
  }, []);

  const topCongested = [...edges]
    .sort((a, b) => b.effectiveCongestion - a.effectiveCongestion)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">3D Traffic Map</h1>
          <p className="text-sm text-slate-400">
            Interactive Three.js urban corridor twin with animated traffic flows, pulsing incident
            beacons, and optional 2D Leaflet sync.
          </p>
        </div>

        <button
          onClick={() => setShow2DSplit((v) => !v)}
          className="btn-secondary !text-xs"
        >
          <Layers className="w-4 h-4 text-cyan-400" />
          {show2DSplit ? 'Hide 2D Leaflet Panel' : 'Show Split 2D Leaflet Map'}
        </button>
      </div>

      <div className={`grid gap-5 ${show2DSplit ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        <CityScene3D
          nodes={nodes}
          edges={edges}
          incidents={incidents}
          highlightedRoute={previewRoute}
          heightClass="h-[540px]"
        />
        {show2DSplit && (
          <TrafficMap2D
            nodes={nodes}
            edges={edges}
            incidents={incidents}
            routes={previewRoute ? [previewRoute] : []}
            selectedRouteId={previewRoute?.id}
            heightClass="h-[540px]"
          />
        )}
      </div>

      {/* Bottom Telemetry Panels */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
              <Activity className="w-4 h-4 text-amber-400" />
              Highest Congestion Corridors (Simulated)
            </h2>
            <span className="text-[11px] text-slate-400">Weighted by active incidents</span>
          </div>
          <div className="space-y-2.5">
            {topCongested.map((edge) => {
              const pct = Math.round(edge.effectiveCongestion * 100);
              return (
                <div key={edge.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 font-medium">{edge.roadName}</span>
                    <span
                      className={`font-mono font-semibold ${
                        pct >= 72
                          ? 'text-red-400'
                          : pct >= 50
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                      }`}
                    >
                      {pct}% • {edge.activeIncidentCount} alert{edge.activeIncidentCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 72 ? 'bg-red-500' : pct >= 50 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
            <Navigation className="w-4 h-4 text-cyan-400" />
            Highlighted Optimal Corridor (IIT Bombay → CSMT)
          </h2>
          {previewRoute ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="glass-card rounded-xl p-3">
                  <div className="text-slate-400">Est. Time</div>
                  <div className="text-lg font-bold text-cyan-300">
                    {previewRoute.estimatedMinutes} min
                  </div>
                </div>
                <div className="glass-card rounded-xl p-3">
                  <div className="text-slate-400">Distance</div>
                  <div className="text-lg font-bold text-white">{previewRoute.distanceKm} km</div>
                </div>
                <div className="glass-card rounded-xl p-3">
                  <div className="text-slate-400">Algorithm</div>
                  <div className="text-lg font-bold text-purple-300 uppercase">
                    {previewRoute.algorithm}
                  </div>
                </div>
              </div>
              <p className="text-slate-300 leading-relaxed">{previewRoute.explanation}</p>
              <div className="flex flex-wrap gap-1.5">
                {previewRoute.nodes.map((n, idx) => (
                  <span
                    key={n.id}
                    className="px-2 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-200"
                  >
                    {idx + 1}. {n.area}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <AlertOctagon className="w-4 h-4" /> Loading preview corridor...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
