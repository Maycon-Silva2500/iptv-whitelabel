import React, { useState } from 'react';

export interface ContentCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl?: string;
  aspect?: 'landscape' | 'poster';
  progressPercent?: number;
  isFavorite?: boolean;
  onSelect?: () => void;
}

export const ContentCard: React.FC<ContentCardProps> = ({
  title,
  subtitle,
  badge,
  imageUrl,
  aspect = 'landscape',
  progressPercent,
  isFavorite = false,
  onSelect,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const ratio = aspect === 'landscape' ? '16 / 9' : '2 / 3';
  const showImage = Boolean(imageUrl && !imgFailed);

  return (
    <button
      type="button"
      tabIndex={0}
      onClick={onSelect}
      className="tv-focusable atelier-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--brand-surface)',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        borderRadius: 'var(--card-radius)',
        overflow: 'hidden',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
        minWidth: 0,
        boxShadow:
          '0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: ratio,
          background:
            'linear-gradient(145deg, var(--brand-surface-elevated) 0%, var(--brand-bg) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {showImage ? (
          <img
            src={imageUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="atelier-card-img"
            style={{
              width: '100%',
              height: '100%',
              objectFit: aspect === 'landscape' ? 'contain' : 'cover',
              padding: aspect === 'landscape' ? '0.6rem' : 0,
            }}
          />
        ) : (
          <span
            style={{
              color: 'var(--brand-text-secondary)',
              fontSize: 'var(--text-xs)',
              letterSpacing: '0.06em',
              opacity: 0.7,
              padding: '0 0.75rem',
              textAlign: 'center',
            }}
          >
            {aspect === 'landscape' ? 'TV AO VIVO' : 'SEM CAPA'}
          </span>
        )}

        {/* Vinheta sutil inferior para leitura limpa */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(7,8,12,0) 58%, rgba(7,8,12,0.52) 100%)',
            pointerEvents: 'none',
          }}
        />

        {badge && (
          <span
            style={{
              position: 'absolute',
              top: '0.5rem',
              left: '0.5rem',
              padding: '0.18rem 0.5rem',
              borderRadius: '6px',
              backgroundColor: 'var(--brand-primary)',
              color: '#07080C',
              fontWeight: 800,
              fontSize: 'var(--text-xs)',
              letterSpacing: '0.03em',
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
              color: 'var(--brand-primary)',
              fontSize: 'var(--text-sm)',
              backgroundColor: 'rgba(7, 8, 12, 0.65)',
              backdropFilter: 'blur(8px)',
              borderRadius: '999px',
              width: '1.75em',
              height: '1.75em',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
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

      <div
        style={{
          padding: '0.68rem 0.8rem',
          width: '100%',
          minWidth: 0,
          background: 'linear-gradient(180deg, rgba(17,19,26,0.92) 0%, var(--brand-surface) 100%)',
        }}
      >
        <div
          style={{
            fontSize: 'var(--text-sm)',
            fontWeight: 700,
            letterSpacing: '-0.015em',
            color: 'var(--brand-text-primary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--brand-text-secondary)',
              marginTop: '0.18rem',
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
};
