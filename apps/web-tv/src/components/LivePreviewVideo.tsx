import React, { useEffect, useRef, useState } from 'react';
import {
  detectRuntimePlatform,
  WebHlsAdapter,
} from '@iptv/player-engine';

interface LivePreviewVideoProps {
  streamUrl: string | null;
  title: string;
  subtitle?: string;
  poster?: string;
  onExpandFullscreen: () => void;
}

export const LivePreviewVideo: React.FC<LivePreviewVideoProps> = React.memo(({
  streamUrl,
  title,
  subtitle,
  poster,
  onExpandFullscreen,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const adapterRef = useRef<WebHlsAdapter | null>(null);
  const [muted, setMuted] = useState(true);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');

  const platform = detectRuntimePlatform();
  // Em Android TV / Tizen o player nativo usa a superfície inteira da Activity,
  // então no preview embutido usamos pôster ao vivo + abertura instantânea em tela cheia.
  const canInlineVideo = platform !== 'android-tv' && platform !== 'tizen';

  useEffect(() => {
    if (!canInlineVideo || !streamUrl) {
      setStatus('idle');
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    const adapter = new WebHlsAdapter();
    adapterRef.current = adapter;
    adapter.attach(videoEl);
    videoEl.muted = muted;

    const unsubscribe = adapter.subscribe((snap) => {
      const nextStatus: 'idle' | 'loading' | 'playing' | 'error' =
        snap.status === 'playing'
          ? 'playing'
          : snap.status === 'error'
            ? 'error'
            : snap.status === 'loading' || snap.status === 'buffering'
              ? 'loading'
              : 'idle';
      setStatus((prev) => (prev === nextStatus ? prev : nextStatus));
    });

    setStatus('loading');
    void adapter.load({
      url: streamUrl,
      title,
      isLive: true,
      poster,
    });

    return () => {
      unsubscribe();
      adapter.destroy();
      adapterRef.current = null;
    };
  }, [canInlineVideo, streamUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
    adapterRef.current?.setMuted(muted);
  }, [muted]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16 / 9',
        borderRadius: '14px',
        overflow: 'hidden',
        backgroundColor: '#05060A',
        border: '1px solid var(--liquid-glass-border, var(--brand-border))',
        flexShrink: 0,
      }}
    >
      {canInlineVideo && streamUrl ? (
        <video
          ref={videoRef}
          muted={muted}
          playsInline
          autoPlay
          poster={poster}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
            backgroundColor: '#05060A',
          }}
        />
      ) : (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background:
              'radial-gradient(circle at 30% 30%, rgba(229, 184, 105, 0.18), transparent 60%), #090B12',
          }}
        >
          {poster ? (
            <img
              src={poster}
              alt={title}
              style={{
                maxWidth: '58%',
                maxHeight: '58%',
                objectFit: 'contain',
              }}
            />
          ) : (
            <span style={{ color: 'var(--brand-primary)', fontWeight: 800, fontSize: 'var(--text-sm)' }}>
              ◉ {title}
            </span>
          )}
        </div>
      )}

      {/* Gradiente inferior para legibilidade */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(7,8,12,0.52) 0%, rgba(7,8,12,0) 35%, rgba(7,8,12,0) 55%, rgba(7,8,12,0.88) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Badge superior esquerdo */}
      <div
        style={{
          position: 'absolute',
          top: '0.55rem',
          left: '0.6rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            padding: '0.18rem 0.55rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(239, 68, 68, 0.9)',
            color: '#fff',
            fontWeight: 800,
            fontSize: '0.68rem',
            letterSpacing: '0.05em',
          }}
        >
          ● AO VIVO
        </span>
        {canInlineVideo && status === 'loading' && (
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(7, 8, 12, 0.72)',
              color: '#F5F5F7',
              fontSize: '0.68rem',
              fontWeight: 600,
            }}
          >
            Sintonizando...
          </span>
        )}
      </div>

      {/* Barra inferior: Título + Som + Tela Cheia */}
      <div
        style={{
          position: 'absolute',
          left: '0.6rem',
          right: '0.6rem',
          bottom: '0.55rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '0.5rem',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              color: '#F5F5F7',
              fontWeight: 800,
              fontSize: 'var(--text-sm)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {title}
          </div>
          {subtitle && (
            <div
              style={{
                color: 'rgba(245, 245, 247, 0.78)',
                fontSize: 'var(--text-xs)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {subtitle}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
          {canInlineVideo && streamUrl && (
            <button
              type="button"
              aria-label={muted ? 'Ativar som do preview' : 'Silenciar preview'}
              className="tv-focusable"
              onClick={() => setMuted((m) => !m)}
              style={previewGlassBtnStyle}
            >
              {muted ? '🔇' : '🔊'}
            </button>
          )}
          <button
            type="button"
            aria-label="Abrir canal em tela cheia"
            className="tv-focusable"
            onClick={onExpandFullscreen}
            style={previewPrimaryBtnStyle}
          >
            ⛶ Tela Cheia
          </button>
        </div>
      </div>
    </div>
  );
});

const previewGlassBtnStyle: React.CSSProperties = {
  minWidth: '44px',
  minHeight: '44px',
  padding: '0 0.65rem',
  borderRadius: '999px',
  border: '1px solid rgba(255, 255, 255, 0.28)',
  backgroundColor: 'rgba(11, 13, 19, 0.76)',
  color: '#F5F5F7',
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const previewPrimaryBtnStyle: React.CSSProperties = {
  minHeight: '44px',
  padding: '0 0.9rem',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
