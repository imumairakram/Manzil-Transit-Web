import type { CategoriesResponse, RoutesResponse, StopsResponse } from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api/v1';

async function apiFetch<T>(path: string, revalidate = 3600): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      next: { revalidate }
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getCategories(lang: 'en' | 'ur' = 'en'): Promise<CategoriesResponse | null> {
  return apiFetch<CategoriesResponse>(`/categories?lang=${lang}`, 3600);
}

export async function getRoutesSummary(): Promise<RoutesResponse | null> {
  return apiFetch<RoutesResponse>('/routes?limit=1', 3600);
}

export async function getStopsSummary(lang: 'en' | 'ur' = 'en'): Promise<StopsResponse | null> {
  return apiFetch<StopsResponse>(`/stops?lang=${lang}`, 3600);
}
