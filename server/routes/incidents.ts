import { Router } from 'express';
import { EDGE_MAP, NODE_MAP } from '../../src/algorithms/cityGraph.js';
import {
  cosineSimilarity,
  dotProduct,
  keywordSimilarity,
} from '../../src/algorithms/similarity.js';
import type {
  IncidentCategory,
  IncidentSearchResult,
  IncidentSeverity,
  SemanticSearchResponse,
  SupportedLanguageCode,
  TrafficIncident,
} from '../../src/types/index.js';
import { dataStore } from '../db/store.js';
import {
  getLanguageName,
  INCIDENT_CATEGORIES,
  SUPPORTED_LANGUAGES,
} from '../models/incident.js';
import {
  param2Service,
  Param2UnconfiguredError,
} from '../services/Param2EmbeddingService.js';

const router = Router();

function toPublicIncident(inc: TrafficIncident) {
  const { embedding, ...rest } = inc;
  return {
    ...rest,
    hasEmbedding: Array.isArray(embedding) && embedding.length > 0,
  };
}

router.get('/meta', (_req, res) => {
  res.json({
    categories: INCIDENT_CATEGORIES,
    languages: SUPPORTED_LANGUAGES,
  });
});

router.get('/', async (req, res) => {
  try {
    const { category, language, severity, status, source } = req.query;
    let list = await dataStore.getAllIncidents();

    if (typeof category === 'string' && category && category !== 'all') {
      list = list.filter((i) => i.category === category);
    }
    if (typeof language === 'string' && language && language !== 'all') {
      list = list.filter((i) => i.language === language);
    }
    if (typeof severity === 'string' && severity && severity !== 'all') {
      list = list.filter((i) => i.severity === severity);
    }
    if (typeof status === 'string' && status && status !== 'all') {
      list = list.filter((i) => i.status === status);
    }
    if (typeof source === 'string' && source && source !== 'all') {
      list = list.filter((i) => i.source === source);
    }

    res.json({
      total: list.length,
      incidents: list.map(toPublicIncident),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load incidents' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      title,
      description,
      language,
      category,
      severity,
      locationName,
      roadSegmentId,
    } = req.body as {
      title?: string;
      description?: string;
      language?: SupportedLanguageCode;
      category?: IncidentCategory;
      severity?: IncidentSeverity;
      locationName?: string;
      roadSegmentId?: string;
    };

    if (!description || description.trim().length < 5) {
      res.status(400).json({ error: 'Incident description must be at least 5 characters.' });
      return;
    }

    const validCategory = INCIDENT_CATEGORIES.some((c) => c.id === category)
      ? (category as IncidentCategory)
      : 'heavy_traffic';
    const validLang: SupportedLanguageCode = SUPPORTED_LANGUAGES.some((l) => l.code === language)
      ? (language as SupportedLanguageCode)
      : 'en';
    const validSeverity: IncidentSeverity = ['low', 'medium', 'high', 'critical'].includes(
      severity ?? ''
    )
      ? (severity as IncidentSeverity)
      : 'medium';

    const edge = roadSegmentId ? EDGE_MAP.get(roadSegmentId) : undefined;
    const fromNode = edge ? NODE_MAP.get(edge.from) : undefined;
    const toNode = edge ? NODE_MAP.get(edge.to) : undefined;

    const coordinates =
      fromNode && toNode
        ? {
            lat: Number(((fromNode.coordinates.lat + toNode.coordinates.lat) / 2).toFixed(5)),
            lng: Number(((fromNode.coordinates.lng + toNode.coordinates.lng) / 2).toFixed(5)),
          }
        : { lat: 19.115, lng: 72.885 };

    const newIncident: TrafficIncident = {
      id: `inc-user-${Date.now()}`,
      title:
        (title && title.trim()) ||
        `${edge ? edge.roadName : locationName || 'Mumbai Corridor'} — Reported Incident`,
      description: description.trim(),
      language: validLang,
      languageName: getLanguageName(validLang),
      category: validCategory,
      severity: validSeverity,
      locationName: (locationName && locationName.trim()) || edge?.roadName || 'Mumbai Metro',
      roadSegmentId: edge?.id ?? 'jvlr_west',
      coordinates,
      reportedAt: new Date().toISOString(),
      source: 'user_submitted',
      status: 'active',
    };

    await dataStore.addIncident(newIncident);

    let embeddingStatus: 'embedded' | 'unconfigured' | 'error' = 'unconfigured';
    let embeddingMessage =
      'Incident saved to Supabase Postgres. Configure PARAM2_API_URL in .env to generate its BharatGen Param 2 embedding.';

    if (param2Service.isConfigured()) {
      try {
        const compositeText = `${newIncident.title}. ${newIncident.description} (${newIncident.locationName})`;
        const embedRes = await param2Service.embedText(compositeText, 'embed_new_incident_report');
        const hash = param2Service.hashText(compositeText);
        await dataStore.updateIncidentEmbedding(
          newIncident.id,
          embedRes.vectors[0],
          embedRes.model,
          hash
        );
        embeddingStatus = 'embedded';
        embeddingMessage = `Embedded with ${embedRes.model} (${embedRes.dimensions}d) in ${embedRes.latencyMs}ms.`;
      } catch (err) {
        embeddingStatus = 'error';
        embeddingMessage =
          err instanceof Error ? err.message : 'Failed to embed incident with Param 2 API.';
      }
    }

    const saved = (await dataStore.getIncidentById(newIncident.id)) ?? newIncident;
    res.status(201).json({
      incident: toPublicIncident(saved),
      embeddingStatus,
      embeddingMessage,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create incident' });
  }
});

router.post('/search', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {
      query,
      metric = 'cosine',
      category,
      language,
      topK = 10,
    } = req.body as {
      query?: string;
      metric?: 'cosine' | 'dot';
      category?: string;
      language?: string;
      topK?: number;
    };

    if (!query || query.trim().length < 2) {
      res.status(400).json({ error: 'Please provide a search query of at least 2 characters.' });
      return;
    }

    let pool = await dataStore.getAllIncidents();
    if (category && category !== 'all') {
      pool = pool.filter((i) => i.category === category);
    }
    if (language && language !== 'all') {
      pool = pool.filter((i) => i.language === language);
    }

    const limit = Math.min(25, Math.max(1, Number(topK) || 10));

    if (param2Service.isConfigured()) {
      try {
        await param2Service.ensureIncidentEmbeddings(pool);
        const queryEmbed = await param2Service.embedText(
          query.trim(),
          'semantic_incident_search_query'
        );
        const qVec = queryEmbed.vectors[0];

        const scored: IncidentSearchResult[] = pool
          .filter((inc) => Array.isArray(inc.embedding) && inc.embedding.length > 0)
          .map((inc) => {
            const score =
              metric === 'dot'
                ? dotProduct(qVec, inc.embedding!)
                : cosineSimilarity(qVec, inc.embedding!);
            return {
              incident: toPublicIncident(inc),
              score: Number(score.toFixed(4)),
              method: (metric === 'dot' ? 'param2_dot' : 'param2_cosine') as
                | 'param2_dot'
                | 'param2_cosine',
            };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);

        const payload: SemanticSearchResponse = {
          query: query.trim(),
          metric,
          mode: 'param2_semantic',
          latencyMs: Date.now() - startedAt,
          totalSearched: pool.length,
          results: scored,
        };
        res.json(payload);
        return;
      } catch (err) {
        const reason =
          err instanceof Param2UnconfiguredError
            ? err.message
            : err instanceof Error
              ? `Param 2 API error: ${err.message}`
              : 'Param 2 API call failed.';
        const fallbackResults = runKeywordBaseline(query.trim(), pool, limit);
        const payload: SemanticSearchResponse = {
          query: query.trim(),
          metric,
          mode: 'keyword_baseline_fallback',
          warning: `${reason} Showing non-AI keyword baseline results instead (cross-lingual semantic matching requires a live Param 2 endpoint).`,
          latencyMs: Date.now() - startedAt,
          totalSearched: pool.length,
          results: fallbackResults,
        };
        res.json(payload);
        return;
      }
    }

    const missing = param2Service.getMissingConfig().join(', ');
    const fallbackResults = runKeywordBaseline(query.trim(), pool, limit);
    const payload: SemanticSearchResponse = {
      query: query.trim(),
      metric,
      mode: 'keyword_baseline_fallback',
      warning: `BharatGen Param 2 Embedding API is not configured (missing: ${missing}). Showing non-AI lexical keyword baseline results. Add your Param 2 endpoint in environment variables to enable true multilingual semantic search.`,
      latencyMs: Date.now() - startedAt,
      totalSearched: pool.length,
      results: fallbackResults,
    };
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Search failed' });
  }
});

function runKeywordBaseline(
  query: string,
  pool: TrafficIncident[],
  limit: number
): IncidentSearchResult[] {
  return pool
    .map((inc) => {
      const docText = `${inc.title} ${inc.description} ${inc.locationName} ${inc.category.replace('_', ' ')}`;
      const { score, matchedTerms } = keywordSimilarity(query, docText);
      return {
        incident: toPublicIncident(inc),
        score,
        method: 'keyword_baseline' as const,
        matchedTerms,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export default router;
