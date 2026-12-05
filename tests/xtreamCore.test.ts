import { describe, expect, it, vi } from 'vitest';
import {
  decodeBase64Utf8,
  MemoryCache,
  normalizeServerUrl,
  sanitizeErrorMessage,
  sanitizeSensitiveText,
  XtreamCodesClient,
} from '@iptv/core';

describe('Security & URL sanitization', () => {
  it('normalizes server URLs and removes trailing slashes or player_api.php', () => {
    expect(normalizeServerUrl('http://demo.tv:8080/')).toBe('http://demo.tv:8080');
    expect(normalizeServerUrl('https://portal.tv/player_api.php')).toBe('https://portal.tv');
    expect(normalizeServerUrl('portal.tv:8000')).toBe('http://portal.tv:8000');
  });

  it('redacts username and password in query strings and stream paths', () => {
    const queryUrl = 'http://srv.tv:8080/player_api.php?username=alice&password=secret123&action=get_live_streams';
    expect(sanitizeSensitiveText(queryUrl)).not.toContain('alice');
    expect(sanitizeSensitiveText(queryUrl)).not.toContain('secret123');
    expect(sanitizeSensitiveText(queryUrl)).toContain('username=[REDACTED]');
    expect(sanitizeSensitiveText(queryUrl)).toContain('password=[REDACTED]');

    const streamUrl = 'http://srv.tv:8080/live/alice/secret123/42.m3u8';
    expect(sanitizeSensitiveText(streamUrl)).toBe('http://srv.tv:8080/live/[REDACTED]/[REDACTED]/42.m3u8');
  });

  it('sanitizes Error objects cleanly', () => {
    const err = new Error('Fetch failed for http://srv.tv/movie/bob/pass99/10.mp4');
    const clean = sanitizeErrorMessage(err);
    expect(clean).not.toContain('bob');
    expect(clean).not.toContain('pass99');
  });

  it('decodes UTF-8 Base64 EPG strings', () => {
    const encoded = Buffer.from('Jornal Nacional — Edição Especial', 'utf-8').toString('base64');
    expect(decodeBase64Utf8(encoded)).toBe('Jornal Nacional — Edição Especial');
  });
});

describe('MemoryCache LRU & TTL', () => {
  it('evicts oldest entry when capacity is exceeded', () => {
    const cache = new MemoryCache<string>(2, 60_000);
    cache.set('a', '1');
    cache.set('b', '2');
    // Touch 'a' so 'b' becomes oldest
    expect(cache.get('a')).toBe('1');
    cache.set('c', '3');
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('1');
    expect(cache.get('c')).toBe('3');
  });
});

describe('XtreamCodesClient official endpoints', () => {
  it('calls player_api.php with official actions and builds valid stream URLs', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (!url.includes('action=')) {
        return new Response(
          JSON.stringify({
            user_info: {
              username: 'demo',
              status: 'Active',
              exp_date: null,
              is_trial: '0',
              active_cons: '0',
              created_at: '0',
              max_connections: '2',
              allowed_output_formats: ['m3u8', 'ts'],
            },
            server_info: {
              url: 'srv.tv',
              port: '8080',
              server_protocol: 'http',
              timezone: 'America/Sao_Paulo',
              timestamp_now: 1700000000,
              time_now: '2026-01-01 00:00:00',
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([{ category_id: '1', category_name: 'Esportes', parent_id: 0 }]), {
        status: 200,
      });
    });

    const client = new XtreamCodesClient(
      { serverUrl: 'http://srv.tv:8080', username: 'demo', password: 'pw' },
      { fetchImpl: mockFetch as unknown as typeof fetch }
    );

    const auth = await client.authenticate();
    expect(auth.user_info.status).toBe('Active');

    const cats = await client.getLiveCategories();
    expect(cats).toHaveLength(1);
    expect(String(mockFetch.mock.calls[1][0])).toContain('action=get_live_categories');

    expect(client.buildLiveStreamUrl(101, 'm3u8')).toBe('http://srv.tv:8080/live/demo/pw/101.m3u8');
    expect(client.buildVodStreamUrl(202, 'mp4')).toBe('http://srv.tv:8080/movie/demo/pw/202.mp4');
    expect(client.buildSeriesEpisodeUrl('303', 'mkv')).toBe('http://srv.tv:8080/series/demo/pw/303.mkv');
  });
});
