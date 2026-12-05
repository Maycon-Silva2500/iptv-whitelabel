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
      className="tv-focusable"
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
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: ratio,
          background:
            'linear-gradient(135deg, var(--brand-surface-elevated) 0%, var(--brand-bg) 100%)',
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
              opacity: 0.75,
              padding: '0 0.75rem',
              textAlign: 'center',
            }}
          >
            {aspect === 'landscape' ? 'TV AO VIVO' : 'SEM CAPA'}
          </span>
        )}

        {badge && (
          <span
            style={{
              position: 'absolute',
              top: '0.55rem',
              left: '0.55rem',
              padding: '0.18rem 0.5rem',
              borderRadius: '6px',
              backgroundColor: 'var(--brand-primary)',
              color: '#05080F',
              fontWeight: 800,
              fontSize: 'var(--text-xs)',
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
              top: '0.5rem',
              right: '0.55rem',
              color: '#FBBF24',
              fontSize: 'var(--text-sm)',
              textShadow: '0 2px 6px rgba(0,0,0,0.8)',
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
              height: '4px',
              backgroundColor: 'rgba(255,255,255,0.18)',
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

      <div style={{ padding: '0.7rem 0.85rem' }}>
        <div
          style={{
            fontSize: 'var(--text-sm)',
            fontWeight: 700,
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
};
