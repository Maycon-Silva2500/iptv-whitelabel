import React from 'react';
import { BrandLogo } from './BrandLogo';

export type NavSectionId =
  | 'home'
  | 'live'
  | 'movies'
  | 'series'
  | 'kids'
  | 'animes'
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
  { id: 'movies', label: 'Filmes', icon: '▶' },
  { id: 'series', label: 'Séries', icon: '▤' },
  { id: 'live', label: 'Canais', icon: '◉' },
  { id: 'kids', label: 'Kids', icon: '☺' },
  { id: 'animes', label: 'Animes', icon: '✦' },
  { id: 'epg', label: 'Guia EPG', icon: '☷' },
  { id: 'favorites', label: 'Favoritos', icon: '★' },
  { id: 'history', label: 'Histórico', icon: '↺' },
  { id: 'settings', label: 'Configurações', icon: '⚙' },
];

const DESKTOP_PRIMARY_IDS: NavSectionId[] = ['home', 'movies', 'series', 'live', 'kids', 'animes'];
const DESKTOP_UTILITY_IDS: NavSectionId[] = ['epg', 'favorites', 'history', 'settings'];
const MOBILE_DOCK_IDS: NavSectionId[] = ['home', 'movies', 'series', 'live', 'kids', 'animes'];

const NAV_MAP = new Map<NavSectionId, NavItem>(NAV_ITEMS.map((item) => [item.id, item]));

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onOpenSearch?: () => void;
  connectionStatus?: 'connected' | 'disconnected';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  onOpenSearch,
  connectionStatus = 'disconnected',
}) => {
  const desktopPrimary = DESKTOP_PRIMARY_IDS.map((id) => NAV_MAP.get(id)!);
  const desktopUtilities = DESKTOP_UTILITY_IDS.map((id) => NAV_MAP.get(id)!);
  const mobileDockItems = MOBILE_DOCK_IDS.map((id) => NAV_MAP.get(id)!);
  const isLibraryActive = activeSection === 'favorites' || activeSection === 'history';

  return (
    <>
      {/* Floating Translucent Top Bar (Smart TV / Desktop) + Minimal Header (Mobile) */}
      <header aria-label="Menu principal" className="tv-topbar">
        <div className="tv-topbar-inner">
          <div className="tv-topbar-brand">
            <BrandLogo size="sm" />
          </div>

          {/* 6 Abas Principais (Desktop / Smart TV) */}
          <nav aria-label="Navegação principal" className="tv-topbar-nav">
            {desktopPrimary.map((item) => {
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={0}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectSection(item.id)}
                  className={`tv-focusable tv-topbar-tab${isActive ? ' is-active liquid-tab-active' : ''}`}
                >
                  <span className="tv-topbar-tab-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Atalhos Compactos à Direita (Desktop / Smart TV) */}
          <div className="tv-topbar-utils-desktop">
            {onOpenSearch && (
              <button
                type="button"
                tabIndex={0}
                title="Busca Global (Ctrl+K)"
                aria-label="Busca Global"
                onClick={onOpenSearch}
                className="tv-focusable tv-icon-btn"
              >
                <span aria-hidden="true">🔍</span>
              </button>
            )}
            {desktopUtilities.map((item) => {
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={0}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectSection(item.id)}
                  className={`tv-focusable tv-icon-btn${isActive ? ' is-active liquid-tab-active' : ''}`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                </button>
              );
            })}

            <span
              className="tv-status-pill"
              title={connectionStatus === 'connected' ? 'Servidor Conectado' : 'Aguardando Login'}
              aria-label={connectionStatus === 'connected' ? 'Servidor Conectado' : 'Aguardando Login'}
            >
              <span
                className="tv-status-dot"
                style={{
                  backgroundColor:
                    connectionStatus === 'connected'
                      ? 'var(--brand-success)'
                      : 'var(--brand-danger)',
                }}
              />
            </span>
          </div>

          {/* Atalhos Rápidos no Topo (Mobile <= 768px) */}
          <div className="tv-topbar-utils-mobile">
            {onOpenSearch && (
              <button
                type="button"
                tabIndex={0}
                aria-label="Busca Global"
                onClick={onOpenSearch}
                className="tv-focusable tv-icon-btn"
              >
                <span aria-hidden="true">🔍</span>
              </button>
            )}
            <button
              type="button"
              tabIndex={0}
              aria-label="Guia EPG"
              aria-current={activeSection === 'epg' ? 'page' : undefined}
              onClick={() => onSelectSection('epg')}
              className={`tv-focusable tv-icon-btn${activeSection === 'epg' ? ' is-active liquid-tab-active' : ''}`}
            >
              <span aria-hidden="true">☷</span>
            </button>
            <button
              type="button"
              tabIndex={0}
              aria-label="Favoritos e Histórico"
              aria-current={isLibraryActive ? 'page' : undefined}
              onClick={() => onSelectSection('favorites')}
              className={`tv-focusable tv-icon-btn${isLibraryActive ? ' is-active liquid-tab-active' : ''}`}
            >
              <span aria-hidden="true">★</span>
            </button>
            <button
              type="button"
              tabIndex={0}
              aria-label="Configurações"
              aria-current={activeSection === 'settings' ? 'page' : undefined}
              onClick={() => onSelectSection('settings')}
              className={`tv-focusable tv-icon-btn${activeSection === 'settings' ? ' is-active liquid-tab-active' : ''}`}
            >
              <span aria-hidden="true">⚙</span>
            </button>
          </div>
        </div>
      </header>

      {/* Floating Glass Dock na base (Mobile <= 768px) */}
      <nav aria-label="Navegação rápida" className="mobile-glass-dock">
        {mobileDockItems.map((item) => {
          const isActive = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              tabIndex={0}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectSection(item.id)}
              className={`tv-focusable mobile-dock-btn${isActive ? ' is-active liquid-tab-active' : ''}`}
            >
              <span className="mobile-dock-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="mobile-dock-label">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
