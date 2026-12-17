import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import analyticsRouter from './routes/analytics.js';
import incidentsRouter from './routes/incidents.js';
import routesRouter from './routes/routes.js';
import systemRouter from './routes/system.js';

dotenv.config();

export const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// API Routes
app.use('/api', systemRouter);
app.use('/api/incidents', incidentsRouter);
app.use('/api/routes', routesRouter);
app.use('/api/analytics', analyticsRouter);
