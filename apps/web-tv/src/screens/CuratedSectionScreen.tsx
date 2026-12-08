import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  isAdultCategoryName,
  XtreamCodesClient,
  XtreamEpisode,
  XtreamSeries,
  XtreamSeriesInfo,
  XtreamVodInfo,
  XtreamVodStream,
} from '@iptv/core';
import { ContentCard } from '@iptv/ui';

export interface CuratedSectionScreenProps {
  section: 'kids' | 'animes';
  client: XtreamCodesClient;
  favoriteIds: Set<string>;
  parentalEnabled: boolean;
  onPlayMovie: (movie: XtreamVodStream, info?: XtreamVodInfo | null) => void;
  onPlayEpisode: (series: XtreamSeries, episode: XtreamEpisode) => void;
  onToggleFavoriteMovie: (movie: XtreamVodStream) => void;
  onToggleFavoriteSeries: (series: XtreamSeries) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

type MediaFilter = 'all' | 'movies' | 'series';

type CuratedItem =
  | { kind: 'movie'; key: string; movie: XtreamVodStream }
  | { kind: 'series'; key: string; series: XtreamSeries };

const PAGE_SIZE = 24;

const SECTION_PATTERNS: Record<'kids' | 'animes', RegExp> = {
  kids: /\b(kids|infantil|desenho|desenhos|disney|pixar|anima[cç][aã]o|cartoon|nickelodeon|crian[cç]a|crian[cç]as|infanto)\b/i,
  animes: /\b(anime|animes|otaku|manga|mang[aá]|crunchyroll|shounen|dragon\s*ball|naruto|one\s*piece|dorama)\b/i,
};

function firstBackdrop(value: string[] | string | undefined): string | undefined {
  if (Array.isArray(value)) return value.find((v) => typeof v === 'string' && v.trim().length > 0);
  if (typeof value === 'string' && value.trim().length > 0) return value;
  return undefined;
}

function normalizeEpisodesMap(raw: unknown): Record<string, XtreamEpisode[]> {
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

export const CuratedSectionScreen: React.FC<CuratedSectionScreenProps> = ({
  section,
  client,
  favoriteIds,
  parentalEnabled,
  onPlayMovie,
  onPlayEpisode,
  onToggleFavoriteMovie: _onToggleFavoriteMovie,
  onToggleFavoriteSeries,
  registerBackHandler,
}) => {
  const detailReqRef = useRef(0);

  const [movies, setMovies] = useState<XtreamVodStream[]>([]);
  const [seriesList, setSeriesList] = useState<XtreamSeries[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [selectedSeries, setSelectedSeries] = useState<XtreamSeries | null>(null);
  const [seriesInfo, setSeriesInfo] = useState<XtreamSeriesInfo | null>(null);
  const [activeSeason, setActiveSeason] = useState<string>('1');
  const [loadingInfo, setLoadingInfo] = useState(false);

  // Reseta estado visual ao alternar entre Kids e Animes
  useEffect(() => {
    setSelectedSeries(null);
    setSeriesInfo(null);
    setMediaFilter('all');
    setSearch('');
    setVisibleCount(PAGE_SIZE);
  }, [section]);

  // Navegação Voltar (TV D-Pad / Android Back) fecha detalhes da série antes de sair da seção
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const pattern = SECTION_PATTERNS[section];
    const hideAdult = parentalEnabled || section === 'kids';

    Promise.all([
      client.getVodCategories().catch(() => []),
      client.getVodStreams().catch(() => []),
      client.getSeriesCategories().catch(() => []),
      client.getSeries().catch(() => []),
    ])
      .then(([vodCats, vodStreams, seriesCats, seriesItems]) => {
        if (!active) return;

        const safeVodCats = Array.isArray(vodCats) ? vodCats : [];
        const safeVodStreams = Array.isArray(vodStreams) ? vodStreams : [];
        const safeSeriesCats = Array.isArray(seriesCats) ? seriesCats : [];
        const safeSeriesItems = Array.isArray(seriesItems) ? seriesItems : [];

        const matchedVodCatIds = new Set(
          safeVodCats
            .filter((c) => pattern.test(c.category_name || ''))
            .map((c) => String(c.category_id ?? ''))
        );
        const adultVodCatIds = new Set(
          safeVodCats
            .filter((c) => isAdultCategoryName(c.category_name))
            .map((c) => String(c.category_id ?? ''))
        );

        const matchedSeriesCatIds = new Set(
          safeSeriesCats
            .filter((c) => pattern.test(c.category_name || ''))
            .map((c) => String(c.category_id ?? ''))
        );
        const adultSeriesCatIds = new Set(
          safeSeriesCats
            .filter((c) => isAdultCategoryName(c.category_name))
            .map((c) => String(c.category_id ?? ''))
        );

        const filteredMovies = safeVodStreams.filter((m) => {
          const catId = String(m.category_id ?? '');
          if (hideAdult && (adultVodCatIds.has(catId) || isAdultCategoryName(m.name))) {
            return false;
          }
          return matchedVodCatIds.has(catId) || pattern.test(m.name || '');
        });

        const filteredSeries = safeSeriesItems.filter((s) => {
          const catId = String(s.category_id ?? '');
          if (hideAdult && (adultSeriesCatIds.has(catId) || isAdultCategoryName(s.name))) {
            return false;
          }
          return matchedSeriesCatIds.has(catId) || pattern.test(s.name || '');
        });

        setMovies(filteredMovies);
        setSeriesList(filteredSeries);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : `Erro ao carregar catálogo de ${section === 'kids' ? 'Kids' : 'Animes'}.`
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [client, section, parentalEnabled]);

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

  const combinedItems = useMemo<CuratedItem[]>(() => {
    const q = search.trim().toLowerCase();
    const list: CuratedItem[] = [];

    if (mediaFilter === 'all' || mediaFilter === 'movies') {
      for (const m of movies) {
        if (q && !(m.name || '').toLowerCase().includes(q)) continue;
        list.push({ kind: 'movie', key: `movie:${m.stream_id}`, movie: m });
      }
    }

    if (mediaFilter === 'all' || mediaFilter === 'series') {
      for (const s of seriesList) {
        if (q && !(s.name || '').toLowerCase().includes(q)) continue;
        list.push({ kind: 'series', key: `series:${s.series_id}`, series: s });
      }
    }

    return list;
  }, [movies, seriesList, mediaFilter, search]);

  const sectionLabel = section === 'kids' ? 'Kids & Desenhos' : 'Animes';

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

    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => setSelectedSeries(null)}
            style={glassBtnStyle}
          >
            ← Voltar para {sectionLabel}
          </button>

          <button
            type="button"
            className="tv-focusable"
            onClick={() => onToggleFavoriteSeries(selectedSeries)}
            style={glassBtnStyle}
          >
            {fav ? '★ Favorito' : '☆ Favoritar'}
          </button>
        </div>

        <section
          className="atelier-glass-card"
          style={{
            position: 'relative',
            overflow: 'hidden',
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
                'linear-gradient(135deg, rgba(7, 8, 12, 0.88) 0%, rgba(17, 19, 26, 0.74) 55%, rgba(7, 8, 12, 0.92) 100%)',
              pointerEvents: 'none',
            }}
          />

          <div className="movie-detail-grid" style={{ position: 'relative', zIndex: 2, alignItems: 'start' }}>
            <div className="movie-detail-poster">
              {posterSrc && (
                <img
                  src={posterSrc}
                  alt={selectedSeries.name || 'Série'}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', minWidth: 0 }}>
              <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: '#F5F5F7', lineHeight: 1.15 }}>
                {selectedSeries.name || 'Série sem título'}
              </h1>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {rating && <span style={accentChipStyle}>★ {rating}</span>}
                {genre && <span style={metaChipStyle}>{genre}</span>}
                {seasonKeys.length > 0 && (
                  <span style={metaChipStyle}>
                    {seasonKeys.length} {seasonKeys.length === 1 ? 'temporada' : 'temporadas'}
                  </span>
                )}
              </div>

              <p style={{ fontSize: 'var(--text-sm)', color: '#CBD5E1', lineHeight: 1.6 }}>
                {seriesInfo?.info?.plot || selectedSeries.plot || 'Sem sinopse disponível.'}
              </p>

              {episodes[0] && (
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => onPlayEpisode(selectedSeries, episodes[0])}
                    style={playBtnStyle}
                  >
                    ▶ Assistir T{episodes[0].season ?? activeSeason}E{episodes[0].episode_num ?? 1}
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
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginTop: '0.25rem' }}>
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
            {sectionLabel}
          </h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            {combinedItems.length} títulos encontrados ({movies.length} filmes • {seriesList.length} séries)
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder={section === 'kids' ? 'Buscar desenho ou filme infantil...' : 'Buscar anime...'}
          className="tv-focusable screen-search-input"
        />
      </header>

      {/* Filtros: Todos | Filmes | Séries */}
      <div className="category-pills-row">
        {[
          { id: 'all' as MediaFilter, label: `Todos (${movies.length + seriesList.length})` },
          { id: 'movies' as MediaFilter, label: `Filmes (${movies.length})` },
          { id: 'series' as MediaFilter, label: `Séries (${seriesList.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="tv-focusable"
            onClick={() => {
              setMediaFilter(tab.id);
              setVisibleCount(PAGE_SIZE);
            }}
            style={pillStyle(mediaFilter === tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && (
        <div style={{ color: 'var(--brand-text-secondary)' }}>
          Carregando catálogo de {sectionLabel}...
        </div>
      )}
      {error && <div style={{ color: 'var(--brand-danger)' }}>{error}</div>}

      {!loading && !error && combinedItems.length === 0 && (
        <div className="atelier-glass-card" style={{ padding: '1.35rem', color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
          Nenhum conteúdo correspondente encontrado no servidor Xtream Codes para {sectionLabel}.
        </div>
      )}

      <div className="content-grid-poster">
        {combinedItems.slice(0, visibleCount).map((entry) =>
          entry.kind === 'movie' ? (
            <ContentCard
              key={entry.key}
              title={entry.movie.name || 'Filme sem título'}
              subtitle={
                entry.movie.rating
                  ? `★ ${entry.movie.rating}`
                  : (entry.movie.container_extension || 'FILME').toUpperCase()
              }
              badge="FILME"
              imageUrl={entry.movie.stream_icon || undefined}
              aspect="poster"
              isFavorite={favoriteIds.has(`movie:${entry.movie.stream_id}`)}
              onSelect={() => onPlayMovie(entry.movie)}
            />
          ) : (
            <ContentCard
              key={entry.key}
              title={entry.series.name || 'Série sem título'}
              subtitle={entry.series.rating ? `★ ${entry.series.rating}` : entry.series.genre || 'Série'}
              badge="SÉRIE"
              imageUrl={entry.series.cover || undefined}
              aspect="poster"
              isFavorite={favoriteIds.has(`series:${entry.series.series_id}`)}
              onSelect={() => openSeries(entry.series)}
            />
          )
        )}
      </div>

      {visibleCount < combinedItems.length && (
        <button
          type="button"
          className="tv-focusable"
          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          style={loadMoreStyle}
        >
          Carregar mais ({combinedItems.length - visibleCount} restantes)
        </button>
      )}
    </div>
  );
};

// Mantém referência de tipo sem warnings caso onToggleFavoriteMovie seja usado futuramente em quick-action
export type { XtreamVodStream as CuratedVodStream };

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
  backgroundColor: 'rgba(255, 255, 255, 0.08)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  color: '#F5F5F7',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
};

const accentChipStyle: React.CSSProperties = {
  ...metaChipStyle,
  backgroundColor: 'rgba(229, 184, 105, 0.2)',
  border: '1px solid rgba(229, 184, 105, 0.45)',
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
