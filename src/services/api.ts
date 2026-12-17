import type {
  AnalyticsResponse,
  IncidentCategory,
  IncidentSeverity,
  Param2CallLog,
  Param2Status,
  RoadEdge,
  RoadNode,
  RoutePlanResponse,
  SemanticSearchResponse,
  SupportedLanguageCode,
  TrafficIncident,
  TravelMode,
} from '../types';

export type PublicIncident = Omit<TrafficIncident, 'embedding'> & { hasEmbedding: boolean };

export interface NetworkEdge extends RoadEdge {
  effectiveCongestion: number;
  activeIncidentCount: number;
}

export interface RoadNetworkResponse {
  dataNotice: string;
  nodes: RoadNode[];
  edges: NetworkEdge[];
}

export interface IncidentMetaResponse {
  categories: Array<{ id: IncidentCategory; label: string; color: string }>;
  languages: Array<{ code: SupportedLanguageCode; name: string; nativeName: string }>;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getParam2Status: () => fetchJson<Param2Status>('/api/param2/status'),
  getParam2Logs: (limit = 30) =>
    fetchJson<{ total: number; logs: Param2CallLog[] }>(`/api/param2/logs?limit=${limit}`),
  reindexParam2: () =>
    fetchJson<{ ok: boolean; newlyEmbedded: number; reused: number; status: Param2Status }>(
      '/api/param2/reindex',
      { method: 'POST' }
    ),

  getIncidentMeta: () => fetchJson<IncidentMetaResponse>('/api/incidents/meta'),
  getIncidents: (params?: {
    category?: string;
    language?: string;
    severity?: string;
    status?: string;
    source?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v && v !== 'all') qs.set(k, v);
      });
    }
    const query = qs.toString();
    return fetchJson<{ total: number; incidents: PublicIncident[] }>(
      `/api/incidents${query ? `?${query}` : ''}`
    );
  },

  createIncident: (payload: {
    title?: string;
    description: string;
    language: SupportedLanguageCode;
    category: IncidentCategory;
    severity: IncidentSeverity;
    locationName: string;
    roadSegmentId: string;
  }) =>
    fetchJson<{
      incident: PublicIncident;
      embeddingStatus: 'embedded' | 'unconfigured' | 'error';
      embeddingMessage: string;
    }>('/api/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  searchIncidents: (payload: {
    query: string;
    metric?: 'cosine' | 'dot';
    category?: string;
    language?: string;
    topK?: number;
  }) =>
    fetchJson<SemanticSearchResponse>('/api/incidents/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRoadNetwork: () => fetchJson<RoadNetworkResponse>('/api/routes/network'),

  planRoutes: (payload: {
    originId: string;
    destinationId: string;
    travelMode: TravelMode;
  }) =>
    fetchJson<RoutePlanResponse>('/api/routes/plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAnalytics: () => fetchJson<AnalyticsResponse>('/api/analytics'),
};
