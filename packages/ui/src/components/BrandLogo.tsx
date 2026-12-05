import React from 'react';
import { useBrandTheme } from '../theme/ThemeProvider';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  hideWordmark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', hideWordmark = false }) => {
  const { brand } = useBrandTheme();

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
          <linearGradient id="brandGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={brand.palette.primary} />
            <stop offset="100%" stopColor={brand.palette.accent} />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#brandGrad)" fillOpacity="0.16" />
        <rect x="4" y="4" width="56" height="56" rx="16" stroke="url(#brandGrad)" strokeWidth="3" />
        {brand.logo.symbolVariant === 'prism' && (
          <path d="M25 20L46 32L25 44V20Z" fill="url(#brandGrad)" />
        )}
        {brand.logo.symbolVariant === 'wave' && (
          <path
            d="M16 36C21 24 27 42 32 30C37 18 43 40 48 28"
            stroke="url(#brandGrad)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}
        {brand.logo.symbolVariant === 'pulse' && (
          <>
            <circle cx="32" cy="32" r="8" fill="url(#brandGrad)" />
            <circle cx="32" cy="32" r="16" stroke="url(#brandGrad)" strokeWidth="2.5" strokeDasharray="6 4" />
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
