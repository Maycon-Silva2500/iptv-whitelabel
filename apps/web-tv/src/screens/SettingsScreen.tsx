import React from 'react';
import { detectRuntimePlatform } from '@iptv/player-engine';
import { useBrandTheme } from '@iptv/ui';

interface SettingsScreenProps {
  serverOrigin: string;
  viewportInfo: string;
  onReplaySplash: () => void;
  onClearCache: () => void;
  onLogout: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  serverOrigin,
  viewportInfo,
  onReplaySplash,
  onClearCache,
  onLogout,
}) => {
  const { brand, updateBrand, updatePalette, resetBrand } = useBrandTheme();
  const platform = detectRuntimePlatform();

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>
          Identidade Visual & Configurações
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Plataforma detectada: <strong>{platform}</strong> • Resolução: <strong>{viewportInfo}</strong>
        </p>
      </header>

      {/* White-Label em tempo real */}
      <section style={cardStyle}>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}>
          Personalização White-Label (Sem Rebuild)
        </h2>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: 'var(--text-xs)' }}>
            Nome do Aplicativo
            <input
              type="text"
              value={brand.appName}
              onChange={(e) => updateBrand({ appName: e.target.value })}
              className="tv-focusable"
              style={{
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                border: '1px solid var(--brand-border)',
                backgroundColor: 'var(--brand-surface-elevated)',
                color: 'var(--brand-text-primary)',
                fontSize: 'var(--text-sm)',
              }}
            />
          </label>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => updatePalette({ primary: '#00E5FF', accent: '#7C4DFF', focusRing: '#00E5FF' })}
            style={themeBtnStyle('#00E5FF')}
          >
            Tema Ciano
          </button>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => updatePalette({ primary: '#F59E0B', accent: '#EF4444', focusRing: '#F59E0B' })}
            style={themeBtnStyle('#F59E0B')}
          >
            Tema Âmbar Gold
          </button>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => updatePalette({ primary: '#10B981', accent: '#059669', focusRing: '#10B981' })}
            style={themeBtnStyle('#10B981')}
          >
            Tema Esmeralda
          </button>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => {
              resetBrand();
              onReplaySplash();
            }}
            style={secondaryBtnStyle}
          >
            Resetar & Rever Splash
          </button>
        </div>
      </section>

      {/* Conta e Memória */}
      <section style={cardStyle}>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}>Conta Xtream Codes & Memória</h2>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Conectado ao servidor: <strong>{serverOrigin}</strong> (credenciais protegidas via AES-GCM 256-bit)
        </p>

        <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
          <button type="button" className="tv-focusable" onClick={onClearCache} style={secondaryBtnStyle}>
            Limpar Cache de Catálogo
          </button>
          <button
            type="button"
            className="tv-focusable"
            onClick={onLogout}
            style={{
              ...secondaryBtnStyle,
              borderColor: 'var(--brand-danger)',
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
  backgroundColor: 'var(--brand-surface)',
  border: '1px solid var(--brand-border)',
  borderRadius: 'var(--card-radius)',
  padding: '1.5rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
};

const themeBtnStyle = (bg: string): React.CSSProperties => ({
  padding: '0.7rem 1.1rem',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: bg,
  color: '#05080F',
  fontWeight: 700,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
});

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.7rem 1.1rem',
  borderRadius: '8px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};
