import React, { useEffect, useRef, useState } from 'react';

interface ParentalPinModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  onVerify: (pin: string) => Promise<boolean>;
  onSuccess: () => void;
  onCancel: () => void;
}

export const ParentalPinModal: React.FC<ParentalPinModalProps> = ({
  isOpen,
  title = 'Conteúdo Adulto (+18)',
  subtitle = 'Digite seu PIN de 4 dígitos para desbloquear esta categoria.',
  onVerify,
  onSuccess,
  onCancel,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPin('');
    setError(null);
    setChecking(false);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length !== 4) {
      setError('Digite os 4 dígitos do PIN.');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await onVerify(pin);
      if (ok) {
        setPin('');
        onSuccess();
      } else {
        setError('PIN incorreto. Tente novamente.');
        setPin('');
        inputRef.current?.focus();
      }
    } catch {
      setError('Erro ao validar o PIN.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9200,
        backgroundColor: 'rgba(5, 7, 12, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="atelier-glass-card animate-fade-in"
        style={{
          width: 'min(100%, 400px)',
          padding: '1.5rem',
          borderRadius: '22px',
          background: 'var(--liquid-glass-bg-strong, var(--brand-surface))',
          border: '1px solid var(--liquid-glass-border, var(--brand-border))',
          boxShadow: 'var(--liquid-glass-shadow, 0 20px 48px rgba(0, 0, 0, 0.6))',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span
            style={{
              alignSelf: 'flex-start',
              padding: '0.25rem 0.7rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(229, 184, 105, 0.16)',
              border: '1px solid rgba(229, 184, 105, 0.45)',
              color: 'var(--brand-primary)',
              fontSize: 'var(--text-xs)',
              fontWeight: 800,
            }}
          >
            🔒 Controle dos Pais
          </span>
          <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800, color: 'var(--brand-text-primary)' }}>
            {title}
          </h2>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', lineHeight: 1.45 }}>
            {subtitle}
          </p>
        </div>

        <input
          ref={inputRef}
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoComplete="off"
          value={pin}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
            setPin(digits);
            if (error) setError(null);
          }}
          placeholder="••••"
          aria-label="PIN de 4 dígitos"
          className="tv-focusable"
          style={{
            width: '100%',
            minHeight: '52px',
            padding: '0.75rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--liquid-glass-border, var(--brand-border))',
            backgroundColor: 'var(--brand-surface-elevated)',
            color: 'var(--brand-text-primary)',
            fontSize: '1.5rem',
            fontWeight: 800,
            letterSpacing: '0.6em',
            textAlign: 'center',
          }}
        />

        {error && (
          <div
            role="alert"
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.48)',
              color: '#FCA5A5',
              fontSize: 'var(--text-xs)',
              textAlign: 'center',
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={onCancel}
            style={{
              padding: '0.65rem 1.15rem',
              minHeight: '44px',
              borderRadius: '999px',
              border: '1px solid var(--liquid-glass-border, var(--brand-border))',
              background: 'var(--liquid-glass-bg, transparent)',
              color: 'var(--brand-text-primary)',
              fontWeight: 600,
              fontSize: 'var(--text-xs)',
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={checking || pin.length < 4}
            className="tv-focusable"
            style={{
              padding: '0.65rem 1.35rem',
              minHeight: '44px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: 'var(--brand-primary)',
              color: '#07080C',
              fontWeight: 800,
              fontSize: 'var(--text-xs)',
              cursor: checking ? 'wait' : 'pointer',
              opacity: pin.length < 4 ? 0.6 : 1,
            }}
          >
            {checking ? 'Verificando...' : 'Desbloquear'}
          </button>
        </div>
      </form>
    </div>
  );
};
