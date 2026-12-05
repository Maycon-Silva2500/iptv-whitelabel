import React, { useEffect, useMemo, useState } from 'react';
import {
  XtreamCategory,
  XtreamCodesClient,
  XtreamEpisode,
  XtreamSeries,
  XtreamSeriesInfo,
} from '@iptv/core';
import { ContentCard } from '@iptv/ui';

interface SeriesScreenProps {
  client: XtreamCodesClient;
  favoriteIds: Set<string>;
  onPlayEpisode: (series: XtreamSeries, episode: XtreamEpisode) => void;
  onToggleFavorite: (series: XtreamSeries) => void;
}

const PAGE_SIZE = 48;

export const SeriesScreen: React.FC<SeriesScreenProps> = ({
  client,
  favoriteIds,
  onPlayEpisode,
  onToggleFavorite,
}) => {
  const [categories, setCategories] = useState<XtreamCategory[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [seriesList, setSeriesList] = useState<XtreamSeries[]>([]);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSeries, setSelectedSeries] = useState<XtreamSeries | null>(null);
  const [seriesInfo, setSeriesInfo] = useState<XtreamSeriesInfo | null>(null);
  const [activeSeason, setActiveSeason] = useState<string>('1');
  const [loadingInfo, setLoadingInfo] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([client.getSeriesCategories(), client.getSeries()])
      .then(([cats, list]) => {
        if (!active) return;
        setCategories(Array.isArray(cats) ? cats : []);
        setSeriesList(Array.isArray(list) ? list : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erro ao carregar séries.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client]);

  const openSeries = (series: XtreamSeries) => {
    setSelectedSeries(series);
    setSeriesInfo(null);
    setLoadingInfo(true);
    client
      .getSeriesInfo(series.series_id)
      .then((info) => {
        setSeriesInfo(info);
        const seasonKeys = Object.keys(info?.episodes ?? {});
        if (seasonKeys.length > 0) {
          setActiveSeason(seasonKeys[0]);
        }
      })
      .catch(() => setSeriesInfo(null))
      .finally(() => setLoadingInfo(false));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return seriesList.filter((s) => {
      if (selectedCat !== 'ALL' && s.category_id !== selectedCat) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [seriesList, selectedCat, search]);

  if (selectedSeries) {
    const seasonKeys = Object.keys(seriesInfo?.episodes ?? {});
    const episodes = seriesInfo?.episodes?.[activeSeason] ?? [];
    const fav = favoriteIds.has(`series:${selectedSeries.series_id}`);

    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setSelectedSeries(null)}
            style={secondaryBtnStyle}
          >
            ← Voltar para Séries
          </button>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => onToggleFavorite(selectedSeries)}
            style={secondaryBtnStyle}
          >
            {fav ? '★ Favorito' : '☆ Favoritar Série'}
          </button>
        </div>

        <div
          style={{
            backgroundColor: 'var(--brand-surface)',
            border: '1px solid var(--brand-border)',
            borderRadius: 'var(--card-radius)',
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>{selectedSeries.name}</h1>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)', lineHeight: 1.5 }}>
            {seriesInfo?.info?.plot || selectedSeries.plot || 'Sem sinopse disponível.'}
          </p>
        </div>

        {loadingInfo && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando temporadas e episódios...</div>}

        {seasonKeys.length > 0 && (
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            {seasonKeys.map((seasonKey) => (
              <button
                key={seasonKey}
                type="button"
                className="tv-focusable"
                onClick={() => setActiveSeason(seasonKey)}
                style={pillStyle(activeSeason === seasonKey)}
              >
                Temporada {seasonKey}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {episodes.map((ep) => (
            <button
              key={ep.id}
              type="button"
              className="tv-focusable"
              onClick={() => onPlayEpisode(selectedSeries, ep)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                padding: '0.9rem 1.15rem',
                borderRadius: 'var(--card-radius)',
                border: '1px solid var(--brand-border)',
                backgroundColor: 'var(--brand-surface)',
                color: 'var(--brand-text-primary)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  T{ep.season}E{ep.episode_num} — {ep.title}
                </div>
                {ep.info?.plot && (
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginTop: '0.2rem' }}>
                    {ep.info.plot}
                  </div>
                )}
              </div>
              <span style={{ color: 'var(--brand-primary)', fontWeight: 800, fontSize: 'var(--text-xs)', flexShrink: 0 }}>
                ▶ Assistir
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Séries</h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            {filtered.length} séries disponíveis
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder="Buscar série..."
          className="tv-focusable"
          style={searchStyle}
        />
      </header>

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
          Todas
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

      {loading && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando séries...</div>}
      {error && <div style={{ color: '#FCA5A5' }}>{error}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(155px, 12.5vw, 230px), 1fr))',
          gap: 'clamp(12px, 1.3vw, 22px)',
        }}
      >
        {filtered.slice(0, visibleCount).map((s) => (
          <ContentCard
            key={s.series_id}
            title={s.name}
            subtitle={s.rating ? `★ ${s.rating}` : s.genre}
            imageUrl={s.cover || undefined}
            aspect="poster"
            isFavorite={favoriteIds.has(`series:${s.series_id}`)}
            onSelect={() => openSeries(s)}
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
          Carregar mais séries ({filtered.length - visibleCount} restantes)
        </button>
      )}
    </div>
  );
};

const searchStyle: React.CSSProperties = {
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

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.65rem 1.1rem',
  borderRadius: '8px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};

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
