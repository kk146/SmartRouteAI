import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Globe2,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { IncidentCard } from '../components/IncidentCard';
import { api, type NetworkEdge, type PublicIncident } from '../services/api';
import type { Param2CallLog, Param2Status, SemanticSearchResponse } from '../types';

interface SemanticSearchPageProps {
  param2Status: Param2Status | null;
  onRefreshStatus: () => void;
}

const EXAMPLE_QUERIES = [
  'Traffic near Andheri',
  'Road closure in Bandra',
  'अंधेरी में ट्रैफिक',
  'दादर के पास सड़क बंद',
];

const CATEGORIES = [
  { id: 'all', label: 'All Updates' },
  { id: 'road_closure', label: 'Road Closures' },
  { id: 'accident', label: 'Accidents' },
  { id: 'road_construction', label: 'Construction' },
  { id: 'heavy_traffic', label: 'Traffic Congestion' },
  { id: 'waterlogging', label: 'Waterlogging' },
  { id: 'public_event', label: 'Road Diversions' },
];

export function SemanticSearchPage({
  param2Status,
  onRefreshStatus,
}: SemanticSearchPageProps) {
  const [incidents, setIncidents] = useState<PublicIncident[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [query, setQuery] = useState('');
  const [metric, setMetric] = useState<'cosine' | 'dot'>('cosine');
  const [category, setCategory] = useState('all');
  const [response, setResponse] = useState<SemanticSearchResponse | null>(null);
  const [logs, setLogs] = useState<Param2CallLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTechnical, setShowTechnical] = useState(false);

  const loadFeed = () => {
    Promise.all([api.getIncidents({ category }), api.getRoadNetwork()])
      .then(([inc, net]) => {
        setIncidents(inc.incidents);
        setEdges(net.edges);
      })
      .catch(() => {});
  };

  const loadLogs = () => {
    api
      .getParam2Logs(15)
      .then((res) => setLogs(res.logs))
      .catch(() => {});
  };

  useEffect(() => {
    loadFeed();
    loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const runSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (q.length < 2) {
      setResponse(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchIncidents({
        query: q,
        metric,
        category,
        topK: 10,
      });
      setResponse(res);
      loadLogs();
      onRefreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleReindex = async () => {
    setReindexing(true);
    setError(null);
    try {
      await api.reindexParam2();
      onRefreshStatus();
      loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reindex failed.');
    } finally {
      setReindexing(false);
    }
  };

  const activeCount = incidents.filter((i) => i.status === 'active').length;
  const uniqueLanguages = new Set(incidents.map((i) => i.language)).size;
  const avgCongestion =
    edges.length > 0
      ? Math.round(
          (edges.reduce((acc, e) => acc + e.effectiveCongestion, 0) / edges.length) * 100
        )
      : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1220]">
            Traffic &amp; Incident Updates
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Explore reported road incidents across Mumbai and search naturally in your language.
          </p>
        </div>

        <Link to="/report" className="btn-primary !py-2 !px-4 !text-xs sm:!text-sm">
          <PlusCircle className="w-4 h-4" /> Report an Incident
        </Link>
      </div>

      {/* Traffic Overview Strip */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="saas-card p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Active Reported Incidents</div>
            <div className="text-2xl font-bold text-[#0B1220] mt-1">{activeCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Demo dataset + user reports
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 text-[#EF4444] flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>

        <div className="saas-card p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Avg Corridor Congestion</div>
            <div className="text-2xl font-bold text-[#0B1220] mt-1">{avgCongestion}%</div>
            <div className="text-[11px] text-amber-600 mt-0.5">Simulated demonstration data</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#F59E0B] flex items-center justify-center">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="saas-card p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Languages in Feed</div>
            <div className="text-2xl font-bold text-[#0B1220] mt-1">{uniqueLanguages}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Searchable via BharatGen Param 2
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-[#06B6D4] flex items-center justify-center">
            <Globe2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Multilingual Incident Search + Category Filter */}
      <div className="saas-card p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setResponse(null);
              }}
              placeholder="Search road incidents in your language..."
              className="input-clean !pl-10"
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary sm:px-6">
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>

        {/* Illustrative Search Examples */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Try:</span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setQuery(example);
                runSearch(example);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#2563EB] transition"
            >
              {example}
            </button>
          ))}
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.id);
                setResponse(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                category === c.id
                  ? 'bg-[#0B1220] text-white border-[#0B1220]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Search Results Status */}
      {response && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
          <div>
            Showing <strong>{response.results.length}</strong> ranked results • Search method:{' '}
            <span
              className={`font-semibold ${
                response.mode === 'param2_semantic' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {response.mode === 'param2_semantic'
                ? `BharatGen Param 2 Semantic (${response.metric})`
                : 'Non-AI Keyword Baseline'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResponse(null);
            }}
            className="text-[#2563EB] font-medium hover:underline"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Incident Feed */}
      <div className="grid md:grid-cols-2 gap-4">
        {response
          ? response.results.map((r) => (
              <IncidentCard
                key={r.incident.id}
                incident={r.incident}
                score={r.score}
                scoreMethod={r.method}
                matchedTerms={r.matchedTerms}
              />
            ))
          : incidents.map((inc) => <IncidentCard key={inc.id} incident={inc} />)}
      </div>

      {/* Collapsible Technical Details (Param 2 Controls & Audit Log) */}
      <div className="saas-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTechnical((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#0B1220] transition"
        >
          <span className="inline-flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#2563EB]" />
            Technical Details — BharatGen Param 2 Embedding &amp; Audit Log
          </span>
          {showTechnical ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showTechnical && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-slate-600">
                <span>
                  Model: <strong className="text-[#0B1220]">{param2Status?.model}</strong>
                </span>
                <span>
                  Status:{' '}
                  <strong
                    className={param2Status?.configured ? 'text-emerald-700' : 'text-amber-700'}
                  >
                    {param2Status?.configured ? 'Connected' : 'Awaiting PARAM2_API_URL'}
                  </strong>
                </span>
                <label className="inline-flex items-center gap-1.5">
                  Metric:
                  <select
                    value={metric}
                    onChange={(e) => setMetric(e.target.value as 'cosine' | 'dot')}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                  >
                    <option value="cosine">Cosine Similarity</option>
                    <option value="dot">Dot Product</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={handleReindex}
                disabled={!param2Status?.configured || reindexing}
                className="btn-secondary !py-1.5 !px-3 !text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} />
                {reindexing ? 'Embedding...' : 'Batch Embed Corpus'}
              </button>
            </div>

            {logs.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Purpose</th>
                      <th className="py-2 pr-3">Inputs</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-3 font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="py-2 pr-3">{log.purpose}</td>
                        <td className="py-2 pr-3">{log.inputCount}</td>
                        <td className="py-2 pr-3">{log.cacheHit ? 'cache_hit' : log.status}</td>
                        <td className="py-2 font-mono">{log.latencyMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-slate-500">
                No Param 2 API calls logged yet. Logs are persisted in Supabase{' '}
                <code>param2_call_logs</code>.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
