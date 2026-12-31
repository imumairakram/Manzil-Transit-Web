import { describe, expect, it } from 'vitest';
import {
  buildDirectJourneyShareMessage,
  buildPlanShareUrl,
  buildTransferJourneyShareMessage,
  buildWhatsAppShareUrl
} from '@/utils/shareJourney';
import type { JourneyOption, PlanResultEntry } from '@/types/transit';

const DIRECT_ENTRY: PlanResultEntry = {
  route: {
    _id: 'r1',
    code: 'R-3',
    slug: 'r-3',
    category: 'red_bus',
    categoryName: 'Red Bus',
    categoryShort: 'R-3',
    womenOnly: false,
    isBidirectional: true,
    stopCount: 22
  },
  boardAt: 'NIPA',
  alightAt: 'Saddar',
  stopsBetween: 11,
  direction: 'forward',
  fare: { min: 80, max: 120, currency: 'PKR', isEstimate: true }
};

describe('buildPlanShareUrl & buildWhatsAppShareUrl', () => {
  it('restores from, to, womenOnly, and sort without any coordinates', () => {
    const enUrl = buildPlanShareUrl({
      fromSlug: 'nipa',
      toSlug: 'saddar',
      womenOnly: true,
      sort: 'fare',
      locale: 'en',
      baseUrl: 'https://manzil-transit-web.vercel.app/'
    });
    expect(enUrl).toBe(
      'https://manzil-transit-web.vercel.app/plan?from=nipa&to=saddar&womenOnly=true&sort=fare'
    );
    expect(enUrl).not.toMatch(/lat|lng|coord|24\.|67\./i);

    const urUrl = buildPlanShareUrl({
      fromSlug: 'nipa',
      toSlug: 'saddar',
      locale: 'ur',
      baseUrl: 'https://manzil-transit-web.vercel.app'
    });
    expect(urUrl).toBe('https://manzil-transit-web.vercel.app/ur/plan?from=nipa&to=saddar');
  });

  it('encodes message safely into https://wa.me/?text=...', () => {
    const msg = 'Hello & Salam\nLine 2';
    expect(buildWhatsAppShareUrl(msg)).toBe(
      `https://wa.me/?text=${encodeURIComponent(msg)}`
    );
  });
});

describe('buildDirectJourneyShareMessage', () => {
  it('formats a concise English direct journey message with link and disclaimer', () => {
    const url = 'https://manzil-transit-web.vercel.app/plan?from=nipa&to=saddar';
    const msg = buildDirectJourneyShareMessage({
      entry: DIRECT_ENTRY,
      shareUrl: url,
      locale: 'en'
    });

    expect(msg).toContain('*Manzil:* NIPA → Saddar');
    expect(msg).toContain('Bus: R-3');
    expect(msg).toContain('Board: NIPA');
    expect(msg).toContain('Get off: Saddar');
    expect(msg).toContain('Est. fare: Rs 80–120');
    expect(msg).toContain('11 stops');
    expect(msg).toContain(url);
    expect(msg).toContain('Fares and routes may change.');
  });

  it('omits fare completely when missing rather than inventing one', () => {
    const entryWithoutFare = {
      ...DIRECT_ENTRY,
      fare: undefined as unknown as PlanResultEntry['fare']
    };
    const msg = buildDirectJourneyShareMessage({
      entry: entryWithoutFare,
      shareUrl: 'https://manzil-transit-web.vercel.app/plan?from=nipa&to=saddar',
      locale: 'en'
    });

    expect(msg).not.toMatch(/Rs\s*\d|Est\. fare/i);
    expect(msg).toContain('11 stops');
  });

  it('formats an Urdu direct journey message', () => {
    const url = 'https://manzil-transit-web.vercel.app/ur/plan?from=nipa&to=saddar';
    const msg = buildDirectJourneyShareMessage({
      entry: DIRECT_ENTRY,
      shareUrl: url,
      locale: 'ur'
    });

    expect(msg).toContain('*Manzil:* NIPA ← Saddar');
    expect(msg).toContain('R-3');
    expect(msg).toContain('متوقع کرایہ: Rs 80–120');
    expect(msg).toContain('11 اسٹاپس');
    expect(msg).toContain(url);
    expect(msg).toContain('کرائے اور روٹس تبدیل ہو سکتے ہیں۔');
  });
});

describe('buildTransferJourneyShareMessage', () => {
  it('formats a one-transfer journey with transfer point', () => {
    const journey: JourneyOption = {
      buses: 2,
      transfers: 1,
      totalStops: 9,
      fare: { min: 60, max: 300, currency: 'PKR', isEstimate: true },
      legs: [
        {
          type: 'bus',
          route: { slug: 'x-23', code: 'X-23', category: 'mini_bus', womenOnly: false },
          boardAt: { slug: 'bilal-colony', name: 'Bilal Colony' },
          alightAt: { slug: 'bahadurabad', name: 'Bahadurabad' },
          stopsBetween: 6,
          direction: 'forward'
        },
        {
          type: 'bus',
          route: { slug: 'g-7', code: 'G-7', category: 'mini_bus', womenOnly: false },
          boardAt: { slug: 'bahadurabad', name: 'Bahadurabad' },
          alightAt: { slug: 'numaish', name: 'Numaish' },
          stopsBetween: 3,
          direction: 'forward'
        }
      ],
      transferPoints: [{ stop: { slug: 'bahadurabad', name: 'Bahadurabad' }, verifyLocation: false }]
    };

    const msg = buildTransferJourneyShareMessage({
      journey,
      fromName: 'Bilal Colony',
      toName: 'Numaish',
      shareUrl: 'https://manzil-transit-web.vercel.app/plan?from=bilal-colony&to=numaish',
      locale: 'en'
    });

    expect(msg).toContain('*Manzil:* Bilal Colony → Numaish');
    expect(msg).toContain('1. Bus X-23: Board Bilal Colony → Get off Bahadurabad');
    expect(msg).toContain('Transfer: Change at Bahadurabad');
    expect(msg).toContain('2. Bus G-7: Board Bahadurabad → Get off Numaish');
    expect(msg).toContain('Est. fare: Rs 60–300');
    expect(msg).toContain('9 stops');
  });

  it('includes walking legs cleanly when present and omits absent walk duration', () => {
    const journey: JourneyOption = {
      buses: 2,
      transfers: 1,
      totalStops: 8,
      fare: { min: 100, max: 100, currency: 'PKR' },
      legs: [
        {
          type: 'bus',
          route: { slug: 'r-1', code: 'R-1', category: 'red_bus', womenOnly: false },
          boardAt: { slug: 'a', name: 'Stop A' },
          alightAt: { slug: 'b', name: 'Stop B' },
          stopsBetween: 4,
          direction: 'forward'
        },
        {
          type: 'walk',
          from: { slug: 'b', name: 'Stop B' },
          to: { slug: 'c', name: 'Stop C' },
          walkDistance: '300 m',
          walkMinutes: 4
        },
        {
          type: 'bus',
          route: { slug: 'r-2', code: 'R-2', category: 'red_bus', womenOnly: false },
          boardAt: { slug: 'c', name: 'Stop C' },
          alightAt: { slug: 'd', name: 'Stop D' },
          stopsBetween: 4,
          direction: 'forward'
        }
      ],
      transferPoints: [{ stop: { slug: 'b', name: 'Stop B' }, verifyLocation: false }]
    };

    const msg = buildTransferJourneyShareMessage({
      journey,
      fromName: 'Stop A',
      toName: 'Stop D',
      shareUrl: 'https://manzil-transit-web.vercel.app/plan?from=a&to=d',
      locale: 'en'
    });

    expect(msg).toContain('Walk: Stop B → Stop C (300 m, 4 min)');
    expect(msg).toContain('Est. fare: Rs 100');
    expect(msg).not.toContain('Rs 100–100');
  });

  it('formats Urdu transfer journey with walking leg', () => {
    const journey: JourneyOption = {
      buses: 2,
      transfers: 1,
      totalStops: 6,
      fare: { min: 80, max: 140, currency: 'PKR' },
      legs: [
        {
          type: 'bus',
          route: { slug: 'r-1', code: 'R-1', category: 'red_bus', womenOnly: false },
          boardAt: { slug: 'a', name: 'NIPA' },
          alightAt: { slug: 'b', name: 'FTC' },
          stopsBetween: 3,
          direction: 'forward'
        },
        {
          type: 'walk',
          from: { slug: 'b', name: 'FTC' },
          to: { slug: 'c', name: 'Gora Qabristan' }
        },
        {
          type: 'bus',
          route: { slug: 'r-12', code: 'R-12', category: 'red_bus', womenOnly: false },
          boardAt: { slug: 'c', name: 'Gora Qabristan' },
          alightAt: { slug: 'd', name: 'Lucky Star' },
          stopsBetween: 3,
          direction: 'forward'
        }
      ],
      transferPoints: [{ stop: { slug: 'b', name: 'FTC' }, verifyLocation: false }]
    };

    const msg = buildTransferJourneyShareMessage({
      journey,
      fromName: 'NIPA',
      toName: 'Lucky Star',
      shareUrl: 'https://manzil-transit-web.vercel.app/ur/plan?from=a&to=d',
      locale: 'ur'
    });

    expect(msg).toContain('1. بس R-1: NIPA سے بیٹھیں ← FTC پر اتریں');
    expect(msg).toContain('تبدیلی: FTC پر اتریں اور بس بدلیں');
    expect(msg).toContain('2. پیدل: FTC ← Gora Qabristan');
    expect(msg).not.toContain('undefined');
  });
});
