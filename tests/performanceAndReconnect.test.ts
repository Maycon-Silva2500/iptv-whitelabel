import { describe, expect, it, vi } from 'vitest';
import { IndexedDbCatalogCache, XtreamCodesClient } from '@iptv/core';
import { computeReconnectDelayMs, createInitialSnapshot } from '@iptv/player-engine';

describe('Fase 1 — Smart Reconnect Backoff & Snapshot', () => {
  it('computes exponential backoff schedule cleanly', () => {
    expect(computeReconnectDelayMs(1)).toBe(1000);
    expect(computeReconnectDelayMs(2)).toBe(2000);
    expect(computeReconnectDelayMs(3)).toBe(4000);
    expect(computeReconnectDelayMs(4)).toBe(8000);
    expect(computeReconnectDelayMs(5)).toBe(15000);
    expect(computeReconnectDelayMs(99)).toBe(15000);
  });

  it('initializes bufferAheadSec and reconnectAttempt to 0', () => {
    const snap = createInitialSnapshot('web', 'WebHlsAdapter');
    expect(snap.bufferAheadSec).toBe(0);
    expect(snap.reconnectAttempt).toBe(0);
  });
});

describe('Fase 1 — IndexedDB Cache Fallback & Request Deduplication', () => {
  it('gracefully degrades IndexedDbCatalogCache in Node/SSR environment', async () => {
    const cache = new IndexedDbCatalogCache();
    await expect(cache.set('k', { ok: true })).resolves.toBeUndefined();
    await expect(cache.get('k')).resolves.toBeNull();
    await expect(cache.clear()).resolves.toBeUndefined();
  });

  it('deduplicates concurrent identical requests in XtreamCodesClient', async () => {
    let calls = 0;
    const mockFetch = vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return new Response(JSON.stringify([{ category_id: '1', category_name: 'Filmes', parent_id: 0 }]), {
        status: 200,
      });
    });

    const client = new XtreamCodesClient(
      { serverUrl: 'http://srv.tv:8080', username: 'u', password: 'p' },
      { fetchImpl: mockFetch as unknown as typeof fetch, enablePersistentCache: false }
    );

    const [a, b] = await Promise.all([client.getVodCategories(), client.getVodCategories()]);
    expect(calls).toBe(1);
    expect(a).toEqual(b);
  });
});
