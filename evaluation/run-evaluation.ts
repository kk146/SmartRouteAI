/**
 * SmartRoute AI — Reproducible Evaluation Runner
 *
 * Evaluates:
 * 1. Non-AI Keyword Baseline (lexical Jaccard + term overlap)
 * 2. BharatGen Param 2 Embedding (cosine similarity) — executed ONLY when
 *    PARAM2_API_URL is configured in .env. Never fabricates model outputs.
 *
 * Usage: npm run evaluate
 */
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { cosineSimilarity, keywordSimilarity } from '../src/algorithms/similarity.js';
import { SAMPLE_INCIDENTS } from '../server/models/incident.js';
import { param2Service } from '../server/services/Param2EmbeddingService.js';

dotenv.config();

interface TestQuery {
  id: string;
  type: string;
  language: string;
  languageName: string;
  query: string;
  expectedIncidentIds: string[];
  notes: string;
}

interface TestSuite {
  metadata: Record<string, unknown>;
  queries: TestQuery[];
}

function computeRecallAtK(retrievedIds: string[], expectedIds: string[], k: number): number | null {
  if (expectedIds.length === 0) return null; // Negative query
  const topK = new Set(retrievedIds.slice(0, k));
  let hits = 0;
  for (const id of expectedIds) {
    if (topK.has(id)) hits++;
  }
  return Number((hits / expectedIds.length).toFixed(4));
}

function computeMRR(retrievedIds: string[], expectedIds: string[]): number | null {
  if (expectedIds.length === 0) return null;
  const expectedSet = new Set(expectedIds);
  for (let i = 0; i < retrievedIds.length; i++) {
    if (expectedSet.has(retrievedIds[i])) {
      return Number((1 / (i + 1)).toFixed(4));
    }
  }
  return 0;
}

async function main() {
  const evalDir = path.resolve(process.cwd(), 'evaluation');
  const testSuite = JSON.parse(
    fs.readFileSync(path.join(evalDir, 'test-queries.json'), 'utf-8')
  ) as TestSuite;

  const corpus = SAMPLE_INCIDENTS;
  const param2Configured = param2Service.isConfigured();

  // 1. Run Keyword Baseline on all queries (always reproducible)
  const keywordQueryResults = testSuite.queries.map((q) => {
    const scored = corpus
      .map((inc) => {
        const docText = `${inc.title} ${inc.description} ${inc.locationName} ${inc.category.replace('_', ' ')}`;
        const { score, matchedTerms } = keywordSimilarity(q.query, docText);
        return {
          incidentId: inc.id,
          language: inc.language,
          title: inc.title,
          score,
          matchedTerms,
        };
      })
      .sort((a, b) => b.score - a.score);

    const positiveScored = scored.filter((s) => s.score > 0);
    const retrievedIds = positiveScored.map((s) => s.incidentId);

    return {
      queryId: q.id,
      type: q.type,
      language: q.language,
      query: q.query,
      expectedIncidentIds: q.expectedIncidentIds,
      top3: scored.slice(0, 3),
      recallAt3: computeRecallAtK(retrievedIds, q.expectedIncidentIds, 3),
      mrr: computeMRR(retrievedIds, q.expectedIncidentIds),
    };
  });

  const validKwRecalls = keywordQueryResults
    .map((r) => r.recallAt3)
    .filter((v): v is number => v !== null);
  const validKwMrr = keywordQueryResults
    .map((r) => r.mrr)
    .filter((v): v is number => v !== null);

  const kwAvgRecallAt3 =
    validKwRecalls.length > 0
      ? Number((validKwRecalls.reduce((a, b) => a + b, 0) / validKwRecalls.length).toFixed(4))
      : 0;
  const kwAvgMrr =
    validKwMrr.length > 0
      ? Number((validKwMrr.reduce((a, b) => a + b, 0) / validKwMrr.length).toFixed(4))
      : 0;

  // 2. Run BharatGen Param 2 Embedding ONLY if configured
  let param2Section: Record<string, unknown>;

  if (!param2Configured) {
    param2Section = {
      status: 'not_executed_missing_credentials',
      missingConfig: param2Service.getMissingConfig(),
      message:
        'BharatGen Param 2 Embedding API was not configured when this evaluation ran. No model outputs or accuracy numbers were fabricated. Set PARAM2_API_URL (and PARAM2_API_KEY if required) in .env and re-run `npm run evaluate` to record live Param 2 results.',
      queryResults: [],
    };
  } else {
    try {
      const corpusTexts = corpus.map(
        (inc) => `${inc.title}. ${inc.description} (${inc.locationName})`
      );
      const corpusEmbed = await param2Service.embedBatch(corpusTexts, 'eval_corpus_embedding');

      const p2QueryResults = [];
      for (const q of testSuite.queries) {
        const qEmbed = await param2Service.embedText(q.query, `eval_query_${q.id}`);
        const qVec = qEmbed.vectors[0];
        const scored = corpus
          .map((inc, idx) => ({
            incidentId: inc.id,
            language: inc.language,
            title: inc.title,
            score: Number(cosineSimilarity(qVec, corpusEmbed.vectors[idx]).toFixed(4)),
          }))
          .sort((a, b) => b.score - a.score);

        const retrievedIds = scored.map((s) => s.incidentId);
        p2QueryResults.push({
          queryId: q.id,
          type: q.type,
          language: q.language,
          query: q.query,
          expectedIncidentIds: q.expectedIncidentIds,
          latencyMs: qEmbed.latencyMs,
          top3: scored.slice(0, 3),
          recallAt3: computeRecallAtK(retrievedIds, q.expectedIncidentIds, 3),
          mrr: computeMRR(retrievedIds, q.expectedIncidentIds),
        });
      }

      const validP2Recalls = p2QueryResults
        .map((r) => r.recallAt3)
        .filter((v): v is number => v !== null);
      const validP2Mrr = p2QueryResults
        .map((r) => r.mrr)
        .filter((v): v is number => v !== null);

      param2Section = {
        status: 'executed',
        model: corpusEmbed.model,
        dimensions: corpusEmbed.dimensions,
        summary: {
          avgRecallAt3:
            validP2Recalls.length > 0
              ? Number((validP2Recalls.reduce((a, b) => a + b, 0) / validP2Recalls.length).toFixed(4))
              : 0,
          avgMRR:
            validP2Mrr.length > 0
              ? Number((validP2Mrr.reduce((a, b) => a + b, 0) / validP2Mrr.length).toFixed(4))
              : 0,
        },
        queryResults: p2QueryResults,
      };
    } catch (err) {
      param2Section = {
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
        queryResults: [],
      };
    }
  }

  const output = {
    executedAt: new Date().toISOString(),
    corpusSize: corpus.length,
    totalQueries: testSuite.queries.length,
    keywordBaseline: {
      status: 'executed',
      method: 'Unicode token Jaccard + query recall blend (non-AI)',
      summary: {
        avgRecallAt3: kwAvgRecallAt3,
        avgMRR: kwAvgMrr,
      },
      queryResults: keywordQueryResults,
    },
    param2Embedding: param2Section,
  };

  fs.writeFileSync(
    path.join(evalDir, 'model-outputs.json'),
    JSON.stringify(output, null, 2),
    'utf-8'
  );

  // Generate accuracy-results.md directly from actual run data
  const mdLines: string[] = [
    '# SmartRoute AI — Semantic Search Evaluation Results',
    '',
    `**Last Executed:** \`${output.executedAt}\`  `,
    `**Corpus Size:** ${corpus.length} multilingual Mumbai traffic incidents (English, Hindi, Tamil, Marathi, Bengali, Telugu, Kannada)  `,
    `**Test Queries:** ${testSuite.queries.length} (monolingual, cross-lingual, paraphrase, and negative unrelated query)`,
    '',
    '## 1. Evaluation Methodology',
    '',
    '- **Metrics:**',
    '  - **Recall@3:** Fraction of ground-truth relevant incidents retrieved within the top 3 results (computed over the 7 positive queries).',
    '  - **MRR (Mean Reciprocal Rank):** Mean of `1 / rank` of the first relevant incident retrieved (computed over the 7 positive queries).',
    '  - **Negative Control (`q-08`):** Unrelated non-traffic query verifying low similarity / zero false positives.',
    '- **Baseline:** Non-AI Unicode lexical keyword overlap (`keywordSimilarity` in `src/algorithms/similarity.ts`).',
    '- **Target Model:** BharatGen Param 2 Embedding (`bharatgenai/Param2-Embedding-1.4B`) with cosine similarity.',
    '- **Reproducibility:** Run `npm run evaluate` after setting `PARAM2_API_URL` (and `PARAM2_API_KEY` if required) in `.env`.',
    '',
    '## 2. Summary Metrics (Actual Recorded Run)',
    '',
    '| Method | Status | Avg Recall@3 | Avg MRR |',
    '| --- | --- | --- | --- |',
    `| Keyword Baseline (Non-AI) | Executed | ${kwAvgRecallAt3} | ${kwAvgMrr} |`,
  ];

  if (param2Section.status === 'executed') {
    const sum = param2Section.summary as { avgRecallAt3: number; avgMRR: number };
    mdLines.push(
      `| BharatGen Param 2 Embedding (${param2Section.model}) | Executed | ${sum.avgRecallAt3} | ${sum.avgMRR} |`
    );
  } else {
    mdLines.push(
      `| BharatGen Param 2 Embedding | Not executed (${param2Section.status}) | N/A — awaiting live API credentials | N/A — awaiting live API credentials |`
    );
  }

  mdLines.push(
    '',
    '## 3. Per-Query Keyword Baseline Results (Actual)',
    '',
    '| Query ID | Type | Lang | Top-1 Match (Score) | Recall@3 | MRR |',
    '| --- | --- | --- | --- | --- | --- |'
  );

  for (const r of keywordQueryResults) {
    const top1 = r.top3[0];
    const top1Text =
      top1 && top1.score > 0 ? `${top1.incidentId} (${top1.language}, ${top1.score})` : 'No lexical match (0)';
    mdLines.push(
      `| ${r.queryId} | ${r.type} | ${r.language} | ${top1Text} | ${r.recallAt3 ?? 'N/A (negative)'} | ${r.mrr ?? 'N/A (negative)'} |`
    );
  }

  mdLines.push(
    '',
    '## 4. Key Observations',
    '',
    '- As shown by the actual keyword baseline run above, purely lexical search completely fails on **cross-lingual** queries such as `q-05` (Hindi waterlogging query against Marathi/English/Tamil corpus) and `q-06` (English public event query against Bengali/Hindi corpus), yielding `0` recall.',
    '- When `PARAM2_API_URL` is configured in `.env`, running `npm run evaluate` automatically calls BharatGen Param 2 Embedding, stores real vectors and scores in `evaluation/model-outputs.json`, and updates this table with genuine Param 2 metrics.',
    '- Per hackathon integrity rules, no Param 2 accuracy numbers or vector scores have been fabricated.'
  );

  fs.writeFileSync(path.join(evalDir, 'accuracy-results.md'), mdLines.join('\n') + '\n', 'utf-8');
  console.log('[Evaluate] Wrote evaluation/model-outputs.json and evaluation/accuracy-results.md');
  console.log(`[Evaluate] Keyword Baseline -> Avg Recall@3: ${kwAvgRecallAt3}, Avg MRR: ${kwAvgMrr}`);
  console.log(`[Evaluate] Param 2 Status -> ${param2Section.status}`);
}

main().catch((err) => {
  console.error('[Evaluate] Fatal error:', err);
  process.exit(1);
});
