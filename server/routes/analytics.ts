import { Router } from 'express';
import { dataStore } from '../db/store.js';
import { computeAnalytics } from '../services/analyticsService.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const incidents = await dataStore.getAllIncidents();
    const analytics = computeAnalytics(incidents);
    res.json(analytics);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analytics failed' });
  }
});

export default router;
