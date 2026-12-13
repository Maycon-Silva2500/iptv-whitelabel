import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  fuzzyFilterTop,
  isAdultCategoryName,
  XtreamCodesClient,
  XtreamLiveStream,
  XtreamSeries,
  XtreamVodStream,
} from '@iptv/core';
import { useDebouncedValue } from '@iptv/ui';

interface CommandPaletteProps {
  client: XtreamCodesClient;
  parentalLocked: boolean;
  onClose: () => void;
  onPlayChannel: (channel: XtreamLiveStream, allLive: XtreamLiveStream[]) => void;
  onPlayMovie: (movie: XtreamVodStream) => void;
  onOpenSeriesSection: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  client,
  parentalLocked,
  onClose,
  onPlayChannel,
  onPlayMovie,
  onOpenSeriesSection,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 150);

  const [live, setLive] = useState<XtreamLiveStream[]>([]);
  const [movies, setMovies] = useState<XtreamVodStream[]>([]);
  const [series, setSeries] = useState<XtreamSeries[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    Promise.all([
      client.getLiveStreams(undefined, controller.signal).catch(() => []),
      client.getVodStreams(undefined, controller.signal).catch(() => []),
      client.getSeries(undefined, controller.signal).catch(() => []),
    ])
      .then(([l, m, s]) => {
        if (!active) return;
        const safeLive = Array.isArray(l) ? l : [];
        const safeMovies = Array.isArray(m) ? m : [];
        const safeSeries = Array.isArray(s) ? s : [];

        setLive(parentalLocked ? safeLive.filter((c) => !isAdultCategoryName(c.name)) : safeLive);
        setMovies(parentalLocked ? safeMovies.filter((v) => !isAdultCategoryName(v.name)) : safeMovies);
        setSeries(parentalLocked ? safeSeries.filter((x) => !isAdultCategoryName(x.name)) : safeSeries);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [client, parentalLocked]);

  const liveMatches = useMemo(
    () => fuzzyFilterTop(live, (c) => c.name || '', debouncedQuery, 6),
    [live, debouncedQuery]
  );
  const movieMatches = useMemo(
    () => fuzzyFilterTop(movies, (m) => m.name || '', debouncedQuery, 6),
    [movies, debouncedQuery]
  );
  const seriesMatches = useMemo(
    () => fuzzyFilterTop(series, (s) => s.name || '', debouncedQuery, 6),
    [series, debouncedQuery]
  );

  const hasResults =
    liveMatches.length > 0 || movieMatches.length > 0 || seriesMatches.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca Global Instantânea"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9500,
        backgroundColor: 'rgba(5, 7, 14, 0.78)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: 'clamp(16px, 6vh, 64px) 1rem 1rem',
      }}
    >
      <div
        className="atelier-glass-card animate-fade-in"
        style={{
          width: 'min(100%, 720px)',
          maxHeight: '82dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          padding: '1rem',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span aria-hidden="true" style={{ fontSize: '1.15rem', color: 'var(--brand-primary)' }}>
            🔍
          </span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar em Canais, Filmes e Séries (aceita erros de digitação)..."
            className="tv-focusable"
            style={{
              flex: 1,
              minHeight: '46px',
              padding: '0.65rem 0.9rem',
              borderRadius: '12px',
              border: '1px solid var(--brand-border)',
              backgroundColor: 'var(--brand-surface-elevated)',
              color: 'var(--brand-text-primary)',
              fontSize: 'max(16px, var(--text-sm))',
            }}
          />
          <button
            type="button"
            className="tv-focusable"
            onClick={onClose}
            style={{
              minHeight: '44px',
              padding: '0 0.9rem',
              borderRadius: '999px',
              border: '1px solid var(--brand-border)',
              backgroundColor: 'var(--brand-surface-elevated)',
              color: 'var(--brand-text-primary)',
              fontWeight: 700,
              fontSize: 'var(--text-xs)',
              cursor: 'pointer',
            }}
          >
            Esc
          </button>
        </div>

        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '0.2rem' }}>
          {loading && (
            <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
              Carregando índice de busca...
            </div>
          )}

          {!loading && !hasResults && (
            <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', padding: '0.5rem 0' }}>
              Nenhum resultado encontrado para "{query}".
            </div>
          )}

          {liveMatches.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={sectionTitleStyle}>◉ Canais ao Vivo</div>
              {liveMatches.map((ch) => (
                <button
                  key={`live-${ch.stream_id}`}
                  type="button"
                  className="tv-focusable"
                  onClick={() => {
                    onClose();
                    onPlayChannel(ch, live.slice(0, 60));
                  }}
                  style={resultRowStyle}
                >
                  <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {ch.name}
                  </span>
                  <span style={actionBadgeStyle}>▶ Assistir</span>
                </button>
              ))}
            </section>
          )}

          {movieMatches.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={sectionTitleStyle}>▶ Filmes</div>
              {movieMatches.map((m) => (
                <button
                  key={`movie-${m.stream_id}`}
                  type="button"
                  className="tv-focusable"
                  onClick={() => {
                    onClose();
                    onPlayMovie(m);
                  }}
                  style={resultRowStyle}
                >
                  <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {m.name}
                  </span>
                  <span style={actionBadgeStyle}>▶ Reproduzir</span>
                </button>
              ))}
            </section>
          )}

          {seriesMatches.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={sectionTitleStyle}>▤ Séries</div>
              {seriesMatches.map((s) => (
                <button
                  key={`series-${s.series_id}`}
                  type="button"
                  className="tv-focusable"
                  onClick={() => {
                    onClose();
                    onOpenSeriesSection();
                  }}
                  style={resultRowStyle}
                >
                  <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.name}
                  </span>
                  <span style={actionBadgeStyle}>Abrir Séries →</span>
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 800,
  color: 'var(--brand-primary)',
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
};

const resultRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '0.75rem',
  padding: '0.65rem 0.9rem',
  minHeight: '46px',
  borderRadius: '12px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-text-primary)',
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  textAlign: 'left',
  width: '100%',
};

const actionBadgeStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 800,
  color: 'var(--brand-primary)',
  flexShrink: 0,
};
