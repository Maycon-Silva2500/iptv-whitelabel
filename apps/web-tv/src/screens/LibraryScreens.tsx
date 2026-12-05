import React from 'react';
import { FavoriteItem, WatchHistoryItem } from '@iptv/core';
import { ContentCard } from '@iptv/ui';

interface FavoritesScreenProps {
  favorites: FavoriteItem[];
  onPlayFavorite: (item: FavoriteItem) => void;
}

export const FavoritesScreen: React.FC<FavoritesScreenProps> = ({
  favorites,
  onPlayFavorite,
}) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
    <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Favoritos ({favorites.length})</h1>
    {favorites.length === 0 ? (
      <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
        Você ainda não marcou nenhum canal, filme ou série como favorito.
      </p>
    ) : (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(190px, 15vw, 280px), 1fr))',
          gap: '1rem',
        }}
      >
        {favorites.map((fav) => (
          <ContentCard
            key={fav.id}
            title={fav.title}
            subtitle={fav.contentType.toUpperCase()}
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
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  history,
  onResumeItem,
  onClearHistory,
}) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Histórico ({history.length})</h1>
      {history.length > 0 && (
        <button
          type="button"
          className="tv-focusable"
          onClick={onClearHistory}
          style={{
            padding: '0.6rem 1rem',
            borderRadius: '8px',
            border: '1px solid var(--brand-danger)',
            backgroundColor: 'rgba(239,68,68,0.12)',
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

    {history.length === 0 ? (
      <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
        Nenhum item no histórico de reprodução.
      </p>
    ) : (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(200px, 16vw, 300px), 1fr))',
          gap: '1rem',
        }}
      >
        {history.map((item) => {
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
  </div>
);
