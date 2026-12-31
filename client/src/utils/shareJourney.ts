import type {
  FareRange,
  JourneyOption,
  PlanResultEntry
} from '@/types/transit';

export type ShareLocale = 'en' | 'ur';

export interface ShareSearchParams {
  fromSlug: string;
  toSlug: string;
  womenOnly?: boolean;
  sort?: 'stops' | 'fare';
  locale: ShareLocale;
  baseUrl: string;
}

export function formatFareText(fare?: Partial<FareRange> | null): string | null {
  if (!fare) return null;
  const hasMin = typeof fare.min === 'number' && Number.isFinite(fare.min) && fare.min > 0;
  const hasMax = typeof fare.max === 'number' && Number.isFinite(fare.max) && fare.max > 0;
  if (!hasMin && !hasMax) return null;
  if (hasMin && hasMax) {
    return fare.min === fare.max ? `${fare.min}` : `${fare.min}–${fare.max}`;
  }
  return String(hasMin ? fare.min : fare.max);
}

/**
 * Builds a clean search URL that restores From, To, women-only, and sort
 * when opened in a fresh browser. Contains zero location coordinates.
 */
export function buildPlanShareUrl(params: ShareSearchParams): string {
  const cleanBase = String(params.baseUrl || '').replace(/\/+$/, '');
  const prefix = params.locale === 'ur' ? '/ur/plan' : '/plan';
  const qs = new URLSearchParams();
  if (params.fromSlug) qs.set('from', params.fromSlug);
  if (params.toSlug) qs.set('to', params.toSlug);
  if (params.womenOnly) qs.set('womenOnly', 'true');
  if (params.sort === 'fare') qs.set('sort', 'fare');
  const query = qs.toString();
  return query ? `${cleanBase}${prefix}?${query}` : `${cleanBase}${prefix}`;
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Pure builder for a short, phone-readable WhatsApp message for a direct bus result.
 * Uses only fields present in `entry`; omits missing fare or stop counts.
 */
export function buildDirectJourneyShareMessage(input: {
  entry: PlanResultEntry;
  fromName?: string;
  toName?: string;
  shareUrl: string;
  locale: ShareLocale;
}): string {
  const { entry, shareUrl, locale } = input;
  const isUrdu = locale === 'ur';
  const from = entry.boardAt || input.fromName || '';
  const to = entry.alightAt || input.toName || '';
  const fareText = formatFareText(entry.fare);
  const hasStops =
    typeof entry.stopsBetween === 'number' &&
    Number.isFinite(entry.stopsBetween) &&
    entry.stopsBetween >= 0;

  const lines: string[] = [];

  if (isUrdu) {
    lines.push(from && to ? `*Manzil:* ${from} ← ${to}` : '*Manzil سفر*');
    if (entry.route?.code) {
      lines.push(
        from && to
          ? `بس: ${entry.route.code} (${from} سے بیٹھیں، ${to} پر اتریں)`
          : `بس: ${entry.route.code}`
      );
    }
    const meta: string[] = [];
    if (fareText) meta.push(`متوقع کرایہ: Rs ${fareText}`);
    if (hasStops) meta.push(`${entry.stopsBetween} اسٹاپس`);
    if (meta.length > 0) lines.push(meta.join(' · '));
    lines.push(shareUrl);
    lines.push('نوٹ: کرائے اور روٹس تبدیل ہو سکتے ہیں۔');
  } else {
    lines.push(from && to ? `*Manzil:* ${from} → ${to}` : '*Manzil Trip*');
    if (entry.route?.code) {
      lines.push(
        from && to
          ? `Bus: ${entry.route.code} (Board: ${from} · Get off: ${to})`
          : `Bus: ${entry.route.code}`
      );
    }
    const meta: string[] = [];
    if (fareText) meta.push(`Est. fare: Rs ${fareText}`);
    if (hasStops) meta.push(`${entry.stopsBetween} stops`);
    if (meta.length > 0) lines.push(meta.join(' · '));
    lines.push(shareUrl);
    lines.push('Note: Fares and routes may change.');
  }

  return lines.join('\n');
}

/**
 * Pure builder for a short, phone-readable WhatsApp message for a multi-bus / transfer journey.
 * Uses only fields present in `journey`; omits missing fare, walk metrics, or stops.
 */
export function buildTransferJourneyShareMessage(input: {
  journey: JourneyOption;
  fromName: string;
  toName: string;
  shareUrl: string;
  locale: ShareLocale;
}): string {
  const { journey, fromName, toName, shareUrl, locale } = input;
  const isUrdu = locale === 'ur';
  const fareText = formatFareText(journey.fare);
  const hasStops =
    typeof journey.totalStops === 'number' &&
    Number.isFinite(journey.totalStops) &&
    journey.totalStops >= 0;

  const lines: string[] = [];
  if (isUrdu) {
    lines.push(fromName && toName ? `*Manzil:* ${fromName} ← ${toName}` : '*Manzil سفر*');
  } else {
    lines.push(fromName && toName ? `*Manzil:* ${fromName} → ${toName}` : '*Manzil Trip*');
  }

  let transferIdx = 0;
  let stepNum = 1;

  for (let i = 0; i < journey.legs.length; i++) {
    const leg = journey.legs[i];
    if (leg.type === 'walk') {
      const from = leg.from?.name || '';
      const to = leg.to?.name || '';
      const detailParts: string[] = [];
      if (leg.walkDistance) detailParts.push(leg.walkDistance);
      if (typeof leg.walkMinutes === 'number' && leg.walkMinutes > 0) {
        detailParts.push(isUrdu ? `${leg.walkMinutes} منٹ` : `${leg.walkMinutes} min`);
      }
      const suffix = detailParts.length > 0 ? ` (${detailParts.join(', ')})` : '';
      lines.push(
        isUrdu
          ? `${stepNum}. پیدل: ${from} ← ${to}${suffix}`
          : `${stepNum}. Walk: ${from} → ${to}${suffix}`
      );
      stepNum++;
      continue;
    }

    const code = leg.route?.code || '';
    const board = leg.boardAt?.name || '';
    const alight = leg.alightAt?.name || '';
    if (isUrdu) {
      lines.push(
        `${stepNum}. بس ${code}: ${board} سے بیٹھیں ← ${alight} پر اتریں`
      );
    } else {
      lines.push(
        `${stepNum}. Bus ${code}: Board ${board} → Get off ${alight}`
      );
    }
    stepNum++;

    const nextLeg = journey.legs[i + 1];
    if (nextLeg) {
      const tp = journey.transferPoints?.[transferIdx++];
      const changeAt = tp?.stop?.name || alight;
      if (changeAt) {
        lines.push(
          isUrdu
            ? `   تبدیلی: ${changeAt} پر اتریں اور بس بدلیں`
            : `   Transfer: Change at ${changeAt}`
        );
      }
    }
  }

  const meta: string[] = [];
  if (fareText) meta.push(isUrdu ? `متوقع کرایہ: Rs ${fareText}` : `Est. fare: Rs ${fareText}`);
  if (hasStops) meta.push(isUrdu ? `${journey.totalStops} اسٹاپس` : `${journey.totalStops} stops`);
  if (meta.length > 0) lines.push(meta.join(' · '));

  lines.push(shareUrl);
  lines.push(
    isUrdu ? 'نوٹ: کرائے اور روٹس تبدیل ہو سکتے ہیں۔' : 'Note: Fares and routes may change.'
  );

  return lines.join('\n');
}
