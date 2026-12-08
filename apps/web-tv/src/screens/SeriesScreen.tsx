import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  isAdultCategoryName,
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
  parentalEnabled: boolean;
  adultUnlocked: boolean;
  onRequestUnlock: (onUnlocked: () => void) => void;
  onPlayEpisode: (series: XtreamSeries, episode: XtreamEpisode) => void;
  onToggleFavorite: (series: XtreamSeries) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

function firstBackdrop(value: string[] | string | undefined): string | undefined {
  if (Array.isArray(value)) return value.find((v) => typeof v === 'string' && v.trim().length > 0);
  if (typeof value === 'string' && value.trim().length > 0) return value;
  return undefined;
}

function normalizeEpisodesMap(
  raw: unknown
): Record<string, XtreamEpisode[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, XtreamEpisode[]> = {};
  for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(list)) {
      result[key] = list as XtreamEpisode[];
    }
  }
  return result;
}

const PAGE_SIZE = 24;

export const SeriesScreen: React.FC<SeriesScreenProps> = ({
  client,
  favoriteIds,
  parentalEnabled,
  adultUnlocked,
  onRequestUnlock,
  onPlayEpisode,
  onToggleFavorite,
  registerBackHandler,
}) => {
  const detailReqRef = useRef(0);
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

  useEffect(() => {
    if (!registerBackHandler) return;
    if (selectedSeries) {
      registerBackHandler(() => {
        setSelectedSeries(null);
        return true;
      });
    } else {
      registerBackHandler(null);
    }
    return () => registerBackHandler(null);
  }, [registerBackHandler, selectedSeries]);

  const openSeries = (series: XtreamSeries) => {
    const reqId = ++detailReqRef.current;
    setSelectedSeries(series);
    setSeriesInfo(null);
    setLoadingInfo(true);
    client
      .getSeriesInfo(series.series_id)
      .then((info) => {
        if (detailReqRef.current !== reqId) return;
        setSeriesInfo(info);
        const episodesMap = normalizeEpisodesMap(info?.episodes);
        const seasonKeys = Object.keys(episodesMap);
        if (seasonKeys.length > 0) {
          setActiveSeason(seasonKeys[0]);
        }
      })
      .catch(() => {
        if (detailReqRef.current === reqId) setSeriesInfo(null);
      })
      .finally(() => {
        if (detailReqRef.current === reqId) setLoadingInfo(false);
      });
  };

  const adultCatIds = useMemo(
    () =>
      new Set(
        categories
          .filter((c) => isAdultCategoryName(c.category_name))
          .map((c) => String(c.category_id ?? ''))
      ),
    [categories]
  );

  const isLocked = parentalEnabled && !adultUnlocked;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return seriesList.filter((s) => {
      const catId = String(s.category_id ?? '');
      if (isLocked) {
        if (adultCatIds.has(catId) || isAdultCategoryName(s.name)) {
          return false;
        }
      }
      if (selectedCat !== 'ALL' && catId !== selectedCat) return false;
      if (q && !(s.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [seriesList, selectedCat, search, isLocked, adultCatIds]);

  if (selectedSeries) {
    const episodesMap = normalizeEpisodesMap(seriesInfo?.episodes);
    const seasonKeys = Object.keys(episodesMap);
    const episodes = episodesMap[activeSeason] ?? [];
    const fav = favoriteIds.has(`series:${selectedSeries.series_id}`);
    const posterSrc = seriesInfo?.info?.cover || selectedSeries.cover;
    const backdropSrc =
      firstBackdrop(seriesInfo?.info?.backdrop_path) ||
      firstBackdrop(selectedSeries.backdrop_path) ||
      posterSrc;
    const rating = seriesInfo?.info?.rating || selectedSeries.rating;
    const genre = seriesInfo?.info?.genre || selectedSeries.genre;
    const releaseDate = seriesInfo?.info?.releaseDate || selectedSeries.releaseDate;

    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setSelectedSeries(null)}
            style={glassBtnStyle}
          >
            ← Voltar para Séries
          </button>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => onToggleFavorite(selectedSeries)}
            style={glassBtnStyle}
          >
            {fav ? '★ Favorito' : '☆ Favoritar'}
          </button>
        </div>

        {/* Ambient Focus Stage */}
        <section
          className="atelier-glass-card"
          style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 'calc(var(--card-radius) + 4px)',
            border: '1px solid var(--glass-border, var(--brand-border))',
            backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.76))',
            backdropFilter: 'blur(var(--glass-blur, 18px))',
            padding: 'clamp(1.25rem, 2.5vw, 2.25rem)',
          }}
        >
          {backdropSrc && (
            <img
              src={backdropSrc}
              alt=""
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'blur(22px) saturate(1.15)',
                transform: 'scale(1.1)',
                opacity: 0.28,
                pointerEvents: 'none',
              }}
            />
          )}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(135deg, rgba(7, 8, 12, 0.88) 0%, rgba(17, 19, 26, 0.72) 55%, rgba(7, 8, 12, 0.92) 100%)',
              pointerEvents: 'none',
            }}
          />

          <div className="movie-detail-grid" style={{ position: 'relative', zIndex: 2, alignItems: 'start' }}>
            <div
              className="movie-detail-poster"
              style={{
                boxShadow: '0 20px 44px rgba(0, 0, 0, 0.6)',
                border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.12))',
              }}
            >
              {posterSrc && (
                <img
                  src={posterSrc}
                  alt={selectedSeries.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', minWidth: 0 }}>
              <h1
                style={{
                  fontSize: 'var(--text-2xl)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.15,
                }}
              >
                {selectedSeries.name}
              </h1>

              {/* Metadata Chips */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {rating && <span style={accentChipStyle}>★ {rating}</span>}
                {releaseDate && <span style={metaChipStyle}>{releaseDate}</span>}
                {genre && <span style={metaChipStyle}>{genre}</span>}
                {seasonKeys.length > 0 && (
                  <span style={metaChipStyle}>
                    {seasonKeys.length} {seasonKeys.length === 1 ? 'temporada' : 'temporadas'}
                  </span>
                )}
              </div>

              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)', lineHeight: 1.6 }}>
                {seriesInfo?.info?.plot || selectedSeries.plot || 'Sem sinopse disponível.'}
              </p>

              {episodes[0] && (
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => onPlayEpisode(selectedSeries, episodes[0])}
                    style={playBtnStyle}
                  >
                    ▶ Assistir T{episodes[0].season}E{episodes[0].episode_num}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {loadingInfo && (
          <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando temporadas e episódios...</div>
        )}

        {seasonKeys.length > 0 && (
          <div className="category-pills-row">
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
              className="tv-focusable atelier-glass-card"
              onClick={() => onPlayEpisode(selectedSeries, ep)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.9rem',
                padding: '0.95rem 1.15rem',
                minHeight: '56px',
                color: 'var(--brand-text-primary)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  <span style={{ color: 'var(--brand-primary)', marginRight: '0.45rem' }}>
                    T{ep.season ?? activeSeason}E{ep.episode_num ?? ''}
                  </span>
                  {ep.title || `Episódio ${ep.episode_num ?? ''}`}
                </div>
                {ep.info?.plot && (
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--brand-text-secondary)',
                      marginTop: '0.25rem',
                      lineHeight: 1.45,
                    }}
                  >
                    {ep.info.plot}
                  </div>
                )}
              </div>
              <span
                style={{
                  padding: '0.4rem 0.85rem',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(229, 184, 105, 0.14)',
                  border: '1px solid rgba(229, 184, 105, 0.35)',
                  color: 'var(--brand-primary)',
                  fontWeight: 800,
                  fontSize: 'var(--text-xs)',
                  flexShrink: 0,
                }}
              >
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
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
            Séries
          </h1>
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
          className="tv-focusable screen-search-input"
        />
      </header>

      <div className="category-pills-row">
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
        {categories.map((cat) => {
          const catId = String(cat.category_id ?? '');
          const isAdultCat = adultCatIds.has(catId);
          return (
            <button
              key={catId}
              type="button"
              className="tv-focusable"
              onClick={() => {
                if (isLocked && isAdultCat) {
                  onRequestUnlock(() => {
                    setSelectedCat(catId);
                    setVisibleCount(PAGE_SIZE);
                  });
                  return;
                }
                setSelectedCat(catId);
                setVisibleCount(PAGE_SIZE);
              }}
              style={pillStyle(selectedCat === catId)}
            >
              {isLocked && isAdultCat ? '🔒 ' : ''}
              {cat.category_name || 'Sem Categoria'}
            </button>
          );
        })}
      </div>

      {loading && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando séries...</div>}
      {error && <div style={{ color: '#FCA5A5' }}>{error}</div>}

      <div className="content-grid-poster">
        {filtered.slice(0, visibleCount).map((s) => (
          <ContentCard
            key={s.series_id}
            title={s.name || 'Série sem título'}
            subtitle={s.rating ? `★ ${s.rating}` : s.genre || 'Série'}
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

const pillStyle = (active: boolean): React.CSSProperties => ({
  padding: '0.55rem 1.05rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: active ? '1px solid var(--brand-primary)' : '1px solid var(--brand-border)',
  backgroundColor: active ? 'var(--brand-primary)' : 'var(--brand-surface)',
  color: active ? '#07080C' : 'var(--brand-text-primary)',
  fontWeight: active ? 800 : 500,
  fontSize: 'var(--text-xs)',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  flexShrink: 0,
});

const metaChipStyle: React.CSSProperties = {
  padding: '0.3rem 0.75rem',
  borderRadius: '999px',
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.1))',
  color: 'var(--brand-text-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
};

const accentChipStyle: React.CSSProperties = {
  ...metaChipStyle,
  backgroundColor: 'rgba(229, 184, 105, 0.15)',
  border: '1px solid rgba(229, 184, 105, 0.4)',
  color: 'var(--brand-primary)',
  fontWeight: 800,
};

const glassBtnStyle: React.CSSProperties = {
  padding: '0.7rem 1.2rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};

const playBtnStyle: React.CSSProperties = {
  padding: '0.75rem 1.55rem',
  minHeight: '46px',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
};

const loadMoreStyle: React.CSSProperties = {
  alignSelf: 'center',
  padding: '0.75rem 1.6rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-primary)',
  fontWeight: 700,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
};
