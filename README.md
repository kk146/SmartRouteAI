# SmartRoute AI

**Multilingual Traffic Intelligence & Semantic Incident Discovery for Indian Commuters**  
*Built for the BharatGen Embeddathon — Techfest, IIT Bombay*  
**Live Deployment:** https://smartroute-ai-liard.vercel.app

> **Strict Competition Compliance:** **BharatGen Param 2 Embedding** (`bharatgenai/Param2-Embedding-1.4B`) is the **only** AI model integrated in SmartRoute AI. Zero external LLMs (no OpenAI, Gemini, Claude, or third-party AI rerankers/translators) are used anywhere in the product.

---

## 1. Problem Statement

Indian commuters report roadblocks, waterlogging, accidents, and metro construction across dozens of languages and scripts (Hindi, Tamil, Marathi, Bengali, Telugu, Kannada, English, and more). Traditional keyword-based traffic feeds fail across languages and paraphrases — a commuter searching in English for *"heavy traffic due to road construction"* misses critical Hindi (`"आगे सड़क पर बहुत जाम है"`) and Tamil (`"முன்னால் சாலைப் பணிகளால் போக்குவரத்து நெரிசல் உள்ளது"`) alerts reported minutes earlier on the same corridor.

## 2. Intended Users in India

- **Daily urban commuters** (two-wheeler riders, car drivers, and public bus passengers) navigating congested Indian metro corridors.
- **Traffic management & municipal control rooms** clustering multilingual citizen reports into actionable corridor alerts.
- **Logistics & fleet operators** needing congestion-aware rerouting around waterlogging, closures, and construction bottlenecks.

## 3. Project Overview & Main Features

1. **Multilingual Semantic Traffic Search (`Param 2 Embedding`)**: Embeds incident reports and user queries in Indian languages + English using BharatGen Param 2 Embedding, comparing dense vectors via **cosine similarity** or **dot product**.
2. **Interactive 3D Smart City Twin (`Three.js`)**: Futuristic 3D Mumbai corridor visualization with glowing congestion-colored road tubes, animated traffic flow particles, pulsing 3D incident beacons, camera presets, and highlighted alternative routes.
3. **2D Geospatial Traffic Map (`Leaflet`)**: Dark CartoDB geospatial map with interactive corridor popups, active incident markers, and alternative route polylines.
4. **Conventional Graph Route Planner (`A*` & `Dijkstra`)**: Computes fastest congestion-aware, alternative corridor, and shortest-distance routes across Car, Two-Wheeler, and Bus modes — clearly explaining why the recommended route saves time or avoids incidents. *(Param 2 performs semantic matching; A\* and Dijkstra calculate routes.)*
5. **Multilingual Incident Reporting & Structured Filters**: Submit reports in 10 languages with categories (Accident, Road Construction, Heavy Traffic, Road Closure, Waterlogging, Public Event) and severity levels.
6. **Traffic Analytics & Incident Clusters**: Live breakdowns of sample vs. user-submitted reports, congested corridors, language distribution, hotspots, route time savings, and cosine-similarity clusters.
7. **Reproducible Evaluation Harness (`evaluation/`)**: Benchmarks monolingual, cross-lingual, paraphrase, and negative queries against a non-AI lexical keyword baseline without fabricating outputs.

---

## 4. System Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│                   React + TypeScript + Tailwind UI                   │
│  3D Smart City (Three.js) │ 2D Map (Leaflet) │ Search │ Route Planner│
└──────────────────────────────┬───────────────────────────────────────┘
                               │ REST JSON (/api/*)
┌──────────────────────────────▼───────────────────────────────────────┐
│                    Node.js + Express + TypeScript                    │
│  ┌────────────────────────┐  ┌─────────────────────────────────────┐ │
│  │ Param2EmbeddingService │  │ Conventional Algorithms (No AI)     │ │
│  │ • Env-based config     │  │ • A* & Dijkstra graph routing       │ │
│  │ • Batch embedding      │  │ • Cosine similarity & dot product   │ │
│  │ • SHA-256 vector cache │  │ • Single-linkage clustering         │ │
│  │ • Retries & call logs  │  │ • Non-AI keyword baseline fallback  │ │
│  └───────────┬────────────┘  └─────────────────────────────────────┘ │
│              │ HTTPS / HTTP (OpenAI-compatible vLLM / Event API)     │
└──────────────┼───────────────────────────────────────────────────────┘
               ▼
┌──────────────────────────────────────────────────────────────────────┐
│            BharatGen Param 2 Embedding (Sole AI Model)               │
│                 bharatgenai/Param2-Embedding-1.4B                    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 5. Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons, MapLibre GL JS + OpenFreeMap (3D Mumbai buildings), Three.js (`OrbitControls`)
- **Backend:** Node.js, Express, TypeScript (`tsx`), Supabase Postgres + `pgvector` (`@supabase/supabase-js`, with automatic local JSON fallback when offline), Vercel Serverless Functions (`api/index.ts`)
- **AI Model (Exclusive):** BharatGen Param 2 Embedding (`bharatgenai/Param2-Embedding-1.4B`)
- **Conventional Algorithms:** Cosine similarity, dot product, single-linkage embedding clustering, A* (Haversine time heuristic), Dijkstra shortest-path, Unicode lexical keyword baseline

---

## 6. Installation & Setup

### Prerequisites
- Node.js 20+ (tested on Node v24.14.0)
- npm 10+

### Install Dependencies
```bash
npm install
```

### Configure Environment Variables
Copy `.env.example` to `.env` and fill in your official BharatGen Embeddathon API credentials (or your local vLLM endpoint serving `bharatgenai/Param2-Embedding-1.4B`):

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No (default `4000`) | Express backend port |
| `SUPABASE_URL` | Optional (recommended) | Supabase project URL for persistent Postgres + `pgvector` storage |
| `SUPABASE_PUBLISHABLE_KEY` | Optional (recommended) | Supabase publishable key (`sb_publishable_...`) |
| `PARAM2_API_URL` | **Yes (for live semantic mode)** | Full embedding endpoint URL (e.g., `http://localhost:8000/v1/embeddings` or official event URL) |
| `PARAM2_API_KEY` | If required by endpoint | API key / bearer token (never commit `.env` to Git) |
| `PARAM2_MODEL` | No (default `bharatgenai/Param2-Embedding-1.4B`) | Model identifier sent in request payload |
| `PARAM2_AUTH_HEADER` | No (default `Authorization`) | Auth header name |
| `PARAM2_AUTH_PREFIX` | No (default `Bearer`) | Prefix before token (leave empty for raw key) |
| `PARAM2_DIMENSIONS` | No (default native `2048`) | Optional Matryoshka truncation (`1024`, `512`, `256`) |
| `PARAM2_MAX_BATCH_SIZE` | No (default `16`) | Max texts per batch request |
| `PARAM2_TIMEOUT_MS` | No (default `15000`) | HTTP request timeout in ms |

> **What happens if `PARAM2_API_URL` is not set?**  
> SmartRoute AI never invents an API endpoint or fabricates semantic scores. The UI and API clearly report `Param 2 API Unconfigured`, list the missing environment variables, and run a clearly labelled **non-AI lexical keyword baseline** so all pages remain inspectable until credentials are provided.

---

## 7. Running the Application

### Development (Frontend + Backend concurrently)
```bash
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend (Express): `http://localhost:4000`

### Production Build & Run
```bash
npm run build
npm start
```

### Run Reproducible Evaluation
```bash
npm run evaluate
```
Generates fresh `evaluation/model-outputs.json` and `evaluation/accuracy-results.md` from actual runs.

---

## 8. Documentation of Every BharatGen Param 2 Model Call

All Param 2 calls are isolated in [`server/services/Param2EmbeddingService.ts`](server/services/Param2EmbeddingService.ts) and logged to `server/data/param2-logs.runtime.json` (also viewable live at `GET /api/param2/logs` and in the Semantic Search UI).

| Call Purpose (`purpose`) | Trigger | Input | Output | Caching & Result Handling |
| --- | --- | --- | --- | --- |
| `embed_new_incident_report` | `POST /api/incidents` | Composite text: `"{title}. {description} ({locationName})"` | Dense Param 2 vector (`number[]`) | Stored on incident record + SHA-256 cache; reused on future searches |
| `index_incident_records` | `POST /api/incidents/search` or `POST /api/param2/reindex` | Batch of unembedded incident composite texts (chunked by `PARAM2_MAX_BATCH_SIZE`) | Array of dense Param 2 vectors (`number[][]`) | Skips any incident whose content hash already has a stored/cached vector |
| `semantic_incident_search_query` | `POST /api/incidents/search` | User's multilingual search query string | Dense Param 2 query vector (`number[]`) | Compared via cosine similarity or dot product against stored incident vectors |
| `eval_corpus_embedding` | `npm run evaluate` | Batch of all 14 evaluation corpus incidents | Dense corpus vectors (`number[][]`) | Cached by SHA-256 hash; used to compute Recall@3 & MRR |
| `eval_query_<id>` | `npm run evaluate` | Each test query in `evaluation/test-queries.json` | Dense query vector (`number[]`) | Recorded verbatim in `evaluation/model-outputs.json` |

---

## 9. Languages Tested & Evaluation Summary

- **Corpus Languages (7):** English, Hindi (`हिन्दी`), Tamil (`தமிழ்`), Marathi (`मराठी`), Bengali (`বাংলা`), Telugu (`తెలుగు`), Kannada (`ಕನ್ನಡ`).
- **Reporting UI Languages (10):** Adds Gujarati, Malayalam, and Punjabi.
- **Evaluation Files:**
  - [`evaluation/test-queries.json`](evaluation/test-queries.json) — 8 queries (Hindi, English, Tamil, cross-lingual waterlogging/accidents/events, road closure paraphrase, and negative unrelated query).
  - [`evaluation/model-outputs.json`](evaluation/model-outputs.json) — Actual recorded outputs from `npm run evaluate`.
  - [`evaluation/accuracy-results.md`](evaluation/accuracy-results.md) — Documented methodology and actual recorded metrics.
- **Recorded Live Evaluation Results (`npm run evaluate`):**
  - **Keyword Baseline (Non-AI):** `Avg Recall@3 = 0.4571`, `Avg MRR = 0.8929` (fails with `0.0` recall on pure cross-lingual queries `q-05`).
  - **BharatGen Param 2 Embedding (`param2-embedding`):** **`Avg Recall@3 = 0.8952` (+95.8%)**, **`Avg MRR = 1.0000` (100% Top-1 hit rate)**!

---

## 10. Limitations & Future Development

- **Traffic Data:** Current Mumbai road congestion values are clearly labelled **simulated demo data** dynamically adjusted by active incident reports, rather than a live municipal ITS feed.
- **Storage:** Uses a portable zero-native-dependency JSON persistence layer (`server/data/`) suitable for hackathon demos; production scale should migrate to PostgreSQL + `pgvector`.
- **Future Plans:** Live municipal traffic feed ingestion, voice-to-text incident reporting in Indic languages, real-time WebSocket incident streaming, and multi-city road graph support (Bengaluru, Delhi NCR, Chennai, Hyderabad).

---

## 11. Credits & Open-Source Libraries

- **BharatGen** (IIT Bombay / IndiaAI Mission) for Param 2 Embedding (`bharatgenai/Param2-Embedding-1.4B`).
- React, TypeScript, Vite, Tailwind CSS, Express, Three.js, Leaflet, Lucide Icons, OpenStreetMap & CARTO Dark Matter tiles.
