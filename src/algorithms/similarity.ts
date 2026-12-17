/**
 * Conventional vector similarity & lexical baseline algorithms.
 * Zero AI models here — pure mathematical vector operations for Param 2 embeddings
 * and a transparent keyword-overlap baseline for evaluation comparison.
 */

export function dotProduct(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

export function l2Norm(vec: number[]): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) {
    sum += vec[i] * vec[i];
  }
  return Math.sqrt(sum);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  const denom = l2Norm(a) * l2Norm(b);
  if (denom === 0) return 0;
  return dotProduct(a, b) / denom;
}

/**
 * Unicode-aware tokenizer supporting Latin + Indic scripts (Devanagari, Tamil,
 * Bengali, Telugu, Kannada, Gujarati, Malayalam, Gurmukhi).
 */
export function tokenizeMultilingual(text: string): string[] {
  const normalized = text.toLowerCase().normalize('NFC');
  const tokens = normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const stopWords = new Set([
    'the', 'is', 'at', 'on', 'in', 'a', 'an', 'of', 'to', 'for', 'and', 'or',
    'there', 'are', 'with', 'near', 'from', 'by', 'this', 'that', 'it', 'be',
    'है', 'हैं', 'पर', 'में', 'के', 'की', 'का', 'से', 'को', 'और', 'एक',
  ]);
  return tokens.filter((t) => t.length > 1 && !stopWords.has(t));
}

/**
 * Conventional non-AI keyword baseline (Jaccard + term overlap ratio).
 * Used as a transparent baseline in evaluation and as an explicit fallback
 * ONLY when BharatGen Param 2 API credentials are not configured.
 */
export function keywordSimilarity(
  query: string,
  document: string
): { score: number; matchedTerms: string[] } {
  const qTokens = Array.from(new Set(tokenizeMultilingual(query)));
  const dTokens = new Set(tokenizeMultilingual(document));
  if (qTokens.length === 0 || dTokens.size === 0) {
    return { score: 0, matchedTerms: [] };
  }

  const matchedTerms: string[] = [];
  for (const qt of qTokens) {
    if (dTokens.has(qt)) {
      matchedTerms.push(qt);
    } else {
      // Check simple substring match for morphological variants (>= 4 chars)
      if (qt.length >= 4) {
        for (const dt of dTokens) {
          if (dt.length >= 4 && (dt.includes(qt) || qt.includes(dt))) {
            matchedTerms.push(qt);
            break;
          }
        }
      }
    }
  }

  const recall = matchedTerms.length / qTokens.length;
  const unionSize = qTokens.length + dTokens.size - matchedTerms.length;
  const jaccard = unionSize > 0 ? matchedTerms.length / unionSize : 0;
  // Weighted blend favoring query term coverage
  const score = Number((0.7 * recall + 0.3 * jaccard).toFixed(4));
  return { score, matchedTerms };
}

/**
 * Greedy single-linkage clustering on Param 2 embeddings using cosine similarity.
 */
export function clusterByEmbeddings<T extends { id: string; embedding?: number[] }>(
  items: T[],
  threshold = 0.72
): Array<{ members: T[]; avgSimilarity: number }> {
  const embedded = items.filter((item) => Array.isArray(item.embedding) && item.embedding.length > 0);
  const visited = new Set<string>();
  const clusters: Array<{ members: T[]; avgSimilarity: number }> = [];

  for (let i = 0; i < embedded.length; i++) {
    const seed = embedded[i];
    if (visited.has(seed.id)) continue;

    const members: T[] = [seed];
    visited.add(seed.id);
    const sims: number[] = [];

    for (let j = i + 1; j < embedded.length; j++) {
      const candidate = embedded[j];
      if (visited.has(candidate.id)) continue;
      const sim = cosineSimilarity(seed.embedding!, candidate.embedding!);
      if (sim >= threshold) {
        members.push(candidate);
        visited.add(candidate.id);
        sims.push(sim);
      }
    }

    if (members.length >= 2) {
      const avgSimilarity =
        sims.length > 0 ? sims.reduce((acc, v) => acc + v, 0) / sims.length : 1;
      clusters.push({ members, avgSimilarity: Number(avgSimilarity.toFixed(4)) });
    }
  }

  return clusters.sort((a, b) => b.members.length - a.members.length);
}
