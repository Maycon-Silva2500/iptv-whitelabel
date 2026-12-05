import React, { useEffect } from 'react';
import { useBrandTheme } from '../theme/ThemeProvider';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const { brand } = useBrandTheme();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFinish();
    }, brand.splashDurationMs);

    return () => window.clearTimeout(timer);
  }, [brand.splashDurationMs, onFinish]);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: `radial-gradient(circle at 50% 42%, var(--brand-surface-elevated) 0%, var(--brand-bg) 72%)`,
        gap: '2rem',
      }}
    >
      <div style={{ animation: 'pulseGlow 2s infinite ease-in-out' }}>
        <BrandLogo size="lg" />
      </div>

      {/* Barra de inicialização discreta */}
      <div
        style={{
          width: 'clamp(180px, 18vw, 320px)',
          height: '4px',
          borderRadius: '999px',
          backgroundColor: 'var(--brand-border)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: '45%',
            height: '100%',
            background: `linear-gradient(90deg, var(--brand-primary), var(--brand-accent))`,
            borderRadius: '999px',
            animation: 'pulseGlow 1.1s infinite alternate',
          }}
        />
      </div>

      <span
        style={{
          position: 'absolute',
          bottom: 'var(--safe-area-y)',
          fontSize: 'var(--text-xs)',
          color: 'var(--brand-text-secondary)',
        }}
      >
        v{brand.version} • Inicializando módulos de vídeo...
      </span>
    </div>
  );
};
