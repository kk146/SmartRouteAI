import { Router } from 'express';
import { dataStore } from '../db/store.js';
import { param2Service } from '../services/Param2EmbeddingService.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'SmartRoute AI Backend',
    storage: dataStore.getStorageMode(),
    timestamp: new Date().toISOString(),
    param2Configured: param2Service.isConfigured(),
  });
});

router.get('/param2/status', async (_req, res) => {
  try {
    res.json(await param2Service.getStatus());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Status check failed' });
  }
});

router.get('/param2/logs', async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const [total, logs] = await Promise.all([
      dataStore.getTotalLogsCount(),
      dataStore.getLogs(limit),
    ]);
    res.json({ total, logs });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load logs' });
  }
});

router.post('/param2/reindex', async (_req, res) => {
  if (!param2Service.isConfigured()) {
    res.status(400).json({
      error: 'BharatGen Param 2 Embedding API is not configured.',
      missingConfig: param2Service.getMissingConfig(),
    });
    return;
  }

  try {
    const incidents = await dataStore.getAllIncidents();
    const result = await param2Service.ensureIncidentEmbeddings(incidents);
    res.json({
      ok: true,
      ...result,
      status: await param2Service.getStatus(),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Reindexing failed.',
    });
  }
});

export default router;
