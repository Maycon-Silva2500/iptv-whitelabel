import React from 'react';
import { BrandLogo } from './BrandLogo';

export type NavSectionId =
  | 'home'
  | 'live'
  | 'movies'
  | 'series'
  | 'favorites'
  | 'history'
  | 'epg'
  | 'settings';

export interface NavItem {
  id: NavSectionId;
  label: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Início', icon: '⌂' },
  { id: 'live', label: 'TV ao Vivo', icon: '◉' },
  { id: 'movies', label: 'Filmes', icon: '▶' },
  { id: 'series', label: 'Séries', icon: '▤' },
  { id: 'favorites', label: 'Favoritos', icon: '★' },
  { id: 'history', label: 'Histórico', icon: '↺' },
  { id: 'epg', label: 'Guia EPG', icon: '☷' },
  { id: 'settings', label: 'Configurações', icon: '⚙' },
];

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  connectionStatus?: 'connected' | 'disconnected';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  connectionStatus = 'disconnected',
}) => {
  return (
    <aside aria-label="Menu principal" className="tv-sidebar">
      <div style={{ width: '100%' }}>
        <div className="tv-sidebar-header" style={{ marginBottom: '1.75rem' }}>
          <BrandLogo size="sm" />
        </div>

        <nav className="tv-sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activeSection;
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={0}
                onClick={() => onSelectSection(item.id)}
                className="tv-focusable"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                  width: '100%',
                  padding: '0.75em 1em',
                  borderRadius: 'var(--card-radius)',
                  border: isActive
                    ? '1px solid var(--brand-primary)'
                    : '1px solid transparent',
                  backgroundColor: isActive
                    ? 'var(--brand-surface-elevated)'
                    : 'transparent',
                  color: isActive
                    ? 'var(--brand-primary)'
                    : 'var(--brand-text-primary)',
                  fontSize: 'var(--text-sm)',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: '1.15em', width: '1.3em', textAlign: 'center' }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Indicador discreto de status do provedor Xtream */}
      <div
        className="tv-sidebar-status"
        style={{
          padding: '0.75rem',
          borderRadius: 'var(--card-radius)',
          backgroundColor: 'var(--brand-surface-elevated)',
          border: '1px solid var(--brand-border)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          fontSize: 'var(--text-xs)',
          color: 'var(--brand-text-secondary)',
        }}
      >
        <span
          style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor:
              connectionStatus === 'connected'
                ? 'var(--brand-success)'
                : 'var(--brand-danger)',
          }}
        />
        <span>
          {connectionStatus === 'connected'
            ? 'Servidor Conectado'
            : 'Aguardando Login'}
        </span>
      </div>
    </aside>
  );
};
