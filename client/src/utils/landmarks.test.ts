import { describe, expect, it } from 'vitest';
import { KARACHI_LANDMARKS, type Landmark } from '@/data/landmarks';
import {
  getVerifiedLandmarks,
  matchBestLandmark,
  searchLandmarks
} from '@/utils/landmarks';
import { parseNaturalQuery, type MatchableStop } from '@/utils/naturalQueryParser';

const SAMPLE_LANDMARKS: Landmark[] = [
  {
    id: 'jinnah-hospital',
    name: 'Jinnah Hospital (JPMC)',
    nameUr: 'جناح اسپتال',
    aliases: ['JPMC', 'Jinnah Hospital'],
    category: 'hospital',
    stopSlugs: ['jinnah-hospital', 'jinnah-medical-college'],
    verified: true
  },
  {
    id: 'karachi-university',
    name: 'University of Karachi',
    nameUr: 'جامعہ کراچی',
    aliases: ['KU', 'Karachi University', 'UoK'],
    category: 'university',
    stopSlugs: ['karachi-university'],
    verified: true
  },
  {
    id: 'lucky-one-mall',
    name: 'Lucky One Mall',
    nameUr: 'لکی ون مال',
    aliases: ['Lucky One', 'LuckyOne'],
    category: 'mall',
    stopSlugs: ['lucky-one-mall'],
    verified: true
  },
  {
    id: 'unverified-place',
    name: 'Secret Unverified Mall',
    nameUr: 'غیر تصدیق شدہ مال',
    aliases: ['SUM'],
    category: 'mall',
    stopSlugs: ['tower'],
    verified: false
  }
];

const SAMPLE_STOPS: MatchableStop[] = [
  {
    _id: '1',
    slug: 'jinnah-hospital',
    name: 'Jinnah Hospital',
    nameUr: 'جناح اسپتال',
    routeCount: 10
  },
  {
    _id: '2',
    slug: 'jinnah-medical-college',
    name: 'Jinnah Medical College',
    nameUr: null,
    routeCount: 2
  },
  {
    _id: '3',
    slug: 'karachi-university',
    name: 'Karachi University',
    nameUr: 'جامعہ کراچی',
    routeCount: 6
  },
  {
    _id: '4',
    slug: 'lucky-one-mall',
    name: 'Lucky One Mall',
    nameUr: 'لکی ون مال',
    routeCount: 4
  },
  {
    _id: '5',
    slug: 'tower',
    name: 'Tower',
    nameUr: 'ٹاور',
    routeCount: 25
  }
];

const APPROVED_VERIFIED_IDS = [
  'aga-khan-hospital',
  'liaquat-national-hospital',
  'civil-hospital',
  'south-city-hospital',
  'darul-sehat-hospital',
  'cmh-malir-cantt',
  'dow-ojha-campus',
  'millennium-mall',
  'empress-market',
  'zainab-market',
  'arts-council',
  'frere-hall',
  'safari-park'
].sort();

const REAL_TEST_STOPS: MatchableStop[] = [
  ...SAMPLE_STOPS,
  {
    _id: '6',
    slug: 'aga-khan-hospital',
    name: 'Aga Khan Hospital',
    nameUr: 'آغا خان اسپتال',
    routeCount: 3
  },
  {
    _id: '7',
    slug: 'empress-market',
    name: 'Empress Market',
    nameUr: 'ایمپریس مارکیٹ',
    routeCount: 2
  },
  {
    _id: '8',
    slug: 'arts-council',
    name: 'Arts Council',
    nameUr: 'آرٹس کونسل',
    routeCount: 4
  },
  {
    _id: '9',
    slug: 'millennium-mall',
    name: 'Millennium Mall',
    nameUr: 'ملینیم مال',
    routeCount: 4
  }
];

describe('landmarks dataset & verification gate', () => {
  it('enables only the 13 approved landmarks and keeps all others verified: false', () => {
    expect(KARACHI_LANDMARKS.length).toBe(33);
    expect(KARACHI_LANDMARKS.every((l) => l.stopSlugs.length >= 1)).toBe(true);

    const verifiedIds = getVerifiedLandmarks(KARACHI_LANDMARKS)
      .map((l) => l.id)
      .sort();
    expect(verifiedIds).toEqual(APPROVED_VERIFIED_IDS);

    const unverifiedIds = KARACHI_LANDMARKS.filter((l) => !l.verified).map((l) => l.id);
    expect(unverifiedIds).toContain('jinnah-hospital');
    expect(unverifiedIds).toContain('urdu-college');
    expect(unverifiedIds).toContain('ziauddin-hospital-north-nazimabad');
    expect(unverifiedIds).toContain('ziauddin-hospital-clifton');
    expect(unverifiedIds.length).toBe(20);
  });

  it('surfaces approved landmarks in From/To search and voice parser while hiding on-hold entries', () => {
    const akuHits = searchLandmarks('AKU');
    expect(akuHits).toHaveLength(1);
    expect(akuHits[0].id).toBe('aga-khan-hospital');

    expect(searchLandmarks('Ziauddin')).toEqual([]);
    expect(searchLandmarks('Abdul Haq Campus')).toEqual([]);
    expect(searchLandmarks('JPMC')).toEqual([]);

    const voiceRes = parseNaturalQuery(
      'AKU se Empress Market jana hai',
      REAL_TEST_STOPS,
      KARACHI_LANDMARKS
    );
    expect(voiceRes.from.status).toBe('matched');
    expect(voiceRes.from.stop?.slug).toBe('aga-khan-hospital');
    expect(voiceRes.from.landmark?.id).toBe('aga-khan-hospital');
    expect(voiceRes.to.status).toBe('matched');
    expect(voiceRes.to.stop?.slug).toBe('empress-market');
    expect(voiceRes.to.landmark?.id).toBe('empress-market');
    expect(voiceRes.needsLlmFallback).toBe(false);

    const urVoiceRes = parseNaturalQuery(
      'آغا خان اسپتال سے آرٹس کونسل جانا ہے',
      REAL_TEST_STOPS,
      KARACHI_LANDMARKS
    );
    expect(urVoiceRes.from.status).toBe('matched');
    expect(urVoiceRes.from.landmark?.id).toBe('aga-khan-hospital');
    expect(urVoiceRes.to.status).toBe('matched');
    expect(urVoiceRes.to.landmark?.id).toBe('arts-council');
    expect(urVoiceRes.needsLlmFallback).toBe(false);

    const heldRes = parseNaturalQuery(
      'Ziauddin se Arts Council jana hai',
      REAL_TEST_STOPS,
      KARACHI_LANDMARKS
    );
    expect(heldRes.from.landmark ?? null).toBeNull();
  });

  it('never exposes unverified landmarks in search results', () => {
    const hits = searchLandmarks('Secret Unverified Mall', { landmarks: SAMPLE_LANDMARKS });
    expect(hits).toEqual([]);
    expect(matchBestLandmark('SUM', SAMPLE_LANDMARKS)).toBeNull();
  });
});

describe('searchLandmarks & matchBestLandmark', () => {
  it('matches short alias "KU" strictly to University of Karachi', () => {
    const res = searchLandmarks('KU', { landmarks: SAMPLE_LANDMARKS });
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('karachi-university');
  });

  it('matches "Lucky One", misspellings, and Urdu script', () => {
    expect(matchBestLandmark('Lucky One', SAMPLE_LANDMARKS)?.id).toBe('lucky-one-mall');
    expect(matchBestLandmark('Luchy One', SAMPLE_LANDMARKS)?.id).toBe('lucky-one-mall');
    expect(matchBestLandmark('لکی ون مال', SAMPLE_LANDMARKS)?.id).toBe('lucky-one-mall');
    expect(matchBestLandmark('JPMC', SAMPLE_LANDMARKS)?.id).toBe('jinnah-hospital');
  });
});

describe('parseNaturalQuery with verified landmarks', () => {
  it('resolves "KU se Lucky One jana hai" to karachi-university -> lucky-one-mall with landmark metadata', () => {
    const res = parseNaturalQuery('KU se Lucky One jana hai', SAMPLE_STOPS, SAMPLE_LANDMARKS);
    expect(res.from.status).toBe('matched');
    expect(res.from.stop?.slug).toBe('karachi-university');
    expect(res.from.landmark?.id).toBe('karachi-university');
    expect(res.to.status).toBe('matched');
    expect(res.to.stop?.slug).toBe('lucky-one-mall');
    expect(res.to.landmark?.id).toBe('lucky-one-mall');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('returns multiple stops for user choice when a verified landmark maps to several stops', () => {
    const res = parseNaturalQuery('JPMC se Tower jana hai', SAMPLE_STOPS, SAMPLE_LANDMARKS);
    expect(res.from.status).toBe('ambiguous');
    expect(res.from.landmark?.id).toBe('jinnah-hospital');
    expect(res.from.candidates.map((s) => s.slug)).toEqual([
      'jinnah-hospital',
      'jinnah-medical-college'
    ]);
    expect(res.to.status).toBe('matched');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('ignores unverified landmarks inside natural language queries', () => {
    const res = parseNaturalQuery('SUM se Tower jana hai', SAMPLE_STOPS, SAMPLE_LANDMARKS);
    expect(res.from.status).toBe('unmatched');
    expect(res.needsLlmFallback).toBe(true);
  });
});
