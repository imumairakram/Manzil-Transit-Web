import type { Landmark } from '@/data/landmarks';
import { computeFuzzyDistance, normalizeText, phoneticNormalize } from '@/utils/fuzzy';
import { getVerifiedLandmarks, matchBestLandmark, scoreLandmarkMatch } from '@/utils/landmarks';

export interface MatchableStop {
  _id?: string;
  slug: string;
  name: string;
  nameUr?: string | null;
  displayName?: string | null;
  aliases?: string[];
  routeCount?: number;
}

export interface StopMatchResult {
  status: 'matched' | 'ambiguous' | 'unmatched' | 'missing';
  query: string | null;
  stop: MatchableStop | null;
  candidates: MatchableStop[];
  landmark?: Landmark | null;
}

export type ParsePattern =
  | 'roman_urdu'
  | 'urdu'
  | 'english'
  | 'separator'
  | 'destination_only'
  | 'origin_only'
  | 'none';

export interface NaturalParseResult {
  raw: string;
  pattern: ParsePattern;
  fromText: string | null;
  toText: string | null;
  from: StopMatchResult;
  to: StopMatchResult;
  needsLlmFallback: boolean;
}

const MAX_CANDIDATES = 3;

const URDU_CHAR_RE = /[\u0600-\u06FF]/;

// Query-side Urdu -> English lookup so Urdu script queries match stops even
// when a stop document does not yet have `nameUr` populated in MongoDB.
// Every returned stop is STILL strictly matched against the real `stops` array.
const URDU_TERM_MAP: Record<string, string> = {
  'نیپا': 'nipa',
  'نیپا چورنگی': 'nipa chorangi',
  'صدر': 'saddar',
  'لکی سٹار': 'lucky star',
  'لکی اسٹار': 'lucky star',
  'ٹاور': 'tower',
  'نمائش': 'numaish',
  'نمائش چورنگی': 'numaish chorangi',
  'نرسری': 'nursery',
  'گلشن': 'gulshan',
  'گلشن چورنگی': 'gulshan chorangi',
  'گلشن حدید': 'gulshan e hadeed',
  'ملیر ہالٹ': 'malir halt',
  'ملیر': 'malir',
  'ملیر کینٹ': 'malir cantt',
  'ملیر 15': 'malir 15',
  'کورنگی': 'korangi',
  'کورنگی کراسنگ': 'korangi crossing',
  'قیوم آباد': 'qayyumabad',
  'قائد آباد': 'quaidabad',
  'ناگن': 'nagan',
  'ناگن چورنگی': 'nagan chorangi',
  'سہراب گوٹھ': 'sohrab goth',
  'کرساز': 'karsaz',
  'ائیرپورٹ': 'airport',
  'ایئرپورٹ': 'airport',
  'لیاقت آباد': 'liaquatabad',
  'ناظم آباد': 'nazimabad',
  'نارتھ ناظم آباد': 'north nazimabad',
  'کلفٹن': 'clifton',
  'ڈیفنس': 'defence',
  'کیماڑی': 'keamari',
  'لانڈھی': 'landhi',
  'شاہراہ فیصل': 'shahrah e faisal',
  'ویٹا چورنگی': 'veta chorangi',
  'ویٹا': 'veta chorangi',
  'بلال کالونی': 'bilal colony',
  'بلال چورنگی': 'bilal chorangi',
  'شیر شاہ': 'sher shah',
  'سخی حسن': 'sakhi hasan',
  'فائیو سٹار': '5 star',
  'فائیو اسٹار': '5 star',
  'حیدری': 'hyderi',
  'بورڈ آفس': 'board office',
  'پاور ہاؤس': 'power house',
  'چمڑہ چورنگی': 'chamra chorangi',
  'حسن اسکوائر': 'hasan square',
  'نیشنل سٹیڈیم': 'national stadium',
  'نیشنل اسٹیڈیم': 'national stadium',
  'سوک سینٹر': 'civic centre',
  'گرومندر': 'guru mandir',
  'مروات': 'marwat',
  'بھینس کالونی': 'bhains colony'
};

const LATIN_LEADING_FILLERS = new Set([
  'mujhe',
  'mujhko',
  'hum',
  'humein',
  'bhai',
  'yaar',
  'plz',
  'please',
  'kindly',
  'can',
  'i',
  'want',
  'need',
  'go',
  'going',
  'take',
  'me',
  'get',
  'how',
  'to',
  'find',
  'show',
  'bus',
  'route',
  'routes',
  'konsi',
  'kaunsi',
  'kaun',
  'si',
  'the',
  'a',
  'an',
  'from',
  'se',
  'say',
  'sy'
]);

const LATIN_TRAILING_FILLERS = new Set([
  'jana',
  'jaana',
  'jani',
  'jaani',
  'jati',
  'jaati',
  'jaye',
  'jayen',
  'jao',
  'pohanchna',
  'pahunchna',
  'pohanch',
  'hai',
  'hy',
  'he',
  'hay',
  'h',
  'ho',
  'hain',
  'hen',
  'tha',
  'chahiye',
  'chaiye',
  'batao',
  'bataye',
  'batayen',
  'bata',
  'do',
  'dein',
  'dijiye',
  'dikhao',
  'dikha',
  'bus',
  'route',
  'routes',
  'konsi',
  'kaunsi',
  'tak',
  'takk',
  'ki',
  'ka',
  'ke',
  'ko',
  'par',
  'pe',
  'please',
  'plz',
  'bhai',
  'yaar',
  'se',
  'say',
  'sy',
  'from',
  'to'
]);

const URDU_FILLERS = [
  'مجھے',
  'ہمیں',
  'براہ کرم',
  'برائے مہربانی',
  'پلیز',
  'کون سی',
  'کونسی',
  'پہنچنا',
  'جانا',
  'جانی',
  'جاتی',
  'جاؤں',
  'جاوں',
  'چاہیے',
  'بتائیں',
  'بتاؤ',
  'بتاو',
  'دکھائیں',
  'دکھاو',
  'ہے',
  'ہیں',
  'ہوں',
  'تک',
  'بس',
  'روٹ',
  'کی',
  'کا',
  'کے',
  'کو',
  'پر',
  'میں'
];

export function normalizeUrdu(str: string): string {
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

function cleanPlaceFragment(raw: string): string {
  const text = String(raw || '')
    .replace(/[؟۔،؛!?.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  if (URDU_CHAR_RE.test(text)) {
    let norm = normalizeUrdu(text);
    // Strip leading/trailing Urdu filler phrases without eating place names
    let changed = true;
    while (changed && norm) {
      changed = false;
      for (const filler of URDU_FILLERS) {
        if (norm.startsWith(`${filler} `)) {
          norm = norm.slice(filler.length).trim();
          changed = true;
        } else if (norm.endsWith(` ${filler}`)) {
          norm = norm.slice(0, -filler.length).trim();
          changed = true;
        } else if (norm === filler) {
          norm = '';
          changed = true;
        }
      }
    }
    return norm;
  }

  const tokens = text
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let start = 0;
  let end = tokens.length;

  while (start < end && LATIN_LEADING_FILLERS.has(tokens[start].toLowerCase())) {
    start++;
  }
  while (end > start && LATIN_TRAILING_FILLERS.has(tokens[end - 1].toLowerCase())) {
    end--;
  }

  return tokens.slice(start, end).join(' ').trim();
}

function sortByPriority(a: MatchableStop, b: MatchableStop): number {
  const rcDiff = (b.routeCount || 0) - (a.routeCount || 0);
  if (rcDiff !== 0) return rcDiff;
  return a.name.localeCompare(b.name);
}

function uniqueStopsBySlug(list: MatchableStop[]): MatchableStop[] {
  const seen = new Set<string>();
  const out: MatchableStop[] = [];
  for (const s of list) {
    if (!s?.slug || seen.has(s.slug)) continue;
    seen.add(s.slug);
    out.push(s);
  }
  return out;
}

function resolveLandmarkToStops(
  landmark: Landmark,
  stops: MatchableStop[],
  displayQuery: string
): StopMatchResult | null {
  const bySlug = new Map(stops.map((s) => [s.slug, s]));
  const matchedStops = uniqueStopsBySlug(
    landmark.stopSlugs
      .map((slug) => bySlug.get(slug))
      .filter((s): s is MatchableStop => Boolean(s))
  );

  if (matchedStops.length === 0) return null;
  if (matchedStops.length === 1) {
    return {
      status: 'matched',
      query: displayQuery,
      stop: matchedStops[0],
      candidates: [],
      landmark
    };
  }
  return {
    status: 'ambiguous',
    query: displayQuery,
    stop: null,
    candidates: matchedStops.slice(0, MAX_CANDIDATES),
    landmark
  };
}

function matchSingleStop(
  rawQuery: string | null,
  stops: MatchableStop[],
  landmarks?: Landmark[]
): StopMatchResult {
  if (!rawQuery) {
    return { status: 'missing', query: null, stop: null, candidates: [] };
  }

  const cleaned = cleanPlaceFragment(rawQuery);
  if (!cleaned || cleaned.length < 2) {
    return { status: 'unmatched', query: rawQuery, stop: null, candidates: [] };
  }

  if (!stops.length) {
    return { status: 'unmatched', query: cleaned, stop: null, candidates: [] };
  }

  // Prefer an exact verified landmark alias/name (e.g. "KU", "JPMC", "Lucky One")
  const verifiedLandmarks = landmarks ? getVerifiedLandmarks(landmarks) : [];
  if (verifiedLandmarks.length > 0) {
    const bestLandmark = matchBestLandmark(cleaned, verifiedLandmarks);
    if (bestLandmark) {
      const lmScore = scoreLandmarkMatch(cleaned, bestLandmark);
      if (lmScore !== null && lmScore <= 0.25) {
        const resolved = resolveLandmarkToStops(bestLandmark, stops, cleaned);
        if (resolved) return resolved;
      }
    }
  }

  const isUrdu = URDU_CHAR_RE.test(cleaned);
  const normUrduQ = isUrdu ? normalizeUrdu(cleaned) : '';

  // 1. Direct Urdu `nameUr` match first (exact -> startsWith/contains)
  let baseResult: StopMatchResult;
  if (isUrdu && normUrduQ) {
    const exactUrdu = stops.filter((s) => s.nameUr && normalizeUrdu(s.nameUr) === normUrduQ);
    if (exactUrdu.length === 1) {
      return { status: 'matched', query: cleaned, stop: exactUrdu[0], candidates: [] };
    }
    if (exactUrdu.length > 1) {
      const sorted = uniqueStopsBySlug(exactUrdu).sort(sortByPriority).slice(0, MAX_CANDIDATES);
      return { status: 'ambiguous', query: cleaned, stop: null, candidates: sorted };
    }

    const partialUrdu = uniqueStopsBySlug(
      stops.filter((s) => {
        if (!s.nameUr) return false;
        const nu = normalizeUrdu(s.nameUr);
        return nu.startsWith(normUrduQ) || nu.includes(normUrduQ);
      })
    ).sort(sortByPriority);
    if (partialUrdu.length === 1) {
      return { status: 'matched', query: cleaned, stop: partialUrdu[0], candidates: [] };
    }
    if (partialUrdu.length > 1) {
      return {
        status: 'ambiguous',
        query: cleaned,
        stop: null,
        candidates: partialUrdu.slice(0, MAX_CANDIDATES)
      };
    }

    // Check query-side Urdu -> English term dictionary and re-run Latin matching
    const mapped = URDU_TERM_MAP[normUrduQ];
    if (mapped) {
      baseResult = matchLatinStop(mapped, cleaned, stops);
    } else {
      // Fallback: partial phrase match inside Urdu lookup keys
      const matchedUrduKey = Object.keys(URDU_TERM_MAP)
        .sort((a, b) => b.length - a.length)
        .find((k) => normUrduQ === k || normUrduQ.includes(k));
      baseResult = matchedUrduKey
        ? matchLatinStop(URDU_TERM_MAP[matchedUrduKey], cleaned, stops)
        : { status: 'unmatched', query: cleaned, stop: null, candidates: [] };
    }
  } else {
    baseResult = matchLatinStop(cleaned, cleaned, stops);
  }

  // Fallback to verified landmark matching when stops did not resolve cleanly
  if (baseResult.status === 'unmatched' && verifiedLandmarks.length > 0) {
    const fuzzyLandmark = matchBestLandmark(cleaned, verifiedLandmarks);
    if (fuzzyLandmark) {
      const resolved = resolveLandmarkToStops(fuzzyLandmark, stops, cleaned);
      if (resolved) return resolved;
    }
  }

  return baseResult;
}

function matchLatinStop(
  latinQuery: string,
  displayQuery: string,
  stops: MatchableStop[]
): StopMatchResult {
  const normQ = normalizeText(latinQuery);
  const phonQ = phoneticNormalize(latinQuery);
  if (normQ.length < 2) {
    return { status: 'unmatched', query: displayQuery, stop: null, candidates: [] };
  }

  // 1. Exact slug or normalized name match
  const exact = uniqueStopsBySlug(
    stops.filter(
      (s) =>
        s.slug.toLowerCase() === normQ.replace(/\s+/g, '-') ||
        normalizeText(s.name) === normQ
    )
  ).sort(sortByPriority);
  if (exact.length === 1) {
    return { status: 'matched', query: displayQuery, stop: exact[0], candidates: [] };
  }
  if (exact.length > 1) {
    return {
      status: 'ambiguous',
      query: displayQuery,
      stop: null,
      candidates: exact.slice(0, MAX_CANDIDATES)
    };
  }

  // 2. Exact alias match
  const byAlias = uniqueStopsBySlug(
    stops.filter((s) => (s.aliases || []).some((a) => normalizeText(a) === normQ))
  ).sort(sortByPriority);
  if (byAlias.length === 1) {
    return { status: 'matched', query: displayQuery, stop: byAlias[0], candidates: [] };
  }
  if (byAlias.length > 1) {
    return {
      status: 'ambiguous',
      query: displayQuery,
      stop: null,
      candidates: byAlias.slice(0, MAX_CANDIDATES)
    };
  }

  // 3. Phonetic exact match on name or alias (e.g. sadar -> Saddar, marvat -> Marwat, qaidabad -> Quaidabad)
  const byPhonetic = uniqueStopsBySlug(
    stops.filter(
      (s) =>
        phoneticNormalize(s.name) === phonQ ||
        (s.aliases || []).some((a) => phoneticNormalize(a) === phonQ)
    )
  ).sort(sortByPriority);
  if (byPhonetic.length === 1) {
    return { status: 'matched', query: displayQuery, stop: byPhonetic[0], candidates: [] };
  }
  if (byPhonetic.length > 1) {
    return {
      status: 'ambiguous',
      query: displayQuery,
      stop: null,
      candidates: byPhonetic.slice(0, MAX_CANDIDATES)
    };
  }

  // 4. Prefix match (e.g. "gulshan" matches "Gulshan Chorangi", "Gulshan-e-Hadeed", ...)
  if (normQ.length >= 3) {
    const byPrefix = uniqueStopsBySlug(
      stops.filter((s) => {
        const sn = normalizeText(s.name);
        const sp = phoneticNormalize(s.name);
        return (
          sn.startsWith(`${normQ} `) ||
          sn.startsWith(normQ) ||
          sp.startsWith(`${phonQ} `) ||
          (s.aliases || []).some((a) => normalizeText(a).startsWith(normQ))
        );
      })
    ).sort(sortByPriority);

    if (byPrefix.length === 1) {
      return { status: 'matched', query: displayQuery, stop: byPrefix[0], candidates: [] };
    }
    if (byPrefix.length > 1) {
      return {
        status: 'ambiguous',
        query: displayQuery,
        stop: null,
        candidates: byPrefix.slice(0, MAX_CANDIDATES)
      };
    }
  }

  // 5. Fuzzy Damerau-Levenshtein typo tolerance (e.g. npia -> NIPA, sadderr -> Saddar)
  if (normQ.length >= 3) {
    const scored: { stop: MatchableStop; dist: number }[] = [];
    for (const s of stops) {
      let best = computeFuzzyDistance(latinQuery, s.name);
      if (Array.isArray(s.aliases)) {
        for (const alias of s.aliases) {
          const ad = computeFuzzyDistance(latinQuery, alias);
          if (ad !== null && (best === null || ad < best)) best = ad;
        }
      }
      if (best !== null) {
        scored.push({ stop: s, dist: best });
      }
    }

    if (scored.length > 0) {
      scored.sort(
        (a, b) =>
          a.dist - b.dist ||
          (b.stop.routeCount || 0) - (a.stop.routeCount || 0) ||
          a.stop.name.localeCompare(b.stop.name)
      );

      const bestDist = scored[0].dist;
      const closeTies = uniqueStopsBySlug(
        scored.filter((x) => x.dist <= bestDist + 0.15).map((x) => x.stop)
      );

      if (closeTies.length === 1) {
        return {
          status: 'matched',
          query: displayQuery,
          stop: closeTies[0],
          candidates: []
        };
      }
      return {
        status: 'ambiguous',
        query: displayQuery,
        stop: null,
        candidates: closeTies.slice(0, MAX_CANDIDATES)
      };
    }
  }

  return { status: 'unmatched', query: displayQuery, stop: null, candidates: [] };
}

function extractPlacesByRules(raw: string): {
  pattern: ParsePattern;
  fromText: string | null;
  toText: string | null;
} {
  const input = String(raw || '').trim();
  if (!input) {
    return { pattern: 'none', fromText: null, toText: null };
  }

  // Normalize arrows & dashes for separator matching
  const collapsed = input.replace(/[؟۔،؛!?]+/g, ' ').replace(/\s+/g, ' ').trim();

  // ---- A. URDU SCRIPT PATTERNS ----
  if (URDU_CHAR_RE.test(collapsed)) {
    const u = normalizeUrdu(collapsed);

    // Reversed Urdu: "<to> جانا/پہنچنا/تک/کی بس <from> سے"
    const urRev = u.match(
      /^(.+?)\s+(?:جانا|جانی|پہنچنا|جانے|تک|کی بس|کا روٹ)\s*(?:ہے|ہیں|چاہیے|بتائیں|بتاو|بتاؤ|دکھائیں)?\s+(.+?)\s+سے$/
    );
    if (urRev) {
      const toText = cleanPlaceFragment(urRev[1]);
      const fromText = cleanPlaceFragment(urRev[2]);
      if (fromText && toText) return { pattern: 'urdu', fromText, toText };
    }

    // Standard Urdu: "<from> سے <to> [جانا ہے / تک / ...]"
    const urStd = u.match(/^(.+?)\s+سے\s+(.+)$/);
    if (urStd) {
      const fromText = cleanPlaceFragment(urStd[1]);
      const toText = cleanPlaceFragment(urStd[2]);
      if (fromText && toText) return { pattern: 'urdu', fromText, toText };
      if (fromText && !toText) return { pattern: 'origin_only', fromText, toText: null };
    }

    // Destination-only Urdu: "<to> جانا ہے / تک جانا ہے"
    const urDest = u.match(/^(.+?)\s+(?:تک\s+)?(?:جانا|پہنچنا|جانی)(?:\s+(?:ہے|چاہیے))?$/);
    if (urDest) {
      const toText = cleanPlaceFragment(urDest[1]);
      if (toText) return { pattern: 'destination_only', fromText: null, toText };
    }

    return { pattern: 'none', fromText: null, toText: null };
  }

  // ---- B. ARROW SEPARATOR ("Nipa -> Saddar", "Nipa → Saddar") ----
  const arrowMatch = collapsed.match(/^(.+?)\s*(?:->|=>|→|➜)\s*(.+)$/);
  if (arrowMatch) {
    const fromText = cleanPlaceFragment(arrowMatch[1]);
    const toText = cleanPlaceFragment(arrowMatch[2]);
    if (fromText && toText) return { pattern: 'separator', fromText, toText };
  }

  // ---- C. ROMAN URDU PATTERNS ----
  // Reversed Roman Urdu: "<to> jana hai / pohanchna hai / tak / ki bus <from> se"
  const ruRev = collapsed.match(
    /^(.+?)\s+(?:jana|jaana|jani|pohanchna|pahunchna|tak|takk|ki\s+bus|ka\s+route)\s+(?:(?:hai|hy|he|hay|h|chahiye|chaiye|batao|bataye|batayen|dikhao)\s+)?(.+?)\s+(?:se|say|sy)$/i
  );
  if (ruRev) {
    const toText = cleanPlaceFragment(ruRev[1]);
    const fromText = cleanPlaceFragment(ruRev[2]);
    if (fromText && toText) return { pattern: 'roman_urdu', fromText, toText };
  }

  // Standard Roman Urdu: "[mujhe] <from> se/say/sy <to> [jana hai / ki bus / ...]"
  const ruStd = collapsed.match(/^(.+?)\s+(?:se|say|sy)\s+(.+)$/i);
  if (ruStd) {
    const fromText = cleanPlaceFragment(ruStd[1]);
    const toText = cleanPlaceFragment(ruStd[2]);
    if (fromText && toText) return { pattern: 'roman_urdu', fromText, toText };
    if (fromText && !toText) return { pattern: 'origin_only', fromText, toText: null };
  }

  // ---- D. ENGLISH PATTERNS ----
  // Reversed English: "[go/bus/route/take me] to <to> from <from>"
  const enRev = collapsed.match(/^.+?\bto\s+(.+?)\s+\bfrom\s+(.+)$/i);
  if (enRev) {
    const toText = cleanPlaceFragment(enRev[1]);
    const fromText = cleanPlaceFragment(enRev[2]);
    if (fromText && toText) return { pattern: 'english', fromText, toText };
  }
  const enRevStart = collapsed.match(/^to\s+(.+?)\s+\bfrom\s+(.+)$/i);
  if (enRevStart) {
    const toText = cleanPlaceFragment(enRevStart[1]);
    const fromText = cleanPlaceFragment(enRevStart[2]);
    if (fromText && toText) return { pattern: 'english', fromText, toText };
  }

  // Standard English: "from <from> to <to>" or "<from> to <to>"
  const enStdFrom = collapsed.match(/\bfrom\s+(.+?)\s+\bto\s+(.+)$/i);
  if (enStdFrom) {
    const fromText = cleanPlaceFragment(enStdFrom[1]);
    const toText = cleanPlaceFragment(enStdFrom[2]);
    if (fromText && toText) return { pattern: 'english', fromText, toText };
  }

  const enStd = collapsed.match(/^(.+?)\s+\bto\s+(.+)$/i);
  if (enStd) {
    const rawLeft = cleanPlaceFragment(enStd[1]);
    const rawRight = cleanPlaceFragment(enStd[2]);
    // Avoid treating "take me to Saddar" / "go to Saddar" as origin="take me"
    if (!rawLeft && rawRight) {
      return { pattern: 'destination_only', fromText: null, toText: rawRight };
    }
    if (rawLeft && rawRight) {
      return { pattern: 'english', fromText: rawLeft, toText: rawRight };
    }
  }

  // ---- E. SINGLE-SIDED PATTERNS ----
  // Destination-only Roman Urdu: "<to> jana hai / tak"
  const ruDest = collapsed.match(
    /^(.+?)\s+(?:tak\s+)?(?:jana|jaana|jani|pohanchna|pahunchna)(?:\s+(?:hai|hy|he|hay|h|chahiye|chaiye))?$/i
  );
  if (ruDest) {
    const toText = cleanPlaceFragment(ruDest[1]);
    if (toText) return { pattern: 'destination_only', fromText: null, toText };
  }

  // Origin-only English: "from <from>"
  const enOrigin = collapsed.match(/^from\s+(.+)$/i);
  if (enOrigin) {
    const fromText = cleanPlaceFragment(enOrigin[1]);
    if (fromText) return { pattern: 'origin_only', fromText, toText: null };
  }

  return { pattern: 'none', fromText: null, toText: null };
}

/**
 * Pure rule-based parser for Roman Urdu, Urdu script, and English trip queries.
 * Returns structured matches against the real `stops` dataset and sets
 * `needsLlmFallback: true` only when the rules fail to identify usable stops.
 */
export function parseNaturalQuery(
  rawInput: string,
  stops: MatchableStop[],
  landmarks?: Landmark[]
): NaturalParseResult {
  const raw = String(rawInput || '').trim();
  if (!raw) {
    return {
      raw: '',
      pattern: 'none',
      fromText: null,
      toText: null,
      from: { status: 'missing', query: null, stop: null, candidates: [] },
      to: { status: 'missing', query: null, stop: null, candidates: [] },
      needsLlmFallback: false
    };
  }

  const { pattern, fromText, toText } = extractPlacesByRules(raw);

  if (pattern === 'none') {
    return {
      raw,
      pattern,
      fromText: null,
      toText: null,
      from: { status: 'missing', query: null, stop: null, candidates: [] },
      to: { status: 'missing', query: null, stop: null, candidates: [] },
      needsLlmFallback: true
    };
  }

  const from = matchSingleStop(fromText, stops, landmarks);
  const to = matchSingleStop(toText, stops, landmarks);

  // Only escalate to the LLM fallback when a place phrase was unmatched or rules found nothing.
  // Valid destination-only / origin-only / ambiguous matches do NOT need an LLM call.
  const hasUnmatched = from.status === 'unmatched' || to.status === 'unmatched';
  const bothMissing = from.status === 'missing' && to.status === 'missing';

  return {
    raw,
    pattern,
    fromText,
    toText,
    from,
    to,
    needsLlmFallback: hasUnmatched || bothMissing
  };
}
