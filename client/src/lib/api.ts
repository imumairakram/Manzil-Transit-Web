import type {
  CategoriesResponse,
  PlanResponse,
  RouteCommunitySummary,
  RouteItem,
  RoutesResponse,
  StopDetail,
  StopsResponse
} from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

async function apiFetch<T>(path: string, revalidate = 3600): Promise<T | null> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        next: { revalidate }
      });
      if (res.ok) {
        return (await res.json()) as T;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      return null;
    } catch {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      return null;
    }
  }
  return null;
}

export async function getCategories(lang: 'en' | 'ur' = 'en'): Promise<CategoriesResponse | null> {
  return apiFetch<CategoriesResponse>(`/categories?lang=${lang}`, 60);
}

export async function getRoutesSummary(): Promise<RoutesResponse | null> {
  return apiFetch<RoutesResponse>('/routes?limit=1', 60);
}

export interface RouteQueryParams {
  category?: string;
  minFare?: number;
  maxFare?: number;
  womenOnly?: boolean;
  sort?: 'code' | 'fare' | 'stops';
  q?: string;
  stop?: string;
  page?: number;
  limit?: number;
}

export async function getRoutes(params: RouteQueryParams = {}): Promise<RoutesResponse | null> {
  const qs = new URLSearchParams();
  if (params.category) qs.set('category', params.category);
  if (params.minFare !== undefined) qs.set('minFare', String(params.minFare));
  if (params.maxFare !== undefined) qs.set('maxFare', String(params.maxFare));
  if (params.womenOnly) qs.set('womenOnly', 'true');
  if (params.sort) qs.set('sort', params.sort);
  if (params.q) qs.set('q', params.q);
  if (params.stop) qs.set('stop', params.stop);
  if (params.page) qs.set('page', String(params.page));
  qs.set('limit', String(params.limit ?? 24));
  return apiFetch<RoutesResponse>(`/routes?${qs.toString()}`, 60);
}

export async function getRouteBySlug(slug: string): Promise<RouteItem | null> {
  return apiFetch<RouteItem>(`/routes/${encodeURIComponent(slug)}`, 3600);
}

export async function getRouteCommunitySummary(slug: string): Promise<RouteCommunitySummary | null> {
  return apiFetch<RouteCommunitySummary>(
    `/routes/${encodeURIComponent(slug)}/community-summary`,
    300
  );
}

export async function getAllRouteSlugs(): Promise<string[]> {
  const res = await apiFetch<RoutesResponse>('/routes?limit=100', 3600);
  return (res?.routes ?? []).map((r) => r.slug);
}

export async function getAllCategoryKeys(): Promise<string[]> {
  const res = await getCategories('en');
  return (res?.categories ?? []).map((c) => c.key);
}

export async function getStopBySlug(slug: string, lang: 'en' | 'ur' = 'en'): Promise<StopDetail | null> {
  return apiFetch<StopDetail>(`/stops/${encodeURIComponent(slug)}?lang=${lang}`, 3600);
}

export async function getTopStopSlugs(limit = 100): Promise<string[]> {
  const res = await getStopsSummary('en');
  return (res?.stops ?? []).slice(0, limit).map((s) => s.slug);
}

export async function getStopsSummary(lang: 'en' | 'ur' = 'en'): Promise<StopsResponse | null> {
  return apiFetch<StopsResponse>(`/stops?lang=${lang}`, 60);
}

export async function getPlanWithTransfers(params: {
  from: string;
  to: string;
  womenOnly?: boolean;
  sort?: 'stops' | 'fare';
}): Promise<PlanResponse | null> {
  const qs = new URLSearchParams({
    from: params.from,
    to: params.to,
    sort: params.sort || 'stops',
    includeTransfers: '1'
  });
  if (params.womenOnly) qs.set('womenOnly', 'true');
  return apiFetch<PlanResponse>(`/plan?${qs.toString()}`, 60);
}
