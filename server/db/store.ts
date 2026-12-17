import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import type {
  IncidentCategory,
  IncidentSeverity,
  Param2CallLog,
  SupportedLanguageCode,
  TrafficIncident,
} from '../../src/types/index.js';
import { SAMPLE_INCIDENTS } from '../models/incident.js';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const INCIDENTS_FILE = path.join(DATA_DIR, 'incidents.runtime.json');
const EMBEDDING_CACHE_FILE = path.join(DATA_DIR, 'embeddings-cache.runtime.json');
const LOGS_FILE = path.join(DATA_DIR, 'param2-logs.runtime.json');

export interface EmbeddingCacheEntry {
  hash: string;
  model: string;
  dimensions: number;
  vector: number[];
  cachedAt: string;
}

interface IncidentRow {
  id: string;
  title: string;
  description: string;
  language: string;
  language_name: string;
  human_reference_english: string | null;
  category: string;
  severity: string;
  location_name: string;
  road_segment_id: string;
  lat: number;
  lng: number;
  reported_at: string;
  source: 'sample_dataset' | 'user_submitted';
  status: 'active' | 'cleared';
  embedding: string | number[] | null;
  embedding_model: string | null;
  embedding_hash: string | null;
  embedded_at: string | null;
}

function parseVector(raw: string | number[] | null | undefined): number[] | undefined {
  if (!raw) return undefined;
  if (Array.isArray(raw)) return raw.map(Number);
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const inner = trimmed.slice(1, -1).trim();
      if (!inner) return undefined;
      return inner.split(',').map((n) => Number(n.trim()));
    }
  }
  return undefined;
}

function serializeVector(vec: number[]): string {
  return `[${vec.join(',')}]`;
}

function rowToIncident(row: IncidentRow): TrafficIncident {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    language: row.language as SupportedLanguageCode,
    languageName: row.language_name,
    humanReferenceEnglish: row.human_reference_english ?? undefined,
    category: row.category as IncidentCategory,
    severity: row.severity as IncidentSeverity,
    locationName: row.location_name,
    roadSegmentId: row.road_segment_id,
    coordinates: { lat: Number(row.lat), lng: Number(row.lng) },
    reportedAt: row.reported_at,
    source: row.source,
    status: row.status,
    embedding: parseVector(row.embedding),
    embeddingModel: row.embedding_model ?? undefined,
    embeddingHash: row.embedding_hash ?? undefined,
    embeddedAt: row.embedded_at ?? undefined,
  };
}

class DataStore {
  private supabase: SupabaseClient | null = null;
  private supabaseChecked = false;

  // Local JSON fallback state (used only when SUPABASE_URL is not configured)
  private localLoaded = false;
  private incidents: TrafficIncident[] = [];
  private embeddingCache: Map<string, EmbeddingCacheEntry> = new Map();
  private callLogs: Param2CallLog[] = [];

  private getSupabase(): SupabaseClient | null {
    if (!this.supabaseChecked) {
      this.supabaseChecked = true;
      const url = (process.env.SUPABASE_URL ?? '').trim();
      const key = (
        process.env.SUPABASE_PUBLISHABLE_KEY ??
        process.env.SUPABASE_ANON_KEY ??
        process.env.SUPABASE_KEY ??
        ''
      ).trim();
      if (url && key) {
        this.supabase = createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
      }
    }
    return this.supabase;
  }

  public getStorageMode(): 'supabase_postgres' | 'local_json_fallback' {
    return this.getSupabase() ? 'supabase_postgres' : 'local_json_fallback';
  }

  private ensureLocalLoaded() {
    if (this.localLoaded) return;
    this.localLoaded = true;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(INCIDENTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(INCIDENTS_FILE, 'utf-8')) as TrafficIncident[];
        this.incidents = Array.isArray(parsed) && parsed.length > 0 ? parsed : structuredClone(SAMPLE_INCIDENTS);
      } else {
        this.incidents = structuredClone(SAMPLE_INCIDENTS);
      }
      if (fs.existsSync(EMBEDDING_CACHE_FILE)) {
        const entries = JSON.parse(fs.readFileSync(EMBEDDING_CACHE_FILE, 'utf-8')) as EmbeddingCacheEntry[];
        if (Array.isArray(entries)) {
          for (const e of entries) this.embeddingCache.set(e.hash, e);
        }
      }
      if (fs.existsSync(LOGS_FILE)) {
        const logs = JSON.parse(fs.readFileSync(LOGS_FILE, 'utf-8')) as Param2CallLog[];
        if (Array.isArray(logs)) this.callLogs = logs;
      }
    } catch {
      this.incidents = structuredClone(SAMPLE_INCIDENTS);
    }
  }

  private saveLocalSafe(file: string, data: unknown) {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
    } catch {
      // Read-only filesystem (e.g. serverless without Supabase) — keep in memory
    }
  }

  async getAllIncidents(): Promise<TrafficIncident[]> {
    const sb = this.getSupabase();
    if (sb) {
      const { data, error } = await sb
        .from('incidents')
        .select('*')
        .order('reported_at', { ascending: false });
      if (error) throw new Error(`Supabase getAllIncidents failed: ${error.message}`);
      return (data as IncidentRow[]).map(rowToIncident);
    }
    this.ensureLocalLoaded();
    return this.incidents;
  }

  async getIncidentById(id: string): Promise<TrafficIncident | undefined> {
    const sb = this.getSupabase();
    if (sb) {
      const { data, error } = await sb.from('incidents').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(`Supabase getIncidentById failed: ${error.message}`);
      return data ? rowToIncident(data as IncidentRow) : undefined;
    }
    this.ensureLocalLoaded();
    return this.incidents.find((inc) => inc.id === id);
  }

  async addIncident(incident: TrafficIncident): Promise<TrafficIncident> {
    const sb = this.getSupabase();
    if (sb) {
      const { error } = await sb.from('incidents').insert({
        id: incident.id,
        title: incident.title,
        description: incident.description,
        language: incident.language,
        language_name: incident.languageName,
        human_reference_english: incident.humanReferenceEnglish ?? null,
        category: incident.category,
        severity: incident.severity,
        location_name: incident.locationName,
        road_segment_id: incident.roadSegmentId,
        lat: incident.coordinates.lat,
        lng: incident.coordinates.lng,
        reported_at: incident.reportedAt,
        source: incident.source,
        status: incident.status,
      });
      if (error) throw new Error(`Supabase addIncident failed: ${error.message}`);
      return incident;
    }
    this.ensureLocalLoaded();
    this.incidents.unshift(incident);
    this.saveLocalSafe(INCIDENTS_FILE, this.incidents);
    return incident;
  }

  async updateIncidentEmbedding(
    id: string,
    embedding: number[],
    model: string,
    hash: string
  ): Promise<void> {
    const embeddedAt = new Date().toISOString();
    const sb = this.getSupabase();
    if (sb) {
      const { error } = await sb
        .from('incidents')
        .update({
          embedding: serializeVector(embedding),
          embedding_model: model,
          embedding_hash: hash,
          embedded_at: embeddedAt,
        })
        .eq('id', id);
      if (error) throw new Error(`Supabase updateIncidentEmbedding failed: ${error.message}`);
      return;
    }
    this.ensureLocalLoaded();
    const inc = this.incidents.find((item) => item.id === id);
    if (!inc) return;
    inc.embedding = embedding;
    inc.embeddingModel = model;
    inc.embeddingHash = hash;
    inc.embeddedAt = embeddedAt;
    this.saveLocalSafe(INCIDENTS_FILE, this.incidents);
  }

  async getCachedEmbedding(hash: string): Promise<EmbeddingCacheEntry | undefined> {
    const sb = this.getSupabase();
    if (sb) {
      const { data, error } = await sb
        .from('embedding_cache')
        .select('*')
        .eq('hash', hash)
        .maybeSingle();
      if (error || !data) return undefined;
      const vec = parseVector(data.vector);
      if (!vec) return undefined;
      return {
        hash: data.hash,
        model: data.model,
        dimensions: data.dimensions,
        vector: vec,
        cachedAt: data.cached_at,
      };
    }
    this.ensureLocalLoaded();
    return this.embeddingCache.get(hash);
  }

  async setCachedEmbedding(hash: string, model: string, vector: number[]): Promise<void> {
    const cachedAt = new Date().toISOString();
    const sb = this.getSupabase();
    if (sb) {
      await sb.from('embedding_cache').upsert({
        hash,
        model,
        dimensions: vector.length,
        vector: serializeVector(vector),
        cached_at: cachedAt,
      });
      return;
    }
    this.ensureLocalLoaded();
    this.embeddingCache.set(hash, {
      hash,
      model,
      dimensions: vector.length,
      vector,
      cachedAt,
    });
    this.saveLocalSafe(EMBEDDING_CACHE_FILE, Array.from(this.embeddingCache.values()));
  }

  async getCachedEmbeddingsCount(): Promise<number> {
    const sb = this.getSupabase();
    if (sb) {
      const { count } = await sb
        .from('embedding_cache')
        .select('*', { count: 'exact', head: true });
      return count ?? 0;
    }
    this.ensureLocalLoaded();
    return this.embeddingCache.size;
  }

  async appendLog(log: Param2CallLog): Promise<void> {
    const sb = this.getSupabase();
    if (sb) {
      await sb.from('param2_call_logs').insert({
        id: log.id,
        timestamp: log.timestamp,
        purpose: log.purpose,
        input_count: log.inputCount,
        input_preview: log.inputPreview,
        model: log.model,
        dimensions: log.dimensions ?? null,
        latency_ms: log.latencyMs,
        cache_hit: log.cacheHit,
        status: log.status,
        error_message: log.errorMessage ?? null,
      });
      return;
    }
    this.ensureLocalLoaded();
    this.callLogs.push(log);
    this.callLogs = this.callLogs.slice(-250);
    this.saveLocalSafe(LOGS_FILE, this.callLogs);
  }

  async getLogs(limit = 50): Promise<Param2CallLog[]> {
    const sb = this.getSupabase();
    if (sb) {
      const { data, error } = await sb
        .from('param2_call_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(limit);
      if (error || !data) return [];
      return data.map((row) => ({
        id: row.id,
        timestamp: row.timestamp,
        purpose: row.purpose,
        inputCount: row.input_count,
        inputPreview: Array.isArray(row.input_preview) ? row.input_preview : [],
        model: row.model,
        dimensions: row.dimensions ?? undefined,
        latencyMs: row.latency_ms,
        cacheHit: row.cache_hit,
        status: row.status,
        errorMessage: row.error_message ?? undefined,
      }));
    }
    this.ensureLocalLoaded();
    return this.callLogs.slice(-limit).reverse();
  }

  async getTotalLogsCount(): Promise<number> {
    const sb = this.getSupabase();
    if (sb) {
      const { count } = await sb
        .from('param2_call_logs')
        .select('*', { count: 'exact', head: true });
      return count ?? 0;
    }
    this.ensureLocalLoaded();
    return this.callLogs.length;
  }
}

export const dataStore = new DataStore();
