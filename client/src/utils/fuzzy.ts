/**
 * Lightweight Damerau-Levenshtein + Roman-Urdu phonetic fuzzy matching utility
 * for Manzil Karachi transit search ("Did you mean: ..." auto-correction).
 */

export function normalizeText(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[.\-'/()]/g, ' ')
    .replace(/\b(chowrangi|chaurangi|chorangi)\b/g, 'chorangi')
    .replace(/\b(bhains|bhens)\b/g, 'bhains')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Phonetic normalization tailored for Karachi / Roman-Urdu spellings:
 * - marvat <-> marwat (v -> w)
 * - qaidabad <-> quaidabad (q -> k, ua/ai variations)
 * - sadar <-> saddar (collapsed double letters)
 * - chorangi / chowrangi / chaurangi
 */
export function phoneticNormalize(str: string): string {
  return normalizeText(str)
    .replace(/v/g, 'w')
    .replace(/ph/g, 'f')
    .replace(/q/g, 'k')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance with early exit threshold.
 * Handles 1-2 typos: substitutions, insertions, deletions, and adjacent swaps (e.g. npia -> nipa).
 */
export function damerauLevenshtein(a: string, b: string, maxDist = 2): number {
  const m = a.length;
  const n = b.length;
  if (a === b) return 0;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1); // adjacent transposition
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[m][n];
}

export function maxAllowedDistance(len: number): number {
  if (len <= 2) return 0;
  if (len <= 4) return 1;
  return 2;
}

/**
 * Computes a fuzzy match distance between a user query and a candidate label.
 * Returns null if the candidate is NOT within the allowed 1-2 character typo budget.
 * Lower score = closer match (0 = phonetic exact like "marvat" -> "Marwat", 1-2 = edit distance).
 */
export function computeFuzzyDistance(query: string, candidate: string): number | null {
  const qNorm = normalizeText(query);
  const cNorm = normalizeText(candidate);
  if (qNorm.length < 3 || !cNorm) return null;

  const limit = maxAllowedDistance(qNorm.length);
  if (limit === 0) return null;

  // 1. Direct phonetic match (e.g., "marvat" -> "Marwat", "sadar" -> "Saddar")
  const qPhon = phoneticNormalize(query);
  const cPhon = phoneticNormalize(candidate);
  if (qPhon === cPhon) return 0.25;

  // 2. Full-string Damerau-Levenshtein distance (raw normalized + phonetic)
  const rawFull = damerauLevenshtein(qNorm, cNorm, limit);
  const phonFull = damerauLevenshtein(qPhon, cPhon, limit);
  let best = Math.min(rawFull, phonFull + 0.25);

  // 3. Multi-word candidate matching (e.g. "gulshn" -> "Gulshan Chorangi", "veta chrangi" -> "Veta Chorangi")
  const qTokens = qNorm.split(' ').filter(Boolean);
  const cTokens = cNorm.split(' ').filter(Boolean);

  if (qTokens.length === 1 && cTokens.length > 1) {
    // Compare single query word against each word in candidate
    for (let i = 0; i < cTokens.length; i++) {
      const tok = cTokens[i];
      if (tok.length < 3) continue;
      const tokLimit = maxAllowedDistance(Math.min(qNorm.length, tok.length));
      if (tokLimit === 0) continue;
      const dRaw = damerauLevenshtein(qNorm, tok, tokLimit);
      const dPhon = damerauLevenshtein(qPhon, phoneticNormalize(tok), tokLimit);
      const d = Math.min(dRaw, dPhon + 0.25);
      if (d <= tokLimit) {
        // Slight penalty for matching a secondary word vs exact full name
        const penalty = i === 0 ? 0.4 : 0.7;
        best = Math.min(best, d + penalty);
      }
    }
  } else if (qTokens.length > 1 && cTokens.length >= qTokens.length) {
    // Compare token-by-token against sliding window in candidate
    for (let start = 0; start <= cTokens.length - qTokens.length; start++) {
      let totalDist = 0;
      let ok = true;
      for (let k = 0; k < qTokens.length; k++) {
        const qt = qTokens[k];
        const ct = cTokens[start + k];
        const tLim = qt.length <= 2 ? 0 : qt.length <= 4 ? 1 : 2;
        const dRaw = damerauLevenshtein(qt, ct, tLim);
        const dPhon = damerauLevenshtein(phoneticNormalize(qt), phoneticNormalize(ct), tLim);
        const d = Math.min(dRaw, dPhon + 0.25);
        if (d > tLim) {
          ok = false;
          break;
        }
        totalDist += d;
      }
      if (ok && totalDist <= limit + 0.5) {
        best = Math.min(best, totalDist + (start === 0 ? 0.1 : 0.4));
      }
    }
  }

  return best <= limit + 0.5 ? best : null;
}

export interface FuzzyCandidate<T = unknown> {
  label: string;
  weight?: number; // Higher weight wins ties (e.g. routeCount or exact code priority)
  meta?: T;
}

export interface FuzzySuggestion<T = unknown> {
  label: string;
  distance: number;
  weight: number;
  meta?: T;
}

/**
 * Returns top deduplicated "Did you mean" suggestions for a misspelled query.
 */
export function findFuzzySuggestions<T = unknown>(
  query: string,
  candidates: FuzzyCandidate<T>[],
  maxSuggestions = 3
): FuzzySuggestion<T>[] {
  const qNorm = normalizeText(query);
  if (qNorm.length < 3) return [];

  const bestByLabel = new Map<string, FuzzySuggestion<T>>();

  for (const item of candidates) {
    const labelNorm = normalizeText(item.label);
    if (!labelNorm || labelNorm === qNorm) continue;

    const dist = computeFuzzyDistance(query, item.label);
    if (dist === null) continue;

    const existing = bestByLabel.get(labelNorm);
    const weight = item.weight ?? 0;
    if (!existing || dist < existing.distance || (dist === existing.distance && weight > existing.weight)) {
      bestByLabel.set(labelNorm, {
        label: item.label,
        distance: dist,
        weight,
        meta: item.meta
      });
    }
  }

  return Array.from(bestByLabel.values())
    .sort((a, b) => a.distance - b.distance || b.weight - a.weight || a.label.localeCompare(b.label))
    .slice(0, maxSuggestions);
}
