import React from 'react';
import {
  FavoriteItem,
  WatchHistoryItem,
  XtreamAuthResponse,
} from '@iptv/core';
import { ContentCard, NavSectionId, useBrandTheme } from '@iptv/ui';

interface HomeScreenProps {
  authInfo: XtreamAuthResponse;
  serverOrigin: string;
  history: WatchHistoryItem[];
  favorites: FavoriteItem[];
  onNavigate: (section: NavSectionId) => void;
  onResumeItem: (item: WatchHistoryItem) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  authInfo,
  serverOrigin,
  history,
  favorites,
  onNavigate,
  onResumeItem,
}) => {
  const { brand } = useBrandTheme();
  const expTimestamp = authInfo.user_info.exp_date ? Number(authInfo.user_info.exp_date) * 1000 : null;
  const expLabel =
    expTimestamp && Number.isFinite(expTimestamp)
      ? new Date(expTimestamp).toLocaleDateString('pt-BR')
      : 'Ilimitado';

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          paddingBottom: '1rem',
          borderBottom: '1px solid var(--brand-border)',
        }}
      >
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>
            Bem-vindo ao {brand.appName}
          </h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            Servidor: {serverOrigin} • Status: {authInfo.user_info.status} • Validade: {expLabel} •
            Conexões: {authInfo.user_info.active_cons}/{authInfo.user_info.max_connections}
          </p>
        </div>
      </header>

      {/* Atalhos Principais */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(clamp(190px, 16vw, 280px), 1fr))',
          gap: '1rem',
        }}
      >
        {[
          { id: 'live' as NavSectionId, title: 'TV ao Vivo', desc: 'Canais em tempo real e esportes', icon: '◉' },
          { id: 'movies' as NavSectionId, title: 'Filmes (VOD)', desc: 'Catálogo sob demanda em HD/4K', icon: '▶' },
          { id: 'series' as NavSectionId, title: 'Séries', desc: 'Temporadas e episódios completos', icon: '▤' },
          { id: 'epg' as NavSectionId, title: 'Guia EPG', desc: 'Grade de programação ao vivo', icon: '☷' },
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            className="tv-focusable"
            onClick={() => onNavigate(card.id)}
            style={{
              padding: '1.35rem',
              borderRadius: 'var(--card-radius)',
              border: '1px solid var(--brand-border)',
              backgroundColor: 'var(--brand-surface)',
              textAlign: 'left',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
            }}
          >
            <span style={{ fontSize: 'var(--text-xl)', color: 'var(--brand-primary)' }}>{card.icon}</span>
            <span style={{ fontSize: 'var(--text-base)', fontWeight: 800, color: 'var(--brand-text-primary)' }}>
              {card.title}
            </span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
              {card.desc}
            </span>
          </button>
        ))}
      </section>

      {/* Continuar Assistindo */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}>Continuar Assistindo</h2>
        {history.length === 0 ? (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)' }}>
            Nenhum conteúdo reproduzido ainda. Escolha um canal, filme ou série no menu lateral.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(200px, 16vw, 300px), 1fr))',
              gap: '1rem',
            }}
          >
            {history.slice(0, 8).map((item) => {
              const pct =
                item.durationSec > 0 ? Math.round((item.positionSec / item.durationSec) * 100) : 0;
              return (
                <ContentCard
                  key={item.id}
                  title={item.title}
                  subtitle={item.subtitle || item.contentType.toUpperCase()}
                  imageUrl={item.poster}
                  aspect="landscape"
                  progressPercent={pct}
                  onSelect={() => onResumeItem(item)}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* Resumo de Favoritos */}
      {favorites.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}>Seus Favoritos ({favorites.length})</h2>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => onNavigate('favorites')}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid var(--brand-border)',
                backgroundColor: 'var(--brand-surface-elevated)',
                color: 'var(--brand-primary)',
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Ver todos
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
