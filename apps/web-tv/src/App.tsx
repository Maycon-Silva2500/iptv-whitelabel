import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  authenticateAcrossServers,
  FavoriteItem,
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
import { ActivePlaybackItem, VideoPlayerOverlay } from './components/VideoPlayerOverlay';
import { HomeScreen } from './screens/HomeScreen';
import { LiveTvScreen } from './screens/LiveTvScreen';
import { MoviesScreen } from './screens/MoviesScreen';
import { SeriesScreen } from './screens/SeriesScreen';
import { EpgScreen } from './screens/EpgScreen';
import { FavoritesScreen, HistoryScreen } from './screens/LibraryScreens';
import { SettingsScreen } from './screens/SettingsScreen';

const CREDENTIALS_KEY = 'xtream_credentials_v1';

export const App: React.FC = () => {
  const storage = useMemo(() => new SecureStorage(), []);
  const library = useMemo(() => new UserLibraryStore(), []);

  const [showSplash, setShowSplash] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [viewportInfo, setViewportInfo] = useState('');

  const [client, setClient] = useState<XtreamCodesClient | null>(null);
  const [authInfo, setAuthInfo] = useState<XtreamAuthResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [restoringSession, setRestoringSession] = useState(true);

  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => library.getFavorites());
  const [history, setHistory] = useState<WatchHistoryItem[]>(() => library.getHistory());
  const [activePlayback, setActivePlayback] = useState<ActivePlaybackItem | null>(null);
  const [quickChannels, setQuickChannels] = useState<XtreamLiveStream[]>([]);
  const screenBackHandlerRef = useRef<(() => boolean) | null>(null);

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

  // Navegação global D-Pad quando o player fullscreen não está aberto
  useDpadNavigation({
    enabled: !showSplash && !activePlayback,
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

  const handleLogout = useCallback(() => {
    storage.removeItem(CREDENTIALS_KEY);
    client?.clearCache();
    setClient(null);
    setAuthInfo(null);
    setActivePlayback(null);
    setQuickChannels([]);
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

  if (!client || !authInfo) {
    return (
      <LoginPanel
        isLoading={authLoading}
        errorMessage={authError}
        onSubmit={handleLoginSubmit}
      />
    );
  }

  const getResumePercent = (id: string): number => {
    const found = history.find((h) => h.id === id);
    if (!found || found.durationSec <= 0) return 0;
    return Math.round((found.positionSec / found.durationSec) * 100);
  };

  return (
    <>
      <TvShell
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        connectionStatus="connected"
      >
        {activeSection === 'home' && (
          <HomeScreen
            client={client}
            authInfo={authInfo}
            serverOrigin={client.getServerOrigin()}
            history={history}
            favorites={favorites}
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
            onPlayChannel={handlePlayChannel}
          />
        )}

        {activeSection === 'movies' && (
          <MoviesScreen
            client={client}
            favoriteIds={favoriteIds}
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
            onReplaySplash={() => setShowSplash(true)}
            onClearCache={() => client.clearCache()}
            onLogout={handleLogout}
          />
        )}
      </TvShell>

      {activePlayback && (
        <VideoPlayerOverlay
          item={activePlayback}
          client={client}
          quickChannels={quickChannels}
          onSelectChannel={(ch) => handlePlayChannel(ch)}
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
