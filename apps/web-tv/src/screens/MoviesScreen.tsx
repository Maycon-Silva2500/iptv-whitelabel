import React, { useEffect, useMemo, useState } from 'react';
import {
  XtreamCategory,
  XtreamCodesClient,
  XtreamVodInfo,
  XtreamVodStream,
} from '@iptv/core';
import { ContentCard } from '@iptv/ui';

interface MoviesScreenProps {
  client: XtreamCodesClient;
  favoriteIds: Set<string>;
  getResumeProgress: (id: string) => number;
  onPlayMovie: (movie: XtreamVodStream, info?: XtreamVodInfo | null) => void;
  onToggleFavorite: (movie: XtreamVodStream) => void;
}

const PAGE_SIZE = 48;

export const MoviesScreen: React.FC<MoviesScreenProps> = ({
  client,
  favoriteIds,
  getResumeProgress,
  onPlayMovie,
  onToggleFavorite,
}) => {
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

  const openDetails = (movie: XtreamVodStream) => {
    setSelectedMovie(movie);
    setMovieInfo(null);
    setLoadingInfo(true);
    client
      .getVodInfo(movie.stream_id)
      .then((info) => setMovieInfo(info))
      .catch(() => setMovieInfo(null))
      .finally(() => setLoadingInfo(false));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movies.filter((m) => {
      if (selectedCat !== 'ALL' && m.category_id !== selectedCat) return false;
      if (q && !m.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [movies, selectedCat, search]);

  if (selectedMovie) {
    const fav = favoriteIds.has(`movie:${selectedMovie.stream_id}`);
    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <button
          type="button"
          className="tv-focusable"
          onClick={() => setSelectedMovie(null)}
          style={backBtnStyle}
        >
          ← Voltar para Filmes
        </button>

        <div
          className="movie-detail-grid"
          style={{
            backgroundColor: 'var(--brand-surface)',
            border: '1px solid var(--brand-border)',
            borderRadius: 'var(--card-radius)',
            padding: '1.5rem',
          }}
        >
          <div style={{ aspectRatio: '2 / 3', borderRadius: 'var(--card-radius)', overflow: 'hidden', backgroundColor: 'var(--brand-surface-elevated)' }}>
            {(movieInfo?.info?.movie_image || selectedMovie.stream_icon) && (
              <img
                src={movieInfo?.info?.movie_image || selectedMovie.stream_icon}
                alt={selectedMovie.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>{selectedMovie.name}</h1>

            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: 'var(--text-xs)', color: 'var(--brand-primary)' }}>
              {movieInfo?.info?.releasedate && <span>Ano: {movieInfo.info.releasedate}</span>}
              {movieInfo?.info?.duration && <span>Duração: {movieInfo.info.duration}</span>}
              {(movieInfo?.info?.rating || selectedMovie.rating) && (
                <span>★ {movieInfo?.info?.rating || selectedMovie.rating}</span>
              )}
              {movieInfo?.info?.genre && <span>{movieInfo.info.genre}</span>}
            </div>

            {loadingInfo ? (
              <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
                Carregando sinopse...
              </p>
            ) : (
              <p style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', lineHeight: 1.5 }}>
                {movieInfo?.info?.plot || 'Sem sinopse informada pelo servidor.'}
              </p>
            )}

            {movieInfo?.info?.cast && (
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
                <strong>Elenco:</strong> {movieInfo.info.cast}
              </p>
            )}

            <div style={{ display: 'flex', gap: '0.85rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="tv-focusable"
                onClick={() => onPlayMovie(selectedMovie, movieInfo)}
                style={playBtnStyle}
              >
                ▶ Assistir Filme
              </button>
              <button
                type="button"
                className="tv-focusable"
                onClick={() => onToggleFavorite(selectedMovie)}
                style={backBtnStyle}
              >
                {fav ? '★ Remover dos Favoritos' : '☆ Adicionar aos Favoritos'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Filmes (VOD)</h1>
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

      {loading && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando catálogo de filmes...</div>}
      {error && <div style={{ color: '#FCA5A5' }}>{error}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(clamp(155px, 12.5vw, 230px), 1fr))',
          gap: 'clamp(12px, 1.3vw, 22px)',
        }}
      >
        {filtered.slice(0, visibleCount).map((m) => (
          <ContentCard
            key={m.stream_id}
            title={m.name}
            subtitle={m.rating ? `★ ${m.rating}` : m.container_extension.toUpperCase()}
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

const backBtnStyle: React.CSSProperties = {
  alignSelf: 'flex-start',
  padding: '0.65rem 1.1rem',
  borderRadius: '8px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontWeight: 600,
  fontSize: 'var(--text-xs)',
  cursor: 'pointer',
};

const playBtnStyle: React.CSSProperties = {
  padding: '0.75rem 1.4rem',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#05080F',
  fontWeight: 800,
  fontSize: 'var(--text-sm)',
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
