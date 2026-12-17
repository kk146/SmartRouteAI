import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Globe2,
  Info,
  Layers,
  MapPin,
  Route,
} from 'lucide-react';
import { api } from '../services/api';
import type { AnalyticsResponse } from '../types';

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getAnalytics()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="py-16 text-center text-slate-400 text-sm">
        Computing traffic analytics...
      </div>
    );
  }

  const maxCatCount = Math.max(1, ...data.byCategory.map((c) => c.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
          <BarChart3 className="w-7 h-7 text-cyan-400" />
          Traffic Analytics &amp; Incident Clusters
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Computed live from stored user-submitted reports and the curated multilingual sample
          dataset.
        </p>
      </div>

      <div className="rounded-xl bg-blue-500/10 border border-blue-500/30 px-4 py-2.5 text-xs text-blue-200 flex items-center gap-2.5">
        <Info className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>{data.dataNotice}</span>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Total Reports</div>
          <div className="text-2xl font-bold text-white mt-1">{data.totals.allIncidents}</div>
          <div className="text-[11px] text-slate-400">{data.totals.activeIncidents} active</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Sample Dataset</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">
            {data.totals.sampleIncidents}
          </div>
          <div className="text-[11px] text-slate-400">Curated Mumbai reports</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">User Submitted</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1">
            {data.totals.userSubmittedIncidents}
          </div>
          <div className="text-[11px] text-slate-400">Stored locally</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Param 2 Embedded</div>
          <div className="text-2xl font-bold text-purple-300 mt-1">
            {data.totals.embeddedWithParam2}
          </div>
          <div className="text-[11px] text-slate-400">Cached dense vectors</div>
        </div>
        <div className="glass-card rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-400">Avg Alt-Route Savings</div>
          <div className="text-2xl font-bold text-amber-300 mt-1">
            {data.routeComparisonStats.avgTimeSavedByAltRouteMin} min
          </div>
          <div className="text-[11px] text-slate-400">
            -{data.routeComparisonStats.avgCongestionReductionPct}% congestion
          </div>
        </div>
      </div>

      {/* Category & Congested Roads */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            Incidents by Category
          </h2>
          <div className="space-y-3">
            {data.byCategory.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-200">{cat.label}</span>
                  <span className="font-mono text-cyan-300">{cat.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-purple-500"
                    style={{ width: `${Math.round((cat.count / maxCatCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-red-400" />
            Most Congested Corridors (Simulated + Active Alerts)
          </h2>
          <div className="space-y-3">
            {data.congestedRoads.slice(0, 6).map((road) => (
              <div key={road.edgeId} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-200 truncate pr-2">{road.roadName}</span>
                  <span className="font-mono text-slate-300 shrink-0">
                    {road.congestionPercent}% ({road.activeIncidentCount} alert
                    {road.activeIncidentCount === 1 ? '' : 's'})
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      road.status === 'severe'
                        ? 'bg-red-500'
                        : road.status === 'high'
                          ? 'bg-orange-400'
                          : road.status === 'moderate'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                    }`}
                    style={{ width: `${road.congestionPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Languages & Frequent Locations */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-purple-400" />
            Multilingual Report Distribution
          </h2>
          <div className="flex flex-wrap gap-2">
            {data.byLanguage.map((lang) => (
              <div
                key={lang.code}
                className="glass-card rounded-xl px-3.5 py-2.5 flex items-center gap-2.5"
              >
                <span className="text-sm font-semibold text-white">{lang.name}</span>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                  {lang.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-400" />
            Frequently Reported Locations
          </h2>
          <div className="space-y-2">
            {data.topLocations.map((loc) => (
              <div
                key={loc.locationName}
                className="flex items-center justify-between text-xs glass-card rounded-xl px-3.5 py-2.5"
              >
                <span className="text-slate-200 font-medium">{loc.locationName}</span>
                <div className="flex items-center gap-2">
                  <span className="uppercase text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {loc.maxSeverity}
                  </span>
                  <span className="font-mono text-cyan-300">{loc.count} report(s)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Similar Incident Clusters */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Route className="w-4 h-4 text-cyan-400" />
            Similar Incident Clusters
          </h2>
          <span className="text-[11px] text-slate-400">
            Method:{' '}
            {data.clusters[0]?.method === 'param2_embedding_cosine'
              ? 'BharatGen Param 2 Cosine Similarity Clustering'
              : 'Structured Category Grouping (configure Param 2 for vector clustering)'}
          </span>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.clusters.map((cluster) => (
            <div key={cluster.id} className="glass-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-cyan-200 capitalize">{cluster.label}</h3>
                {cluster.avgSimilarity !== undefined && (
                  <span className="text-[11px] font-mono text-emerald-300">
                    sim {cluster.avgSimilarity}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {cluster.languages.map((l) => (
                  <span
                    key={l}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/25"
                  >
                    {l}
                  </span>
                ))}
              </div>
              <ul className="space-y-1 text-xs text-slate-300">
                {cluster.sampleTitles.map((t) => (
                  <li key={t} className="truncate">
                    • {t}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
