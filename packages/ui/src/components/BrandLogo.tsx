import React, { useId } from 'react';
import { useBrandTheme } from '../theme/ThemeProvider';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  hideWordmark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', hideWordmark = false }) => {
  const { brand } = useBrandTheme();
  const uid = useId().replace(/:/g, '');
  const gradId = `brandGrad-${uid}`;
  const facetId = `brandFacet-${uid}`;

  const iconSizes = {
    sm: 'clamp(28px, 2.2vw, 44px)',
    md: 'clamp(36px, 2.8vw, 56px)',
    lg: 'clamp(64px, 5vw, 110px)',
  };

  const titleSizes = {
    sm: 'var(--text-base)',
    md: 'var(--text-lg)',
    lg: 'var(--text-2xl)',
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.75em' }}>
      {/* Logotipo vetorial 100% próprio, livre de marcas de terceiros */}
      <svg
        width={iconSizes[size]}
        height={iconSizes[size]}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={brand.palette.primaryHover} />
            <stop offset="55%" stopColor={brand.palette.primary} />
            <stop offset="100%" stopColor={brand.palette.accent} />
          </linearGradient>
          <linearGradient id={facetId} x1="20" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF2CC" />
            <stop offset="100%" stopColor={brand.palette.primary} />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill="#0B0D14" stroke={`url(#${gradId})`} strokeWidth="2.4" />
        {brand.logo.symbolVariant === 'prism' && (
          <>
            <polygon
              points="32,11 52,32 32,53 12,32"
              fill={`url(#${gradId})`}
              fillOpacity="0.14"
              stroke={`url(#${gradId})`}
              strokeWidth="1.6"
            />
            <path d="M26 21.5L44 32L26 42.5V21.5Z" fill={`url(#${facetId})`} />
            <path d="M26 21.5L35 32L26 42.5" fill="#07080C" fillOpacity="0.24" />
          </>
        )}
        {brand.logo.symbolVariant === 'wave' && (
          <path
            d="M16 36C21 24 27 42 32 30C37 18 43 40 48 28"
            stroke={`url(#${gradId})`}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}
        {brand.logo.symbolVariant === 'pulse' && (
          <>
            <circle cx="32" cy="32" r="8" fill={`url(#${gradId})`} />
            <circle cx="32" cy="32" r="16" stroke={`url(#${gradId})`} strokeWidth="2.5" strokeDasharray="6 4" />
          </>
        )}
      </svg>

      {brand.logo.showWordmark && !hideWordmark && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
          <span
            style={{
              fontSize: titleSizes[size],
              fontWeight: 800,
              letterSpacing: '0.04em',
              color: 'var(--brand-text-primary)',
            }}
          >
            {brand.appName}
          </span>
          {size === 'lg' && (
            <span
              style={{
                fontSize: 'var(--text-sm)',
                color: 'var(--brand-text-secondary)',
                marginTop: '0.35em',
                letterSpacing: '0.02em',
              }}
            >
              {brand.tagline}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
