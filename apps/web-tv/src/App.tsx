import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  authenticateAcrossServers,
  FavoriteItem,
  ParentalControlStore,
  SecureStorage,
  UserLibraryStore,
  WatchHistoryItem,
  XtreamAuthResponse,
  XtreamCodesClient,
  XtreamCredentials,
  XtreamEpisode,
  XtreamLiveStream,
  XtreamSeries,
  XtreamVodInfo,
  XtreamVodStream,
} from '@iptv/core';
import {
  NavSectionId,
  SplashScreen,
  TvShell,
  useDpadNavigation,
} from '@iptv/ui';
import { LoginPanel, LoginSubmitPayload } from './components/LoginPanel';
import { ParentalPinModal } from './components/ParentalPinModal';
import { ActivePlaybackItem, VideoPlayerOverlay } from './components/VideoPlayerOverlay';
import { CommandPalette } from './components/CommandPalette';
import { MultiViewOverlay } from './components/MultiViewOverlay';
import { HomeScreen } from './screens/HomeScreen';
import { LiveTvScreen } from './screens/LiveTvScreen';
import { MoviesScreen } from './screens/MoviesScreen';
import { SeriesScreen } from './screens/SeriesScreen';
import { CuratedSectionScreen } from './screens/CuratedSectionScreen';
import { EpgScreen } from './screens/EpgScreen';
import { FavoritesScreen, HistoryScreen } from './screens/LibraryScreens';
import { SettingsScreen } from './screens/SettingsScreen';

const CREDENTIALS_KEY = 'xtream_credentials_v1';
const REMOTE_VERSION_URL =
  'https://maycon-silva2500.github.io/iptv-whitelabel/version.json';

interface RemoteApkVersion {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  tvApkUrl?: string;
  mobileApkUrl?: string;
  notes?: string;
}

type AndroidUpdateEvent =
  | { type: 'progress'; percent: number }
  | { type: 'ready' }
  | { type: 'error'; message: string };

interface AndroidTvUpdaterBridge {
  getVersionCode: () => number;
  getVersionName: () => string;
  getDeviceMode?: () => string;
  downloadAndInstallApk: (apkUrl: string) => void;
}

interface AndroidUpdaterWindow extends Window {
  AndroidTvUpdater?: AndroidTvUpdaterBridge;
  __onAndroidUpdateEvent?: (payload: AndroidUpdateEvent) => void;
}

export const App: React.FC = () => {
  const storage = useMemo(() => new SecureStorage(), []);
  const library = useMemo(() => new UserLibraryStore(), []);
  const parentalStore = useMemo(() => new ParentalControlStore(), []);

  const [showSplash, setShowSplash] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [viewportInfo, setViewportInfo] = useState('');
  const [parentalEnabled, setParentalEnabled] = useState<boolean>(() => parentalStore.isEnabled());
  const [adultUnlocked, setAdultUnlocked] = useState(false);
  const pendingUnlockActionRef = useRef<(() => void) | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const [client, setClient] = useState<XtreamCodesClient | null>(null);
  const [authInfo, setAuthInfo] = useState<XtreamAuthResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [restoringSession, setRestoringSession] = useState(true);

  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => library.getFavorites());
  const [history, setHistory] = useState<WatchHistoryItem[]>(() => library.getHistory());
  const [activePlayback, setActivePlayback] = useState<ActivePlaybackItem | null>(null);
  const [quickChannels, setQuickChannels] = useState<XtreamLiveStream[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [multiViewChannels, setMultiViewChannels] = useState<XtreamLiveStream[] | null>(null);
  const [multiViewInitialChannel, setMultiViewInitialChannel] = useState<XtreamLiveStream | undefined>(undefined);
  const screenBackHandlerRef = useRef<(() => boolean) | null>(null);

  const [availableUpdate, setAvailableUpdate] = useState<RemoteApkVersion | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'downloading' | 'ready' | 'error'>('idle');
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const registerBackHandler = useCallback((handler: (() => boolean) | null) => {
    screenBackHandlerRef.current = handler;
  }, []);

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  useEffect(() => {
    const updateSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const label =
        w >= 3840 ? '4K UHD' : w >= 1920 ? '1080p Full HD' : w <= 768 ? 'Mobile' : '720p HD';
      setViewportInfo(`${w}x${h} (${label})`);
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const connectWithCredentials = useCallback(
    async (creds: XtreamCredentials, persist = true) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const nextClient = new XtreamCodesClient(creds);
        const info = await nextClient.authenticate();
        if (persist) {
          await storage.setItem(CREDENTIALS_KEY, creds);
        }
        setClient(nextClient);
        setAuthInfo(info);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Não foi possível autenticar.');
      } finally {
        setAuthLoading(false);
      }
    },
    [storage]
  );

  const handleLoginSubmit = useCallback(
    async (payload: LoginSubmitPayload) => {
      if (payload.mode === 'manual') {
        await connectWithCredentials(payload.credentials, true);
        return;
      }

      setAuthLoading(true);
      setAuthError(null);
      try {
        const result = await authenticateAcrossServers(
          payload.servers,
          payload.username,
          payload.password,
          { profileName: payload.profileName }
        );
        await storage.setItem(CREDENTIALS_KEY, result.credentials);
        setClient(result.client);
        setAuthInfo(result.authInfo);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Não foi possível autenticar.');
      } finally {
        setAuthLoading(false);
      }
    },
    [connectWithCredentials, storage]
  );

  // Verifica se há uma versão mais nova do APK no GitHub Pages (apenas no Android nativo)
  useEffect(() => {
    const win = window as unknown as AndroidUpdaterWindow;
    const updater = win.AndroidTvUpdater;
    if (!updater || typeof updater.getVersionCode !== 'function') return;

    let active = true;
    const currentVersionCode = Number(updater.getVersionCode()) || 0;

    fetch(REMOTE_VERSION_URL, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (!active || !data || typeof data !== 'object') return;
        const remote = data as Partial<RemoteApkVersion>;
        const nativeMode = updater.getDeviceMode?.();
        const chosenUrl =
          nativeMode === 'tv'
            ? (remote.tvApkUrl || remote.apkUrl)
            : nativeMode === 'mobile'
              ? (remote.mobileApkUrl || remote.apkUrl)
              : remote.apkUrl;

        if (
          typeof remote.versionCode === 'number' &&
          remote.versionCode > currentVersionCode &&
          typeof remote.versionName === 'string' &&
          typeof chosenUrl === 'string' &&
          chosenUrl.startsWith('https://')
        ) {
          setAvailableUpdate({
            versionCode: remote.versionCode,
            versionName: remote.versionName,
            apkUrl: chosenUrl,
            notes: typeof remote.notes === 'string' ? remote.notes : undefined,
          });
        }
      })
      .catch(() => {
        // Ignora silenciosamente falhas de rede ao checar atualização
      });

    return () => {
      active = false;
    };
  }, []);

  // Escuta eventos de progresso/erro do instalador nativo Android
  useEffect(() => {
    const win = window as unknown as AndroidUpdaterWindow;
    if (!win.AndroidTvUpdater) return;

    const handler = (payload: AndroidUpdateEvent) => {
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'progress') {
        const pct = Math.min(100, Math.max(0, Math.round(Number(payload.percent) || 0)));
        setUpdateStatus('downloading');
        setDownloadPercent(pct);
        setUpdateError(null);
      } else if (payload.type === 'ready') {
        setUpdateStatus('ready');
        setDownloadPercent(100);
        setUpdateError(null);
      } else if (payload.type === 'error') {
        setUpdateStatus('error');
        setUpdateError(payload.message || 'Não foi possível baixar a atualização.');
      }
    };

    win.__onAndroidUpdateEvent = handler;
    return () => {
      if (win.__onAndroidUpdateEvent === handler) {
        delete win.__onAndroidUpdateEvent;
      }
    };
  }, []);

  const handleStartApkUpdate = useCallback(() => {
    if (!availableUpdate) return;
    const win = window as unknown as AndroidUpdaterWindow;
    if (!win.AndroidTvUpdater?.downloadAndInstallApk) return;
    setUpdateStatus('downloading');
    setDownloadPercent(0);
    setUpdateError(null);
    win.AndroidTvUpdater.downloadAndInstallApk(availableUpdate.apkUrl);
  }, [availableUpdate]);

  // Restaura sessão criptografada ao iniciar
  useEffect(() => {
    let active = true;
    storage
      .getItem<XtreamCredentials>(CREDENTIALS_KEY)
      .then((saved) => {
        if (!active || !saved) return;
        return connectWithCredentials(saved, false);
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });
    return () => {
      active = false;
    };
  }, [storage, connectWithCredentials]);

  // Atalho global Ctrl+K / Cmd+K para Busca Global Instantânea (Command Palette)
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!client || !authInfo || showSplash) return;
        e.preventDefault();
        e.stopPropagation();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', onGlobalKeyDown, true);
  }, [client, authInfo, showSplash]);

  // Navegação global D-Pad quando o player fullscreen não está aberto
  useDpadNavigation({
    enabled: !showSplash && !activePlayback && !commandPaletteOpen && !multiViewChannels,
    onBack:
      client && authInfo && activeSection !== 'home'
        ? () => {
            if (screenBackHandlerRef.current?.()) {
              return;
            }
            setActiveSection('home');
          }
        : undefined,
  });

  const handlePlayChannel = useCallback(
    (channel: XtreamLiveStream, categoryChannels?: XtreamLiveStream[]) => {
      if (!client) return;
      if (categoryChannels && categoryChannels.length > 0) {
        setQuickChannels(categoryChannels);
      }
      const id = `live:${channel.stream_id}`;
      setActivePlayback({
        id,
        contentType: 'live',
        streamId: channel.stream_id,
        isFavorite: favoriteIds.has(id),
        source: {
          url: client.buildLiveStreamUrl(channel.stream_id, 'm3u8'),
          title: channel.name || 'Canal ao Vivo',
          subtitle: channel.num != null ? `Canal #${channel.num}` : 'TV ao Vivo',
          isLive: true,
          poster: channel.stream_icon || undefined,
        },
      });
      setHistory(
        library.saveWatchProgress({
          id,
          contentType: 'live',
          streamId: channel.stream_id,
          title: channel.name,
          subtitle: 'TV ao Vivo',
          poster: channel.stream_icon || undefined,
          positionSec: 0,
          durationSec: 0,
        })
      );
    },
    [client, favoriteIds, library]
  );

  const handlePlayMovie = useCallback(
    (movie: XtreamVodStream, info?: XtreamVodInfo | null) => {
      if (!client) return;
      const id = `movie:${movie.stream_id}`;
      const ext = info?.movie_data?.container_extension || movie.container_extension || 'mp4';
      const resumeSec = library.getResumePosition(id);
      setActivePlayback({
        id,
        contentType: 'movie',
        streamId: movie.stream_id,
        containerExtension: ext,
        isFavorite: favoriteIds.has(id),
        source: {
          url: client.buildVodStreamUrl(movie.stream_id, ext),
          title: movie.name,
          subtitle: info?.info?.genre || 'Filme VOD',
          isLive: false,
          startPositionSec: resumeSec,
          poster: movie.stream_icon || undefined,
        },
      });
    },
    [client, favoriteIds, library]
  );

  const handlePlayEpisode = useCallback(
    (series: XtreamSeries, episode: XtreamEpisode) => {
      if (!client) return;
      const id = `series:${episode.id}`;
      const ext = episode.container_extension || 'mp4';
      const resumeSec = library.getResumePosition(id);
      setActivePlayback({
        id,
        contentType: 'series',
        streamId: episode.id,
        containerExtension: ext,
        seriesId: series.series_id,
        seasonNumber: episode.season,
        episodeNumber: episode.episode_num,
        isFavorite: favoriteIds.has(`series:${series.series_id}`),
        source: {
          url: client.buildSeriesEpisodeUrl(episode.id, ext),
          title: `${series.name || 'Série'} — T${episode.season ?? 1}E${episode.episode_num ?? ''}`,
          subtitle: episode.title || `Episódio ${episode.episode_num ?? ''}`,
          isLive: false,
          startPositionSec: resumeSec,
          poster: series.cover || undefined,
        },
      });
    },
    [client, favoriteIds, library]
  );

  const handleResumeHistoryItem = useCallback(
    (item: WatchHistoryItem) => {
      if (!client) return;
      const url =
        item.contentType === 'live'
          ? client.buildLiveStreamUrl(item.streamId, 'm3u8')
          : item.contentType === 'movie'
            ? client.buildVodStreamUrl(item.streamId, item.containerExtension || 'mp4')
            : client.buildSeriesEpisodeUrl(item.streamId, item.containerExtension || 'mp4');

      setActivePlayback({
        id: item.id,
        contentType: item.contentType,
        streamId: item.streamId,
        containerExtension: item.containerExtension,
        isFavorite: favoriteIds.has(item.id),
        source: {
          url,
          title: item.title,
          subtitle: item.subtitle,
          isLive: item.contentType === 'live',
          startPositionSec: library.getResumePosition(item.id),
          poster: item.poster,
        },
      });
    },
    [client, favoriteIds, library]
  );

  const handlePlayFavorite = useCallback(
    (fav: FavoriteItem) => {
      if (!client) return;
      if (fav.contentType === 'series') {
        setActiveSection('series');
        return;
      }
      const url =
        fav.contentType === 'live'
          ? client.buildLiveStreamUrl(fav.streamId, 'm3u8')
          : client.buildVodStreamUrl(fav.streamId, fav.containerExtension || 'mp4');

      setActivePlayback({
        id: fav.id,
        contentType: fav.contentType,
        streamId: fav.streamId,
        containerExtension: fav.containerExtension,
        isFavorite: true,
        source: {
          url,
          title: fav.title,
          isLive: fav.contentType === 'live',
          startPositionSec: library.getResumePosition(fav.id),
          poster: fav.poster,
        },
      });
    },
    [client, library]
  );

  const handleProgressSave = useCallback(
    (positionSec: number, durationSec: number) => {
      if (!activePlayback) return;
      setHistory(
        library.saveWatchProgress({
          id: activePlayback.id,
          contentType: activePlayback.contentType,
          streamId: activePlayback.streamId,
          title: activePlayback.source.title,
          subtitle: activePlayback.source.subtitle,
          poster: activePlayback.source.poster,
          containerExtension: activePlayback.containerExtension,
          seriesId: activePlayback.seriesId,
          seasonNumber: activePlayback.seasonNumber,
          episodeNumber: activePlayback.episodeNumber,
          positionSec,
          durationSec,
        })
      );
    },
    [activePlayback, library]
  );

  const handleRequestAdultUnlock = useCallback((onUnlocked: () => void) => {
    pendingUnlockActionRef.current = onUnlocked;
    setPinModalOpen(true);
  }, []);

  const handleParentalChange = useCallback(() => {
    const enabled = parentalStore.isEnabled();
    setParentalEnabled(enabled);
    if (enabled) {
      setAdultUnlocked(false);
    }
  }, [parentalStore]);

  const handleLogout = useCallback(() => {
    storage.removeItem(CREDENTIALS_KEY);
    client?.clearCache();
    setClient(null);
    setAuthInfo(null);
    setActivePlayback(null);
    setQuickChannels([]);
    setCommandPaletteOpen(false);
    setMultiViewChannels(null);
    setMultiViewInitialChannel(undefined);
    setAdultUnlocked(false);
    setActiveSection('home');
  }, [storage, client]);

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (restoringSession) {
    return (
      <div
        style={{
          width: '100%',
          height: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--brand-text-secondary)',
        }}
      >
        Verificando sessão segura...
      </div>
    );
  }

  const showUpdateBanner =
    Boolean(availableUpdate) && !updateDismissed && !showSplash && !activePlayback;

  const updateBanner = showUpdateBanner && availableUpdate ? (
    <div
      role="status"
      aria-live="polite"
      className="animate-fade-in"
      style={{
        position: 'fixed',
        top: 'calc(0.75rem + env(safe-area-inset-top, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 8500,
        width: 'min(calc(100vw - 2 * var(--safe-area-x, 16px)), 680px)',
        padding: '0.85rem 1.1rem',
        borderRadius: '18px',
        background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.9))',
        backdropFilter: 'var(--liquid-glass-blur, blur(28px) saturate(185%))',
        border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
        boxShadow: 'var(--liquid-glass-shadow, 0 18px 44px rgba(0, 0, 0, 0.55))',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 220px' }}>
          <div style={{ fontSize: 'var(--text-sm)', fontWeight: 800, color: 'var(--brand-primary)' }}>
            ✦ Nova versão v{availableUpdate.versionName} disponível
          </div>
          {availableUpdate.notes && updateStatus === 'idle' && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginTop: '0.15rem' }}>
              {availableUpdate.notes}
            </div>
          )}
          {updateStatus === 'downloading' && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-primary)', marginTop: '0.2rem', fontWeight: 600 }}>
              Baixando atualização... {downloadPercent}%
            </div>
          )}
          {updateStatus === 'ready' && (
            <div style={{ fontSize: 'var(--text-xs)', color: '#6EE7B7', marginTop: '0.2rem', fontWeight: 600 }}>
              Download concluído! Confirme a instalação no Android.
            </div>
          )}
          {updateStatus === 'error' && (
            <div style={{ fontSize: 'var(--text-xs)', color: '#FCA5A5', marginTop: '0.2rem' }}>
              {updateError || 'Falha ao baixar a atualização.'}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', flexShrink: 0 }}>
          {(updateStatus === 'idle' || updateStatus === 'error') && (
            <button
              type="button"
              className="tv-focusable"
              onClick={handleStartApkUpdate}
              style={{
                padding: '0.55rem 1.1rem',
                minHeight: '44px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: 'var(--brand-primary)',
                color: '#07080C',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {updateStatus === 'error' ? 'Tentar Novamente' : 'Atualizar Agora'}
            </button>
          )}

          {updateStatus !== 'downloading' && (
            <button
              type="button"
              className="tv-focusable"
              onClick={() => setUpdateDismissed(true)}
              style={{
                padding: '0.55rem 1rem',
                minHeight: '44px',
                borderRadius: '999px',
                border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
                background: 'var(--liquid-glass-bg, rgba(255, 255, 255, 0.08))',
                color: 'var(--brand-text-primary)',
                fontWeight: 600,
                fontSize: 'var(--text-xs)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {updateStatus === 'ready' ? 'Fechar' : 'Depois'}
            </button>
          )}
        </div>
      </div>

      {updateStatus === 'downloading' && (
        <div
          style={{
            height: '4px',
            width: '100%',
            borderRadius: '999px',
            backgroundColor: 'rgba(255, 255, 255, 0.16)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${downloadPercent}%`,
              height: '100%',
              backgroundColor: 'var(--brand-primary)',
              transition: 'width 180ms ease',
            }}
          />
        </div>
      )}
    </div>
  ) : null;

  if (!client || !authInfo) {
    return (
      <>
        {updateBanner}
        <LoginPanel
          isLoading={authLoading}
          errorMessage={authError}
          onSubmit={handleLoginSubmit}
        />
      </>
    );
  }

  const getResumePercent = (id: string): number => {
    const found = history.find((h) => h.id === id);
    if (!found || found.durationSec <= 0) return 0;
    return Math.round((found.positionSec / found.durationSec) * 100);
  };

  return (
    <>
      {updateBanner}
      <TvShell
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenSearch={() => setCommandPaletteOpen(true)}
        connectionStatus="connected"
      >
        {activeSection === 'home' && (
          <HomeScreen
            client={client}
            authInfo={authInfo}
            serverOrigin={client.getServerOrigin()}
            history={history}
            favorites={favorites}
            parentalEnabled={parentalEnabled && !adultUnlocked}
            onNavigate={setActiveSection}
            onResumeItem={handleResumeHistoryItem}
            onPlayFavorite={handlePlayFavorite}
            onPlayChannel={handlePlayChannel}
            onPlayMovie={handlePlayMovie}
          />
        )}

        {activeSection === 'live' && (
          <LiveTvScreen
            client={client}
            favoriteIds={favoriteIds}
            parentalEnabled={parentalEnabled}
            adultUnlocked={adultUnlocked}
            onRequestUnlock={handleRequestAdultUnlock}
            onPlayChannel={handlePlayChannel}
            onOpenMultiView={(channels) => {
              setMultiViewInitialChannel(channels[0]);
              setMultiViewChannels(channels);
            }}
          />
        )}

        {activeSection === 'movies' && (
          <MoviesScreen
            client={client}
            favoriteIds={favoriteIds}
            parentalEnabled={parentalEnabled}
            adultUnlocked={adultUnlocked}
            onRequestUnlock={handleRequestAdultUnlock}
            getResumeProgress={getResumePercent}
            onPlayMovie={handlePlayMovie}
            registerBackHandler={registerBackHandler}
            onToggleFavorite={(m) =>
              setFavorites(
                library.toggleFavorite({
                  id: `movie:${m.stream_id}`,
                  contentType: 'movie',
                  streamId: m.stream_id,
                  title: m.name || 'Filme',
                  poster: m.stream_icon || undefined,
                  containerExtension: m.container_extension,
                })
              )
            }
          />
        )}

        {activeSection === 'series' && (
          <SeriesScreen
            client={client}
            favoriteIds={favoriteIds}
            parentalEnabled={parentalEnabled}
            adultUnlocked={adultUnlocked}
            onRequestUnlock={handleRequestAdultUnlock}
            onPlayEpisode={handlePlayEpisode}
            registerBackHandler={registerBackHandler}
            onToggleFavorite={(s) =>
              setFavorites(
                library.toggleFavorite({
                  id: `series:${s.series_id}`,
                  contentType: 'series',
                  streamId: s.series_id,
                  title: s.name || 'Série',
                  poster: s.cover || undefined,
                })
              )
            }
          />
        )}

        {(activeSection === 'kids' || activeSection === 'animes') && (
          <CuratedSectionScreen
            section={activeSection}
            client={client}
            favoriteIds={favoriteIds}
            parentalEnabled={parentalEnabled && !adultUnlocked}
            onPlayMovie={handlePlayMovie}
            onPlayEpisode={handlePlayEpisode}
            registerBackHandler={registerBackHandler}
            onToggleFavoriteMovie={(m) =>
              setFavorites(
                library.toggleFavorite({
                  id: `movie:${m.stream_id}`,
                  contentType: 'movie',
                  streamId: m.stream_id,
                  title: m.name || 'Filme',
                  poster: m.stream_icon || undefined,
                  containerExtension: m.container_extension,
                })
              )
            }
            onToggleFavoriteSeries={(s) =>
              setFavorites(
                library.toggleFavorite({
                  id: `series:${s.series_id}`,
                  contentType: 'series',
                  streamId: s.series_id,
                  title: s.name || 'Série',
                  poster: s.cover || undefined,
                })
              )
            }
          />
        )}

        {activeSection === 'epg' && (
          <EpgScreen client={client} onPlayChannel={handlePlayChannel} />
        )}

        {activeSection === 'favorites' && (
          <FavoritesScreen
            favorites={favorites}
            onPlayFavorite={handlePlayFavorite}
            onSwitchTab={setActiveSection}
          />
        )}

        {activeSection === 'history' && (
          <HistoryScreen
            history={history}
            onResumeItem={handleResumeHistoryItem}
            onSwitchTab={setActiveSection}
            onClearHistory={() => {
              library.clearHistory();
              setHistory([]);
            }}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsScreen
            authInfo={authInfo}
            serverOrigin={client.getServerOrigin()}
            viewportInfo={viewportInfo}
            parentalStore={parentalStore}
            parentalEnabled={parentalEnabled}
            onParentalChange={handleParentalChange}
            onReplaySplash={() => setShowSplash(true)}
            onClearCache={() => client.clearCache()}
            onLogout={handleLogout}
          />
        )}
      </TvShell>

      <ParentalPinModal
        isOpen={pinModalOpen}
        onVerify={(pin) => parentalStore.verifyPin(pin)}
        onSuccess={() => {
          setAdultUnlocked(true);
          setPinModalOpen(false);
          const action = pendingUnlockActionRef.current;
          pendingUnlockActionRef.current = null;
          action?.();
        }}
        onCancel={() => {
          pendingUnlockActionRef.current = null;
          setPinModalOpen(false);
        }}
      />

      {commandPaletteOpen && (
        <CommandPalette
          client={client}
          parentalLocked={parentalEnabled && !adultUnlocked}
          onClose={() => setCommandPaletteOpen(false)}
          onPlayChannel={(ch, list) => {
            setCommandPaletteOpen(false);
            handlePlayChannel(ch, list);
          }}
          onPlayMovie={(movie) => {
            setCommandPaletteOpen(false);
            handlePlayMovie(movie);
          }}
          onOpenSeriesSection={() => {
            setCommandPaletteOpen(false);
            setActiveSection('series');
          }}
        />
      )}

      {multiViewChannels && multiViewChannels.length > 0 && (
        <MultiViewOverlay
          client={client}
          channels={multiViewChannels}
          initialChannel={multiViewInitialChannel}
          onExpandChannel={(ch) => {
            const list = multiViewChannels;
            setMultiViewChannels(null);
            setMultiViewInitialChannel(undefined);
            handlePlayChannel(ch, list);
          }}
          onClose={() => {
            setMultiViewChannels(null);
            setMultiViewInitialChannel(undefined);
          }}
        />
      )}

      {activePlayback && (
        <VideoPlayerOverlay
          item={activePlayback}
          client={client}
          quickChannels={quickChannels}
          onSelectChannel={(ch) => handlePlayChannel(ch)}
          onOpenMultiView={
            activePlayback.contentType === 'live' && quickChannels.length >= 2
              ? () => {
                  const current = quickChannels.find(
                    (c) => String(c.stream_id) === String(activePlayback.streamId)
                  );
                  setActivePlayback(null);
                  setMultiViewInitialChannel(current ?? quickChannels[0]);
                  setMultiViewChannels(quickChannels);
                }
              : undefined
          }
          onClose={() => setActivePlayback(null)}
          onProgressSave={handleProgressSave}
          onToggleFavorite={() => {
            const updated = library.toggleFavorite({
              id: activePlayback.id,
              contentType: activePlayback.contentType,
              streamId: activePlayback.streamId,
              title: activePlayback.source.title,
              poster: activePlayback.source.poster,
              containerExtension: activePlayback.containerExtension,
            });
            setFavorites(updated);
            setActivePlayback((prev) =>
              prev ? { ...prev, isFavorite: updated.some((f) => f.id === prev.id) } : null
            );
          }}
        />
      )}
    </>
  );
};

export default App;
