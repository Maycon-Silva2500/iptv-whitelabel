import { MemoryCache } from './cache';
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

export class XtreamCodesClient {
  private readonly baseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly timeoutMs: number;
  private readonly cache: MemoryCache<unknown>;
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
    this.cache = new MemoryCache(80, options.cacheTtlMs ?? 5 * 60 * 1000);
    this.hasCustomFetch = Boolean(options.fetchImpl);
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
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

  private async request<T>(
    action?: string,
    params?: Record<string, string | number | undefined>,
    useCache = true
  ): Promise<T> {
    const cacheKey = `${action ?? 'auth'}::${JSON.stringify(params ?? {})}`;
    if (useCache) {
      const cached = this.cache.get(cacheKey);
      if (cached !== undefined) {
        return cached as T;
      }
    }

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
          }
          return data;
        } catch (error) {
          throw new Error(sanitizeErrorMessage(error, 'Falha ao consultar servidor Xtream Codes.'));
        }
      }
    }

    const controller = new AbortController();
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
      }
      return data;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('Tempo limite excedido ao conectar ao servidor Xtream Codes.');
      }
      throw new Error(sanitizeErrorMessage(error, 'Falha ao consultar servidor Xtream Codes.'));
    } finally {
      clearTimeout(timer);
    }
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

  getLiveCategories(): Promise<XtreamCategory[]> {
    return this.request<XtreamCategory[]>('get_live_categories');
  }

  getLiveStreams(categoryId?: string): Promise<XtreamLiveStream[]> {
    return this.request<XtreamLiveStream[]>(
      'get_live_streams',
      categoryId ? { category_id: categoryId } : undefined
    );
  }

  getVodCategories(): Promise<XtreamCategory[]> {
    return this.request<XtreamCategory[]>('get_vod_categories');
  }

  getVodStreams(categoryId?: string): Promise<XtreamVodStream[]> {
    return this.request<XtreamVodStream[]>(
      'get_vod_streams',
      categoryId ? { category_id: categoryId } : undefined
    );
  }

  getVodInfo(vodId: number | string): Promise<XtreamVodInfo> {
    return this.request<XtreamVodInfo>('get_vod_info', { vod_id: vodId });
  }

  getSeriesCategories(): Promise<XtreamCategory[]> {
    return this.request<XtreamCategory[]>('get_series_categories');
  }

  getSeries(categoryId?: string): Promise<XtreamSeries[]> {
    return this.request<XtreamSeries[]>(
      'get_series',
      categoryId ? { category_id: categoryId } : undefined
    );
  }

  getSeriesInfo(seriesId: number | string): Promise<XtreamSeriesInfo> {
    return this.request<XtreamSeriesInfo>('get_series_info', { series_id: seriesId });
  }

  async getShortEpg(streamId: number | string, limit = 8): Promise<DecodedEpgEntry[]> {
    const raw = await this.request<{ epg_listings?: XtreamEpgListing[] }>(
      'get_short_epg',
      { stream_id: streamId, limit },
      true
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

  clearCache(): void {
    this.cache.clear();
  }
}
