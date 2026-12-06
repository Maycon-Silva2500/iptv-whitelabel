import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DecodedEpgEntry, XtreamCodesClient, XtreamLiveStream } from '@iptv/core';
import {
  createPlayerAdapter,
  detectRuntimePlatform,
  PlayerAdapter,
  PlayerMediaSource,
  PlayerSnapshot,
} from '@iptv/player-engine';
import { TvRemoteAction, useDpadNavigation } from '@iptv/ui';

export interface ActivePlaybackItem {
  id: string;
  contentType: 'live' | 'movie' | 'series';
  streamId: number | string;
  source: PlayerMediaSource;
  isFavorite: boolean;
  containerExtension?: string;
  seriesId?: number;
  seasonNumber?: number;
  episodeNumber?: number;
}

interface VideoPlayerOverlayProps {
  item: ActivePlaybackItem;
  client?: XtreamCodesClient | null;
  quickChannels?: XtreamLiveStream[];
  onSelectChannel?: (channel: XtreamLiveStream) => void;
  onClose: () => void;
  onToggleFavorite: () => void;
  onProgressSave: (positionSec: number, durationSec: number) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VideoPlayerOverlay: React.FC<VideoPlayerOverlayProps> = ({
  item,
  client,
  quickChannels = [],
  onSelectChannel,
  onClose,
  onToggleFavorite,
  onProgressSave,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const fetchedEpgIdsRef = useRef<Set<number>>(new Set());

  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null);
  const [osdVisible, setOsdVisible] = useState(true);
  const [showTracksPanel, setShowTracksPanel] = useState(false);
  const [showChannelDrawer, setShowChannelDrawer] = useState(false);
  const [nowPlayingByStream, setNowPlayingByStream] = useState<Record<number, DecodedEpgEntry | null>>({});

  const canShowQuickChannels =
    item.contentType === 'live' && quickChannels.length > 0 && Boolean(onSelectChannel);

  const hideOsd = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setShowTracksPanel(false);
    setShowChannelDrawer(false);
    setOsdVisible(false);
  }, []);

  const revealOsd = useCallback(() => {
    setOsdVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setOsdVisible(false);
    }, 5500);
  }, []);

  // Mantém o OSD visível enquanto o drawer de canais estiver aberto
  useEffect(() => {
    if (showChannelDrawer && hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, [showChannelDrawer]);

  // Carrega lazily getShortEpg(stream_id, 1) para o canal ativo e os primeiros canais do drawer
  useEffect(() => {
    if (!showChannelDrawer || !client || item.contentType !== 'live') return;
    let active = true;

    const activeId = Number(item.streamId);
    const targets: number[] = [];
    if (Number.isFinite(activeId)) {
      targets.push(activeId);
    }
    for (const ch of quickChannels.slice(0, 12)) {
      if (!targets.includes(ch.stream_id)) {
        targets.push(ch.stream_id);
      }
    }

    const toFetch = targets.filter((id) => !fetchedEpgIdsRef.current.has(id));
    if (toFetch.length === 0) return;

    toFetch.forEach((id) => fetchedEpgIdsRef.current.add(id));

    void Promise.all(
      toFetch.map(async (streamId) => {
        try {
          const entries = await client.getShortEpg(streamId, 1);
          return [streamId, entries[0] ?? null] as const;
        } catch {
          return [streamId, null] as const;
        }
      })
    ).then((results) => {
      if (!active) return;
      setNowPlayingByStream((prev) => {
        const next = { ...prev };
        for (const [id, entry] of results) {
          next[id] = entry;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [showChannelDrawer, client, item.contentType, item.streamId, quickChannels]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, [data-player-control="true"]')) {
        if (!showChannelDrawer) {
          revealOsd();
        }
        return;
      }
      if (showChannelDrawer) {
        setShowChannelDrawer(false);
        revealOsd();
        return;
      }
      if (showTracksPanel) {
        setShowTracksPanel(false);
        revealOsd();
        return;
      }
      if (osdVisible) {
        hideOsd();
      } else {
        revealOsd();
      }
    },
    [hideOsd, osdVisible, revealOsd, showChannelDrawer, showTracksPanel]
  );

  const handleProgressBarClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      revealOsd();
      const dur = snapshot?.duration ?? 0;
      if (!adapterRef.current || dur <= 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      adapterRef.current.seek(ratio * dur);
    },
    [revealOsd, snapshot?.duration]
  );

  useEffect(() => {
    const adapter = createPlayerAdapter();
    adapterRef.current = adapter;
    adapter.attach(videoRef.current);

    const unsubscribe = adapter.subscribe((next) => {
      setSnapshot(next);
    });

    void adapter.load(item.source);
    revealOsd();

    return () => {
      const last = adapter.getSnapshot();
      if (!item.source.isLive && last.currentTime > 5 && last.duration > 0) {
        onProgressSave(last.currentTime, last.duration);
      }
      unsubscribe();
      adapter.destroy();
      adapterRef.current = null;
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [item.source, onProgressSave, revealOsd]);

  // Salva progresso periodicamente a cada 15s para VOD e Séries
  useEffect(() => {
    if (item.source.isLive) return;
    const interval = window.setInterval(() => {
      const snap = adapterRef.current?.getSnapshot();
      if (snap && snap.currentTime > 5 && snap.duration > 0) {
        onProgressSave(snap.currentTime, snap.duration);
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [item.source.isLive, onProgressSave]);

  const handleTogglePlay = useCallback(() => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    revealOsd();
    if (adapter.getSnapshot().status === 'playing') {
      adapter.pause();
    } else {
      void adapter.play();
    }
  }, [revealOsd]);

  const handleMediaAction = useCallback(
    (action: TvRemoteAction) => {
      const adapter = adapterRef.current;
      if (!adapter) return;
      revealOsd();
      switch (action) {
        case 'play_pause':
          handleTogglePlay();
          break;
        case 'play':
          void adapter.play();
          break;
        case 'pause':
          adapter.pause();
          break;
        case 'stop':
          onClose();
          break;
        case 'rewind':
          adapter.seekRelative(-15);
          break;
        case 'fast_forward':
          adapter.seekRelative(15);
          break;
        default:
          break;
      }
    },
    [handleTogglePlay, onClose, revealOsd]
  );

  useDpadNavigation({
    enabled: true,
    containerRef: overlayRef,
    onBack: () => {
      if (showChannelDrawer) {
        setShowChannelDrawer(false);
        revealOsd();
        return;
      }
      if (showTracksPanel) {
        setShowTracksPanel(false);
        return;
      }
      onClose();
    },
    onMediaAction: handleMediaAction,
  });

  const progressPercent =
    snapshot && snapshot.duration > 0
      ? Math.min(100, (snapshot.currentTime / snapshot.duration) * 100)
      : 0;

  const runtimePlatform = snapshot?.platform ?? detectRuntimePlatform();
  const isNativeSurface =
    runtimePlatform === 'android-tv' || runtimePlatform === 'tizen';

  // Garante superfície transparente do WebView quando o player nativo (Android/Tizen) está ativo
  useEffect(() => {
    if (!isNativeSurface) return;
    document.documentElement.classList.add('native-player-active');
    document.body.classList.add('native-player-active');
    return () => {
      document.documentElement.classList.remove('native-player-active');
      document.body.classList.remove('native-player-active');
    };
  }, [isNativeSurface]);

  return (
    <div
      ref={overlayRef}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && !showChannelDrawer) {
          revealOsd();
        }
      }}
      onClick={handleOverlayClick}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9000,
        backgroundColor: isNativeSurface ? 'transparent' : '#000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        touchAction: 'manipulation',
      }}
    >
      {!isNativeSurface && (
        <video
          ref={videoRef}
          playsInline
          autoPlay
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            backgroundColor: '#000',
          }}
        />
      )}

      {/* Indicador de carregamento / buffering */}
      {(snapshot?.status === 'loading' || snapshot?.status === 'buffering') && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            padding: '0.9rem 1.65rem',
            borderRadius: '999px',
            backgroundColor: 'var(--glass-bg-strong, rgba(17, 19, 26, 0.88))',
            backdropFilter: 'blur(var(--glass-blur, 18px))',
            border: '1px solid var(--glass-border, var(--brand-border))',
            color: 'var(--brand-primary)',
            fontWeight: 700,
            fontSize: 'var(--text-sm)',
          }}
        >
          {snapshot.status === 'loading' ? 'Conectando ao stream...' : 'Carregando buffer...'}
        </div>
      )}

      {/* Erro sanitizado (nunca exibe URL ou credenciais) */}
      {snapshot?.status === 'error' && (
        <div
          data-player-control="true"
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 'min(90vw, 520px)',
            padding: '1.5rem',
            borderRadius: 'var(--card-radius)',
            backgroundColor: 'var(--glass-bg-strong, rgba(17, 19, 26, 0.94))',
            backdropFilter: 'blur(var(--glass-blur, 20px))',
            border: '1px solid var(--brand-danger)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            textAlign: 'center',
            zIndex: 20,
          }}
        >
          <div style={{ color: '#FCA5A5', fontWeight: 700, fontSize: 'var(--text-base)' }}>
            Falha na Reprodução
          </div>
          <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
            {snapshot.errorMessage ?? 'Não foi possível reproduzir este conteúdo.'}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.85rem' }}>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => void adapterRef.current?.load(item.source)}
              style={primaryBtnStyle}
            >
              Tentar Novamente
            </button>
            <button type="button" className="tv-focusable" onClick={onClose} style={secondaryBtnStyle}>
              Voltar
            </button>
          </div>
        </div>
      )}

      {/* OSD Superior e Cápsula Inferior */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: osdVisible || showChannelDrawer ? 'auto' : 'none',
          opacity: osdVisible || showChannelDrawer ? 1 : 0,
          transition: 'opacity 240ms ease',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding:
            'calc(var(--safe-area-y) + env(safe-area-inset-top, 0px)) max(var(--safe-area-x), env(safe-area-inset-right, 0px)) calc(var(--safe-area-y) + env(safe-area-inset-bottom, 0px)) max(var(--safe-area-x), env(safe-area-inset-left, 0px))',
          background:
            'linear-gradient(180deg, rgba(7,8,12,0.82) 0%, rgba(7,8,12,0) 26%, rgba(7,8,12,0) 68%, rgba(7,8,12,0.88) 100%)',
        }}
      >
        {/* Topo */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              {item.source.isLive && (
                <span
                  style={{
                    padding: '0.2rem 0.65rem',
                    borderRadius: '999px',
                    backgroundColor: 'var(--brand-danger)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: 'var(--text-xs)',
                    flexShrink: 0,
                  }}
                >
                  AO VIVO
                </span>
              )}
              <h2
                style={{
                  fontSize: 'var(--text-lg)',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  minWidth: 0,
                }}
              >
                {item.source.title}
              </h2>
            </div>
            {item.source.subtitle && (
              <p
                style={{
                  fontSize: 'var(--text-xs)',
                  color: 'var(--brand-text-secondary)',
                  marginTop: '0.25rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.source.subtitle}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
            <span
              className="player-adapter-badge"
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--brand-text-secondary)',
                padding: '0.4rem 0.75rem',
                borderRadius: '999px',
                backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
                border: '1px solid var(--glass-border, var(--brand-border))',
              }}
            >
              {snapshot?.adapterName ?? 'Player'}
            </span>
            {canShowQuickChannels && (
              <button
                type="button"
                aria-label="Abrir lista rápida de canais"
                className="tv-focusable"
                onClick={() => {
                  setShowTracksPanel(false);
                  setShowChannelDrawer((v) => !v);
                }}
                style={showChannelDrawer ? primaryBtnStyle : secondaryBtnStyle}
              >
                ☰ Canais
              </button>
            )}
            <button
              type="button"
              aria-label={item.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              className="tv-focusable"
              onClick={onToggleFavorite}
              style={secondaryBtnStyle}
            >
              {item.isFavorite ? '★ Favorito' : '☆ Favoritar'}
            </button>
            <button
              type="button"
              aria-label="Fechar player"
              className="tv-focusable"
              onClick={onClose}
              style={secondaryBtnStyle}
            >
              ✕ Fechar
            </button>
          </div>
        </div>

        {/* Painel de Faixas (Áudio / Legendas / Qualidade) */}
        {showTracksPanel && snapshot && (
          <div
            data-player-control="true"
            style={{
              alignSelf: 'flex-end',
              width: 'min(100%, 480px)',
              maxHeight: '45dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              padding: '1.1rem',
              borderRadius: 'var(--card-radius)',
              backgroundColor: 'var(--glass-bg-strong, rgba(17, 19, 26, 0.92))',
              backdropFilter: 'blur(var(--glass-blur, 20px))',
              border: '1px solid var(--glass-border, var(--brand-border))',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            {snapshot.qualityLevels.length > 0 && (
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginBottom: '0.4rem' }}>
                  Qualidade
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {snapshot.qualityLevels.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      className="tv-focusable"
                      onClick={() => adapterRef.current?.setQualityLevel(q.id)}
                      style={q.active ? primaryBtnStyle : secondaryBtnStyle}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {snapshot.audioTracks.length > 0 && (
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginBottom: '0.4rem' }}>
                  Áudio
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {snapshot.audioTracks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="tv-focusable"
                      onClick={() => adapterRef.current?.setAudioTrack(t.id)}
                      style={t.active ? primaryBtnStyle : secondaryBtnStyle}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {snapshot.subtitleTracks.length > 0 && (
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginBottom: '0.4rem' }}>
                  Legendas
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {snapshot.subtitleTracks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="tv-focusable"
                      onClick={() => adapterRef.current?.setSubtitleTrack(t.id)}
                      style={t.active ? primaryBtnStyle : secondaryBtnStyle}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cápsula OSD Inferior (Smoked-Glass) */}
        <div
          data-player-control="true"
          className="atelier-capsule-osd"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem',
            padding: '0.85rem 1.15rem',
            borderRadius: '20px',
            backgroundColor: 'var(--glass-bg-strong, rgba(17, 19, 26, 0.84))',
            backdropFilter: 'blur(var(--glass-blur, 20px))',
            border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.1))',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
          }}
        >
          {!item.source.isLive && snapshot && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <span style={{ fontSize: 'var(--text-xs)', minWidth: '3.4rem', color: 'var(--brand-text-secondary)' }}>
                {formatTime(snapshot.currentTime)}
              </span>
              <div
                role="slider"
                aria-label="Progresso da reprodução"
                aria-valuemin={0}
                aria-valuemax={Math.floor(snapshot.duration || 0)}
                aria-valuenow={Math.floor(snapshot.currentTime || 0)}
                onClick={handleProgressBarClick}
                style={{
                  flex: 1,
                  padding: '12px 0',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: '4px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(255, 255, 255, 0.2)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${progressPercent}%`,
                      height: '100%',
                      backgroundColor: 'var(--brand-primary)',
                    }}
                  />
                </div>
              </div>
              <span style={{ fontSize: 'var(--text-xs)', minWidth: '3.4rem', textAlign: 'right', color: 'var(--brand-text-secondary)' }}>
                {formatTime(snapshot.duration)}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.55rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="tv-focusable" onClick={handleTogglePlay} style={primaryBtnStyle}>
                {snapshot?.status === 'playing' ? '⏸ Pausar' : '▶ Reproduzir'}
              </button>

              {!item.source.isLive && (
                <>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => adapterRef.current?.seekRelative(-15)}
                    style={secondaryBtnStyle}
                  >
                    ⏪ -15s
                  </button>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => adapterRef.current?.seekRelative(15)}
                    style={secondaryBtnStyle}
                  >
                    +15s ⏩
                  </button>
                </>
              )}

              <button
                type="button"
                className="tv-focusable"
                onClick={() => adapterRef.current?.setMuted(!(snapshot?.muted ?? false))}
                style={secondaryBtnStyle}
              >
                {snapshot?.muted ? '🔇 Mudo' : '🔊 Som'}
              </button>
            </div>

            <button
              type="button"
              aria-label="Faixas de áudio, legendas e qualidade"
              className="tv-focusable"
              onClick={() => {
                setShowChannelDrawer(false);
                setShowTracksPanel((v) => !v);
              }}
              style={secondaryBtnStyle}
            >
              ⚙ Faixas
            </button>
          </div>
        </div>
      </div>

      {/* Quick Channel Drawer (Zapping ao Vivo sem sair da tela cheia) */}
      {showChannelDrawer && canShowQuickChannels && (
        <aside
          data-player-control="true"
          className="atelier-channel-drawer"
          aria-label="Lista rápida de canais"
          style={{
            padding: '1rem',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div>
              <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 800, letterSpacing: '-0.02em' }}>
                Canais ao Vivo
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
                {quickChannels.length} canais na categoria
              </p>
            </div>
            <button
              type="button"
              aria-label="Fechar lista de canais"
              className="tv-focusable"
              onClick={() => {
                setShowChannelDrawer(false);
                revealOsd();
              }}
              style={secondaryBtnStyle}
            >
              ✕
            </button>
          </div>

          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
              paddingRight: '0.2rem',
            }}
          >
            {quickChannels.map((ch) => {
              const isCurrent = String(ch.stream_id) === String(item.streamId);
              const epg = nowPlayingByStream[ch.stream_id];
              return (
                <button
                  key={ch.stream_id}
                  type="button"
                  className="tv-focusable"
                  onClick={() => {
                    onSelectChannel?.(ch);
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                    padding: '0.7rem 0.85rem',
                    minHeight: '52px',
                    borderRadius: '12px',
                    border: isCurrent
                      ? '1px solid var(--brand-primary)'
                      : '1px solid var(--glass-border, rgba(255, 255, 255, 0.08))',
                    backgroundColor: isCurrent
                      ? 'rgba(229, 184, 105, 0.16)'
                      : 'rgba(255, 255, 255, 0.03)',
                    color: 'var(--brand-text-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', width: '100%' }}>
                    <span
                      style={{
                        fontWeight: isCurrent ? 800 : 600,
                        fontSize: 'var(--text-sm)',
                        color: isCurrent ? 'var(--brand-primary)' : 'var(--brand-text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {ch.num}. {ch.name}
                    </span>
                    {isCurrent && (
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-primary)', fontWeight: 800, flexShrink: 0 }}>
                        ● NO AR
                      </span>
                    )}
                  </div>
                  {epg && (
                    <span
                      style={{
                        fontSize: 'var(--text-xs)',
                        color: 'var(--brand-text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        width: '100%',
                      }}
                    >
                      {epg.startLabel} • {epg.title}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '0.6rem 1.05rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.6rem 0.95rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.12))',
  backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.78))',
  backdropFilter: 'blur(var(--glass-blur, 16px))',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
