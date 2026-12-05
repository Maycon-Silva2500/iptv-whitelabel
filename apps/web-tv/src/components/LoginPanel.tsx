import React, { useState } from 'react';
import { XtreamCredentials } from '@iptv/core';
import { BrandLogo, useBrandTheme } from '@iptv/ui';

interface LoginPanelProps {
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (credentials: XtreamCredentials) => Promise<void>;
}

export const LoginPanel: React.FC<LoginPanelProps> = ({
  isLoading,
  errorMessage,
  onSubmit,
}) => {
  const { brand } = useBrandTheme();
  const [profileName, setProfileName] = useState('Minha Conta IPTV');
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      profileName: profileName.trim() || 'Conta Xtream',
      serverUrl: serverUrl.trim(),
      username: username.trim(),
      password,
    });
  };

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--safe-area-y) var(--safe-area-x)',
        background:
          'radial-gradient(circle at top right, rgba(0,229,255,0.12), transparent 50%), var(--brand-bg)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="animate-fade-in"
        style={{
          width: 'min(92vw, 560px)',
          backgroundColor: 'var(--brand-surface)',
          border: '1px solid var(--brand-border)',
          borderRadius: 'var(--card-radius)',
          padding: 'clamp(20px, 2.6vw, 40px)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.15rem',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.4rem' }}>
          <BrandLogo size="md" />
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)' }}>
            Conecte sua assinatura Xtream Codes oficial ao {brand.appName}. Suas credenciais são
            criptografadas localmente com AES-GCM 256-bit.
          </p>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: 'var(--text-xs)' }}>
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

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: 'var(--text-xs)' }}>
          URL do Servidor (com http:// ou https://)
          <input
            type="url"
            required
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="http://servidor.exemplo.com:8080"
            className="tv-focusable"
            style={inputStyle}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: 'var(--text-xs)' }}>
          Usuário Xtream Codes
          <input
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Seu usuário"
            className="tv-focusable"
            style={inputStyle}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: 'var(--text-xs)' }}>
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
              borderRadius: '8px',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid var(--brand-danger)',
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
            marginTop: '0.5rem',
            padding: '0.9rem 1.25rem',
            borderRadius: 'var(--card-radius)',
            border: 'none',
            backgroundColor: 'var(--brand-primary)',
            color: '#05080F',
            fontWeight: 800,
            fontSize: 'var(--text-base)',
            cursor: isLoading ? 'wait' : 'pointer',
            opacity: isLoading ? 0.75 : 1,
          }}
        >
          {isLoading ? 'Autenticando no Servidor...' : 'Conectar via Xtream Codes'}
        </button>
      </form>
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  padding: '0.75rem 1rem',
  borderRadius: '8px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontSize: 'var(--text-sm)',
};
