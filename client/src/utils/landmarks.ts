import { KARACHI_LANDMARKS, type Landmark } from '@/data/landmarks';
import { computeFuzzyDistance, normalizeText, phoneticNormalize } from '@/utils/fuzzy';

const URDU_CHAR_RE = /[\u0600-\u06FF]/;

function normalizeUrduLandmark(str: string): string {
  return String(str || '')
    .normalize('NFC')
    .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\uFEFF]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ہ')
    .replace(/ھ/g, 'ہ')
    .replace(/[؟۔،؛!?.,\-_/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns ONLY verified landmarks so unreviewed mappings are never shown to users.
 */
export function getVerifiedLandmarks(list: Landmark[] = KARACHI_LANDMARKS): Landmark[] {
  return list.filter((l) => l.verified === true && l.stopSlugs.length > 0);
}

/**
 * Scores how closely a query matches a landmark's name, Urdu name, or aliases.
 * Lower score = stronger match; returns null if no match.
 */
export function scoreLandmarkMatch(rawQuery: string, landmark: Landmark): number | null {
  const q = String(rawQuery || '').trim();
  if (q.length < 2) return null;

  if (URDU_CHAR_RE.test(q)) {
    const qUr = normalizeUrduLandmark(q);
    const lUr = normalizeUrduLandmark(landmark.nameUr);
    if (!qUr || !lUr) return null;
    if (lUr === qUr) return 0;
    if (lUr.startsWith(qUr)) return 0.5;
    if (qUr.length >= 3 && lUr.includes(qUr)) return 1;
    return null;
  }

  const qNorm = normalizeText(q);
  const qPhon = phoneticNormalize(q);
  if (qNorm.length < 2) return null;

  const nameNorm = normalizeText(landmark.name);
  const aliasNorms = landmark.aliases.map((a) => normalizeText(a)).filter(Boolean);

  // 1. Exact name or alias match (supports 2-char abbreviations like "KU"!)
  if (nameNorm === qNorm || aliasNorms.includes(qNorm)) {
    return 0;
  }

  // 2. Exact phonetic match (e.g. "luki one", "jinnah", "agha khan")
  if (
    qNorm.length >= 3 &&
    (phoneticNormalize(landmark.name) === qPhon ||
      landmark.aliases.some((a) => phoneticNormalize(a) === qPhon))
  ) {
    return 0.2;
  }

  // 3. Prefix / substring match (queries >= 3 chars)
  if (qNorm.length >= 3) {
    if (nameNorm.startsWith(qNorm) || aliasNorms.some((a) => a.startsWith(qNorm))) {
      return 0.5;
    }
    if (nameNorm.includes(qNorm) || aliasNorms.some((a) => a.includes(qNorm))) {
      return 0.9;
    }
  }

  // 4. Fuzzy typo tolerance (queries >= 4 chars)
  if (qNorm.length >= 4) {
    let best = computeFuzzyDistance(q, landmark.name);
    for (const alias of landmark.aliases) {
      const ad = computeFuzzyDistance(q, alias);
      if (ad !== null && (best === null || ad < best)) best = ad;
    }
    if (best !== null) {
      return best + 1;
    }
  }

  return null;
}

/**
 * Searches verified landmarks for autocomplete dropdowns or query matching.
 */
export function searchLandmarks(
  rawQuery: string,
  options?: {
    landmarks?: Landmark[];
    limit?: number;
  }
): Landmark[] {
  const pool = getVerifiedLandmarks(options?.landmarks);
  const limit = options?.limit ?? 4;
  if (!pool.length) return [];

  const scored: { landmark: Landmark; score: number }[] = [];
  for (const landmark of pool) {
    const score = scoreLandmarkMatch(rawQuery, landmark);
    if (score !== null) {
      scored.push({ landmark, score });
    }
  }

  scored.sort(
    (a, b) => a.score - b.score || a.landmark.name.localeCompare(b.landmark.name)
  );
  return scored.slice(0, limit).map((x) => x.landmark);
}

/**
 * Finds the best single landmark match (used by the rule-based natural query parser).
 */
export function matchBestLandmark(
  rawQuery: string,
  landmarks: Landmark[] = KARACHI_LANDMARKS
): Landmark | null {
  const hits = searchLandmarks(rawQuery, { landmarks, limit: 1 });
  return hits[0] ?? null;
}
