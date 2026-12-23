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

describe('landmarks dataset & verification gate', () => {
  it('ships ~30 Karachi landmarks, all initially marked verified: false', () => {
    expect(KARACHI_LANDMARKS.length).toBeGreaterThanOrEqual(28);
    expect(KARACHI_LANDMARKS.length).toBeLessThanOrEqual(40);
    expect(KARACHI_LANDMARKS.every((l) => l.verified === false)).toBe(true);
    expect(KARACHI_LANDMARKS.every((l) => l.stopSlugs.length >= 1)).toBe(true);
    expect(getVerifiedLandmarks(KARACHI_LANDMARKS)).toEqual([]);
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
