import type {
  IncidentSeverity,
  RoadEdge,
  RoadNode,
  RouteOption,
  TrafficIncident,
  TravelMode,
} from '../types/index.js';
import { CITY_EDGES, CITY_NODES, EDGE_MAP, NODE_MAP } from './cityGraph.js';

/**
 * Conventional graph-based route optimization using Dijkstra and A* algorithms.
 * Combines road distance, simulated baseline congestion, and active reported traffic incidents.
 *
 * NOTE: BharatGen Param 2 Embedding is NEVER claimed to calculate routes.
 * Param 2 performs semantic matching of traffic reports; Dijkstra/A* compute optimal paths.
 */

const SEVERITY_CONGESTION_PENALTY: Record<IncidentSeverity, number> = {
  low: 0.12,
  medium: 0.28,
  high: 0.45,
  critical: 0.72,
};

const MODE_SPEED_MULTIPLIER: Record<TravelMode, number> = {
  car: 1.0,
  two_wheeler: 1.15,
  bus: 0.78,
};

function haversineKm(a: RoadNode, b: RoadNode): number {
  const R = 6371;
  const dLat = ((b.coordinates.lat - a.coordinates.lat) * Math.PI) / 180;
  const dLng = ((b.coordinates.lng - a.coordinates.lng) * Math.PI) / 180;
  const lat1 = (a.coordinates.lat * Math.PI) / 180;
  const lat2 = (b.coordinates.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function computeEffectiveEdgeCongestion(
  edge: RoadEdge,
  activeIncidents: TrafficIncident[]
): { congestion: number; incidents: TrafficIncident[] } {
  const matching = activeIncidents.filter(
    (inc) => inc.status === 'active' && inc.roadSegmentId === edge.id
  );
  let extra = 0;
  for (const inc of matching) {
    extra += SEVERITY_CONGESTION_PENALTY[inc.severity];
    if (inc.category === 'road_closure') {
      extra += 0.5;
    }
  }
  const congestion = Math.min(0.95, edge.simulatedCongestion + extra);
  return { congestion, incidents: matching };
}

function edgeTravelMinutes(
  edge: RoadEdge,
  congestion: number,
  mode: TravelMode,
  penalizedEdgeIds?: Set<string>
): number {
  const modeMult = MODE_SPEED_MULTIPLIER[mode];
  // Effective speed drops sharply as congestion approaches 0.95
  const effectiveSpeed = Math.max(6, edge.baseSpeedKmh * modeMult * (1 - congestion * 0.78));
  let minutes = (edge.distanceKm / effectiveSpeed) * 60;
  if (penalizedEdgeIds?.has(edge.id)) {
    minutes *= 2.35; // Penalty factor to discover genuinely distinct alternative paths
  }
  return minutes;
}

interface AdjacencyEntry {
  to: string;
  edge: RoadEdge;
}

function buildAdjacency(): Map<string, AdjacencyEntry[]> {
  const adj = new Map<string, AdjacencyEntry[]>();
  for (const node of CITY_NODES) {
    adj.set(node.id, []);
  }
  for (const edge of CITY_EDGES) {
    adj.get(edge.from)?.push({ to: edge.to, edge });
    adj.get(edge.to)?.push({ to: edge.from, edge });
  }
  return adj;
}

const ADJACENCY = buildAdjacency();

/**
 * Shortest path using either Dijkstra (heuristic = 0) or A* (Haversine time lower bound).
 */
function findPath(
  startId: string,
  goalId: string,
  activeIncidents: TrafficIncident[],
  mode: TravelMode,
  algorithm: 'dijkstra' | 'astar',
  costMode: 'time' | 'distance',
  penalizedEdgeIds?: Set<string>
): { nodeIds: string[]; edgeIds: string[] } | null {
  const goalNode = NODE_MAP.get(goalId);
  if (!NODE_MAP.has(startId) || !goalNode) return null;

  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, string>();
  const openSet = new Set<string>([startId]);
  const closedSet = new Set<string>();

  for (const n of CITY_NODES) {
    gScore.set(n.id, Infinity);
    fScore.set(n.id, Infinity);
  }
  gScore.set(startId, 0);

  const heuristic = (nodeId: string): number => {
    if (algorithm === 'dijkstra') return 0;
    const node = NODE_MAP.get(nodeId)!;
    const distKm = haversineKm(node, goalNode);
    if (costMode === 'distance') return distKm;
    // Admissible lower-bound travel time assuming max speed 80 km/h
    return (distKm / 80) * 60;
  };

  fScore.set(startId, heuristic(startId));

  while (openSet.size > 0) {
    let current = '';
    let lowestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = id;
      }
    }

    if (!current) break;
    if (current === goalId) {
      const nodeIds: string[] = [goalId];
      const edgeIds: string[] = [];
      let cur = goalId;
      while (prevNode.has(cur)) {
        edgeIds.unshift(prevEdge.get(cur)!);
        cur = prevNode.get(cur)!;
        nodeIds.unshift(cur);
      }
      return { nodeIds, edgeIds };
    }

    openSet.delete(current);
    closedSet.add(current);

    for (const neighbor of ADJACENCY.get(current) ?? []) {
      if (closedSet.has(neighbor.to)) continue;
      const { congestion } = computeEffectiveEdgeCongestion(neighbor.edge, activeIncidents);
      const weight =
        costMode === 'distance'
          ? neighbor.edge.distanceKm * (penalizedEdgeIds?.has(neighbor.edge.id) ? 2.0 : 1.0)
          : edgeTravelMinutes(neighbor.edge, congestion, mode, penalizedEdgeIds);

      const tentativeG = (gScore.get(current) ?? Infinity) + weight;
      if (tentativeG < (gScore.get(neighbor.to) ?? Infinity)) {
        prevNode.set(neighbor.to, current);
        prevEdge.set(neighbor.to, neighbor.edge.id);
        gScore.set(neighbor.to, tentativeG);
        fScore.set(neighbor.to, tentativeG + heuristic(neighbor.to));
        openSet.add(neighbor.to);
      }
    }
  }

  return null;
}

function buildRouteOption(
  id: string,
  label: string,
  algorithm: 'dijkstra' | 'astar',
  path: { nodeIds: string[]; edgeIds: string[] },
  activeIncidents: TrafficIncident[],
  mode: TravelMode
): RouteOption {
  const nodes = path.nodeIds.map((nid) => NODE_MAP.get(nid)!);
  const edges = path.edgeIds.map((eid) => EDGE_MAP.get(eid)!);

  let distanceKm = 0;
  let estimatedMinutes = 0;
  let freeFlowMinutes = 0;
  let weightedCongestionSum = 0;
  const routeIncidents: RouteOption['activeIncidentsOnRoute'] = [];

  for (const edge of edges) {
    const { congestion, incidents } = computeEffectiveEdgeCongestion(edge, activeIncidents);
    distanceKm += edge.distanceKm;
    estimatedMinutes += edgeTravelMinutes(edge, congestion, mode);
    freeFlowMinutes += (edge.distanceKm / (edge.baseSpeedKmh * MODE_SPEED_MULTIPLIER[mode])) * 60;
    weightedCongestionSum += congestion * edge.distanceKm;

    for (const inc of incidents) {
      routeIncidents.push({
        id: inc.id,
        title: inc.title,
        category: inc.category,
        severity: inc.severity,
        locationName: inc.locationName,
        languageName: inc.languageName,
      });
    }
  }

  const avgCongestion = distanceKm > 0 ? weightedCongestionSum / distanceKm : 0;
  const congestionScore = Math.round(avgCongestion * 100);
  const congestionLevel: RouteOption['congestionLevel'] =
    congestionScore >= 72
      ? 'severe'
      : congestionScore >= 52
        ? 'high'
        : congestionScore >= 32
          ? 'moderate'
          : 'low';

  const roundedEst = Math.max(1, Math.round(estimatedMinutes));
  const roundedFree = Math.max(1, Math.round(freeFlowMinutes));

  return {
    id,
    label,
    algorithm,
    isRecommended: false,
    nodes,
    edgeIds: path.edgeIds,
    roadNames: edges.map((e) => e.roadName),
    distanceKm: Number(distanceKm.toFixed(1)),
    estimatedMinutes: roundedEst,
    freeFlowMinutes: roundedFree,
    delayMinutes: Math.max(0, roundedEst - roundedFree),
    congestionLevel,
    congestionScore,
    activeIncidentsOnRoute: routeIncidents,
    explanation: '',
    coordinates: nodes.map((n) => [n.coordinates.lat, n.coordinates.lng]),
    scenePoints: nodes.map((n) => n.scenePos),
  };
}

export function planRoutes(
  originId: string,
  destinationId: string,
  activeIncidents: TrafficIncident[],
  mode: TravelMode = 'car'
): RouteOption[] {
  if (originId === destinationId) return [];

  const candidates: RouteOption[] = [];
  const seenSignatures = new Set<string>();

  const addIfUnique = (opt: RouteOption | null) => {
    if (!opt) return;
    const sig = opt.edgeIds.join('|');
    if (!seenSignatures.has(sig)) {
      seenSignatures.add(sig);
      candidates.push(opt);
    }
  };

  // 1. Optimal congestion-aware route via A*
  const fastestAStar = findPath(originId, destinationId, activeIncidents, mode, 'astar', 'time');
  if (fastestAStar) {
    addIfUnique(
      buildRouteOption('route-astar-optimal', 'Fastest Congestion-Aware Route', 'astar', fastestAStar, activeIncidents, mode)
    );
  }

  // 2. Alternative route via Dijkstra penalizing edges of the first route
  if (fastestAStar) {
    const penalized = new Set(fastestAStar.edgeIds);
    const altDijkstra = findPath(
      originId,
      destinationId,
      activeIncidents,
      mode,
      'dijkstra',
      'time',
      penalized
    );
    if (altDijkstra) {
      addIfUnique(
        buildRouteOption('route-dijkstra-alt', 'Alternative Corridor Route', 'dijkstra', altDijkstra, activeIncidents, mode)
      );
    }
  }

  // 3. Shortest distance route via Dijkstra (shows why shortest distance may be slower due to incidents!)
  const shortestDist = findPath(
    originId,
    destinationId,
    activeIncidents,
    mode,
    'dijkstra',
    'distance'
  );
  if (shortestDist) {
    addIfUnique(
      buildRouteOption('route-dijkstra-short', 'Shortest Distance Route', 'dijkstra', shortestDist, activeIncidents, mode)
    );
  }

  // Sort by estimated travel time ascending
  candidates.sort((a, b) => a.estimatedMinutes - b.estimatedMinutes);

  // Mark fastest as recommended and generate clear, human-readable explanations
  const best = candidates[0];
  if (best) {
    best.isRecommended = true;
    const slower = candidates[1];
    if (slower) {
      const savedMin = Math.max(0, slower.estimatedMinutes - best.estimatedMinutes);
      const avoidedIncidents = Math.max(
        0,
        slower.activeIncidentsOnRoute.length - best.activeIncidentsOnRoute.length
      );
      const parts: string[] = [
        `Computed via ${best.algorithm === 'astar' ? 'A*' : 'Dijkstra'} graph search.`,
      ];
      if (savedMin > 0) {
        parts.push(`Saves ~${savedMin} min compared to ${slower.label}.`);
      }
      if (avoidedIncidents > 0) {
        parts.push(
          `Avoids ${avoidedIncidents} active traffic incident${avoidedIncidents > 1 ? 's' : ''} impacting alternative corridors.`
        );
      } else {
        parts.push(`Maintains lower average congestion (${best.congestionScore}%) across ${best.distanceKm} km.`);
      }
      best.explanation = parts.join(' ');
    } else {
      best.explanation = `Optimal route computed via A* (${best.distanceKm} km, ${best.congestionScore}% congestion).`;
    }

    for (let i = 1; i < candidates.length; i++) {
      const alt = candidates[i];
      const extraMin = alt.estimatedMinutes - best.estimatedMinutes;
      const incCount = alt.activeIncidentsOnRoute.length;
      alt.explanation =
        incCount > 0
          ? `${extraMin > 0 ? `+${extraMin} min slower` : 'Comparable ETA'} (${alt.distanceKm} km). Impacted by ${incCount} active incident${incCount > 1 ? 's' : ''} (${alt.activeIncidentsOnRoute.map((x) => x.locationName).slice(0, 2).join(', ')}).`
          : `${extraMin > 0 ? `+${extraMin} min slower` : 'Comparable ETA'} (${alt.distanceKm} km) with ${alt.congestionScore}% simulated corridor congestion.`;
    }
  }

  return candidates;
}
