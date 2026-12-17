import { Clock, Globe2, MapPin } from 'lucide-react';
import type { PublicIncident } from '../services/api';

interface IncidentCardProps {
  incident: PublicIncident;
  score?: number;
  scoreMethod?: 'param2_cosine' | 'param2_dot' | 'keyword_baseline';
  matchedTerms?: string[];
  onSelect?: (incident: PublicIncident) => void;
}

const SEVERITY_BADGE: Record<string, string> = {
  critical: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  medium: 'bg-blue-50 text-blue-700 border-blue-200',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const CATEGORY_LABELS: Record<string, string> = {
  accident: 'Accident',
  road_construction: 'Construction',
  heavy_traffic: 'Traffic Congestion',
  road_closure: 'Road Closure',
  waterlogging: 'Waterlogging',
  public_event: 'Road Diversion / Event',
};

export function IncidentCard({
  incident,
  score,
  scoreMethod,
  onSelect,
}: IncidentCardProps) {
  return (
    <div
      onClick={() => onSelect?.(incident)}
      className={`saas-card p-5 space-y-3 hover:border-slate-300 transition ${
        onSelect ? 'cursor-pointer' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                SEVERITY_BADGE[incident.severity] ?? SEVERITY_BADGE.medium
              }`}
            >
              {CATEGORY_LABELS[incident.category] ?? incident.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              <Globe2 className="w-3 h-3 text-[#06B6D4]" />
              {incident.languageName}
            </span>
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                incident.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {incident.status === 'active' ? 'Active' : 'Cleared'}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-[#0B1220]">{incident.title}</h3>
        </div>

        {score !== undefined && (
          <div className="text-right shrink-0">
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                scoreMethod === 'keyword_baseline'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-blue-50 text-[#2563EB] border-blue-200'
              }`}
            >
              {scoreMethod === 'keyword_baseline' ? 'Match' : 'Similarity'}:{' '}
              {(score * 100).toFixed(0)}%
            </span>
          </div>
        )}
      </div>

      <p className="text-sm text-slate-600 leading-relaxed">{incident.description}</p>

      {incident.humanReferenceEnglish && (
        <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
          {incident.humanReferenceEnglish}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
          <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
          {incident.locationName}
        </span>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {new Date(incident.reportedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          <span className="text-[11px] text-slate-400">
            {incident.source === 'user_submitted' ? 'User report' : 'Demo dataset'}
          </span>
        </div>
      </div>
    </div>
  );
}
