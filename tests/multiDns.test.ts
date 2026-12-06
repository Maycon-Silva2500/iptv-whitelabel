import { describe, expect, it, vi } from 'vitest';
import {
  authenticateAcrossServers,
  DnsServerEntry,
  loadDnsServers,
} from '@iptv/core';

function createActiveAuthResponse(host: string) {
  return new Response(
    JSON.stringify({
      user_info: {
        username: 'user_secret',
        status: 'Active',
        exp_date: null,
        is_trial: '0',
        active_cons: '0',
        created_at: '0',
        max_connections: '2',
        allowed_output_formats: ['m3u8', 'ts'],
      },
      server_info: {
        url: host,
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

describe('Multi-DNS loadDnsServers', () => {
  it('loads remote servers, normalizes URLs, deduplicates, and merges non-duplicate fallbacks', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          servers: [
            { name: 'Servidor Principal', url: 'http://dns1.tv:8080/' },
            { name: 'Duplicado', url: 'http://dns1.tv:8080/player_api.php' },
            { name: 'Inválido', url: 'ftp://invalid.tv' },
            { name: 'Servidor 2', url: 'dns2.tv:8000' },
          ],
        }),
        { status: 200 }
      )
    );

    const fallbacks: DnsServerEntry[] = [
      { name: 'Fallback Duplicado', url: 'http://dns1.tv:8080' },
      { name: 'Servidor Backup', url: 'https://backup.tv' },
    ];

    const servers = await loadDnsServers(
      './dns.json',
      fallbacks,
      mockFetch as unknown as typeof fetch
    );

    expect(servers).toEqual([
      { name: 'Servidor Principal', url: 'http://dns1.tv:8080' },
      { name: 'Servidor 2', url: 'http://dns2.tv:8000' },
      { name: 'Servidor Backup', url: 'https://backup.tv' },
    ]);
  });

  it('falls back cleanly to fallbackServers on network failure', async () => {
    const failingFetch = vi.fn(async () => {
      throw new Error('Network unreachable');
    });

    const fallbacks: DnsServerEntry[] = [
      { name: 'DNS Local 1', url: 'http://local1.tv:8080/' },
      { name: 'DNS Local 1 Dup', url: 'http://local1.tv:8080' },
    ];

    const servers = await loadDnsServers(
      'https://cdn.example.com/dns.json',
      fallbacks,
      failingFetch as unknown as typeof fetch
    );

    expect(servers).toEqual([{ name: 'DNS Local 1', url: 'http://local1.tv:8080' }]);
  });
});

describe('Multi-DNS authenticateAcrossServers', () => {
  it('resolves with the first server that succeeds when another server fails', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('http://srv1.tv:8080')) {
        return new Response(JSON.stringify({ user_info: { auth: 0 } }), { status: 200 });
      }
      if (url.startsWith('http://srv2.tv:8080')) {
        return createActiveAuthResponse('srv2.tv');
      }
      return new Response('Not Found', { status: 404 });
    });

    const servers: DnsServerEntry[] = [
      { name: 'Servidor 1', url: 'http://srv1.tv:8080' },
      { name: 'Servidor 2', url: 'http://srv2.tv:8080' },
    ];

    const result = await authenticateAcrossServers(servers, 'user_secret', 'pass_secret', {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result.serverName).toBe('Servidor 2');
    expect(result.credentials.serverUrl).toBe('http://srv2.tv:8080');
    expect(result.client.getServerOrigin()).toBe('http://srv2.tv:8080');
    expect(result.authInfo.user_info.status).toBe('Active');
  });

  it('throws a sanitized error without credentials or raw URLs when all servers fail', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      throw new Error(`Failed request to ${String(input)}`);
    });

    const servers: DnsServerEntry[] = [
      { name: 'Servidor 1', url: 'http://secret-host1.tv:8080' },
      { name: 'Servidor 2', url: 'http://secret-host2.tv:8080' },
    ];

    await expect(
      authenticateAcrossServers(servers, 'alice_super_secret', 'hunter2_pass', {
        fetchImpl: mockFetch as unknown as typeof fetch,
      })
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      return (
        msg.includes('inválidos') &&
        !msg.includes('alice_super_secret') &&
        !msg.includes('hunter2_pass') &&
        !msg.includes('secret-host1.tv') &&
        !msg.includes('secret-host2.tv')
      );
    });
  });
});
