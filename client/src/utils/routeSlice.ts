export interface SliceableStop {
  stopId?: string;
  slug?: string;
  name: string;
  order?: number;
}

export function toStopSlug(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeForMatch(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/\b(chowrangi|chaurangi|chorangi)\b/g, 'chorangi')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findStopIndex<T extends SliceableStop>(stops: T[], targetSlugOrName: string): number {
  const target = String(targetSlugOrName || '').trim().toLowerCase();
  if (!target) return -1;

  // 1. Exact slug property match (if present)
  const byPropSlug = stops.findIndex((s) => s.slug && s.slug.toLowerCase() === target);
  if (byPropSlug !== -1) return byPropSlug;

  // 2. Derived slug from stop name
  const byNameSlug = stops.findIndex((s) => toStopSlug(s.name) === target);
  if (byNameSlug !== -1) return byNameSlug;

  // 3. Normalized name match (handles chorangi/chowrangi or slug-to-words)
  const normTarget = normalizeForMatch(target.replace(/-/g, ' '));
  return stops.findIndex((s) => normalizeForMatch(s.name) === normTarget);
}

/**
 * Slice an ordered route stop list to only the stops travelled between boardSlug and alightSlug.
 * - Forward (boardIndex <= alightIndex): stops.slice(boardIndex, alightIndex + 1)
 * - Reverse (boardIndex > alightIndex && isBidirectional): stops.slice(alightIndex, boardIndex + 1).reverse()
 * - Falls back safely to full `stops` if params are missing, not found, or invalid direction.
 */
export function sliceJourneySegment<T extends SliceableStop>(
  stops: T[],
  boardSlug?: string | null,
  alightSlug?: string | null,
  isBidirectional = true
): T[] {
  if (!Array.isArray(stops) || stops.length === 0) return [];
  if (!boardSlug || !alightSlug) return stops;

  const boardIndex = findStopIndex(stops, boardSlug);
  const alightIndex = findStopIndex(stops, alightSlug);

  if (boardIndex === -1 || alightIndex === -1) {
    return stops;
  }

  if (boardIndex <= alightIndex) {
    return stops.slice(boardIndex, alightIndex + 1);
  }

  if (isBidirectional) {
    return stops.slice(alightIndex, boardIndex + 1).reverse();
  }

  return stops;
}
