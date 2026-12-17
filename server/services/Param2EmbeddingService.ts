import crypto from 'node:crypto';
import type { Param2CallLog, Param2Status, TrafficIncident } from '../../src/types/index.js';
import { dataStore } from '../db/store.js';

export interface Param2EmbedResult {
  vectors: number[][];
  model: string;
  dimensions: number;
  latencyMs: number;
  cacheHits: number;
  apiCalls: number;
}

export class Param2UnconfiguredError extends Error {
  public readonly missingConfig: string[];
  constructor(missingConfig: string[]) {
    super(
      `BharatGen Param 2 Embedding API is not configured. Missing environment variable(s): ${missingConfig.join(', ')}. Configure .env according to .env.example and official event API documentation.`
    );
    this.name = 'Param2UnconfiguredError';
    this.missingConfig = missingConfig;
  }
}

/**
 * Dedicated isolated adapter for BharatGen Param 2 Embedding.
 *
 * COMPETITION COMPLIANCE:
 * - BharatGen Param 2 Embedding is the ONLY AI model called by this application.
 * - No hardcoded endpoints or keys; all credentials come from environment variables.
 * - Reuses stored/cached embeddings via SHA-256 content hashing (persisted in Supabase pgvector).
 * - Supports batching, timeout protection, rate-limit backoff, schema validation, and call logging.
 */
export class Param2EmbeddingService {
  private lastError: string | undefined;

  private getConfig() {
    const apiUrl = (process.env.PARAM2_API_URL ?? '').trim();
    const apiKey = (process.env.PARAM2_API_KEY ?? '').trim();
    const model = (process.env.PARAM2_MODEL ?? 'bharatgenai/Param2-Embedding-1.4B').trim();
    const authHeader = (process.env.PARAM2_AUTH_HEADER ?? 'Authorization').trim();
    const authPrefix = (process.env.PARAM2_AUTH_PREFIX ?? 'Bearer').trim();
    const timeoutMs = Number(process.env.PARAM2_TIMEOUT_MS ?? 15000);
    const dimensionsRaw = (process.env.PARAM2_DIMENSIONS ?? '').trim();
    const dimensions = dimensionsRaw ? Number(dimensionsRaw) : undefined;
    const maxBatchSize = Math.max(1, Number(process.env.PARAM2_MAX_BATCH_SIZE ?? 16));

    return {
      apiUrl,
      apiKey,
      model,
      authHeader,
      authPrefix,
      timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000,
      dimensions:
        dimensions && Number.isFinite(dimensions) && dimensions > 0 ? dimensions : undefined,
      maxBatchSize,
    };
  }

  public getMissingConfig(): string[] {
    const cfg = this.getConfig();
    const missing: string[] = [];
    if (!cfg.apiUrl) missing.push('PARAM2_API_URL');
    return missing;
  }

  public isConfigured(): boolean {
    return this.getMissingConfig().length === 0;
  }

  public hashText(text: string): string {
    const cfg = this.getConfig();
    const normalized = text.trim().normalize('NFC');
    return crypto
      .createHash('sha256')
      .update(`${cfg.model}::${cfg.dimensions ?? 'native'}::${normalized}`)
      .digest('hex');
  }

  public async getStatus(): Promise<Param2Status> {
    const cfg = this.getConfig();
    const [incidents, cachedCount, totalLogs, recentLogs] = await Promise.all([
      dataStore.getAllIncidents(),
      dataStore.getCachedEmbeddingsCount(),
      dataStore.getTotalLogsCount(),
      dataStore.getLogs(1),
    ]);
    const embeddedIncidents = incidents.filter(
      (i) => Array.isArray(i.embedding) && i.embedding.length > 0
    );

    return {
      configured: this.isConfigured(),
      model: cfg.model,
      endpointConfigured: Boolean(cfg.apiUrl),
      apiKeyConfigured: Boolean(cfg.apiKey),
      missingConfig: this.getMissingConfig(),
      cachedEmbeddingsCount: cachedCount,
      totalIncidentsCount: incidents.length,
      embeddedIncidentsCount: embeddedIncidents.length,
      totalApiCallsLogged: totalLogs,
      lastCallAt: recentLogs[0]?.timestamp,
      lastError: this.lastError,
    };
  }

  private async logCall(entry: Omit<Param2CallLog, 'id' | 'timestamp'>) {
    const log: Param2CallLog = {
      id: `p2-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    await dataStore.appendLog(log).catch(() => {});
  }

  private async requestEmbeddingsChunk(
    texts: string[],
    purpose: string
  ): Promise<number[][]> {
    const cfg = this.getConfig();
    if (!cfg.apiUrl) {
      const missing = this.getMissingConfig();
      await this.logCall({
        purpose,
        inputCount: texts.length,
        inputPreview: texts.slice(0, 3).map((t) => t.slice(0, 80)),
        model: cfg.model,
        latencyMs: 0,
        cacheHit: false,
        status: 'unconfigured',
        errorMessage: `Missing: ${missing.join(', ')}`,
      });
      throw new Param2UnconfiguredError(missing);
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (cfg.apiKey) {
      headers[cfg.authHeader] = cfg.authPrefix
        ? `${cfg.authPrefix} ${cfg.apiKey}`
        : cfg.apiKey;
    }

    const payload: Record<string, unknown> = {
      model: cfg.model,
      input: texts.length === 1 ? texts[0] : texts,
    };
    if (cfg.dimensions) {
      payload.dimensions = cfg.dimensions;
    }

    const maxRetries = 2;
    let lastErr: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

      try {
        const response = await fetch(cfg.apiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timer);

        const latencyMs = Date.now() - startedAt;

        if (response.status === 429 || response.status >= 500) {
          const bodyText = await response.text().catch(() => '');
          lastErr = new Error(
            `Param 2 API HTTP ${response.status}: ${bodyText.slice(0, 200)}`
          );
          if (attempt < maxRetries) {
            const backoffMs = 500 * Math.pow(2, attempt);
            await new Promise((r) => setTimeout(r, backoffMs));
            continue;
          }
          this.lastError = lastErr.message;
          await this.logCall({
            purpose,
            inputCount: texts.length,
            inputPreview: texts.slice(0, 3).map((t) => t.slice(0, 80)),
            model: cfg.model,
            latencyMs,
            cacheHit: false,
            status: 'error',
            errorMessage: lastErr.message,
          });
          throw lastErr;
        }

        if (!response.ok) {
          const bodyText = await response.text().catch(() => '');
          const err = new Error(
            `Param 2 API returned HTTP ${response.status}: ${bodyText.slice(0, 250)}`
          );
          this.lastError = err.message;
          await this.logCall({
            purpose,
            inputCount: texts.length,
            inputPreview: texts.slice(0, 3).map((t) => t.slice(0, 80)),
            model: cfg.model,
            latencyMs,
            cacheHit: false,
            status: 'error',
            errorMessage: err.message,
          });
          throw err;
        }

        const json = (await response.json()) as Record<string, unknown>;
        const vectors = this.extractVectors(json, texts.length);

        this.lastError = undefined;
        await this.logCall({
          purpose,
          inputCount: texts.length,
          inputPreview: texts.slice(0, 3).map((t) => t.slice(0, 80)),
          model: cfg.model,
          dimensions: vectors[0]?.length,
          latencyMs,
          cacheHit: false,
          status: 'success',
        });

        return vectors;
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof Param2UnconfiguredError) throw error;
        const msg =
          error instanceof Error
            ? error.name === 'AbortError'
              ? `Param 2 API request timed out after ${cfg.timeoutMs}ms`
              : error.message
            : String(error);
        lastErr = new Error(msg);
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
        this.lastError = msg;
        await this.logCall({
          purpose,
          inputCount: texts.length,
          inputPreview: texts.slice(0, 3).map((t) => t.slice(0, 80)),
          model: cfg.model,
          latencyMs: Date.now() - startedAt,
          cacheHit: false,
          status: 'error',
          errorMessage: msg,
        });
        throw lastErr;
      }
    }

    throw lastErr ?? new Error('Unknown Param 2 embedding error');
  }

  private extractVectors(json: Record<string, unknown>, expectedCount: number): number[][] {
    if (Array.isArray(json.data)) {
      const items = [...(json.data as Array<{ index?: number; embedding?: unknown }>)];
      items.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      const vectors = items.map((item) => item.embedding);
      if (
        vectors.length === expectedCount &&
        vectors.every(
          (v) => Array.isArray(v) && v.length > 0 && v.every((n) => typeof n === 'number')
        )
      ) {
        return vectors as number[][];
      }
    }

    if (Array.isArray(json.embeddings)) {
      const vectors = json.embeddings as unknown[];
      if (
        vectors.length === expectedCount &&
        vectors.every(
          (v) => Array.isArray(v) && v.length > 0 && v.every((n) => typeof n === 'number')
        )
      ) {
        return vectors as number[][];
      }
    }

    if (expectedCount === 1 && Array.isArray(json.embedding)) {
      const v = json.embedding as unknown[];
      if (v.length > 0 && v.every((n) => typeof n === 'number')) {
        return [v as number[]];
      }
    }

    throw new Error(
      'Invalid Param 2 Embedding API response schema: expected OpenAI-compatible data[].embedding or embeddings[][].'
    );
  }

  public async embedText(text: string, purpose: string): Promise<Param2EmbedResult> {
    return this.embedBatch([text], purpose);
  }

  public async embedBatch(texts: string[], purpose: string): Promise<Param2EmbedResult> {
    const cfg = this.getConfig();
    const startedAt = Date.now();
    const results: Array<number[] | undefined> = new Array(texts.length);
    const missingIndices: number[] = [];
    const missingTexts: string[] = [];
    const hashes = texts.map((t) => this.hashText(t));

    let cacheHits = 0;
    for (let i = 0; i < texts.length; i++) {
      const cached = await dataStore.getCachedEmbedding(hashes[i]);
      if (cached) {
        results[i] = cached.vector;
        cacheHits++;
      } else {
        missingIndices.push(i);
        missingTexts.push(texts[i]);
      }
    }

    if (cacheHits > 0 && missingTexts.length === 0) {
      await this.logCall({
        purpose: `${purpose} (cached)`,
        inputCount: texts.length,
        inputPreview: texts.slice(0, 3).map((t) => t.slice(0, 80)),
        model: cfg.model,
        dimensions: results[0]?.length,
        latencyMs: Date.now() - startedAt,
        cacheHit: true,
        status: 'success',
      });
    }

    let apiCalls = 0;
    for (let offset = 0; offset < missingTexts.length; offset += cfg.maxBatchSize) {
      const chunkTexts = missingTexts.slice(offset, offset + cfg.maxBatchSize);
      const chunkVectors = await this.requestEmbeddingsChunk(chunkTexts, purpose);
      apiCalls++;

      for (let j = 0; j < chunkVectors.length; j++) {
        const originalIdx = missingIndices[offset + j];
        const vec = chunkVectors[j];
        results[originalIdx] = vec;
        await dataStore.setCachedEmbedding(hashes[originalIdx], cfg.model, vec);
      }
    }

    const finalVectors = results as number[][];
    return {
      vectors: finalVectors,
      model: cfg.model,
      dimensions: finalVectors[0]?.length ?? 0,
      latencyMs: Date.now() - startedAt,
      cacheHits,
      apiCalls,
    };
  }

  public async ensureIncidentEmbeddings(incidents: TrafficIncident[]): Promise<{
    newlyEmbedded: number;
    reused: number;
  }> {
    const toEmbed: TrafficIncident[] = [];
    let reused = 0;

    for (const inc of incidents) {
      const compositeText = `${inc.title}. ${inc.description} (${inc.locationName})`;
      const currentHash = this.hashText(compositeText);
      if (
        Array.isArray(inc.embedding) &&
        inc.embedding.length > 0 &&
        inc.embeddingHash === currentHash
      ) {
        reused++;
      } else {
        const cached = await dataStore.getCachedEmbedding(currentHash);
        if (cached) {
          await dataStore.updateIncidentEmbedding(inc.id, cached.vector, cached.model, currentHash);
          inc.embedding = cached.vector;
          reused++;
        } else {
          toEmbed.push(inc);
        }
      }
    }

    if (toEmbed.length > 0) {
      const texts = toEmbed.map((inc) => `${inc.title}. ${inc.description} (${inc.locationName})`);
      const res = await this.embedBatch(texts, 'index_incident_records');
      for (let i = 0; i < toEmbed.length; i++) {
        const inc = toEmbed[i];
        const hash = this.hashText(texts[i]);
        await dataStore.updateIncidentEmbedding(inc.id, res.vectors[i], res.model, hash);
        inc.embedding = res.vectors[i];
      }
    }

    return { newlyEmbedded: toEmbed.length, reused };
  }
}

export const param2Service = new Param2EmbeddingService();
