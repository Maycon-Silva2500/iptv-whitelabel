import { MemoryCache } from './cache';
import { IndexedDbCatalogCache } from './indexedDbCache';
import {
  DecodedEpgEntry,
  XtreamAuthResponse,
  XtreamCategory,
  XtreamCredentials,
  XtreamEpgListing,
  XtreamLiveStream,
  XtreamSeries,
  XtreamSeriesInfo,
  XtreamVodInfo,
  XtreamVodStream,
} from './models';
import { decodeBase64Utf8, normalizeServerUrl, sanitizeErrorMessage } from './security';

export interface XtreamClientOptions {
  timeoutMs?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
  enablePersistentCache?: boolean;
}

interface AndroidNativeHttpBridge {
  get: (url: string, timeoutMs: number) => string;
}

interface AndroidNativeHttpEnvelope {
  ok?: boolean;
  status?: number;
  body?: string;
  error?: string;
}

const PERSISTENT_ACTIONS = new Set([
  'get_live_categories',
  'get_live_streams',
  'get_vod_categories',
  'get_vod_streams',
  'get_vod_info',
  'get_series_categories',
  'get_series',
  'get_series_info',
]);

export class XtreamCodesClient {
  private readonly baseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly cache: MemoryCache<unknown>;
  private readonly persistentCache: IndexedDbCatalogCache | null;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly activeControllers = new Set<AbortController>();
  private readonly fetchImpl: typeof fetch;
  private readonly hasCustomFetch: boolean;

  constructor(credentials: XtreamCredentials, options: XtreamClientOptions = {}) {
    this.baseUrl = normalizeServerUrl(credentials.serverUrl);
    this.username = credentials.username.trim();
    this.password = credentials.password;

    if (!this.username || !this.password) {
      throw new Error('Usuário e senha são obrigatórios.');
    }

    this.timeoutMs = options.timeoutMs ?? 15000;
    this.cacheTtlMs = options.cacheTtlMs ?? 5 * 60 * 1000;
    this.cache = new MemoryCache(120, this.cacheTtlMs);
    this.hasCustomFetch = Boolean(options.fetchImpl);
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
    this.persistentCache =
      options.enablePersistentCache === false
        ? null
        : new IndexedDbCatalogCache(this.cacheTtlMs);
  }

  getServerOrigin(): string {
    return this.baseUrl;
  }

  private buildApiUrl(action?: string, params?: Record<string, string | number | undefined>): string {
    const url = new URL(`${this.baseUrl}/player_api.php`);
    url.searchParams.set('username', this.username);
    url.searchParams.set('password', this.password);

    if (action) {
      url.searchParams.set('action', action);
    }

    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }

    return url.toString();
  }

  private async fetchFromNetwork<T>(
    action: string | undefined,
    params: Record<string, string | number | undefined> | undefined,
    cacheKey: string,
    persistentKey: string | null,
    useCache: boolean,
    externalSignal?: AbortSignal
  ): Promise<T> {
    const apiUrl = this.buildApiUrl(action, params);

    // No APK Android carregando OTA via HTTPS, usa ponte HTTP nativa livre de CORS
    if (!this.hasCustomFetch && typeof window !== 'undefined') {
      const nativeHttp = (
        window as unknown as { AndroidTvHttp?: AndroidNativeHttpBridge }
      ).AndroidTvHttp;
      if (nativeHttp && typeof nativeHttp.get === 'function') {
        try {
          const rawEnvelope = nativeHttp.get(apiUrl, this.timeoutMs);
          const envelope = JSON.parse(rawEnvelope) as AndroidNativeHttpEnvelope;
          if (!envelope.ok) {
            throw new Error(
              envelope.status
                ? `Servidor retornou HTTP ${envelope.status}`
                : envelope.error || 'Falha ao consultar servidor Xtream Codes.'
            );
          }
          const data = JSON.parse(envelope.body ?? '') as T;
          if (useCache) {
            this.cache.set(cacheKey, data);
            if (persistentKey && this.persistentCache) {
              void this.persistentCache.set(persistentKey, data, this.cacheTtlMs);
            }
          }
          return data;
        } catch (error) {
          throw new Error(sanitizeErrorMessage(error, 'Falha ao consultar servidor Xtream Codes.'));
        }
      }
    }

    const controller = new AbortController();
    this.activeControllers.add(controller);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(apiUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Servidor retornou HTTP ${response.status}`);
      }

      const data = (await response.json()) as T;
      if (useCache) {
        this.cache.set(cacheKey, data);
        if (persistentKey && this.persistentCache) {
          void this.persistentCache.set(persistentKey, data, this.cacheTtlMs);
        }
      }
      return data;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error(
          externalSignal?.aborted
            ? 'Requisição cancelada.'
            : 'Tempo limite excedido ao conectar ao servidor Xtream Codes.'
        );
      }
      throw new Error(sanitizeErrorMessage(error, 'Falha ao consultar servidor Xtream Codes.'));
    } finally {
      clearTimeout(timer);
      this.activeControllers.delete(controller);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  private async request<T>(
    action?: string,
    params?: Record<string, string | number | undefined>,
    useCache = true,
    externalSignal?: AbortSignal
  ): Promise<T> {
    const cacheKey = `${action ?? 'auth'}::${JSON.stringify(params ?? {})}`;
    const persistentKey =
      useCache && action && PERSISTENT_ACTIONS.has(action)
        ? `${this.baseUrl}::${cacheKey}`
        : null;

    if (useCache) {
      const memCached = this.cache.get(cacheKey);
      if (memCached !== undefined) {
        return memCached as T;
      }

      // Stale-While-Revalidate via IndexedDB (abertura instantânea do catálogo)
      if (persistentKey && this.persistentCache) {
        const hit = await this.persistentCache.get<T>(persistentKey);
        if (hit) {
          this.cache.set(cacheKey, hit.value);
          if (hit.isStale && !this.inFlight.has(cacheKey)) {
            const bgPromise = this.fetchFromNetwork<T>(
              action,
              params,
              cacheKey,
              persistentKey,
              true
            )
              .catch(() => hit.value)
              .finally(() => {
                this.inFlight.delete(cacheKey);
              });
            this.inFlight.set(cacheKey, bgPromise);
          }
          return hit.value;
        }
      }

      // Deduplicação de requisições em andamento
      const pending = this.inFlight.get(cacheKey);
      if (pending) {
        return pending as Promise<T>;
      }
    }

    const promise = this.fetchFromNetwork<T>(
      action,
      params,
      cacheKey,
      persistentKey,
      useCache,
      externalSignal
    ).finally(() => {
      this.inFlight.delete(cacheKey);
    });

    if (useCache) {
      this.inFlight.set(cacheKey, promise);
    }

    return promise;
  }

  async authenticate(): Promise<XtreamAuthResponse> {
    const res = await this.request<XtreamAuthResponse>(undefined, undefined, false);
    const authFlag = (res?.user_info as { auth?: number | string } | undefined)?.auth;
    if (
      !res?.user_info ||
      authFlag === 0 ||
      authFlag === '0' ||
      !res.user_info.username ||
      res.user_info.status === 'Disabled' ||
      res.user_info.status === 'Expired'
    ) {
      throw new Error(
        res?.user_info?.status === 'Expired'
          ? 'Conta expirada no provedor Xtream Codes.'
          : 'Autenticação recusada pelo servidor Xtream Codes.'
      );
    }
    return res;
  }

  getLiveCategories(signal?: AbortSignal): Promise<XtreamCategory[]> {
    return this.request<XtreamCategory[]>('get_live_categories', undefined, true, signal);
  }

  getLiveStreams(categoryId?: string, signal?: AbortSignal): Promise<XtreamLiveStream[]> {
    return this.request<XtreamLiveStream[]>(
      'get_live_streams',
      categoryId ? { category_id: categoryId } : undefined,
      true,
      signal
    );
  }

  getVodCategories(signal?: AbortSignal): Promise<XtreamCategory[]> {
    return this.request<XtreamCategory[]>('get_vod_categories', undefined, true, signal);
  }

  getVodStreams(categoryId?: string, signal?: AbortSignal): Promise<XtreamVodStream[]> {
    return this.request<XtreamVodStream[]>(
      'get_vod_streams',
      categoryId ? { category_id: categoryId } : undefined,
      true,
      signal
    );
  }

  getVodInfo(vodId: number | string, signal?: AbortSignal): Promise<XtreamVodInfo> {
    return this.request<XtreamVodInfo>('get_vod_info', { vod_id: vodId }, true, signal);
  }

  getSeriesCategories(signal?: AbortSignal): Promise<XtreamCategory[]> {
    return this.request<XtreamCategory[]>('get_series_categories', undefined, true, signal);
  }

  getSeries(categoryId?: string, signal?: AbortSignal): Promise<XtreamSeries[]> {
    return this.request<XtreamSeries[]>(
      'get_series',
      categoryId ? { category_id: categoryId } : undefined,
      true,
      signal
    );
  }

  getSeriesInfo(seriesId: number | string, signal?: AbortSignal): Promise<XtreamSeriesInfo> {
    return this.request<XtreamSeriesInfo>('get_series_info', { series_id: seriesId }, true, signal);
  }

  async getShortEpg(
    streamId: number | string,
    limit = 8,
    signal?: AbortSignal
  ): Promise<DecodedEpgEntry[]> {
    const raw = await this.request<{ epg_listings?: XtreamEpgListing[] }>(
      'get_short_epg',
      { stream_id: streamId, limit },
      true,
      signal
    );

    const listings = Array.isArray(raw?.epg_listings) ? raw.epg_listings : [];
    const now = Date.now();

    return listings.map((entry) => {
      const startMs = Number(entry.start_timestamp) * 1000;
      const endMs = Number(entry.stop_timestamp) * 1000;
      const total = Math.max(1, endMs - startMs);
      const isLiveNow = now >= startMs && now <= endMs;
      const progressPercent = isLiveNow
        ? Math.min(100, Math.max(0, Math.round(((now - startMs) / total) * 100)))
        : now > endMs
          ? 100
          : 0;

      const formatHour = (ms: number) => {
        if (!Number.isFinite(ms) || ms <= 0) return '--:--';
        return new Date(ms).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        });
      };

      return {
        id: entry.id,
        title: decodeBase64Utf8(entry.title),
        description: decodeBase64Utf8(entry.description),
        startMs,
        endMs,
        startLabel: formatHour(startMs),
        endLabel: formatHour(endMs),
        isLiveNow,
        progressPercent,
      };
    });
  }

  buildLiveStreamUrl(streamId: number | string, format: 'm3u8' | 'ts' = 'm3u8'): string {
    return `${this.baseUrl}/live/${encodeURIComponent(this.username)}/${encodeURIComponent(this.password)}/${streamId}.${format}`;
  }

  buildVodStreamUrl(streamId: number | string, containerExtension = 'mp4'): string {
    const ext = containerExtension.replace(/^\./, '') || 'mp4';
    return `${this.baseUrl}/movie/${encodeURIComponent(this.username)}/${encodeURIComponent(this.password)}/${streamId}.${ext}`;
  }

  buildSeriesEpisodeUrl(episodeId: number | string, containerExtension = 'mp4'): string {
    const ext = containerExtension.replace(/^\./, '') || 'mp4';
    return `${this.baseUrl}/series/${encodeURIComponent(this.username)}/${encodeURIComponent(this.password)}/${episodeId}.${ext}`;
  }

  abortPendingRequests(): void {
    this.activeControllers.forEach((ctrl) => {
      try {
        ctrl.abort();
      } catch {
        // ignora já abortado
      }
    });
    this.activeControllers.clear();
    this.inFlight.clear();
  }

  clearCache(): void {
    this.cache.clear();
    if (this.persistentCache) {
      void this.persistentCache.clear();
    }
  }
}
