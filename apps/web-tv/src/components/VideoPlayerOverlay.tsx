import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  createPlayerAdapter,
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
  onClose,
  onToggleFavorite,
  onProgressSave,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null);
  const [osdVisible, setOsdVisible] = useState(true);
  const [showTracksPanel, setShowTracksPanel] = useState(false);

  const revealOsd = useCallback(() => {
    setOsdVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setOsdVisible(false);
    }, 5500);
  }, []);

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

  const isNativeSurface =
    snapshot?.platform === 'android-tv' || snapshot?.platform === 'tizen';

  return (
    <div
      ref={overlayRef}
      onMouseMove={revealOsd}
      onClick={revealOsd}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9000,
        backgroundColor: isNativeSurface ? 'transparent' : '#000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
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
            padding: '1rem 1.75rem',
            borderRadius: 'var(--card-radius)',
            backgroundColor: 'rgba(9, 11, 16, 0.85)',
            border: '1px solid var(--brand-border)',
            color: 'var(--brand-primary)',
            fontWeight: 700,
            fontSize: 'var(--text-base)',
          }}
        >
          {snapshot.status === 'loading' ? 'Conectando ao stream...' : 'Carregando buffer...'}
        </div>
      )}

      {/* Erro sanitizado (nunca exibe URL ou credenciais) */}
      {snapshot?.status === 'error' && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 'min(90vw, 520px)',
            padding: '1.5rem',
            borderRadius: 'var(--card-radius)',
            backgroundColor: 'rgba(17, 22, 34, 0.96)',
            border: '1px solid var(--brand-danger)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            textAlign: 'center',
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

      {/* OSD Superior e Inferior */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: osdVisible ? 'auto' : 'none',
          opacity: osdVisible ? 1 : 0,
          transition: 'opacity 250ms ease',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 'var(--safe-area-y) var(--safe-area-x)',
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.9) 100%)',
        }}
      >
        {/* Topo */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {item.source.isLive && (
                <span
                  style={{
                    padding: '0.2rem 0.6rem',
                    borderRadius: '6px',
                    backgroundColor: 'var(--brand-danger)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  AO VIVO
                </span>
              )}
              <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800 }}>{item.source.title}</h2>
            </div>
            {item.source.subtitle && (
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginTop: '0.25rem' }}>
                {item.source.subtitle}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
            <span
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--brand-text-secondary)',
                padding: '0.35rem 0.7rem',
                borderRadius: '6px',
                backgroundColor: 'rgba(17,22,34,0.75)',
              }}
            >
              {snapshot?.adapterName ?? 'Player'}
            </span>
            <button type="button" className="tv-focusable" onClick={onToggleFavorite} style={secondaryBtnStyle}>
              {item.isFavorite ? '★ Favorito' : '☆ Favoritar'}
            </button>
            <button type="button" className="tv-focusable" onClick={onClose} style={secondaryBtnStyle}>
              ✕ Fechar (Voltar)
            </button>
          </div>
        </div>

        {/* Painel de Faixas (Áudio / Legendas / Qualidade) */}
        {showTracksPanel && snapshot && (
          <div
            style={{
              alignSelf: 'flex-end',
              width: 'min(90vw, 480px)',
              padding: '1rem',
              borderRadius: 'var(--card-radius)',
              backgroundColor: 'rgba(17, 22, 34, 0.95)',
              border: '1px solid var(--brand-border)',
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

        {/* Controles Inferiores */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {!item.source.isLive && snapshot && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <span style={{ fontSize: 'var(--text-xs)', minWidth: '4.2rem' }}>
                {formatTime(snapshot.currentTime)}
              </span>
              <div
                style={{
                  flex: 1,
                  height: '8px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(255,255,255,0.2)',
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
              <span style={{ fontSize: 'var(--text-xs)', minWidth: '4.2rem', textAlign: 'right' }}>
                {formatTime(snapshot.duration)}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.65rem' }}>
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
              className="tv-focusable"
              onClick={() => setShowTracksPanel((v) => !v)}
              style={secondaryBtnStyle}
            >
              ⚙ Áudio / Legendas / Qualidade
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '0.6rem 1.05rem',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#05080F',
  fontWeight: 800,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.6rem 1rem',
  borderRadius: '8px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'rgba(17, 22, 34, 0.85)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};
