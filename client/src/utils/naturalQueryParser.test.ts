import { describe, expect, it } from 'vitest';
import {
  parseNaturalQuery,
  type MatchableStop
} from '@/utils/naturalQueryParser';

const STOPS: MatchableStop[] = [
  {
    _id: '1',
    slug: 'nipa',
    name: 'NIPA',
    nameUr: 'نیپا چورنگی',
    aliases: ['nipa chorangi', 'nipa chowrangi'],
    routeCount: 8
  },
  {
    _id: '2',
    slug: 'saddar',
    name: 'Saddar',
    nameUr: 'صدر',
    aliases: ['sadar', 'saddar town'],
    routeCount: 15
  },
  {
    _id: '3',
    slug: 'lucky-star-saddar',
    name: 'Lucky Star Saddar',
    nameUr: 'لکی اسٹار صدر',
    aliases: ['lucky star'],
    routeCount: 4
  },
  {
    _id: '4',
    slug: 'tower',
    name: 'Tower',
    nameUr: 'ٹاور',
    aliases: ['tower karachi'],
    routeCount: 25
  },
  {
    _id: '5',
    slug: 'numaish',
    name: 'Numaish Chowrangi',
    nameUr: 'نمائش چورنگی',
    aliases: ['numaish'],
    routeCount: 16
  },
  {
    _id: '6',
    slug: 'gulshan-chorangi',
    name: 'Gulshan Chorangi',
    nameUr: 'گلشن چورنگی',
    aliases: ['gulshan chowrangi'],
    routeCount: 9
  },
  {
    _id: '7',
    slug: 'gulshan-e-hadeed',
    name: 'Gulshan-e-Hadeed',
    nameUr: 'گلشن حدید',
    aliases: [],
    routeCount: 3
  },
  {
    _id: '8',
    slug: 'gulshan-bahar',
    name: 'Gulshan Bahar',
    nameUr: null,
    aliases: [],
    routeCount: 2
  },
  {
    _id: '9',
    slug: 'gulshan-ghazi-mor',
    name: 'Gulshan Ghazi Mor',
    nameUr: null,
    aliases: [],
    routeCount: 1
  },
  {
    _id: '10',
    slug: 'malir-halt',
    name: 'Malir Halt',
    nameUr: 'ملیر ہالٹ',
    aliases: [],
    routeCount: 12
  },
  {
    _id: '11',
    slug: 'quaidabad',
    name: 'Quaidabad',
    nameUr: 'قائد آباد',
    aliases: ['qaidabad'],
    routeCount: 10
  },
  {
    _id: '12',
    slug: 'marwat',
    name: 'Marwat',
    nameUr: null,
    aliases: [],
    routeCount: 1
  },
  {
    _id: '13',
    slug: 'veta-chorangi',
    name: 'Veta Chorangi',
    nameUr: null,
    aliases: ['vita roundabout', 'vita chowrangi'],
    routeCount: 2
  }
];

describe('parseNaturalQuery (Roman Urdu, Urdu script, English)', () => {
  it('1. parses standard Roman Urdu: "nipa se saddar jana hai"', () => {
    const res = parseNaturalQuery('nipa se saddar jana hai', STOPS);
    expect(res.pattern).toBe('roman_urdu');
    expect(res.from.status).toBe('matched');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.status).toBe('matched');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('2. parses reversed Roman Urdu: "saddar jana hai nipa se"', () => {
    const res = parseNaturalQuery('saddar jana hai nipa se', STOPS);
    expect(res.pattern).toBe('roman_urdu');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('3. handles Roman Urdu spelling variants sy / sadar / hy', () => {
    const res = parseNaturalQuery('nipa sy sadar jana hy', STOPS);
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('4. handles reversed spelling variants: "sadar jana hy nipa sy"', () => {
    const res = parseNaturalQuery('sadar jana hy nipa sy', STOPS);
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('5. handles transposition misspelling: "npia se sadder jana hai"', () => {
    const res = parseNaturalQuery('npia se sadder jana hai', STOPS);
    expect(res.from.status).toBe('matched');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.status).toBe('matched');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('6. handles phonetic variants: "qaidabad se marvat jana hai"', () => {
    const res = parseNaturalQuery('qaidabad se marvat jana hai', STOPS);
    expect(res.from.stop?.slug).toBe('quaidabad');
    expect(res.to.stop?.slug).toBe('marwat');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('7. strips Roman Urdu fillers & questions: "mujhe malir halt se tower konsi bus jati hai?"', () => {
    const res = parseNaturalQuery('mujhe malir halt se tower konsi bus jati hai?', STOPS);
    expect(res.from.stop?.slug).toBe('malir-halt');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('8. returns ambiguous with at most 3 choices sorted by routeCount for "gulshan se tower jana hai"', () => {
    const res = parseNaturalQuery('gulshan se tower jana hai', STOPS);
    expect(res.from.status).toBe('ambiguous');
    expect(res.from.candidates).toHaveLength(3);
    expect(res.from.candidates.map((s) => s.slug)).toEqual([
      'gulshan-chorangi',
      'gulshan-e-hadeed',
      'gulshan-bahar'
    ]);
    expect(res.to.status).toBe('matched');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('9. parses standard Urdu script: "نیپا سے صدر جانا ہے"', () => {
    const res = parseNaturalQuery('نیپا سے صدر جانا ہے', STOPS);
    expect(res.pattern).toBe('urdu');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('10. parses reversed Urdu script: "صدر جانا ہے نیپا سے"', () => {
    const res = parseNaturalQuery('صدر جانا ہے نیپا سے', STOPS);
    expect(res.pattern).toBe('urdu');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('11. strips Urdu fillers: "مجھے نمائش سے ٹاور تک جانا ہے"', () => {
    const res = parseNaturalQuery('مجھے نمائش سے ٹاور تک جانا ہے', STOPS);
    expect(res.from.stop?.slug).toBe('numaish');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('12. parses Urdu destination-only query: "صدر جانا ہے"', () => {
    const res = parseNaturalQuery('صدر جانا ہے', STOPS);
    expect(res.pattern).toBe('destination_only');
    expect(res.from.status).toBe('missing');
    expect(res.to.status).toBe('matched');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('13. parses standard English: "from Nipa to Saddar"', () => {
    const res = parseNaturalQuery('from Nipa to Saddar', STOPS);
    expect(res.pattern).toBe('english');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('14. parses reversed English: "go to Saddar from Nipa"', () => {
    const res = parseNaturalQuery('go to Saddar from Nipa', STOPS);
    expect(res.pattern).toBe('english');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('15. parses compact English: "Malir Halt to Tower"', () => {
    const res = parseNaturalQuery('Malir Halt to Tower', STOPS);
    expect(res.from.stop?.slug).toBe('malir-halt');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('16. parses arrow separator: "Nipa → Saddar"', () => {
    const res = parseNaturalQuery('Nipa → Saddar', STOPS);
    expect(res.pattern).toBe('separator');
    expect(res.from.stop?.slug).toBe('nipa');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('17. parses English destination-only: "take me to Tower"', () => {
    const res = parseNaturalQuery('take me to Tower', STOPS);
    expect(res.pattern).toBe('destination_only');
    expect(res.from.status).toBe('missing');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('18. parses Roman Urdu destination-only: "saddar jana hai"', () => {
    const res = parseNaturalQuery('saddar jana hai', STOPS);
    expect(res.pattern).toBe('destination_only');
    expect(res.from.status).toBe('missing');
    expect(res.to.stop?.slug).toBe('saddar');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('19. flags unmatched/freeform sentences for LLM fallback', () => {
    const res = parseNaturalQuery('mujhe kal subah office pohanchna hai jaldi', STOPS);
    expect(res.needsLlmFallback).toBe(true);
  });

  it('20. matches Urdu terms via alias fallback when nameUr is missing on a stop', () => {
    const res = parseNaturalQuery('ویٹا چورنگی سے ٹاور جانا ہے', STOPS);
    expect(res.from.stop?.slug).toBe('veta-chorangi');
    expect(res.to.stop?.slug).toBe('tower');
    expect(res.needsLlmFallback).toBe(false);
  });

  it('21. returns safe empty result without LLM fallback for blank input', () => {
    const res = parseNaturalQuery('   ', STOPS);
    expect(res.pattern).toBe('none');
    expect(res.needsLlmFallback).toBe(false);
  });
});
