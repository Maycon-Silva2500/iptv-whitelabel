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
  const { brand } = useBrandTheme();
  const [servers, setServers] = useState<DnsServerEntry[]>([]);
  const [loadingServers, setLoadingServers] = useState(true);
  const [manualMode, setManualMode] = useState(false);

  const [profileName, setProfileName] = useState('Minha Conta IPTV');
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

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
        style={{
          backgroundColor: 'var(--glass-bg-strong, rgba(17, 19, 26, 0.86))',
          backdropFilter: 'blur(var(--glass-blur, 20px))',
          border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.1))',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '0.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <BrandLogo size="md" />
            {isMultiDnsActive && (
              <span style={multiDnsBadgeStyle}>
                ● Multi-DNS ativo ({servers.length}{' '}
                {servers.length === 1 ? 'servidor' : 'servidores'})
              </span>
            )}
          </div>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)', lineHeight: 1.45 }}>
            {isMultiDnsActive
              ? `Entre com seu usuário e senha para acessar o ${brand.appName}. Suas credenciais são criptografadas com AES-GCM 256-bit.`
              : `Conecte sua assinatura Xtream Codes oficial ao ${brand.appName}. Suas credenciais são criptografadas localmente com AES-GCM 256-bit.`}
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
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
            className="tv-focusable"
            style={inputStyle}
          />
        </label>

        {errorMessage && (
          <div
            role="alert"
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.5)',
              color: '#FCA5A5',
              fontSize: 'var(--text-xs)',
            }}
          >
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="tv-focusable"
          style={{
            marginTop: '0.35rem',
            padding: '0.9rem 1.35rem',
            minHeight: '48px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: 'var(--brand-primary)',
            color: '#07080C',
            fontWeight: 800,
            fontSize: 'var(--text-base)',
            cursor: isLoading ? 'wait' : 'pointer',
            opacity: isLoading ? 0.75 : 1,
          }}
        >
          {isLoading
            ? isMultiDnsActive
              ? 'Conectando ao melhor servidor...'
              : 'Autenticando no Servidor...'
            : isMultiDnsActive
              ? 'Entrar'
              : 'Conectar via Xtream Codes'}
        </button>

        {isMultiDnsActive && allowManual && (
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setManualMode(true)}
            style={toggleModeBtnStyle}
          >
            Usar servidor personalizado (DNS manual)
          </button>
        )}

        {!isMultiDnsActive && servers.length > 0 && (
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setManualMode(false)}
            style={toggleModeBtnStyle}
          >
            ← Voltar para login automático (Multi-DNS)
          </button>
        )}

        {!loadingServers && servers.length === 0 && (
          <p
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--brand-text-secondary)',
              opacity: 0.78,
              textAlign: 'center',
              lineHeight: 1.45,
            }}
          >
            Dica: adicione seus servidores em <code>dns.json</code> ou <code>brand.config.ts</code> para login apenas com usuário e senha.
          </p>
        )}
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
  borderRadius: '10px',
  border: '1px solid var(--glass-border, var(--brand-border))',
  backgroundColor: 'rgba(7, 8, 12, 0.55)',
  color: 'var(--brand-text-primary)',
  fontSize: 'max(16px, var(--text-sm))',
};

const multiDnsBadgeStyle: React.CSSProperties = {
  padding: '0.3rem 0.75rem',
  borderRadius: '999px',
  backgroundColor: 'rgba(229, 184, 105, 0.14)',
  border: '1px solid rgba(229, 184, 105, 0.4)',
  color: 'var(--brand-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  whiteSpace: 'nowrap',
};

const toggleModeBtnStyle: React.CSSProperties = {
  marginTop: '0.15rem',
  padding: '0.6rem 1rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.1))',
  backgroundColor: 'transparent',
  color: 'var(--brand-text-secondary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  cursor: 'pointer',
};
