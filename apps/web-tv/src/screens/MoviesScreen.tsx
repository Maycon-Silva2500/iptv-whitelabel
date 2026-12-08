import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  isAdultCategoryName,
  XtreamCategory,
  XtreamCodesClient,
  XtreamVodInfo,
  XtreamVodStream,
} from '@iptv/core';
import { ContentCard } from '@iptv/ui';

interface MoviesScreenProps {
  client: XtreamCodesClient;
  favoriteIds: Set<string>;
  parentalEnabled: boolean;
  adultUnlocked: boolean;
  onRequestUnlock: (onUnlocked: () => void) => void;
  getResumeProgress: (id: string) => number;
  onPlayMovie: (movie: XtreamVodStream, info?: XtreamVodInfo | null) => void;
  onToggleFavorite: (movie: XtreamVodStream) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

function firstBackdrop(value: string[] | string | undefined): string | undefined {
  if (Array.isArray(value)) return value.find((v) => typeof v === 'string' && v.trim().length > 0);
  if (typeof value === 'string' && value.trim().length > 0) return value;
  return undefined;
}

const PAGE_SIZE = 24;

export const MoviesScreen: React.FC<MoviesScreenProps> = ({
  client,
  favoriteIds,
  parentalEnabled,
  adultUnlocked,
  onRequestUnlock,
  getResumeProgress,
  onPlayMovie,
  onToggleFavorite,
  registerBackHandler,
}) => {
  const detailReqRef = useRef(0);
  const [categories, setCategories] = useState<XtreamCategory[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [movies, setMovies] = useState<XtreamVodStream[]>([]);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMovie, setSelectedMovie] = useState<XtreamVodStream | null>(null);
  const [movieInfo, setMovieInfo] = useState<XtreamVodInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([client.getVodCategories(), client.getVodStreams()])
      .then(([cats, list]) => {
        if (!active) return;
        setCategories(Array.isArray(cats) ? cats : []);
        setMovies(Array.isArray(list) ? list : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erro ao carregar filmes.');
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
    if (selectedMovie) {
      registerBackHandler(() => {
        setSelectedMovie(null);
        return true;
      });
    } else {
      registerBackHandler(null);
    }
    return () => registerBackHandler(null);
  }, [registerBackHandler, selectedMovie]);

  const openDetails = (movie: XtreamVodStream) => {
    const reqId = ++detailReqRef.current;
    setSelectedMovie(movie);
    setMovieInfo(null);
    setLoadingInfo(true);
    client
      .getVodInfo(movie.stream_id)
      .then((info) => {
        if (detailReqRef.current === reqId) setMovieInfo(info);
      })
      .catch(() => {
        if (detailReqRef.current === reqId) setMovieInfo(null);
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
    return movies.filter((m) => {
      const catId = String(m.category_id ?? '');
      if (isLocked) {
        if (adultCatIds.has(catId) || isAdultCategoryName(m.name)) {
          return false;
        }
      }
      if (selectedCat !== 'ALL' && catId !== selectedCat) return false;
      if (q && !(m.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [movies, selectedCat, search, isLocked, adultCatIds]);

  if (selectedMovie) {
    const fav = favoriteIds.has(`movie:${selectedMovie.stream_id}`);
    const posterSrc = movieInfo?.info?.movie_image || selectedMovie.stream_icon;
    const backdropSrc = firstBackdrop(movieInfo?.info?.backdrop_path) || posterSrc;
    const resumePct = getResumeProgress(`movie:${selectedMovie.stream_id}`);

    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
        <button
          type="button"
          className="tv-focusable"
          onClick={() => setSelectedMovie(null)}
          style={glassBtnStyle}
        >
          ← Voltar para Filmes
        </button>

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
                  alt={selectedMovie.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem', minWidth: 0 }}>
              <h1
                style={{
                  fontSize: 'var(--text-2xl)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.15,
                }}
              >
                {selectedMovie.name}
              </h1>

              {/* Metadata Chips */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {(movieInfo?.info?.rating || selectedMovie.rating) && (
                  <span style={accentChipStyle}>
                    ★ {movieInfo?.info?.rating || selectedMovie.rating}
                  </span>
                )}
                {movieInfo?.info?.releasedate && (
                  <span style={metaChipStyle}>{movieInfo.info.releasedate}</span>
                )}
                {movieInfo?.info?.duration && (
                  <span style={metaChipStyle}>{movieInfo.info.duration}</span>
                )}
                {movieInfo?.info?.genre && (
                  <span style={metaChipStyle}>{movieInfo.info.genre}</span>
                )}
                {selectedMovie.container_extension && (
                  <span style={metaChipStyle}>{selectedMovie.container_extension.toUpperCase()}</span>
                )}
              </div>

              {resumePct > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', maxWidth: '320px' }}>
                  <div
                    style={{
                      flex: 1,
                      height: '4px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(255,255,255,0.16)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${resumePct}%`,
                        height: '100%',
                        backgroundColor: 'var(--brand-primary)',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-primary)', fontWeight: 700 }}>
                    {resumePct}% assistido
                  </span>
                </div>
              )}

              {loadingInfo ? (
                <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
                  Carregando sinopse...
                </p>
              ) : (
                <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', lineHeight: 1.6 }}>
                  {movieInfo?.info?.plot || 'Sem sinopse informada pelo servidor.'}
                </p>
              )}

              {movieInfo?.info?.cast && (
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--brand-text-primary)' }}>Elenco:</strong> {movieInfo.info.cast}
                </p>
              )}

              <div style={{ display: 'flex', gap: '0.85rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onPlayMovie(selectedMovie, movieInfo)}
                  style={playBtnStyle}
                >
                  {resumePct > 0 ? '▶ Continuar Filme' : '▶ Assistir'}
                </button>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onToggleFavorite(selectedMovie)}
                  style={glassBtnStyle}
                >
                  {fav ? '★ Favorito' : '☆ Favoritar'}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
            Filmes (VOD)
          </h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            {filtered.length} filmes disponíveis
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder="Buscar filme..."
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
          Todos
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

      {loading && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando catálogo de filmes...</div>}
      {error && <div style={{ color: '#FCA5A5' }}>{error}</div>}

      <div className="content-grid-poster">
        {filtered.slice(0, visibleCount).map((m) => (
          <ContentCard
            key={m.stream_id}
            title={m.name || 'Filme sem título'}
            subtitle={m.rating ? `★ ${m.rating}` : (m.container_extension || 'VOD').toUpperCase()}
            imageUrl={m.stream_icon || undefined}
            aspect="poster"
            isFavorite={favoriteIds.has(`movie:${m.stream_id}`)}
            progressPercent={getResumeProgress(`movie:${m.stream_id}`)}
            onSelect={() => openDetails(m)}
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
          Carregar mais filmes ({filtered.length - visibleCount} restantes)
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
  alignSelf: 'flex-start',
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
