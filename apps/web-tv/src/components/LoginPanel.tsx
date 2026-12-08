import React, { useEffect, useState } from 'react';
import {
  DnsServerEntry,
  loadDnsServers,
  XtreamCredentials,
} from '@iptv/core';
import { BrandLogo, useBrandTheme } from '@iptv/ui';

export type LoginSubmitPayload =
  | {
      mode: 'multi-dns';
      servers: DnsServerEntry[];
      username: string;
      password: string;
      profileName?: string;
    }
  | {
      mode: 'manual';
      credentials: XtreamCredentials;
    };

interface LoginPanelProps {
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (payload: LoginSubmitPayload) => Promise<void>;
}

export const LoginPanel: React.FC<LoginPanelProps> = ({
  isLoading,
  errorMessage,
  onSubmit,
}) => {
  const { brand, colorMode, toggleColorMode } = useBrandTheme();
  const [servers, setServers] = useState<DnsServerEntry[]>([]);
  const [loadingServers, setLoadingServers] = useState(true);
  const [manualMode, setManualMode] = useState(false);

  const [profileName, setProfileName] = useState('Minha Conta IPTV');
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const allowManual = brand.dns?.allowManualServer !== false;

  useEffect(() => {
    let active = true;
    setLoadingServers(true);
    loadDnsServers(brand.dns?.remoteConfigUrl, brand.dns?.servers)
      .then((list) => {
        if (!active) return;
        setServers(list);
      })
      .catch(() => {
        if (!active) return;
        setServers([]);
      })
      .finally(() => {
        if (active) setLoadingServers(false);
      });

    return () => {
      active = false;
    };
  }, [brand.dns?.remoteConfigUrl, brand.dns?.servers]);

  const isMultiDnsActive = servers.length > 0 && !manualMode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMultiDnsActive) {
      await onSubmit({
        mode: 'multi-dns',
        servers,
        username: username.trim(),
        password,
        profileName: brand.appName,
      });
      return;
    }

    await onSubmit({
      mode: 'manual',
      credentials: {
        profileName: profileName.trim() || 'Conta Xtream',
        serverUrl: serverUrl.trim(),
        username: username.trim(),
        password,
      },
    });
  };

  return (
    <div className="login-scroll-container">
      <form
        onSubmit={handleSubmit}
        className="login-form-card atelier-glass-card animate-fade-in"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '0.2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <BrandLogo size="md" />
            <button
              type="button"
              aria-label={colorMode === 'dark' ? 'Ativar Modo Claro' : 'Ativar Modo Escuro'}
              title={colorMode === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
              className="tv-focusable"
              onClick={toggleColorMode}
              style={themeToggleBtnStyle}
            >
              {colorMode === 'dark' ? '☀️' : '🌙'}
            </button>
          </div>

          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)', lineHeight: 1.45 }}>
            {`Entre com seu usuário e senha para acessar o ${brand.appName}.`}
          </p>
        </div>

        {!isMultiDnsActive && (
          <>
            <label style={labelStyle}>
              Nome do Perfil (opcional)
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Ex: Sala de Estar"
                className="tv-focusable"
                style={inputStyle}
              />
            </label>

            <label style={labelStyle}>
              URL do Servidor (com http:// ou https://)
              <input
                type="url"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="http://servidor.exemplo.com:8080"
                className="tv-focusable"
                style={inputStyle}
              />
            </label>
          </>
        )}

        <label style={labelStyle}>
          Usuário
          <input
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Seu usuário"
            className="tv-focusable"
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          Senha
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha"
              className="tv-focusable"
              style={{ ...inputStyle, paddingRight: '3.25rem' }}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="tv-focusable"
              onClick={() => setShowPassword((v) => !v)}
              style={passwordToggleBtnStyle}
            >
              {showPassword ? '🙈' : '👁'}
            </button>
          </div>
        </label>

        {errorMessage && (
          <div
            role="alert"
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.5)',
              color: 'var(--brand-danger)',
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
            }}
          >
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="tv-focusable liquid-glass-btn"
          style={{
            marginTop: '0.35rem',
            padding: '0.9rem 1.35rem',
            minHeight: '50px',
            borderRadius: '999px',
            fontWeight: 800,
            fontSize: 'var(--text-base)',
            cursor: isLoading ? 'wait' : 'pointer',
            opacity: isLoading ? 0.75 : 1,
          }}
        >
          {isLoading ? 'Conectando...' : 'Entrar'}
        </button>

        {isMultiDnsActive && allowManual && (
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setManualMode(true)}
            style={toggleModeBtnStyle}
          >
            Usar servidor personalizado
          </button>
        )}

        {!isMultiDnsActive && servers.length > 0 && (
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setManualMode(false)}
            style={toggleModeBtnStyle}
          >
            ← Voltar para login padrão
          </button>
        )}

        {!loadingServers && servers.length === 0 && (
          <p
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--brand-text-secondary)',
              opacity: 0.82,
              textAlign: 'center',
              lineHeight: 1.45,
            }}
          >
            Informe a URL do servidor, usuário e senha para continuar.
          </p>
        )}

        <div
          style={{
            marginTop: '0.4rem',
            paddingTop: '0.85rem',
            borderTop: '1px solid var(--brand-border)',
            textAlign: 'center',
            fontSize: 'var(--text-xs)',
            color: 'var(--brand-text-secondary)',
            letterSpacing: '0.03em',
            fontWeight: 600,
          }}
        >
          Desenvolvido por Maycon Silva
        </div>
      </form>
    </div>
  );
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.35rem',
  fontSize: 'var(--text-xs)',
  color: 'var(--brand-text-secondary)',
  fontWeight: 600,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  padding: '0.75rem 1rem',
  borderRadius: '12px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontSize: 'max(16px, var(--text-sm))',
};

const themeToggleBtnStyle: React.CSSProperties = {
  width: '44px',
  height: '44px',
  borderRadius: '999px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontSize: '1.1rem',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const passwordToggleBtnStyle: React.CSSProperties = {
  position: 'absolute',
  right: '2px',
  width: '44px',
  height: '44px',
  borderRadius: '10px',
  border: 'none',
  backgroundColor: 'transparent',
  color: 'var(--brand-text-secondary)',
  fontSize: '1rem',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const toggleModeBtnStyle: React.CSSProperties = {
  marginTop: '0.15rem',
  padding: '0.6rem 1rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'transparent',
  color: 'var(--brand-text-secondary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  cursor: 'pointer',
};
