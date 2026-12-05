import React, { useEffect, useMemo, useState } from 'react';
import {
  XtreamCategory,
  XtreamCodesClient,
  XtreamLiveStream,
} from '@iptv/core';
import { ContentCard } from '@iptv/ui';

interface LiveTvScreenProps {
  client: XtreamCodesClient;
  favoriteIds: Set<string>;
  onPlayChannel: (channel: XtreamLiveStream) => void;
}

const PAGE_SIZE = 48;

export const LiveTvScreen: React.FC<LiveTvScreenProps> = ({
  client,
  favoriteIds,
  onPlayChannel,
}) => {
  const [categories, setCategories] = useState<XtreamCategory[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [streams, setStreams] = useState<XtreamLiveStream[]>([]);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([client.getLiveCategories(), client.getLiveStreams()])
      .then(([cats, list]) => {
        if (!active) return;
        setCategories(Array.isArray(cats) ? cats : []);
        setStreams(Array.isArray(list) ? list : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erro ao carregar canais ao vivo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [client]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return streams.filter((item) => {
      if (selectedCat !== 'ALL' && item.category_id !== selectedCat) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [streams, selectedCat, search]);

  const visibleItems = filtered.slice(0, visibleCount);

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>TV ao Vivo</h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            {filtered.length} canais disponíveis no servidor Xtream Codes
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder="Buscar canal..."
          className="tv-focusable"
          style={searchInputStyle}
        />
      </header>

      {/* Categorias */}
      <div style={{ display: 'flex', gap: '0.55rem', overflowX: 'auto', paddingBottom: '0.35rem' }}>
        <button
          type="button"
          className="tv-focusable"
          onClick={() => {
            setSelectedCat('ALL');
            setVisibleCount(PAGE_SIZE);
          }}
          style={pillStyle(selectedCat === 'ALL')}
        >
          Todos
        </button>
        {categories.map((cat) => (
          <button
            key={cat.category_id}
            type="button"
            className="tv-focusable"
            onClick={() => {
              setSelectedCat(cat.category_id);
              setVisibleCount(PAGE_SIZE);
            }}
            style={pillStyle(selectedCat === cat.category_id)}
          >
            {cat.category_name}
          </button>
        ))}
      </div>

      {loading && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando canais...</div>}
      {error && <div style={{ color: '#FCA5A5' }}>{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div style={{ color: 'var(--brand-text-secondary)' }}>
          Nenhum canal encontrado nesta categoria.
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(200px, 16vw, 300px), 1fr))',
          gap: 'clamp(12px, 1.3vw, 22px)',
        }}
      >
        {visibleItems.map((ch) => (
          <ContentCard
            key={ch.stream_id}
            title={ch.name}
            subtitle={`Canal #${ch.num}`}
            badge="AO VIVO"
            imageUrl={ch.stream_icon || undefined}
            aspect="landscape"
            isFavorite={favoriteIds.has(`live:${ch.stream_id}`)}
            onSelect={() => onPlayChannel(ch)}
          />
        ))}
      </div>

      {visibleCount < filtered.length && (
        <button
          type="button"
          className="tv-focusable"
          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          style={loadMoreStyle}
        >
          Carregar mais canais ({filtered.length - visibleCount} restantes)
        </button>
      )}
    </div>
  );
};

const searchInputStyle: React.CSSProperties = {
  padding: '0.65rem 1rem',
  borderRadius: '8px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface)',
  color: 'var(--brand-text-primary)',
  fontSize: 'var(--text-sm)',
  minWidth: 'min(100%, 280px)',
};

const pillStyle = (active: boolean): React.CSSProperties => ({
  padding: '0.5rem 0.95rem',
  borderRadius: '999px',
  border: active ? '1px solid var(--brand-primary)' : '1px solid var(--brand-border)',
  backgroundColor: active ? 'var(--brand-primary)' : 'var(--brand-surface)',
  color: active ? '#05080F' : 'var(--brand-text-primary)',
  fontWeight: active ? 800 : 500,
  fontSize: 'var(--text-xs)',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  flexShrink: 0,
});

const loadMoreStyle: React.CSSProperties = {
  alignSelf: 'center',
  padding: '0.75rem 1.5rem',
  borderRadius: 'var(--card-radius)',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-primary)',
  fontWeight: 700,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
};
