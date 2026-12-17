import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Bike,
  Box,
  Bus,
  Car,
  CheckCircle2,
  Clock,
  Map as MapIcon,
  Navigation,
  RotateCcw,
} from 'lucide-react';
import { CityScene3D } from '../components/CityScene3D';
import { TrafficMap2D } from '../components/TrafficMap2D';
import { api, type NetworkEdge, type PublicIncident } from '../services/api';
import type { RoadNode, RouteOption, RoutePlanResponse, TravelMode } from '../types';

export function RoutePlannerPage() {
  const [nodes, setNodes] = useState<RoadNode[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [incidents, setIncidents] = useState<PublicIncident[]>([]);
  const [originId, setOriginId] = useState('iit_powai');
  const [destinationId, setDestinationId] = useState('csmt');
  const [travelMode, setTravelMode] = useState<TravelMode>('car');
  const [plan, setPlan] = useState<RoutePlanResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [mapMode, setMapMode] = useState<'2d' | '3d'>('2d');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.getRoadNetwork(), api.getIncidents({ status: 'active' })])
      .then(([net, inc]) => {
        setNodes(net.nodes);
        setEdges(net.edges);
        setIncidents(inc.incidents);
      })
      .catch(() => setError('Could not load Mumbai road network.'));
  }, []);

  const runRoutePlan = async (orig = originId, dest = destinationId, mode = travelMode) => {
    if (!orig || !dest) {
      setError('Please select both a starting location and a destination.');
      return;
    }
    if (orig === dest) {
      setError('Starting location and destination must be different.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.planRoutes({ originId: orig, destinationId: dest, travelMode: mode });
      setPlan(res);
      setSelectedRouteId(res.routes[0]?.id ?? '');
    } catch (err) {
      setPlan(null);
      setError(err instanceof Error ? err.message : 'Unable to calculate routes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runRoutePlan('iit_powai', 'csmt', 'car');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwap = () => {
    const nextOrig = destinationId;
    const nextDest = originId;
    setOriginId(nextOrig);
    setDestinationId(nextDest);
    if (nextOrig && nextDest && nextOrig !== nextDest) {
      runRoutePlan(nextOrig, nextDest, travelMode);
    }
  };

  const handleClear = () => {
    setOriginId('');
    setDestinationId('');
    setPlan(null);
    setSelectedRouteId('');
    setError(null);
  };

  const selectedRoute: RouteOption | null =
    plan?.routes.find((r) => r.id === selectedRouteId) ?? plan?.routes[0] ?? null;

  const originNode = nodes.find((n) => n.id === originId) ?? null;
  const destinationNode = nodes.find((n) => n.id === destinationId) ?? null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1220]">Route Planner</h1>
          <p className="text-sm text-slate-500 mt-1">
            Compare Mumbai routes with active incident alerts and simulated congestion estimates.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl bg-white border border-slate-200 p-1 shadow-sm">
          <button
            onClick={() => setMapMode('2d')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              mapMode === '2d' ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:text-[#0B1220]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Map
          </button>
          <button
            onClick={() => setMapMode('3d')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              mapMode === '3d' ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:text-[#0B1220]'
            }`}
          >
            <Box className="w-3.5 h-3.5" /> 3D View
          </button>
        </div>
      </div>

      {/* Desktop: Left Panel (Controls + Results) | Right Panel (Large Map) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Panel */}
        <div className="lg:col-span-5 space-y-5">
          {/* Search Controls Card */}
          <div className="saas-card p-5 space-y-4">
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Starting Location</label>
                <select
                  value={originId}
                  onChange={(e) => setOriginId(e.target.value)}
                  className="input-clean"
                >
                  <option value="">Select starting location...</option>
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end -my-1">
                <button
                  type="button"
                  onClick={handleSwap}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:bg-blue-50 px-2.5 py-1 rounded-lg transition"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" /> Swap locations
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Destination</label>
                <select
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  className="input-clean"
                >
                  <option value="">Select destination...</option>
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Travel Mode */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {(
                  [
                    { id: 'car', icon: Car, label: 'Car' },
                    { id: 'two_wheeler', icon: Bike, label: '2-Wheeler' },
                    { id: 'bus', icon: Bus, label: 'Bus' },
                  ] as const
                ).map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTravelMode(id)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition ${
                      travelMode === id
                        ? 'bg-blue-50 border-[#2563EB] text-[#2563EB]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => runRoutePlan()}
                disabled={loading}
                className="btn-primary flex-1"
              >
                <Navigation className="w-4 h-4" />
                {loading ? 'Calculating...' : 'Search Routes'}
              </button>
              <button type="button" onClick={handleClear} className="btn-secondary !px-3.5">
                <RotateCcw className="w-4 h-4" />
                Clear
              </button>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          {/* Route Results */}
          {plan && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">
                  {plan.routes.length} Route Options
                </span>
                <span>Demo traffic estimates</span>
              </div>

              {plan.routes.map((route) => {
                const isSelected = route.id === selectedRoute?.id;
                const badgeStyle =
                  route.congestionLevel === 'severe'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : route.congestionLevel === 'high'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : route.congestionLevel === 'moderate'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRouteId(route.id)}
                    className={`w-full text-left rounded-2xl p-4 border transition-all space-y-2.5 ${
                      isSelected
                        ? 'bg-white border-[#2563EB] ring-2 ring-[#2563EB]/15 shadow-md'
                        : 'saas-card hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        {route.isRecommended && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 mb-1">
                            <CheckCircle2 className="w-3 h-3" /> Recommended
                          </span>
                        )}
                        <div className="text-sm font-bold text-[#0B1220]">{route.label}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-extrabold text-[#2563EB]">
                          {route.estimatedMinutes} min
                        </div>
                        <div className="text-xs text-slate-500">{route.distanceKm} km</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`px-2 py-0.5 rounded-full border font-medium ${badgeStyle}`}>
                        {route.congestionScore}% simulated congestion
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="w-3.5 h-3.5" />+{route.delayMinutes} min delay
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{route.explanation}</p>

                    {route.activeIncidentsOnRoute.length > 0 && (
                      <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-3 py-2 text-xs text-amber-900 space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          {route.activeIncidentsOnRoute.length} reported incident
                          {route.activeIncidentsOnRoute.length > 1 ? 's' : ''} on this route
                        </div>
                        {route.activeIncidentsOnRoute.slice(0, 2).map((inc) => (
                          <div key={inc.id} className="text-[11px] text-amber-800">
                            • {inc.title} ({inc.languageName})
                          </div>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Panel: Large Interactive Map */}
        <div className="lg:col-span-7 lg:sticky lg:top-24">
          {mapMode === '2d' ? (
            <TrafficMap2D
              nodes={nodes}
              edges={edges}
              incidents={incidents}
              routes={plan?.routes ?? []}
              selectedRouteId={selectedRoute?.id}
              originNode={originNode}
              destinationNode={destinationNode}
              heightClass="h-[520px] lg:h-[620px]"
            />
          ) : (
            <CityScene3D
              nodes={nodes}
              edges={edges}
              incidents={incidents}
              highlightedRoute={selectedRoute}
              heightClass="h-[520px] lg:h-[620px]"
            />
          )}
        </div>
      </div>
    </div>
  );
}
