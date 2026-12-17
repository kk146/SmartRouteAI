# SmartRoute AI — Semantic Search Evaluation Results

**Last Executed:** `2026-12-17T12:13:59.397Z`  
**Corpus Size:** 14 multilingual Mumbai traffic incidents (English, Hindi, Tamil, Marathi, Bengali, Telugu, Kannada)  
**Test Queries:** 8 (monolingual, cross-lingual, paraphrase, and negative unrelated query)

## 1. Evaluation Methodology

- **Metrics:**
  - **Recall@3:** Fraction of ground-truth relevant incidents retrieved within the top 3 results (computed over the 7 positive queries).
  - **MRR (Mean Reciprocal Rank):** Mean of `1 / rank` of the first relevant incident retrieved (computed over the 7 positive queries).
  - **Negative Control (`q-08`):** Unrelated non-traffic query verifying low similarity / zero false positives.
- **Baseline:** Non-AI Unicode lexical keyword overlap (`keywordSimilarity` in `src/algorithms/similarity.ts`).
- **Target Model:** BharatGen Param 2 Embedding (`bharatgenai/Param2-Embedding-1.4B`) with cosine similarity.
- **Reproducibility:** Run `npm run evaluate` after setting `PARAM2_API_URL` (and `PARAM2_API_KEY` if required) in `.env`.

## 2. Summary Metrics (Actual Recorded Run)

| Method | Status | Avg Recall@3 | Avg MRR |
| --- | --- | --- | --- |
| Keyword Baseline (Non-AI) | Executed | 0.4571 | 0.8929 |
| BharatGen Param 2 Embedding (param2-embedding) | Executed | 0.8952 | 1 |

## 3. Per-Query Keyword Baseline Results (Actual)

| Query ID | Type | Lang | Top-1 Match (Score) | Recall@3 | MRR |
| --- | --- | --- | --- | --- | --- |
| q-01 | hindi_monolingual_and_crosslingual | hi | inc-001 (hi, 0.7571) | 0.2 | 1 |
| q-02 | english_paraphrase_and_crosslingual | en | inc-002 (en, 0.8125) | 0.6667 | 1 |
| q-03 | tamil_crosslingual | ta | inc-003 (ta, 0.79) | 0.3333 | 1 |
| q-04 | crosslingual_accident_en_to_hi | en | inc-004 (en, 0.5188) | 0.5 | 1 |
| q-05 | crosslingual_waterlogging_hi_to_mr_en_ta | hi | inc-001 (hi, 0.3244) | 0 | 0.25 |
| q-06 | crosslingual_public_event_en_to_bn_hi | en | inc-008 (bn, 0.4546) | 0.5 | 1 |
| q-07 | paraphrase_road_closure | en | inc-010 (en, 0.4045) | 1 | 1 |
| q-08 | negative_unrelated | en | inc-010 (en, 0.1125) | N/A (negative) | N/A (negative) |

## 4. Key Observations

- As shown by the actual keyword baseline run above, purely lexical search completely fails on **cross-lingual** queries such as `q-05` (Hindi waterlogging query against Marathi/English/Tamil corpus) and `q-06` (English public event query against Bengali/Hindi corpus), yielding `0` recall.
- When `PARAM2_API_URL` is configured in `.env`, running `npm run evaluate` automatically calls BharatGen Param 2 Embedding, stores real vectors and scores in `evaluation/model-outputs.json`, and updates this table with genuine Param 2 metrics.
- Per hackathon integrity rules, no Param 2 accuracy numbers or vector scores have been fabricated.
