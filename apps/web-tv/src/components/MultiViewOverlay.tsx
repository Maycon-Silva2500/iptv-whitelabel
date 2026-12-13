import React, { useEffect, useRef, useState } from 'react';
import { XtreamCodesClient, XtreamLiveStream } from '@iptv/core';
import { WebHlsAdapter } from '@iptv/player-engine';

interface MultiViewOverlayProps {
  client: XtreamCodesClient;
  channels: XtreamLiveStream[];
  initialChannel?: XtreamLiveStream;
  onExpandChannel: (channel: XtreamLiveStream) => void;
  onClose: () => void;
}

interface MosaicTileProps {
  streamUrl: string;
  channel: XtreamLiveStream;
  isAudioActive: boolean;
  onSelectAudio: () => void;
  onChangeChannel: () => void;
  onExpand: () => void;
}

const MosaicTile: React.FC<MosaicTileProps> = React.memo(
  ({ streamUrl, channel, isAudioActive, onSelectAudio, onChangeChannel, onExpand }) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const adapterRef = useRef<WebHlsAdapter | null>(null);
    const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');

    useEffect(() => {
      const videoEl = videoRef.current;
      if (!videoEl) return;

      const adapter = new WebHlsAdapter();
      adapterRef.current = adapter;
      adapter.attach(videoEl);
      videoEl.muted = !isAudioActive;

      const unsub = adapter.subscribe((snap) => {
        const next =
          snap.status === 'playing' ? 'playing' : snap.status === 'error' ? 'error' : 'loading';
        setStatus((prev) => (prev === next ? prev : next));
      });

      void adapter.load({
        url: streamUrl,
        title: channel.name || 'Canal',
        isLive: true,
        poster: channel.stream_icon || undefined,
      });

      return () => {
        unsub();
        adapter.destroy();
        adapterRef.current = null;
      };
    }, [streamUrl]);

    useEffect(() => {
      if (videoRef.current) {
        videoRef.current.muted = !isAudioActive;
      }
      adapterRef.current?.setMuted(!isAudioActive);
    }, [isAudioActive]);

    return (
      <div
        onClick={onSelectAudio}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: '180px',
          borderRadius: '14px',
          overflow: 'hidden',
          backgroundColor: '#05060A',
          border: isAudioActive
            ? '2px solid var(--brand-primary)'
            : '1px solid rgba(255, 255, 255, 0.14)',
          cursor: 'pointer',
        }}
      >
        <video
          ref={videoRef}
          muted={!isAudioActive}
          playsInline
          autoPlay
          style={{ width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000' }}
        />

        {status === 'loading' && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '0.4rem 0.9rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(11, 13, 19, 0.8)',
              color: 'var(--brand-primary)',
              fontSize: 'var(--text-xs)',
              fontWeight: 700,
            }}
          >
            Conectando...
          </div>
        )}

        {status === 'error' && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '0.5rem 0.9rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(127, 29, 29, 0.85)',
              color: '#FCA5A5',
              fontSize: 'var(--text-xs)',
              fontWeight: 700,
            }}
          >
            Stream indisponível
          </div>
        )}

        {/* Barra superior do quadrante */}
        <div
          style={{
            position: 'absolute',
            top: '0.5rem',
            left: '0.5rem',
            right: '0.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <span
            style={{
              padding: '0.25rem 0.65rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(11, 13, 19, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: '#F5F5F7',
              fontSize: 'var(--text-xs)',
              fontWeight: 700,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {isAudioActive ? '🔊 ' : '🔇 '}
            {channel.name}
          </span>

          <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
            <button
              type="button"
              className="tv-focusable"
              onClick={(e) => {
                e.stopPropagation();
                onChangeChannel();
              }}
              style={tileBtnStyle}
            >
              ⇄ Trocar
            </button>
            <button
              type="button"
              className="tv-focusable"
              onClick={(e) => {
                e.stopPropagation();
                onExpand();
              }}
              style={tilePrimaryBtnStyle}
            >
              ⛶
            </button>
          </div>
        </div>
      </div>
    );
  }
);

export const MultiViewOverlay: React.FC<MultiViewOverlayProps> = ({
  client,
  channels,
  initialChannel,
  onExpandChannel,
  onClose,
}) => {
  const [slotCount, setSlotCount] = useState<2 | 4>(2);
  const [activeAudioSlot, setActiveAudioSlot] = useState(0);
  const [pickingSlot, setPickingSlot] = useState<number | null>(null);
  const [slots, setSlots] = useState<XtreamLiveStream[]>(() => {
    const base: XtreamLiveStream[] = [];
    if (initialChannel) base.push(initialChannel);
    for (const ch of channels) {
      if (base.length >= 4) break;
      if (!base.some((b) => b.stream_id === ch.stream_id)) {
        base.push(ch);
      }
    }
    return base;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (pickingSlot !== null) {
          setPickingSlot(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pickingSlot, onClose]);

  const visibleSlots = slots.slice(0, slotCount);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9200,
        backgroundColor: '#05060A',
        display: 'flex',
        flexDirection: 'column',
        padding: '0.75rem',
        gap: '0.65rem',
      }}
    >
      {/* Cabeçalho do Mosaico */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <strong style={{ color: '#F5F5F7', fontSize: 'var(--text-base)' }}>
            ⊞ Modo Multi-Tela (Mosaico)
          </strong>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            Toque em uma tela para ativar o áudio
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setSlotCount(2)}
            style={slotCount === 2 ? tilePrimaryBtnStyle : tileBtnStyle}
          >
            2 Telas
          </button>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setSlotCount(4)}
            style={slotCount === 4 ? tilePrimaryBtnStyle : tileBtnStyle}
          >
            4 Telas
          </button>
          <button type="button" className="tv-focusable" onClick={onClose} style={tileBtnStyle}>
            ✕ Fechar
          </button>
        </div>
      </div>

      {/* Grade 2 ou 4 Streams */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gridTemplateRows: slotCount === 4 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
          gap: '0.65rem',
        }}
      >
        {visibleSlots.map((ch, idx) => (
          <MosaicTile
            key={`slot-${idx}-${ch.stream_id}`}
            streamUrl={client.buildLiveStreamUrl(ch.stream_id, 'm3u8')}
            channel={ch}
            isAudioActive={activeAudioSlot === idx}
            onSelectAudio={() => setActiveAudioSlot(idx)}
            onChangeChannel={() => setPickingSlot(idx)}
            onExpand={() => onExpandChannel(ch)}
          />
        ))}
      </div>

      {/* Seletor rápido de canal para o quadrante escolhido */}
      {pickingSlot !== null && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickingSlot(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9300,
            backgroundColor: 'rgba(5, 7, 14, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            className="atelier-glass-card"
            style={{
              width: 'min(100%, 480px)',
              maxHeight: '75dvh',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 'var(--text-base)' }}>
                Escolher Canal — Tela #{pickingSlot + 1}
              </strong>
              <button type="button" className="tv-focusable" onClick={() => setPickingSlot(null)} style={tileBtnStyle}>
                ✕
              </button>
            </div>
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {channels.slice(0, 80).map((ch) => (
                <button
                  key={ch.stream_id}
                  type="button"
                  className="tv-focusable"
                  onClick={() => {
                    setSlots((prev) => {
                      const next = [...prev];
                      next[pickingSlot] = ch;
                      return next;
                    });
                    setPickingSlot(null);
                  }}
                  style={{
                    padding: '0.65rem 0.9rem',
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: '1px solid var(--brand-border)',
                    backgroundColor: 'var(--brand-surface-elevated)',
                    color: 'var(--brand-text-primary)',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 600,
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  {ch.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const tileBtnStyle: React.CSSProperties = {
  minHeight: '36px',
  padding: '0 0.7rem',
  borderRadius: '999px',
  border: '1px solid rgba(255, 255, 255, 0.25)',
  backgroundColor: 'rgba(11, 13, 19, 0.82)',
  color: '#F5F5F7',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  cursor: 'pointer',
};

const tilePrimaryBtnStyle: React.CSSProperties = {
  ...tileBtnStyle,
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
};
