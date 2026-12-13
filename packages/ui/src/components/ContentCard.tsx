import React, { useEffect, useState } from 'react';

export interface ContentCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl?: string;
  aspect?: 'landscape' | 'poster';
  progressPercent?: number;
  isFavorite?: boolean;
  onSelect?: () => void;
  onFocusCard?: () => void;
}

const IMAGE_TIMEOUT_MS = 8000;

export const ContentCard: React.FC<ContentCardProps> = React.memo(
  ({
    title,
    subtitle,
    badge,
    imageUrl,
    aspect = 'landscape',
    progressPercent,
    isFavorite = false,
    onSelect,
    onFocusCard,
  }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const [imgLoaded, setImgLoaded] = useState(false);

    useEffect(() => {
      setImgFailed(false);
      setImgLoaded(false);
    }, [imageUrl]);

    // Fallback automático caso a capa demore demais para responder
    useEffect(() => {
      if (!imageUrl || imgLoaded || imgFailed) return;
      const timer = window.setTimeout(() => {
        setImgFailed(true);
      }, IMAGE_TIMEOUT_MS);
      return () => window.clearTimeout(timer);
    }, [imageUrl, imgLoaded, imgFailed]);

    const ratio = aspect === 'landscape' ? '16 / 9' : '2 / 3';
    const showImage = Boolean(imageUrl && !imgFailed);

    return (
      <button
        type="button"
        tabIndex={0}
        onClick={onSelect}
        onFocus={onFocusCard}
        className="tv-focusable atelier-card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--brand-surface)',
          border: '1px solid var(--brand-border)',
          borderRadius: 'var(--card-radius)',
          overflow: 'hidden',
          cursor: 'pointer',
          textAlign: 'left',
          width: '100%',
          minWidth: 0,
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: ratio,
            background:
              'linear-gradient(155deg, var(--brand-surface-elevated) 0%, var(--brand-bg) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {/* Skeleton leve (apenas opacity acelerada por GPU) enquanto carrega a capa */}
          {showImage && !imgLoaded && (
            <div
              aria-hidden="true"
              className="skeleton-pulse"
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)',
              }}
            />
          )}

          {showImage ? (
            <img
              src={imageUrl}
              alt={title}
              loading="lazy"
              decoding="async"
              className="atelier-card-media"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgFailed(true)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: aspect === 'landscape' ? 'contain' : 'cover',
                padding: aspect === 'landscape' ? '0.65rem' : 0,
                opacity: imgLoaded ? 1 : 0,
                transition: 'opacity 180ms ease-out, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          ) : (
            <span
              style={{
                color: 'var(--brand-text-secondary)',
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                letterSpacing: '0.06em',
                opacity: 0.72,
                padding: '0 0.75rem',
                textAlign: 'center',
              }}
            >
              {aspect === 'landscape' ? 'AO VIVO' : 'SEM CAPA'}
            </span>
          )}

          {/* Vinheta sutil inferior para legibilidade */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(7,8,12,0) 58%, rgba(7,8,12,0.5) 100%)',
              pointerEvents: 'none',
            }}
          />

          {badge && (
            <span
              style={{
                position: 'absolute',
                top: '0.55rem',
                left: '0.55rem',
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                backgroundColor:
                  badge.toUpperCase() === 'AO VIVO'
                    ? 'rgba(239, 68, 68, 0.92)'
                    : 'var(--brand-primary)',
                color: badge.toUpperCase() === 'AO VIVO' ? '#FFFFFF' : '#07080C',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                letterSpacing: '0.04em',
              }}
            >
              {badge}
            </span>
          )}

          {isFavorite && (
            <span
              aria-label="Favorito"
              style={{
                position: 'absolute',
                top: '0.45rem',
                right: '0.5rem',
                width: '26px',
                height: '26px',
                borderRadius: '999px',
                backgroundColor: 'rgba(17, 19, 26, 0.78)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--brand-primary)',
                fontSize: '0.85rem',
              }}
            >
              ★
            </span>
          )}

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: '3px',
                backgroundColor: 'rgba(255, 255, 255, 0.16)',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, Math.max(0, progressPercent))}%`,
                  height: '100%',
                  backgroundColor: 'var(--brand-primary)',
                }}
              />
            </div>
          )}
        </div>

        <div style={{ padding: '0.72rem 0.85rem', width: '100%', minWidth: 0 }}>
          <div
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 700,
              color: 'var(--brand-text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              letterSpacing: '-0.01em',
            }}
          >
            {title}
          </div>
          {subtitle && (
            <div
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--brand-text-secondary)',
                marginTop: '0.2rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {subtitle}
            </div>
          )}
        </div>
      </button>
    );
  }
);
