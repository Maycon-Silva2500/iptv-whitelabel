import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DecodedEpgEntry, XtreamCodesClient, XtreamLiveStream } from '@iptv/core';
import {
  createPlayerAdapter,
  detectRuntimePlatform,
  PlayerAdapter,
  PlayerMediaSource,
  PlayerSnapshot,
  StreamHealthLevel,
  VideoAspectMode,
} from '@iptv/player-engine';
import { TvRemoteAction, useDpadNavigation } from '@iptv/ui';
import { AmbientGlow } from './AmbientGlow';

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
  onOpenMultiView?: () => void;
  onClose: () => void;
  onToggleFavorite: () => void;
  onProgressSave: (positionSec: number, durationSec: number) => void;
}

const HEALTH_META: Record<StreamHealthLevel, { color: string; label: string }> = {
  good: { color: '#34D399', label: 'Estável' },
  fair: { color: '#FBBF24', label: 'Oscilando' },
  poor: { color: '#F87171', label: 'Instável' },
};

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const ASPECT_MODES: { mode: VideoAspectMode; label: string }[] = [
  { mode: 'contain', label: 'Ajustar' },
  { mode: 'cover', label: 'Preencher' },
  { mode: 'fill', label: 'Esticar' },
];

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
  onOpenMultiView,
  onClose,
  onToggleFavorite,
  onProgressSave,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const zappingTimerRef = useRef<number | null>(null);
  const fetchedEpgIdsRef = useRef<Set<number>>(new Set());
  const isScrubbingRef = useRef(false);

  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null);
  const [osdVisible, setOsdVisible] = useState(true);
  const [showTracksPanel, setShowTracksPanel] = useState(false);
  const [showChannelDrawer, setShowChannelDrawer] = useState(false);
  const [showTechInfo, setShowTechInfo] = useState(false);
  const [ambientGlowEnabled, setAmbientGlowEnabled] = useState(false);
  const [zappingVisible, setZappingVisible] = useState(false);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowPlayingByStream, setNowPlayingByStream] = useState<Record<number, DecodedEpgEntry | null>>({});

  const toggleBrowserFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    const target = overlayRef.current;
    if (!target || typeof target.requestFullscreen !== 'function') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void target.requestFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const canShowQuickChannels =
    item.contentType === 'live' && quickChannels.length > 0 && Boolean(onSelectChannel);

  const currentChannelIdx = canShowQuickChannels
    ? quickChannels.findIndex((c) => String(c.stream_id) === String(item.streamId))
    : -1;
  const prevChannel =
    canShowQuickChannels && quickChannels.length > 1 && currentChannelIdx >= 0
      ? quickChannels[(currentChannelIdx - 1 + quickChannels.length) % quickChannels.length]
      : null;
  const nextChannel =
    canShowQuickChannels && quickChannels.length > 1 && currentChannelIdx >= 0
      ? quickChannels[(currentChannelIdx + 1) % quickChannels.length]
      : null;

  const triggerZapping = useCallback(
    (delta: -1 | 1) => {
      if (!canShowQuickChannels || quickChannels.length <= 1 || !onSelectChannel) return;
      const baseIdx = currentChannelIdx >= 0 ? currentChannelIdx : 0;
      const targetIdx = (baseIdx + delta + quickChannels.length) % quickChannels.length;
      const targetChannel = quickChannels[targetIdx];
      if (!targetChannel) return;

      onSelectChannel(targetChannel);
      setZappingVisible(true);
      if (zappingTimerRef.current !== null) {
        window.clearTimeout(zappingTimerRef.current);
      }
      zappingTimerRef.current = window.setTimeout(() => {
        setZappingVisible(false);
        zappingTimerRef.current = null;
      }, 3600);
    },
    [canShowQuickChannels, currentChannelIdx, onSelectChannel, quickChannels]
  );

  useEffect(() => {
    return () => {
      if (zappingTimerRef.current !== null) {
        window.clearTimeout(zappingTimerRef.current);
      }
    };
  }, []);

  // Pré-carregamento leve de EPG para o canal atual, anterior e próximo (Zapping Inteligente)
  useEffect(() => {
    if (!client || item.contentType !== 'live') return;
    let active = true;

    const candidates: number[] = [];
    const activeId = Number(item.streamId);
    if (Number.isFinite(activeId)) candidates.push(activeId);
    if (prevChannel) candidates.push(prevChannel.stream_id);
    if (nextChannel) candidates.push(nextChannel.stream_id);

    const toFetch = candidates.filter((id) => !fetchedEpgIdsRef.current.has(id));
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
  }, [client, item.contentType, item.streamId, prevChannel, nextChannel]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const hideOsd = useCallback(() => {
    clearHideTimer();
    setShowTracksPanel(false);
    setShowChannelDrawer(false);
    setOsdVisible(false);
  }, [clearHideTimer]);

  const revealOsd = useCallback(() => {
    setOsdVisible(true);
    clearHideTimer();
    if (isScrubbingRef.current) return;
    hideTimerRef.current = window.setTimeout(() => {
      setOsdVisible(false);
    }, 5500);
  }, [clearHideTimer]);

  // Mantém o OSD visível enquanto o drawer de canais, painel de engrenagem ou scrub estiverem ativos
  useEffect(() => {
    if (showChannelDrawer || showTracksPanel || scrubTime !== null) {
      clearHideTimer();
      setOsdVisible(true);
    }
  }, [showChannelDrawer, showTracksPanel, scrubTime, clearHideTimer]);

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
        if (!showChannelDrawer && !showTracksPanel && !isScrubbingRef.current) {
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

  const commitScrub = useCallback(
    (finalSec: number) => {
      isScrubbingRef.current = false;
      setScrubTime(null);
      if (adapterRef.current && Number.isFinite(finalSec)) {
        adapterRef.current.seek(Math.max(0, finalSec));
      }
      revealOsd();
    },
    [revealOsd]
  );

  useEffect(() => {
    const adapter = createPlayerAdapter();
    adapterRef.current = adapter;
    adapter.attach(videoRef.current);

    const unsubscribe = adapter.subscribe((next) => {
      setSnapshot(next);
    });

    setScrubTime(null);
    isScrubbingRef.current = false;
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
      clearHideTimer();
    };
  }, [item.source, onProgressSave, revealOsd, clearHideTimer]);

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

  // Atalhos universais de teclado/controle remoto (Space, M, F, setas, OK)
  useEffect(() => {
    const handleRemoteArrows = (event: KeyboardEvent) => {
      const targetTag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
      const inTextInput = targetTag === 'input' && (event.target as HTMLInputElement).type !== 'range';
      if (inTextInput || targetTag === 'textarea') return;

      const key = event.key;
      const code = event.keyCode;
      const lower = key.toLowerCase();

      // Atalhos universais: Space (Play/Pause), M (Mudo), F (Tela Cheia)
      if (key === ' ' || code === 32) {
        event.preventDefault();
        event.stopPropagation();
        handleTogglePlay();
        return;
      }

      if (lower === 'm') {
        event.preventDefault();
        event.stopPropagation();
        revealOsd();
        const muted = adapterRef.current?.getSnapshot().muted ?? false;
        adapterRef.current?.setMuted(!muted);
        return;
      }

      if (lower === 'f') {
        event.preventDefault();
        event.stopPropagation();
        revealOsd();
        toggleBrowserFullscreen();
        return;
      }

      const isLeft = key === 'ArrowLeft' || code === 37;
      const isRight = key === 'ArrowRight' || code === 39;
      const isUp = key === 'ArrowUp' || code === 38;
      const isDown = key === 'ArrowDown' || code === 40;
      const isOk = key === 'Enter' || key === 'NumpadEnter' || code === 13;

      if (!isLeft && !isRight && !isUp && !isDown && !isOk) return;

      if (!osdVisible) {
        event.preventDefault();
        event.stopPropagation();

        // Zapping inteligente em TV ao Vivo com setas cima/baixo
        if (item.source.isLive && canShowQuickChannels && quickChannels.length > 1 && (isUp || isDown)) {
          triggerZapping(isUp ? -1 : 1);
          return;
        }

        revealOsd();

        if (!item.source.isLive && (isLeft || isRight)) {
          adapterRef.current?.seekRelative(isRight ? 15 : -15);
        } else if (!item.source.isLive && (isUp || isDown)) {
          const curVol = adapterRef.current?.getSnapshot().volume ?? 1;
          adapterRef.current?.setVolume(curVol + (isUp ? 0.1 : -0.1));
        }

        window.requestAnimationFrame(() => {
          const target =
            overlayRef.current?.querySelector<HTMLElement>(
              !item.source.isLive ? 'input[type="range"].tv-focusable' : 'button.tv-focusable'
            ) ?? overlayRef.current?.querySelector<HTMLElement>('.tv-focusable');
          target?.focus({ preventScroll: true });
        });
        return;
      }

      if (!showChannelDrawer && !showTracksPanel && !isScrubbingRef.current) {
        revealOsd();
      }
    };

    window.addEventListener('keydown', handleRemoteArrows, true);
    return () => window.removeEventListener('keydown', handleRemoteArrows, true);
  }, [
    osdVisible,
    item.source.isLive,
    canShowQuickChannels,
    quickChannels.length,
    triggerZapping,
    handleTogglePlay,
    toggleBrowserFullscreen,
    revealOsd,
    showChannelDrawer,
    showTracksPanel,
  ]);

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
        revealOsd();
        return;
      }
      onClose();
    },
    onMediaAction: handleMediaAction,
  });

  const durationSec = snapshot?.duration ?? 0;
  const maxScrubSec = Math.max(1, Math.floor(durationSec));
  const displayTimeSec = scrubTime !== null ? scrubTime : (snapshot?.currentTime ?? 0);
  const clampedDisplayTime = Math.min(maxScrubSec, Math.max(0, Math.floor(displayTimeSec)));
  const progressPercent =
    durationSec > 0 ? Math.min(100, Math.max(0, (displayTimeSec / durationSec) * 100)) : 0;

  const currentPlaybackRate = snapshot?.playbackRate ?? 1;
  const currentAspectMode: VideoAspectMode = snapshot?.aspectMode ?? 'contain';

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
        if (e.pointerType === 'mouse' && !showChannelDrawer && !showTracksPanel && !isScrubbingRef.current) {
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
        <>
          <AmbientGlow videoRef={videoRef} enabled={ambientGlowEnabled} />
          <video
            ref={videoRef}
            playsInline
            autoPlay
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              height: '100%',
              objectFit: currentAspectMode,
              backgroundColor: ambientGlowEnabled ? 'transparent' : '#000',
            }}
          />
        </>
      )}

      {/* Mini-EPG Flutuante de Zapping Inteligente */}
      {zappingVisible && item.contentType === 'live' && canShowQuickChannels && (
        <div
          aria-live="polite"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 'calc(var(--safe-area-y) + 1.5rem)',
            transform: 'translateX(-50%)',
            zIndex: 15,
            width: 'min(92vw, 680px)',
            padding: '0.85rem 1.15rem',
            borderRadius: '20px',
            background: 'var(--liquid-glass-bg-strong, rgba(14, 17, 24, 0.9))',
            backdropFilter: 'var(--liquid-glass-blur, blur(24px) saturate(180%))',
            border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
            boxShadow: '0 20px 44px rgba(0, 0, 0, 0.65)',
            display: 'grid',
            gridTemplateColumns: '1fr 1.6fr 1fr',
            alignItems: 'center',
            gap: '0.75rem',
            pointerEvents: 'none',
          }}
        >
          <div style={{ minWidth: 0, opacity: 0.68 }}>
            <div style={{ fontSize: '0.68rem', color: 'var(--brand-text-secondary)', fontWeight: 700 }}>
              ▲ ANTERIOR
            </div>
            <div
              style={{
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {prevChannel?.name || '—'}
            </div>
          </div>

          <div
            style={{
              minWidth: 0,
              textAlign: 'center',
              padding: '0.35rem 0.65rem',
              borderRadius: '14px',
              backgroundColor: 'rgba(229, 184, 105, 0.14)',
              border: '1px solid rgba(229, 184, 105, 0.35)',
            }}
          >
            <div
              style={{
                fontSize: 'var(--text-sm)',
                fontWeight: 800,
                color: 'var(--brand-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.source.title}
            </div>
            <div
              style={{
                fontSize: '0.72rem',
                color: 'var(--brand-text-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                marginTop: '0.15rem',
              }}
            >
              {nowPlayingByStream[Number(item.streamId)]
                ? `${nowPlayingByStream[Number(item.streamId)]?.startLabel} • ${nowPlayingByStream[Number(item.streamId)]?.title}`
                : 'Zapping ao vivo'}
            </div>
          </div>

          <div style={{ minWidth: 0, textAlign: 'right', opacity: 0.68 }}>
            <div style={{ fontSize: '0.68rem', color: 'var(--brand-text-secondary)', fontWeight: 700 }}>
              PRÓXIMO ▼
            </div>
            <div
              style={{
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {nextChannel?.name || '—'}
            </div>
          </div>
        </div>
      )}

      {/* Indicador de carregamento / buffering / Smart Reconnect */}
      {(snapshot?.status === 'loading' ||
        snapshot?.status === 'buffering' ||
        snapshot?.status === 'reconnecting') && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            padding: '0.9rem 1.65rem',
            borderRadius: '999px',
            backgroundColor: 'var(--glass-bg-strong, rgba(17, 19, 26, 0.88))',
            backdropFilter: 'blur(var(--glass-blur, 14px))',
            border: '1px solid var(--glass-border, var(--brand-border))',
            color: 'var(--brand-primary)',
            fontWeight: 700,
            fontSize: 'var(--text-sm)',
          }}
        >
          {snapshot.status === 'loading'
            ? 'Conectando ao stream...'
            : snapshot.status === 'reconnecting'
              ? `Reconectando automaticamente (${snapshot.reconnectAttempt || 1}/5)...`
              : 'Carregando buffer...'}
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
          zIndex: 5,
          pointerEvents: osdVisible || showChannelDrawer || showTracksPanel ? 'auto' : 'none',
          opacity: osdVisible || showChannelDrawer || showTracksPanel ? 1 : 0,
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
              {snapshot?.health && (
                <button
                  type="button"
                  data-player-control="true"
                  className="tv-focusable"
                  title="Ver informações técnicas do stream"
                  onClick={() => setShowTechInfo((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.25rem 0.65rem',
                    borderRadius: '999px',
                    border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.2))',
                    background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.78))',
                    color: 'var(--brand-text-primary)',
                    fontSize: 'var(--text-xs)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: HEALTH_META[snapshot.health.level].color,
                      boxShadow: `0 0 8px ${HEALTH_META[snapshot.health.level].color}`,
                    }}
                  />
                  <span>{HEALTH_META[snapshot.health.level].label}</span>
                  {snapshot.health.height > 0 && (
                    <span style={{ color: 'var(--brand-text-secondary)', fontWeight: 600 }}>
                      {snapshot.health.height}p
                    </span>
                  )}
                </button>
              )}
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
            {showTechInfo && snapshot?.health && (
              <div
                data-player-control="true"
                style={{
                  marginTop: '0.55rem',
                  display: 'inline-flex',
                  flexWrap: 'wrap',
                  gap: '0.65rem',
                  padding: '0.55rem 0.85rem',
                  borderRadius: '14px',
                  background: 'var(--liquid-glass-bg-strong, rgba(14, 17, 24, 0.88))',
                  backdropFilter: 'var(--liquid-glass-blur, blur(20px))',
                  border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.18))',
                  fontSize: '0.74rem',
                  color: 'var(--brand-text-secondary)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span>
                  <strong style={{ color: 'var(--brand-text-primary)' }}>Resolução:</strong>{' '}
                  {snapshot.health.width > 0
                    ? `${snapshot.health.width}x${snapshot.health.height}`
                    : 'Auto'}
                </span>
                <span>
                  <strong style={{ color: 'var(--brand-text-primary)' }}>FPS:</strong>{' '}
                  {snapshot.health.fps > 0 ? snapshot.health.fps : '—'}
                </span>
                <span>
                  <strong style={{ color: 'var(--brand-text-primary)' }}>Bitrate:</strong>{' '}
                  {snapshot.health.bitrateKbps > 0 ? `${snapshot.health.bitrateKbps} kbps` : '—'}
                </span>
                <span>
                  <strong style={{ color: 'var(--brand-text-primary)' }}>Buffer:</strong>{' '}
                  {snapshot.health.bufferAheadSec.toFixed(1)}s
                </span>
                <span>
                  <strong style={{ color: 'var(--brand-text-primary)' }}>Drops:</strong>{' '}
                  {snapshot.health.droppedFrames}
                </span>
              </div>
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
            {item.contentType === 'live' && !isNativeSurface && onOpenMultiView && (
              <button
                type="button"
                aria-label="Abrir modo Multi-Tela"
                className="tv-focusable"
                onClick={onOpenMultiView}
                style={secondaryBtnStyle}
              >
                ⊞ Multi-Tela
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

        {/* Painel Completo de Configurações / Faixas (Velocidade, Proporção, Qualidade, Áudio, Legendas) */}
        {showTracksPanel && (
          <div
            data-player-control="true"
            role="dialog"
            aria-label="Configurações do player"
            style={{
              alignSelf: 'flex-end',
              width: 'min(100%, 500px)',
              maxHeight: '55dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              padding: '1.15rem',
              borderRadius: '20px',
              background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.92))',
              backdropFilter: 'var(--liquid-glass-blur, blur(28px) saturate(185%))',
              border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
              boxShadow: 'var(--liquid-glass-shadow, 0 20px 48px rgba(0, 0, 0, 0.7))',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: 'var(--text-base)', fontWeight: 800, letterSpacing: '-0.02em' }}>
                ⚙ Ajustes de Reprodução
              </span>
              <button
                type="button"
                aria-label="Fechar ajustes do player"
                className="tv-focusable"
                onClick={() => {
                  setShowTracksPanel(false);
                  revealOsd();
                }}
                style={{
                  ...secondaryBtnStyle,
                  minWidth: '44px',
                  padding: '0.5rem 0.85rem',
                }}
              >
                ✕
              </button>
            </div>

            {/* Velocidade (apenas VOD/Séries) */}
            {!item.source.isLive && (
              <div>
                <div style={panelSectionLabelStyle}>Velocidade</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {PLAYBACK_RATES.map((rate) => {
                    const active = Math.abs(currentPlaybackRate - rate) < 0.01;
                    return (
                      <button
                        key={rate}
                        type="button"
                        className="tv-focusable"
                        onClick={() => adapterRef.current?.setPlaybackRate(rate)}
                        style={active ? primaryBtnStyle : secondaryBtnStyle}
                      >
                        {rate}x
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Proporção da Tela */}
            <div>
              <div style={panelSectionLabelStyle}>Proporção da Tela</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {ASPECT_MODES.map(({ mode, label }) => {
                  const active = currentAspectMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      className="tv-focusable"
                      onClick={() => adapterRef.current?.setAspectMode(mode)}
                      style={active ? primaryBtnStyle : secondaryBtnStyle}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Qualidade */}
            <div>
              <div style={panelSectionLabelStyle}>Qualidade</div>
              {snapshot && snapshot.qualityLevels.length > 0 ? (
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
              ) : (
                <span style={statusPillStyle}>Original (Stream direto)</span>
              )}
            </div>

            {/* Áudio */}
            <div>
              <div style={panelSectionLabelStyle}>Áudio</div>
              {snapshot && snapshot.audioTracks.length > 0 ? (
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
              ) : (
                <span style={statusPillStyle}>Áudio padrão do vídeo</span>
              )}
            </div>

            {/* Legendas */}
            <div>
              <div style={panelSectionLabelStyle}>Legendas</div>
              {snapshot && snapshot.subtitleTracks.length > 0 ? (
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
              ) : (
                <span style={statusPillStyle}>Nenhuma faixa de legenda embutida</span>
              )}
            </div>

            {/* Extras (Modo Ambiente e Info Técnica) */}
            <div>
              <div style={panelSectionLabelStyle}>Recursos Avançados</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {!isNativeSurface && (
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => setAmbientGlowEnabled((v) => !v)}
                    style={ambientGlowEnabled ? primaryBtnStyle : secondaryBtnStyle}
                  >
                    {ambientGlowEnabled ? '✦ Ambient Glow: Ligado' : '✦ Ambient Glow: Desligado'}
                  </button>
                )}
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => setShowTechInfo((v) => !v)}
                  style={showTechInfo ? primaryBtnStyle : secondaryBtnStyle}
                >
                  {showTechInfo ? '📊 Info Técnica: Visível' : '📊 Info Técnica'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cápsula OSD Inferior (Apple Liquid Glass) */}
        <div
          data-player-control="true"
          className="atelier-capsule-osd"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem',
            padding: '0.85rem 1.15rem',
            borderRadius: '22px',
            background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.84))',
            backdropFilter: 'var(--liquid-glass-blur, blur(28px) saturate(185%))',
            border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
            boxShadow: 'var(--liquid-glass-shadow, 0 16px 40px rgba(0, 0, 0, 0.55))',
          }}
        >
          {!item.source.isLive && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span
                style={{
                  fontSize: 'var(--text-xs)',
                  minWidth: '3.6rem',
                  color: scrubTime !== null ? 'var(--brand-primary)' : 'var(--brand-text-secondary)',
                  fontWeight: scrubTime !== null ? 800 : 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatTime(displayTimeSec)}
              </span>

              <input
                type="range"
                aria-label="Linha do tempo da reprodução"
                min={0}
                max={maxScrubSec}
                step={1}
                disabled={durationSec <= 0}
                value={clampedDisplayTime}
                className="tv-focusable"
                onPointerDown={() => {
                  isScrubbingRef.current = true;
                  clearHideTimer();
                }}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  if (isScrubbingRef.current) {
                    setScrubTime(val);
                  } else {
                    adapterRef.current?.seek(val);
                    revealOsd();
                  }
                }}
                onPointerUp={(e) => {
                  if (isScrubbingRef.current) {
                    commitScrub(Number(e.currentTarget.value));
                  }
                }}
                onPointerCancel={(e) => {
                  if (isScrubbingRef.current) {
                    commitScrub(Number(e.currentTarget.value));
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    commitScrub(Number(e.currentTarget.value));
                  }
                }}
                style={{
                  flex: 1,
                  height: '28px',
                  cursor: durationSec > 0 ? 'pointer' : 'default',
                  accentColor: 'var(--brand-primary)',
                  background: `linear-gradient(to right, var(--brand-primary) 0%, var(--brand-primary) ${progressPercent}%, rgba(255, 255, 255, 0.22) ${progressPercent}%, rgba(255, 255, 255, 0.22) 100%)`,
                  borderRadius: '999px',
                  touchAction: 'none',
                }}
              />

              <span
                style={{
                  fontSize: 'var(--text-xs)',
                  minWidth: '3.6rem',
                  textAlign: 'right',
                  color: 'var(--brand-text-secondary)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatTime(durationSec)}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.55rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="tv-focusable" onClick={handleTogglePlay} style={primaryBtnStyle}>
                {snapshot?.status === 'playing' ? '⏸ Pausar' : '▶ Reproduzir'}
              </button>

              {item.source.isLive && canShowQuickChannels && quickChannels.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Canal anterior"
                    className="tv-focusable"
                    onClick={() => triggerZapping(-1)}
                    style={secondaryBtnStyle}
                  >
                    ▲ Anterior
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo canal"
                    className="tv-focusable"
                    onClick={() => triggerZapping(1)}
                    style={secondaryBtnStyle}
                  >
                    ▼ Próximo
                  </button>
                </>
              )}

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

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {!isNativeSurface && (
                <button
                  type="button"
                  aria-label={isFullscreen ? 'Sair da tela cheia' : 'Expandir tela cheia'}
                  className="tv-focusable"
                  onClick={toggleBrowserFullscreen}
                  style={secondaryBtnStyle}
                >
                  {isFullscreen ? '🗗 Normal' : '⛶ Tela Cheia'}
                </button>
              )}

              <button
                type="button"
                aria-label="Ajustes de velocidade, proporção, áudio e legendas"
                className="tv-focusable"
                onClick={() => {
                  setShowChannelDrawer(false);
                  setShowTracksPanel((v) => !v);
                }}
                style={showTracksPanel ? primaryBtnStyle : secondaryBtnStyle}
              >
                ⚙ Ajustes
              </button>
            </div>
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
                      {ch.num != null ? `${ch.num}. ` : ''}
                      {ch.name || 'Canal sem nome'}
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

const panelSectionLabelStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--brand-text-secondary)',
  fontWeight: 700,
  marginBottom: '0.45rem',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};

const statusPillStyle: React.CSSProperties = {
  display: 'inline-block',
  padding: '0.45rem 0.85rem',
  borderRadius: '999px',
  backgroundColor: 'rgba(255, 255, 255, 0.05)',
  border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.1))',
  color: 'var(--brand-text-secondary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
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
  border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
  background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.78))',
  backdropFilter: 'var(--liquid-glass-blur, blur(24px) saturate(180%))',
  boxShadow: 'var(--liquid-glass-highlight, inset 0 1px 0 rgba(255, 255, 255, 0.3))',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
