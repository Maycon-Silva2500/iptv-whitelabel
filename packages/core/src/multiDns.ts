import { XtreamAuthResponse, XtreamCredentials } from './models';
import { normalizeServerUrl } from './security';
import { XtreamClientOptions, XtreamCodesClient } from './xtreamClient';

export interface DnsServerEntry {
  name: string;
  url: string;
}

export interface MultiDnsAuthOptions extends XtreamClientOptions {
  profileName?: string;
}

export interface MultiDnsAuthResult {
  client: XtreamCodesClient;
  authInfo: XtreamAuthResponse;
  credentials: XtreamCredentials;
  serverName: string;
}

const REMOTE_DNS_TIMEOUT_MS = 5000;

function sanitizeAndDeduplicateServers(entries: unknown[]): DnsServerEntry[] {
  const seen = new Set<string>();
  const result: DnsServerEntry[] = [];

  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as { name?: unknown; url?: unknown };
    if (typeof raw.url !== 'string' || !raw.url.trim()) continue;

    const rawUrl = raw.url.trim();
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl) && !/^https?:\/\//i.test(rawUrl)) {
      continue;
    }

    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeServerUrl(rawUrl);
    } catch {
      continue;
    }

    const dedupeKey = normalizedUrl.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const name =
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : `Servidor ${result.length + 1}`;

    result.push({ name, url: normalizedUrl });
  }

  return result;
}

/**
 * Carrega a lista de servidores DNS a partir de um arquivo/endpoint JSON remoto
 * (timeout de 5s, sem cache), valida URLs com `normalizeServerUrl`, remove duplicados
 * e faz fallback seguro para `fallbackServers` em caso de falha ou lista vazia.
 */
export async function loadDnsServers(
  remoteConfigUrl?: string,
  fallbackServers: DnsServerEntry[] = [],
  fetchImpl?: typeof fetch
): Promise<DnsServerEntry[]> {
  const safeFallback = sanitizeAndDeduplicateServers(
    Array.isArray(fallbackServers) ? fallbackServers : []
  );

  const url = remoteConfigUrl?.trim();
  if (!url) {
    return safeFallback;
  }

  const doFetch = fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  if (!doFetch) {
    return safeFallback;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_DNS_TIMEOUT_MS);

  try {
    const response = await doFetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      return safeFallback;
    }

    const parsed: unknown = await response.json();
    const rawRemoteList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { servers?: unknown }).servers)
        ? ((parsed as { servers: unknown[] }).servers)
        : [];

    if (rawRemoteList.length === 0) {
      return safeFallback;
    }

    return sanitizeAndDeduplicateServers([...rawRemoteList, ...safeFallback]);
  } catch {
    return safeFallback;
  } finally {
    clearTimeout(timer);
  }
}

function resolveFirstSuccess<T>(promises: Promise<T>[]): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (promises.length === 0) {
      reject(new Error('Nenhum servidor DNS configurado.'));
      return;
    }

    let remaining = promises.length;
    let settled = false;

    for (const p of promises) {
      p.then(
        (value) => {
          if (!settled) {
            settled = true;
            resolve(value);
          }
        },
        () => {
          remaining -= 1;
          if (!settled && remaining === 0) {
            reject(
              new Error('Usuário ou senha inválidos em todos os servidores configurados.')
            );
          }
        }
      );
    }
  });
}

/**
 * Testa todos os servidores DNS em paralelo via `XtreamCodesClient.authenticate()`
 * (endpoint oficial `player_api.php`) e retorna o primeiro servidor autenticado com sucesso.
 * Nunca expõe credenciais ou URLs brutas em erros.
 */
export async function authenticateAcrossServers(
  servers: DnsServerEntry[],
  username: string,
  password: string,
  options: MultiDnsAuthOptions = {}
): Promise<MultiDnsAuthResult> {
  const cleanUser = username.trim();
  if (!cleanUser || !password) {
    throw new Error('Usuário e senha são obrigatórios.');
  }

  const validServers = sanitizeAndDeduplicateServers(Array.isArray(servers) ? servers : []);
  if (validServers.length === 0) {
    throw new Error('Nenhum servidor DNS configurado.');
  }

  const { profileName, ...clientOptions } = options;

  const probes = validServers.map(async (server): Promise<MultiDnsAuthResult> => {
    const credentials: XtreamCredentials = {
      serverUrl: server.url,
      username: cleanUser,
      password,
      profileName: profileName?.trim() || server.name,
    };

    const client = new XtreamCodesClient(credentials, clientOptions);
    const authInfo = await client.authenticate();

    // Alguns servidores Xtream retornam HTTP 200 com { user_info: { auth: 0 } } quando recusado
    const authFlag = (authInfo.user_info as { auth?: number | string }).auth;
    if (authFlag === 0 || authFlag === '0' || !authInfo.user_info.username) {
      throw new Error('Autenticação recusada pelo servidor Xtream Codes.');
    }

    return {
      client,
      authInfo,
      credentials,
      serverName: server.name,
    };
  });

  return resolveFirstSuccess(probes);
}
