import React from 'react';
import { FavoriteItem, WatchHistoryItem } from '@iptv/core';
import { ContentCard } from '@iptv/ui';

type LibraryTab = 'favorites' | 'history';

interface LibrarySwitcherProps {
  activeTab: LibraryTab;
  onSwitchTab?: (tab: LibraryTab) => void;
}

const LibrarySegmentedSwitcher: React.FC<LibrarySwitcherProps> = ({
  activeTab,
  onSwitchTab,
}) => {
  if (!onSwitchTab) return null;
  return (
    <div
      role="tablist"
      aria-label="Biblioteca"
      className="atelier-glass-card"
      style={{
        display: 'inline-flex',
        alignSelf: 'flex-start',
        gap: '0.35rem',
        padding: '0.3rem',
        borderRadius: '999px',
        backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.78))',
        border: '1px solid var(--glass-border, var(--brand-border))',
        backdropFilter: 'blur(var(--glass-blur, 18px))',
      }}
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'favorites'}
        className="tv-focusable"
        onClick={() => onSwitchTab('favorites')}
        style={switcherTabStyle(activeTab === 'favorites')}
      >
        ★ Favoritos
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'history'}
        className="tv-focusable"
        onClick={() => onSwitchTab('history')}
        style={switcherTabStyle(activeTab === 'history')}
      >
        ↺ Histórico
      </button>
    </div>
  );
};

interface FavoritesScreenProps {
  favorites: FavoriteItem[];
  onPlayFavorite: (item: FavoriteItem) => void;
  onSwitchTab?: (tab: LibraryTab) => void;
}

export const FavoritesScreen: React.FC<FavoritesScreenProps> = ({
  favorites,
  onPlayFavorite,
  onSwitchTab,
}) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
      <div>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
          Favoritos ({favorites.length})
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Seus canais, filmes e séries salvos para acesso imediato
        </p>
      </div>
      <LibrarySegmentedSwitcher activeTab="favorites" onSwitchTab={onSwitchTab} />
    </div>

    {favorites.length === 0 ? (
      <div className="atelier-glass-card" style={emptyStateStyle}>
        <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
          Você ainda não marcou nenhum canal, filme ou série como favorito.
        </p>
      </div>
    ) : (
      <div className="content-grid-poster">
        {favorites.map((fav) => (
          <ContentCard
            key={fav.id}
            title={fav.title || 'Sem título'}
            subtitle={(fav.contentType || 'vod').toUpperCase()}
            imageUrl={fav.poster}
            isFavorite
            aspect={fav.contentType === 'live' ? 'landscape' : 'poster'}
            onSelect={() => onPlayFavorite(fav)}
          />
        ))}
      </div>
    )}
  </div>
);

interface HistoryScreenProps {
  history: WatchHistoryItem[];
  onResumeItem: (item: WatchHistoryItem) => void;
  onClearHistory: () => void;
  onSwitchTab?: (tab: LibraryTab) => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  history,
  onResumeItem,
  onClearHistory,
  onSwitchTab,
}) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
      <div>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
          Histórico ({history.length})
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Retome de onde parou nos seus últimos conteúdos reproduzidos
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
        <LibrarySegmentedSwitcher activeTab="history" onSwitchTab={onSwitchTab} />
        {history.length > 0 && (
          <button
            type="button"
            className="tv-focusable"
            onClick={onClearHistory}
            style={{
              padding: '0.6rem 1.05rem',
              minHeight: '44px',
              borderRadius: '999px',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              color: '#FCA5A5',
              fontWeight: 700,
              fontSize: 'var(--text-xs)',
              cursor: 'pointer',
            }}
          >
            Limpar Histórico
          </button>
        )}
      </div>
    </div>

    {history.length === 0 ? (
      <div className="atelier-glass-card" style={emptyStateStyle}>
        <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
          Nenhum item no histórico de reprodução.
        </p>
      </div>
    ) : (
      <div className="content-grid-landscape">
        {history.map((item) => {
          const pct =
            item.durationSec > 0 ? Math.round((item.positionSec / item.durationSec) * 100) : 0;
          return (
            <ContentCard
              key={item.id}
              title={item.title || 'Sem título'}
              subtitle={item.subtitle || (item.contentType || 'vod').toUpperCase()}
              imageUrl={item.poster}
              aspect="landscape"
              progressPercent={pct}
              onSelect={() => onResumeItem(item)}
            />
          );
        })}
      </div>
    )}
  </div>
);

const switcherTabStyle = (active: boolean): React.CSSProperties => ({
  padding: '0.5rem 1.05rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: active ? 'var(--brand-primary)' : 'transparent',
  color: active ? '#07080C' : 'var(--brand-text-secondary)',
  fontWeight: active ? 800 : 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

const emptyStateStyle: React.CSSProperties = {
  padding: '1.5rem',
  borderRadius: 'var(--card-radius)',
  backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
  border: '1px solid var(--glass-border, var(--brand-border))',
  backdropFilter: 'blur(var(--glass-blur, 18px))',
};
