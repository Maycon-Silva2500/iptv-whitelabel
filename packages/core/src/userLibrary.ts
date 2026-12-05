import { FavoriteItem, WatchHistoryItem } from './models';

const FAVORITES_KEY = 'iptv_whitelabel_favorites_v1';
const HISTORY_KEY = 'iptv_whitelabel_history_v1';
const MAX_HISTORY_ITEMS = 60;

export class UserLibraryStore {
  getFavorites(): FavoriteItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as FavoriteItem[]) : [];
    } catch {
      return [];
    }
  }

  isFavorite(id: string): boolean {
    return this.getFavorites().some((item) => item.id === id);
  }

  toggleFavorite(item: Omit<FavoriteItem, 'addedAt'>): FavoriteItem[] {
    const current = this.getFavorites();
    const exists = current.some((f) => f.id === item.id);
    const updated = exists
      ? current.filter((f) => f.id !== item.id)
      : [{ ...item, addedAt: Date.now() }, ...current];

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(updated));
    }
    return updated;
  }

  getHistory(): WatchHistoryItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as WatchHistoryItem[]) : [];
    } catch {
      return [];
    }
  }

  saveWatchProgress(item: Omit<WatchHistoryItem, 'updatedAt'>): WatchHistoryItem[] {
    const current = this.getHistory().filter((h) => h.id !== item.id);
    const updated = [{ ...item, updatedAt: Date.now() }, ...current].slice(0, MAX_HISTORY_ITEMS);

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    }
    return updated;
  }

  getResumePosition(id: string): number {
    const found = this.getHistory().find((h) => h.id === id);
    if (!found || found.durationSec <= 0) return 0;
    // Se já assistiu mais de 95%, recomeça do início
    if (found.positionSec / found.durationSec > 0.95) return 0;
    return Math.max(0, found.positionSec);
  }

  clearHistory(): void {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(HISTORY_KEY);
    }
  }
}
