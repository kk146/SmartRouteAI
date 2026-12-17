import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  Filter,
  Globe2,
  Map as MapIcon,
  PlusCircle,
  Radio,
  Route,
} from 'lucide-react';
import { CityScene3D } from '../components/CityScene3D';
import { IncidentCard } from '../components/IncidentCard';
import { StatusBanner } from '../components/StatusBanner';
import { TrafficMap2D } from '../components/TrafficMap2D';
import { api, type NetworkEdge, type PublicIncident } from '../services/api';
import type { Param2Status, RoadNode } from '../types';

interface DashboardPageProps {
  param2Status: Param2Status | null;
}

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: 'accident', label: 'Accident' },
  { id: 'road_construction', label: 'Road Construction' },
  { id: 'heavy_traffic', label: 'Heavy Traffic' },
  { id: 'road_closure', label: 'Road Closure' },
  { id: 'waterlogging', label: 'Waterlogging' },
  { id: 'public_event', label: 'Public Event' },
];

export function DashboardPage({ param2Status }: DashboardPageProps) {
  const [nodes, setNodes] = useState<RoadNode[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [incidents, setIncidents] = useState<PublicIncident[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.getRoadNetwork(),
      api.getIncidents({ category: selectedCategory, language: selectedLanguage }),
    ])
      .then(([net, inc]) => {
        setNodes(net.nodes);
        setEdges(net.edges);
        setIncidents(inc.incidents);
      })
      .finally(() => setLoading(false));
  }, [selectedCategory, selectedLanguage]);

  const activeCount = incidents.filter((i) => i.status === 'active').length;
  const criticalCount = incidents.filter(
    (i) => i.status === 'active' && (i.severity === 'critical' || i.severity === 'high')
  ).length;
  const avgCongestion =
    edges.length > 0
      ? Math.round(
          (edges.reduce((acc, e) => acc + e.effectiveCongestion, 0) / edges.length) * 100
        )
      : 0;
  const uniqueLanguages = new Set(incidents.map((i) => i.language)).size;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Smart City Dashboard</h1>
          <p className="text-sm text-slate-400">
            Real-time incident discovery &amp; simulated Mumbai corridor congestion intelligence.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="glass-panel rounded-xl p-1 flex items-center gap-1">
            <button
              onClick={() => setViewMode('3d')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                viewMode === '3d'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" /> 3D City Twin
            </button>
            <button
              onClick={() => setViewMode('2d')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                viewMode === '2d'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> 2D Leaflet Map
            </button>
          </div>
        </div>
      </div>

      <StatusBanner param2Status={param2Status} />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Incidents</span>
            <Radio className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">{activeCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{incidents.length} total matching</div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>High / Critical Alerts</span>
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-bold text-red-300 mt-1">{criticalCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Impacting corridor speed</div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg Network Congestion</span>
            <Route className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-300 mt-1">{avgCongestion}%</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Simulated corridor index</div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Report Languages</span>
            <Globe2 className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-purple-300 mt-1">{uniqueLanguages}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Indic scripts + English</div>
        </div>
      </div>

      {/* Main Map Visualization */}
      {viewMode === '3d' ? (
        <CityScene3D nodes={nodes} edges={edges} incidents={incidents} heightClass="h-[440px]" />
      ) : (
        <TrafficMap2D nodes={nodes} edges={edges} incidents={incidents} heightClass="h-[440px]" />
      )}

      {/* Structured Incident Discovery Filters */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Filter className="w-4 h-4 text-cyan-400" />
            Incident Discovery Filters
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Language:</label>
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 px-2.5 py-1.5 focus:outline-none focus:border-cyan-400"
            >
              <option value="all">All Languages</option>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="mr">Marathi (मराठी)</option>
              <option value="bn">Bengali (বাংলা)</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="kn">Kannada (ಕನ್ನಡ)</option>
            </select>
            <Link to="/report" className="btn-primary !py-1.5 !px-3 !text-xs">
              <PlusCircle className="w-3.5 h-3.5" /> Add Report
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                selectedCategory === cat.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                  : 'bg-slate-900/60 text-slate-300 border-slate-700/70 hover:border-slate-500'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Incidents Grid */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 text-sm">Loading corridor telemetry...</div>
      ) : incidents.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center text-slate-400 text-sm">
          No incidents match the selected filters.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {incidents.map((inc) => (
            <IncidentCard key={inc.id} incident={inc} />
          ))}
        </div>
      )}
    </div>
  );
}
