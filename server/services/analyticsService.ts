import { CITY_EDGES } from '../../src/algorithms/cityGraph.js';
import { computeEffectiveEdgeCongestion, planRoutes } from '../../src/algorithms/routing.js';
import { clusterByEmbeddings } from '../../src/algorithms/similarity.js';
import type {
  AnalyticsResponse,
  IncidentCategory,
  IncidentSeverity,
  TrafficIncident,
} from '../../src/types/index.js';
import { INCIDENT_CATEGORIES } from '../models/incident.js';

const SEVERITY_RANK: Record<IncidentSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function computeAnalytics(incidents: TrafficIncident[]): AnalyticsResponse {
  const activeIncidents = incidents.filter((i) => i.status === 'active');
  const sampleCount = incidents.filter((i) => i.source === 'sample_dataset').length;
  const userCount = incidents.filter((i) => i.source === 'user_submitted').length;
  const embeddedCount = incidents.filter(
    (i) => Array.isArray(i.embedding) && i.embedding.length > 0
  ).length;

  // By category
  const catCounts = new Map<IncidentCategory, number>();
  for (const cat of INCIDENT_CATEGORIES) {
    catCounts.set(cat.id, 0);
  }
  for (const inc of incidents) {
    catCounts.set(inc.category, (catCounts.get(inc.category) ?? 0) + 1);
  }
  const byCategory = INCIDENT_CATEGORIES.map((cat) => ({
    category: cat.id,
    label: cat.label,
    count: catCounts.get(cat.id) ?? 0,
  })).sort((a, b) => b.count - a.count);

  // By language
  const langMap = new Map<string, { code: string; name: string; count: number }>();
  for (const inc of incidents) {
    const existing = langMap.get(inc.language);
    if (existing) {
      existing.count++;
    } else {
      langMap.set(inc.language, { code: inc.language, name: inc.languageName, count: 1 });
    }
  }
  const byLanguage = Array.from(langMap.values()).sort((a, b) => b.count - a.count);

  // Congested roads
  const congestedRoads = CITY_EDGES.map((edge) => {
    const { congestion, incidents: edgeIncidents } = computeEffectiveEdgeCongestion(
      edge,
      activeIncidents
    );
    const pct = Math.round(congestion * 100);
    const status: 'low' | 'moderate' | 'high' | 'severe' =
      pct >= 72 ? 'severe' : pct >= 52 ? 'high' : pct >= 32 ? 'moderate' : 'low';
    return {
      edgeId: edge.id,
      roadName: edge.roadName,
      congestionPercent: pct,
      activeIncidentCount: edgeIncidents.length,
      status,
    };
  })
    .sort((a, b) => b.congestionPercent - a.congestionPercent)
    .slice(0, 8);

  // Top locations
  const locMap = new Map<string, { count: number; maxSeverity: IncidentSeverity }>();
  for (const inc of incidents) {
    const cur = locMap.get(inc.locationName);
    if (!cur) {
      locMap.set(inc.locationName, { count: 1, maxSeverity: inc.severity });
    } else {
      cur.count++;
      if (SEVERITY_RANK[inc.severity] > SEVERITY_RANK[cur.maxSeverity]) {
        cur.maxSeverity = inc.severity;
      }
    }
  }
  const topLocations = Array.from(locMap.entries())
    .map(([locationName, info]) => ({ locationName, ...info }))
    .sort((a, b) => b.count - a.count || SEVERITY_RANK[b.maxSeverity] - SEVERITY_RANK[a.maxSeverity])
    .slice(0, 6);

  // Similar incident clusters:
  // If Param 2 embeddings exist, cluster via real cosine similarity; otherwise group transparently by structured category.
  let clusters: AnalyticsResponse['clusters'] = [];
  if (embeddedCount >= 2) {
    const embClusters = clusterByEmbeddings(incidents, 0.72);
    clusters = embClusters.map((c, idx) => ({
      id: `cluster-p2-${idx + 1}`,
      label: `${c.members[0].category.replace('_', ' ')} cluster (${c.members.length} reports)`,
      method: 'param2_embedding_cosine',
      avgSimilarity: c.avgSimilarity,
      incidentIds: c.members.map((m) => m.id),
      languages: Array.from(new Set(c.members.map((m) => m.languageName))),
      sampleTitles: c.members.slice(0, 3).map((m) => m.title),
    }));
  } else {
    const byCat = new Map<IncidentCategory, TrafficIncident[]>();
    for (const inc of incidents) {
      const list = byCat.get(inc.category) ?? [];
      list.push(inc);
      byCat.set(inc.category, list);
    }
    let idx = 1;
    for (const [cat, members] of byCat.entries()) {
      if (members.length >= 2) {
        const label = INCIDENT_CATEGORIES.find((c) => c.id === cat)?.label ?? cat;
        clusters.push({
          id: `cluster-cat-${idx++}`,
          label: `${label} (${members.length} multilingual reports)`,
          method: 'category_location_grouping',
          incidentIds: members.map((m) => m.id),
          languages: Array.from(new Set(members.map((m) => m.languageName))),
          sampleTitles: members.slice(0, 3).map((m) => m.title),
        });
      }
    }
  }

  // Route comparison statistics across key Mumbai corridors
  const benchmarkPairs: Array<[string, string]> = [
    ['iit_powai', 'bkc'],
    ['iit_powai', 'csmt'],
    ['andheri_e', 'dadar'],
    ['ghatkopar', 'lower_parel'],
    ['santacruz', 'csmt'],
  ];

  let totalTimeSaved = 0;
  let totalCongestionReduction = 0;
  let validPairs = 0;

  for (const [orig, dest] of benchmarkPairs) {
    const routes = planRoutes(orig, dest, activeIncidents, 'car');
    if (routes.length >= 2) {
      const best = routes[0];
      const worst = routes[routes.length - 1];
      totalTimeSaved += Math.max(0, worst.estimatedMinutes - best.estimatedMinutes);
      totalCongestionReduction += Math.max(0, worst.congestionScore - best.congestionScore);
      validPairs++;
    }
  }

  return {
    dataNotice:
      'Analytics combine curated sample Mumbai corridor incidents with live user-submitted reports stored locally. Road congestion levels are simulated demo values dynamically adjusted by active incidents.',
    totals: {
      allIncidents: incidents.length,
      sampleIncidents: sampleCount,
      userSubmittedIncidents: userCount,
      activeIncidents: activeIncidents.length,
      embeddedWithParam2: embeddedCount,
    },
    byCategory,
    byLanguage,
    congestedRoads,
    topLocations,
    clusters,
    routeComparisonStats: {
      corridorsAnalyzed: validPairs,
      avgTimeSavedByAltRouteMin:
        validPairs > 0 ? Number((totalTimeSaved / validPairs).toFixed(1)) : 0,
      avgCongestionReductionPct:
        validPairs > 0 ? Math.round(totalCongestionReduction / validPairs) : 0,
    },
  };
}
