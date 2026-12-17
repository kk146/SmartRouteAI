import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { app } from './app.js';
import { dataStore } from './db/store.js';
import { param2Service } from './services/Param2EmbeddingService.js';

const PORT = Number(process.env.PORT) || 4000;

// Serve built frontend in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, async () => {
  const status = await param2Service.getStatus().catch(() => null);
  console.log(`\n[SmartRoute AI] Express API listening on http://localhost:${PORT}`);
  console.log(`[SmartRoute AI] Storage backend: ${dataStore.getStorageMode()}`);
  if (status) {
    console.log(
      `[SmartRoute AI] BharatGen Param 2 status: ${
        status.configured
          ? `CONFIGURED (model=${status.model})`
          : `UNCONFIGURED (missing: ${status.missingConfig.join(', ')})`
      }`
    );
    console.log(
      `[SmartRoute AI] Loaded ${status.totalIncidentsCount} incidents (${status.embeddedIncidentsCount} with stored Param 2 embeddings).\n`
    );
  }
});
