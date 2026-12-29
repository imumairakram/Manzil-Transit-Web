export type SavedItem =
  | { id: string; type: 'route'; slug: string; label: string; savedAt: number }
  | { id: string; type: 'trip'; from: string; to: string; routeSlug?: string; label: string; savedAt: number };

const STORAGE_KEY = 'raah:saved:v1';
const LEGACY_STORAGE_KEY = 'manzil:saved:v1';
const MAX_ITEMS = 50;
const CUSTOM_EVENT = 'raah:saved-updated';

export function getSavedItems(): SavedItem[] {
  if (typeof window === 'undefined') return [];
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        window.localStorage.setItem(STORAGE_KEY, legacy);
        raw = legacy;
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedItems(items: SavedItem[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
    window.dispatchEvent(new Event(CUSTOM_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function isItemSaved(id: string): boolean {
  return getSavedItems().some((item) => item.id === id);
}

export function toggleSavedItem(item: SavedItem): { saved: boolean; ok: boolean } {
  const current = getSavedItems();
  const exists = current.some((i) => i.id === item.id);
  if (exists) {
    const ok = writeSavedItems(current.filter((i) => i.id !== item.id));
    return { saved: false, ok };
  }
  const next = [item, ...current.filter((i) => i.id !== item.id)].slice(0, MAX_ITEMS);
  const ok = writeSavedItems(next);
  return { saved: true, ok };
}

export function removeSavedItem(id: string): boolean {
  const current = getSavedItems();
  return writeSavedItems(current.filter((i) => i.id !== id));
}

export function clearAllSavedItems(): boolean {
  return writeSavedItems([]);
}

export function subscribeSaved(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(CUSTOM_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(CUSTOM_EVENT, handler);
  };
}
