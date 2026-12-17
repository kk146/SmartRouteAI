import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Send } from 'lucide-react';
import { api, type NetworkEdge, type PublicIncident } from '../services/api';
import type {
  IncidentCategory,
  IncidentSeverity,
  Param2Status,
  SupportedLanguageCode,
} from '../types';

interface ReportIncidentPageProps {
  param2Status: Param2Status | null;
  onIncidentCreated: () => void;
}

export function ReportIncidentPage({ onIncidentCreated }: ReportIncidentPageProps) {
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<SupportedLanguageCode>('hi');
  const [category, setCategory] = useState<IncidentCategory>('heavy_traffic');
  const [severity, setSeverity] = useState<IncidentSeverity>('high');
  const [locationName, setLocationName] = useState('');
  const [roadSegmentId, setRoadSegmentId] = useState('jvlr_west');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    incident: PublicIncident;
    embeddingMessage: string;
  } | null>(null);

  useEffect(() => {
    api
      .getRoadNetwork()
      .then((net) => setEdges(net.edges))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.createIncident({
        title,
        description,
        language,
        category,
        severity,
        locationName,
        roadSegmentId,
      });
      setResult(res);
      setTitle('');
      setDescription('');
      setLocationName('');
      onIncidentCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1220]">Report a Road Incident</h1>
        <p className="text-sm text-slate-500 mt-1">
          Submit a traffic update in any Indian language or English to help nearby commuters.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="saas-card p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguageCode)}
              className="input-clean"
            >
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="en">English</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="mr">Marathi (मराठी)</option>
              <option value="bn">Bengali (বাংলা)</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="kn">Kannada (ಕನ್ನಡ)</option>
              <option value="gu">Gujarati (ગુજરાતી)</option>
              <option value="ml">Malayalam (മലയാളം)</option>
              <option value="pa">Punjabi (ਪੰਜਾਬੀ)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as IncidentCategory)}
              className="input-clean"
            >
              <option value="accident">Accident</option>
              <option value="road_construction">Construction</option>
              <option value="heavy_traffic">Traffic Congestion</option>
              <option value="road_closure">Road Closure</option>
              <option value="waterlogging">Waterlogging</option>
              <option value="public_event">Road Diversion / Event</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Road Corridor</label>
            <select
              value={roadSegmentId}
              onChange={(e) => setRoadSegmentId(e.target.value)}
              className="input-clean"
            >
              {edges.map((edge) => (
                <option key={edge.id} value={edge.id}>
                  {edge.roadName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Severity</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
              className="input-clean"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Short Title (optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Slow traffic near Andheri"
              className="input-clean"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Location / Landmark</label>
            <input
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="e.g., Andheri WEH Flyover"
              className="input-clean"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700">Description *</label>
          <textarea
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the road disruption in your language..."
            className="input-clean"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={submitting} className="btn-primary px-6">
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>

      {result && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            Incident Saved to Supabase
          </div>
          <p className="text-xs text-emerald-700">{result.embeddingMessage}</p>
          <div className="flex gap-2 pt-2">
            <Link to="/traffic-updates" className="btn-secondary !py-1.5 !px-3 !text-xs">
              View Traffic Updates
            </Link>
            <Link to="/route-planner" className="btn-secondary !py-1.5 !px-3 !text-xs">
              Check Routes
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
