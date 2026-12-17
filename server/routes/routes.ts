import { Router } from 'express';
import { CITY_EDGES, CITY_NODES, NODE_MAP } from '../../src/algorithms/cityGraph.js';
import { computeEffectiveEdgeCongestion, planRoutes } from '../../src/algorithms/routing.js';
import type { RoutePlanResponse, TravelMode } from '../../src/types/index.js';
import { dataStore } from '../db/store.js';

const router = Router();

router.get('/network', async (_req, res) => {
  try {
    const activeIncidents = (await dataStore.getAllIncidents()).filter(
      (i) => i.status === 'active'
    );

    const edges = CITY_EDGES.map((edge) => {
      const { congestion, incidents } = computeEffectiveEdgeCongestion(edge, activeIncidents);
      return {
        ...edge,
        effectiveCongestion: Number(congestion.toFixed(3)),
        activeIncidentCount: incidents.length,
      };
    });

    res.json({
      dataNotice:
        'Road network topology and baseline congestion are simulated Mumbai demo data dynamically weighted by active reported incidents.',
      nodes: CITY_NODES,
      edges,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load network' });
  }
});

router.post('/plan', async (req, res) => {
  try {
    const { originId, destinationId, travelMode = 'car' } = req.body as {
      originId?: string;
      destinationId?: string;
      travelMode?: TravelMode;
    };

    if (!originId || !destinationId) {
      res.status(400).json({ error: 'Both originId and destinationId are required.' });
      return;
    }

    const origin = NODE_MAP.get(originId);
    const destination = NODE_MAP.get(destinationId);

    if (!origin || !destination) {
      res.status(404).json({ error: 'Invalid origin or destination node ID.' });
      return;
    }

    if (originId === destinationId) {
      res.status(400).json({ error: 'Origin and destination must be different locations.' });
      return;
    }

    const validMode: TravelMode = ['car', 'two_wheeler', 'bus'].includes(travelMode)
      ? travelMode
      : 'car';

    const activeIncidents = (await dataStore.getAllIncidents()).filter(
      (i) => i.status === 'active'
    );
    const routes = planRoutes(originId, destinationId, activeIncidents, validMode);

    const response: RoutePlanResponse = {
      origin,
      destination,
      travelMode: validMode,
      dataNotice:
        'Simulated Mumbai corridor traffic data combined with active incident reports. Routes are computed using conventional A* and Dijkstra graph algorithms (not by Param 2).',
      routes,
    };

    res.json(response);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Route planning failed' });
  }
});

export default router;
