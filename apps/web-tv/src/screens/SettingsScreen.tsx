import React, { useEffect, useRef, useState } from 'react';
import { XtreamAuthResponse } from '@iptv/core';
import { detectRuntimePlatform } from '@iptv/player-engine';
import { useBrandTheme } from '@iptv/ui';

interface SettingsScreenProps {
  authInfo: XtreamAuthResponse;
  serverOrigin: string;
  viewportInfo: string;
  onReplaySplash: () => void;
  onClearCache: () => void;
  onLogout: () => void;
}

const COLOR_PRESETS = [
  {
    name: 'Champagne Gold',
    primary: '#E5B869',
    primaryHover: '#F2CD8A',
    accent: '#7C5CFF',
    focusRing: '#E5B869',
  },
  {
    name: 'Ciano',
    primary: '#00E5FF',
    primaryHover: '#33ECFF',
    accent: '#7C4DFF',
    focusRing: '#00E5FF',
  },
  {
    name: 'Esmeralda',
    primary: '#10B981',
    primaryHover: '#34D399',
    accent: '#059669',
    focusRing: '#10B981',
  },
  {
    name: 'Coral Volt',
    primary: '#FF5C35',
    primaryHover: '#FF7857',
    accent: '#A78BFA',
    focusRing: '#FF5C35',
  },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  authInfo,
  serverOrigin,
  viewportInfo,
  onReplaySplash,
  onClearCache,
  onLogout,
}) => {
  const { brand, updateBrand, updatePalette, resetBrand } = useBrandTheme();
  const [cacheCleared, setCacheCleared] = useState(false);
  const cacheTimerRef = useRef<number | null>(null);
  const platform = detectRuntimePlatform();

  useEffect(() => {
    return () => {
      if (cacheTimerRef.current !== null) {
        window.clearTimeout(cacheTimerRef.current);
      }
    };
  }, []);

  const userInfo = authInfo?.user_info;
  const expTimestamp = userInfo?.exp_date
    ? Number(userInfo.exp_date) * 1000
    : null;
  const expLabel =
    expTimestamp && Number.isFinite(expTimestamp)
      ? new Date(expTimestamp).toLocaleDateString('pt-BR')
      : 'Ilimitado';

  const handleClearCache = () => {
    onClearCache();
    setCacheCleared(true);
    if (cacheTimerRef.current !== null) {
      window.clearTimeout(cacheTimerRef.current);
    }
    cacheTimerRef.current = window.setTimeout(() => setCacheCleared(false), 2500);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
          Configurações
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Plataforma detectada: <strong>{platform}</strong> • Resolução: <strong>{viewportInfo}</strong>
        </p>
      </header>

      {/* Card 1: Identidade Visual White-Label */}
      <section className="atelier-glass-card" style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={cardTitleStyle}>Identidade Visual White-Label</h2>
          <span style={subtleBadgeStyle}>Sem Rebuild</span>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Nome do Aplicativo
          <input
            type="text"
            value={brand.appName}
            onChange={(e) => updateBrand({ appName: e.target.value })}
            className="tv-focusable"
            style={{
              width: 'min(100%, 420px)',
              minHeight: '44px',
              padding: '0.65rem 1rem',
              borderRadius: '10px',
              border: '1px solid var(--glass-border, var(--brand-border))',
              backgroundColor: 'rgba(7, 8, 12, 0.55)',
              color: 'var(--brand-text-primary)',
              fontSize: 'max(16px, var(--text-sm))',
            }}
          />
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            Paleta de Destaque
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
            {COLOR_PRESETS.map((preset) => {
              const active = brand.palette.primary.toLowerCase() === preset.primary.toLowerCase();
              return (
                <button
                  key={preset.name}
                  type="button"
                  className="tv-focusable"
                  onClick={() =>
                    updatePalette({
                      primary: preset.primary,
                      primaryHover: preset.primaryHover,
                      accent: preset.accent,
                      focusRing: preset.focusRing,
                    })
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    padding: '0.65rem 1.05rem',
                    minHeight: '44px',
                    borderRadius: '999px',
                    border: active
                      ? `1.5px solid ${preset.primary}`
                      : '1px solid var(--glass-border, var(--brand-border))',
                    backgroundColor: active ? 'rgba(255, 255, 255, 0.1)' : 'rgba(7, 8, 12, 0.45)',
                    color: 'var(--brand-text-primary)',
                    fontWeight: active ? 800 : 600,
                    fontSize: 'var(--text-xs)',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      width: '12px',
                      height: '12px',
                      borderRadius: '999px',
                      backgroundColor: preset.primary,
                      flexShrink: 0,
                    }}
                  />
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => {
              resetBrand();
              onReplaySplash();
            }}
            style={secondaryBtnStyle}
          >
            ↺ Resetar & Rever Splash
          </button>
        </div>
      </section>

      {/* Card 2: Conta Xtream Codes */}
      <section className="atelier-glass-card" style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={cardTitleStyle}>Conta Xtream Codes</h2>
          <span style={securityBadgeStyle}>AES-GCM 256-bit</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.85rem',
          }}
        >
          <div style={infoTileStyle}>
            <span style={infoLabelStyle}>Servidor</span>
            <strong style={infoValueStyle}>{serverOrigin}</strong>
          </div>
          <div style={infoTileStyle}>
            <span style={infoLabelStyle}>Status</span>
            <strong style={{ ...infoValueStyle, color: 'var(--brand-success)' }}>
              {userInfo?.status || 'Ativo'}
            </strong>
          </div>
          <div style={infoTileStyle}>
            <span style={infoLabelStyle}>Validade</span>
            <strong style={infoValueStyle}>{expLabel}</strong>
          </div>
          <div style={infoTileStyle}>
            <span style={infoLabelStyle}>Conexões</span>
            <strong style={infoValueStyle}>
              {userInfo?.active_cons ?? '0'} / {userInfo?.max_connections ?? '1'}
            </strong>
          </div>
        </div>
      </section>

      {/* Card 3: Sistema & Memória */}
      <section className="atelier-glass-card" style={cardStyle}>
        <h2 style={cardTitleStyle}>Sistema & Memória</h2>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', lineHeight: 1.5 }}>
          Limpe o cache local de categorias e EPG para forçar uma nova sincronização com o servidor, ou desconecte para apagar as credenciais salvas neste dispositivo.
        </p>

        <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={handleClearCache}
            style={secondaryBtnStyle}
          >
            {cacheCleared ? '✓ Cache Limpo' : 'Limpar Cache de Catálogo'}
          </button>
          <button
            type="button"
            className="tv-focusable"
            onClick={onLogout}
            style={{
              ...secondaryBtnStyle,
              borderColor: 'rgba(239, 68, 68, 0.5)',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              color: '#FCA5A5',
            }}
          >
            Desconectar & Apagar Credenciais
          </button>
        </div>
      </section>
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
  backdropFilter: 'blur(var(--glass-blur, 18px))',
  border: '1px solid var(--glass-border, var(--brand-border))',
  borderRadius: 'var(--card-radius)',
  padding: 'clamp(1.15rem, 2vw, 1.65rem)',
  display: 'flex',
  flexDirection: 'column',
  gap: '1.1rem',
};

const cardTitleStyle: React.CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 800,
  letterSpacing: '-0.02em',
};

const subtleBadgeStyle: React.CSSProperties = {
  padding: '0.25rem 0.7rem',
  borderRadius: '999px',
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid var(--glass-border, var(--brand-border))',
  color: 'var(--brand-text-secondary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
};

const securityBadgeStyle: React.CSSProperties = {
  padding: '0.25rem 0.75rem',
  borderRadius: '999px',
  backgroundColor: 'rgba(16, 185, 129, 0.14)',
  border: '1px solid rgba(16, 185, 129, 0.42)',
  color: '#6EE7B7',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
};

const infoTileStyle: React.CSSProperties = {
  padding: '0.8rem 0.95rem',
  borderRadius: '10px',
  backgroundColor: 'rgba(7, 8, 12, 0.45)',
  border: '1px solid var(--glass-border, var(--brand-border))',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.25rem',
  minWidth: 0,
};

const infoLabelStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--brand-text-secondary)',
};

const infoValueStyle: React.CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--brand-text-primary)',
  fontWeight: 700,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.68rem 1.2rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--glass-border, var(--brand-border))',
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};
