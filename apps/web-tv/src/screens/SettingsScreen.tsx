import React, { useEffect, useRef, useState } from 'react';
import { ParentalControlStore, XtreamAuthResponse } from '@iptv/core';
import { detectRuntimePlatform } from '@iptv/player-engine';
import { BACKGROUND_THEMES, useBrandTheme } from '@iptv/ui';

interface SettingsScreenProps {
  authInfo: XtreamAuthResponse;
  serverOrigin: string;
  viewportInfo: string;
  parentalStore: ParentalControlStore;
  parentalEnabled: boolean;
  onParentalChange: () => void;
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
  parentalStore,
  parentalEnabled,
  onParentalChange,
  onReplaySplash,
  onClearCache,
  onLogout,
}) => {
  const {
    brand,
    colorMode,
    setColorMode,
    backgroundTheme,
    setBackgroundTheme,
    uiScale,
    setUiScale,
    overscanPercent,
    setOverscanPercent,
    updatePalette,
    resetBrand,
  } = useBrandTheme();
  const [cacheCleared, setCacheCleared] = useState(false);
  const cacheTimerRef = useRef<number | null>(null);
  const platform = detectRuntimePlatform();

  // Estado do Controle dos Pais
  const [pinInput, setPinInput] = useState('');
  const [disablePinInput, setDisablePinInput] = useState('');
  const [showDisablePrompt, setShowDisablePrompt] = useState(false);
  const [parentalFeedback, setParentalFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const hasPin = parentalStore.hasPin();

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

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.length !== 4) {
      setParentalFeedback({ type: 'err', text: 'Digite um PIN numérico de 4 dígitos.' });
      return;
    }
    setSavingPin(true);
    setParentalFeedback(null);
    try {
      await parentalStore.setPin(pinInput);
      setPinInput('');
      setShowDisablePrompt(false);
      onParentalChange();
      setParentalFeedback({ type: 'ok', text: 'PIN salvo e proteção +18 ativada com sucesso.' });
    } catch (err) {
      setParentalFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível salvar o PIN.',
      });
    } finally {
      setSavingPin(false);
    }
  };

  const handleToggleParental = () => {
    setParentalFeedback(null);
    if (parentalEnabled) {
      setShowDisablePrompt(true);
      setDisablePinInput('');
    } else if (hasPin) {
      parentalStore.setEnabled(true);
      onParentalChange();
      setParentalFeedback({ type: 'ok', text: 'Controle dos Pais reativado.' });
    } else {
      setParentalFeedback({ type: 'err', text: 'Defina um PIN de 4 dígitos abaixo para ativar.' });
    }
  };

  const handleConfirmDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disablePinInput.length !== 4) {
      setParentalFeedback({ type: 'err', text: 'Digite o PIN atual de 4 dígitos para desativar.' });
      return;
    }
    const valid = await parentalStore.verifyPin(disablePinInput);
    if (!valid) {
      setParentalFeedback({ type: 'err', text: 'PIN incorreto. A proteção permanece ativa.' });
      setDisablePinInput('');
      return;
    }
    parentalStore.setEnabled(false);
    setDisablePinInput('');
    setShowDisablePrompt(false);
    onParentalChange();
    setParentalFeedback({ type: 'ok', text: 'Controle dos Pais desativado.' });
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

      {/* Card 1: Aparência Liquid Glass */}
      <section className="atelier-glass-card" style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={cardTitleStyle}>Aparência Liquid Glass</h2>
          <span style={subtleBadgeStyle}>{colorMode === 'dark' ? 'Modo Escuro' : 'Modo Claro'}</span>
        </div>

        {/* Toggle Modo Escuro / Modo Claro */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            Tema do Sistema
          </span>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => setColorMode('dark')}
              style={modeBtnStyle(colorMode === 'dark')}
            >
              🌙 Modo Escuro
            </button>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => setColorMode('light')}
              style={modeBtnStyle(colorMode === 'light')}
            >
              ☀️ Modo Claro
            </button>
          </div>
        </div>

        {/* 5 Temas de Fundo (Liquid Glass) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            Cor do Fundo (Liquid Glass)
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
            {BACKGROUND_THEMES.map((theme) => {
              const active = backgroundTheme === theme.id;
              const swatchBg = colorMode === 'light' ? theme.previewLight : theme.previewDark;
              return (
                <button
                  key={theme.id}
                  type="button"
                  className="tv-focusable"
                  aria-pressed={active}
                  onClick={() => setBackgroundTheme(theme.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.55rem 0.95rem 0.55rem 0.6rem',
                    minHeight: '44px',
                    borderRadius: '999px',
                    border: active
                      ? '2px solid var(--brand-primary)'
                      : '1px solid var(--brand-border)',
                    boxShadow: active ? '0 0 0 2px rgba(229, 184, 105, 0.28)' : 'none',
                    backgroundColor: active ? 'var(--brand-surface-elevated)' : 'var(--brand-surface)',
                    color: 'var(--brand-text-primary)',
                    fontWeight: active ? 800 : 600,
                    fontSize: 'var(--text-xs)',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '999px',
                      background: swatchBg,
                      border: '1px solid rgba(255, 255, 255, 0.35)',
                      flexShrink: 0,
                    }}
                  />
                  {theme.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Ajuste de Tela da TV (Escala + Margem de Bordas / Overscan) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            Ajuste de Tela (TVs 32" a 85" • 720p a 4K)
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
            {(
              [
                ['compact', 'Escala Compacta (90%)'],
                ['normal', 'Escala Padrão (100%)'],
                ['large', 'Escala Grande (112%)'],
              ] as const
            ).map(([id, label]) => {
              const active = uiScale === id;
              return (
                <button
                  key={id}
                  type="button"
                  className="tv-focusable"
                  onClick={() => setUiScale(id)}
                  style={modeBtnStyle(active)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
            {(
              [
                [0, 'Margem 0% (Tela Cheia)'],
                [3, 'Margem 3% (Padrão TV)'],
                [5, 'Margem 5% (TV Antiga)'],
              ] as const
            ).map(([lvl, label]) => {
              const active = overscanPercent === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  className="tv-focusable"
                  onClick={() => setOverscanPercent(lvl)}
                  style={modeBtnStyle(active)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Presets de Cor */}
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
                      : '1px solid var(--brand-border)',
                    backgroundColor: active ? 'var(--brand-surface-elevated)' : 'var(--brand-surface)',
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

      {/* Card 2: Controle dos Pais (Pastas Adultas +18) */}
      <section className="atelier-glass-card" style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={cardTitleStyle}>Controle dos Pais (Pastas Adultas +18)</h2>
          <span style={parentalEnabled ? securityBadgeStyle : subtleBadgeStyle}>
            {parentalEnabled ? 'Ativado 🔒' : 'Desativado'}
          </span>
        </div>

        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', lineHeight: 1.5 }}>
          Bloqueia automaticamente categorias adultas (+18 / XXX) na TV ao Vivo, Filmes e Séries, exigindo um PIN de 4 dígitos para abrir.
        </p>

        <form onSubmit={handleSavePin} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            autoComplete="off"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={hasPin ? 'Novo PIN (4 dígitos)' : 'Criar PIN (4 dígitos)'}
            aria-label="PIN de 4 dígitos para Controle dos Pais"
            className="tv-focusable"
            style={pinInputStyle}
          />
          <button
            type="submit"
            disabled={savingPin || pinInput.length < 4}
            className="tv-focusable"
            style={{
              ...primaryPillBtnStyle,
              opacity: pinInput.length < 4 ? 0.6 : 1,
            }}
          >
            {hasPin ? 'Alterar PIN' : 'Criar PIN & Ativar'}
          </button>

          {hasPin && (
            <button
              type="button"
              className="tv-focusable"
              onClick={handleToggleParental}
              style={secondaryBtnStyle}
            >
              {parentalEnabled ? 'Desativar Proteção' : 'Ativar Proteção'}
            </button>
          )}
        </form>

        {showDisablePrompt && (
          <form
            onSubmit={handleConfirmDisable}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.65rem',
              alignItems: 'center',
              padding: '0.85rem',
              borderRadius: '12px',
              backgroundColor: 'var(--brand-surface-elevated)',
              border: '1px solid var(--brand-border)',
            }}
          >
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoComplete="off"
              value={disablePinInput}
              onChange={(e) => setDisablePinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="PIN atual (4 dígitos)"
              aria-label="Digite o PIN atual para desativar"
              className="tv-focusable"
              style={pinInputStyle}
            />
            <button type="submit" className="tv-focusable" style={primaryPillBtnStyle}>
              Confirmar Desativação
            </button>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => setShowDisablePrompt(false)}
              style={secondaryBtnStyle}
            >
              Cancelar
            </button>
          </form>
        )}

        {parentalFeedback && (
          <div
            role="status"
            style={{
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              color: parentalFeedback.type === 'ok' ? 'var(--brand-success)' : 'var(--brand-danger)',
            }}
          >
            {parentalFeedback.text}
          </div>
        )}
      </section>

      {/* Card 3: Conta Xtream Codes */}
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

      {/* Card 4: Sistema & Memória */}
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
              color: 'var(--brand-danger)',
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
  padding: 'clamp(1.15rem, 2vw, 1.65rem)',
  display: 'flex',
  flexDirection: 'column',
  gap: '1.1rem',
};

const cardTitleStyle: React.CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 800,
  letterSpacing: '-0.02em',
  color: 'var(--brand-text-primary)',
};

const subtleBadgeStyle: React.CSSProperties = {
  padding: '0.25rem 0.7rem',
  borderRadius: '999px',
  backgroundColor: 'var(--brand-surface-elevated)',
  border: '1px solid var(--brand-border)',
  color: 'var(--brand-text-secondary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
};

const securityBadgeStyle: React.CSSProperties = {
  padding: '0.25rem 0.75rem',
  borderRadius: '999px',
  backgroundColor: 'rgba(16, 185, 129, 0.14)',
  border: '1px solid rgba(16, 185, 129, 0.42)',
  color: 'var(--brand-success)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
};

const modeBtnStyle = (active: boolean): React.CSSProperties => ({
  padding: '0.68rem 1.2rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: active ? '1.5px solid var(--brand-primary)' : '1px solid var(--brand-border)',
  backgroundColor: active ? 'var(--brand-primary)' : 'var(--brand-surface-elevated)',
  color: active ? '#07080C' : 'var(--brand-text-primary)',
  fontWeight: active ? 800 : 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
});

const pinInputStyle: React.CSSProperties = {
  width: 'min(100%, 210px)',
  minHeight: '44px',
  padding: '0.6rem 0.95rem',
  borderRadius: '12px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontSize: 'max(16px, var(--text-sm))',
  letterSpacing: '0.25em',
};

const primaryPillBtnStyle: React.CSSProperties = {
  padding: '0.68rem 1.25rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const infoTileStyle: React.CSSProperties = {
  padding: '0.8rem 0.95rem',
  borderRadius: '12px',
  backgroundColor: 'var(--brand-surface-elevated)',
  border: '1px solid var(--brand-border)',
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
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
