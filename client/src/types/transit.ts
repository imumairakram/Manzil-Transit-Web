export type CategoryGroup =
  | 'red'
  | 'ev'
  | 'pink'
  | 'brt'
  | 'double_decker'
  | 'local'
  | 'other';

export interface FareRange {
  min: number;
  max: number;
  currency: string;
  isEstimate?: boolean;
}

export interface Category {
  _id: string;
  key: string;
  name: string;
  nameUr: string | null;
  displayName?: string;
  shortName: string;
  group: CategoryGroup;
  fareRange: FareRange;
  womenOnly: boolean;
  sortOrder: number;
  routeCount: number;
  isActive: boolean;
}

export interface CategoriesResponse {
  count: number;
  categories: Category[];
}

export interface RouteStop {
  stopId: string;
  name: string;
  order: number;
}

export interface RouteItem {
  _id: string;
  routeId: number;
  code: string;
  slug: string;
  category: string;
  categoryName: string;
  categoryShort: string | null;
  fare: FareRange;
  origin: { stopId: string; name: string };
  destination: { stopId: string; name: string };
  stops: RouteStop[];
  stopCount: number;
  isBidirectional: boolean;
  womenOnly: boolean;
  isActive: boolean;
  dataNote?: string | null;
}

export interface RoutesResponse {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  routes: RouteItem[];
}

export interface StopsResponse {
  count: number;
  stops: {
    _id: string;
    slug: string;
    name: string;
    nameUr: string | null;
    displayName?: string;
    routeCount: number;
  }[];
}

export interface AutocompleteStop {
  _id: string;
  slug: string;
  name: string;
  nameUr: string | null;
  displayName?: string;
  aliases: string[];
  routeCount: number;
}

export interface PlanResultEntry {
  route: {
    _id: string;
    code: string;
    slug: string;
    category: string;
    categoryName: string;
    categoryShort: string | null;
    womenOnly: boolean;
    isBidirectional: boolean;
    stopCount: number;
  };
  boardAt: string;
  alightAt: string;
  boardAtSlug?: string;
  alightAtSlug?: string;
  stopsBetween: number;
  direction: 'forward' | 'reverse';
  fare: FareRange;
  viaLabel?: string;
}

export interface JourneyBusLeg {
  type: 'bus';
  route: {
    slug: string;
    code: string;
    category: string;
    categoryName?: string;
    womenOnly: boolean;
  };
  boardAt: { slug: string; name: string };
  alightAt: { slug: string; name: string };
  stopsBetween: number;
  direction: 'forward' | 'reverse';
  womenOnly?: boolean;
  estimatedDistanceKm?: number;
}

export interface JourneyWalkLeg {
  type: 'walk';
  from: { slug: string; name: string };
  to: { slug: string; name: string };
  walkDistance?: string;
  walkMinutes?: number;
}

export type JourneyLeg = JourneyBusLeg | JourneyWalkLeg;

export interface JourneyTransferPoint {
  stop: { slug: string; name: string };
  verifyLocation: boolean;
  locationUnverified?: boolean;
}

export interface JourneyOption {
  buses: number;
  transfers: number;
  totalStops: number;
  fare: FareRange;
  legs: JourneyLeg[];
  transferPoints: JourneyTransferPoint[];
  estimatedDistanceKm?: number;
}

export interface PlanResponse {
  from: { _id: string; slug: string; name: string };
  to: { _id: string; slug: string; name: string };
  count: number;
  results: PlanResultEntry[];
  viaRelatedStops: PlanResultEntry[];
  journeys?: JourneyOption[];
  autoCorrected?: {
    from?: { original: string; corrected: string };
    to?: { original: string; corrected: string };
  };
  suggestions?: { _id: string; slug: string; name: string }[];
  reason?: string;
}

export interface StopDetail {
  _id: string;
  slug: string;
  name: string;
  nameUr: string | null;
  displayName?: string;
  aliases: string[];
  routeCount: number;
  routes: {
    _id: string;
    code: string;
    slug: string;
    category: string;
    categoryName: string;
    categoryShort: string | null;
    fare: FareRange;
    origin: { stopId: string; name: string };
    destination: { stopId: string; name: string };
    stopCount: number;
    womenOnly: boolean;
  }[];
}

export interface SearchResponse {
  query: string;
  stops: { _id: string; slug: string; name: string; displayName?: string; routeCount: number }[];
  routes: {
    _id: string;
    code: string;
    slug: string;
    category: string;
    categoryName: string;
    origin: { name: string };
    destination: { name: string };
  }[];
  categories: { _id: string; key: string; name: string; displayName?: string; routeCount: number }[];
}

export type RouteCommunityStatus = 'unconfirmed' | 'confirmed' | 'changed';

export interface RouteReportedFare {
  min: number;
  median: number;
  max: number;
  count: number;
  windowDays: number;
}

export interface RouteCommunitySummary {
  routeSlug: string;
  status: RouteCommunityStatus;
  lastConfirmedAt: string | null;
  lastConfirmedDaysAgo: number | null;
  lastChangedAt: string | null;
  lastChangedDaysAgo: number | null;
  confirmedReportCount: number;
  changedReportCount: number;
  reportedFare: RouteReportedFare | null;
}
