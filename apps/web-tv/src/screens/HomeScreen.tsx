import React, { useEffect, useState } from 'react';
import {
  DecodedEpgEntry,
  FavoriteItem,
  WatchHistoryItem,
  XtreamAuthResponse,
  XtreamCodesClient,
  XtreamLiveStream,
  XtreamVodInfo,
  XtreamVodStream,
} from '@iptv/core';
import { ContentCard, NavSectionId, useBrandTheme } from '@iptv/ui';

interface HomeScreenProps {
  client: XtreamCodesClient;
  authInfo: XtreamAuthResponse;
  serverOrigin: string;
  history: WatchHistoryItem[];
  favorites: FavoriteItem[];
  onNavigate: (section: NavSectionId) => void;
  onResumeItem: (item: WatchHistoryItem) => void;
  onPlayFavorite: (item: FavoriteItem) => void;
  onPlayChannel: (channel: XtreamLiveStream, categoryChannels?: XtreamLiveStream[]) => void;
  onPlayMovie: (movie: XtreamVodStream, info?: XtreamVodInfo | null) => void;
}

interface LiveEpgRow {
  channel: XtreamLiveStream;
  currentEntry: DecodedEpgEntry | null;
}

function contentTypeLabel(type: 'live' | 'movie' | 'series'): string {
  if (type === 'live') return 'AO VIVO';
  if (type === 'movie') return 'FILME';
  return 'SÉRIE';
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  client,
  authInfo,
  serverOrigin,
  history,
  favorites,
  onNavigate,
  onResumeItem,
  onPlayFavorite,
  onPlayChannel,
  onPlayMovie,
}) => {
  const { brand } = useBrandTheme();
  const userInfo = authInfo?.user_info;
  const activeCons = userInfo?.active_cons ?? '0';
  const maxCons = userInfo?.max_connections ?? '1';

  const [liveChannels, setLiveChannels] = useState<XtreamLiveStream[]>([]);
  const [epgRows, setEpgRows] = useState<LiveEpgRow[]>([]);
  const [loadingEpg, setLoadingEpg] = useState(true);

  const [latestMovies, setLatestMovies] = useState<XtreamVodStream[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  // Carrega canais ao vivo + short EPG real para o painel esquerdo
  useEffect(() => {
    let active = true;
    setLoadingEpg(true);

    client
      .getLiveStreams()
      .then(async (list) => {
        if (!active) return;
        const safe = Array.isArray(list) ? list : [];
        const firstSix = safe.slice(0, 6);
        setLiveChannels(firstSix);

        const displayChannels = firstSix.slice(0, 5);
        const rows = await Promise.all(
          displayChannels.map(async (channel): Promise<LiveEpgRow> => {
            try {
              const entries = await client.getShortEpg(channel.stream_id, 2);
              const safeEntries = Array.isArray(entries) ? entries : [];
              const liveNow = safeEntries.find((e) => e.isLiveNow) ?? safeEntries[0] ?? null;
              return { channel, currentEntry: liveNow };
            } catch {
              return { channel, currentEntry: null };
            }
          })
        );

        if (active) {
          setEpgRows(rows);
        }
      })
      .catch(() => {
        if (active) {
          setLiveChannels([]);
          setEpgRows([]);
        }
      })
      .finally(() => {
        if (active) setLoadingEpg(false);
      });

    return () => {
      active = false;
    };
  }, [client]);

  // Carrega os 5 filmes lançamentos mais recentes (ordenados por `added` desc)
  useEffect(() => {
    let active = true;
    setLoadingMovies(true);

    client
      .getVodStreams()
      .then((list) => {
        if (!active) return;
        const safe = Array.isArray(list) ? list : [];
        const sorted = [...safe].sort((a, b) => Number(b.added || 0) - Number(a.added || 0));
        setLatestMovies(sorted.slice(0, 5));
        setActiveSlide(0);
      })
      .catch(() => {
        if (active) setLatestMovies([]);
      })
      .finally(() => {
        if (active) setLoadingMovies(false);
      });

    return () => {
      active = false;
    };
  }, [client]);

  // Rotação automática a cada 5s (pausa quando em hover ou foco D-Pad)
  useEffect(() => {
    if (latestMovies.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % latestMovies.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [latestMovies.length, carouselPaused]);

  const activeMovie = latestMovies[activeSlide] ?? null;

  const stepSlide = (delta: number) => {
    if (latestMovies.length <= 1) return;
    setActiveSlide((prev) => (prev + delta + latestMovies.length) % latestMovies.length);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Dual Hero Showcase: Guia EPG ao Vivo (Esquerda) + 5 Lançamentos em Destaque (Direita) */}
      <section className="home-dual-hero">
        {/* Painel Esquerdo — Guia de Programação ao Vivo */}
        <div
          className="liquid-hero-panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 'clamp(1rem, 1.8vw, 1.55rem)',
            gap: '0.9rem',
            background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.78))',
            backdropFilter: 'var(--liquid-glass-blur, blur(26px) saturate(180%))',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.28rem 0.72rem',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(239, 68, 68, 0.16)',
                  border: '1px solid rgba(239, 68, 68, 0.48)',
                  color: '#FCA5A5',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                }}
              >
                <span style={{ color: '#EF4444', animation: 'pulseGlow 1.8s ease-in-out infinite' }}>●</span>
                GUIA DE PROGRAMAÇÃO
              </span>
            </div>

            <button
              type="button"
              className="tv-focusable"
              onClick={() => onNavigate('epg')}
              style={compactGlassBtnStyle}
            >
              Ver Completo →
            </button>
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              overflowY: 'auto',
              minHeight: 0,
            }}
          >
            {loadingEpg ? (
              <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', margin: 'auto 0' }}>
                Carregando programação ao vivo...
              </div>
            ) : epgRows.length === 0 ? (
              <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', margin: 'auto 0', lineHeight: 1.5 }}>
                Nenhum canal ao vivo disponível no momento.
              </div>
            ) : (
              epgRows.map(({ channel, currentEntry }) => (
                <button
                  key={channel.stream_id}
                  type="button"
                  className="tv-focusable"
                  onClick={() => onPlayChannel(channel, liveChannels)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.28rem',
                    padding: '0.68rem 0.85rem',
                    minHeight: '56px',
                    borderRadius: '14px',
                    border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.14))',
                    background: 'var(--liquid-glass-bg, rgba(255, 255, 255, 0.06))',
                    boxShadow: 'var(--liquid-glass-highlight, inset 0 1px 0 rgba(255,255,255,0.22))',
                    color: 'var(--brand-text-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                    minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', width: '100%' }}>
                    <span
                      style={{
                        fontSize: 'var(--text-sm)',
                        fontWeight: 700,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        minWidth: 0,
                      }}
                    >
                      {channel.name || 'Canal ao Vivo'}
                    </span>
                    {currentEntry && (
                      <span
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--brand-primary)',
                          fontWeight: 700,
                          flexShrink: 0,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {currentEntry.startLabel} – {currentEntry.endLabel}
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--brand-text-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                    }}
                  >
                    {currentEntry?.title || 'Programação ao vivo'}
                  </div>

                  {currentEntry?.isLiveNow && (
                    <div
                      style={{
                        marginTop: '0.15rem',
                        height: '3px',
                        width: '100%',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(255, 255, 255, 0.14)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(0, currentEntry.progressPercent))}%`,
                          height: '100%',
                          backgroundColor: 'var(--brand-primary)',
                        }}
                      />
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.4rem',
              fontSize: 'var(--text-xs)',
              color: 'var(--brand-text-secondary)',
              opacity: 0.85,
            }}
          >
            <span>{serverOrigin}</span>
            <span>Conexões: {activeCons}/{maxCons}</span>
          </div>
        </div>

        {/* Painel Direito — 5 Filmes Lançamentos Recém-Adicionados (Estilo YouCine) */}
        <div
          className="liquid-hero-panel"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onFocus={() => setCarouselPaused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setCarouselPaused(false);
            }
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 'clamp(1.1rem, 2.2vw, 1.85rem)',
            backgroundColor: 'var(--brand-surface)',
          }}
        >
          {/* Full-bleed Movie Cover Backdrop */}
          {activeMovie?.stream_icon ? (
            <img
              key={activeMovie.stream_id}
              src={activeMovie.stream_icon}
              alt=""
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center 25%',
                opacity: 0.72,
                transition: 'opacity 400ms ease',
                pointerEvents: 'none',
              }}
            />
          ) : (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'radial-gradient(circle at 80% 20%, rgba(229, 184, 105, 0.22), transparent 52%), radial-gradient(circle at 20% 85%, rgba(124, 92, 255, 0.18), transparent 55%)',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Cinematic Vignette Scrim */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(7, 8, 12, 0.55) 0%, rgba(7, 8, 12, 0.25) 38%, rgba(7, 8, 12, 0.88) 78%, rgba(7, 8, 12, 0.96) 100%)',
              pointerEvents: 'none',
            }}
          />

          {/* Top Bar do Showcase: Badge + Setas de Navegação */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span
              style={{
                padding: '0.32rem 0.8rem',
                borderRadius: '999px',
                background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.78))',
                backdropFilter: 'var(--liquid-glass-blur, blur(22px) saturate(180%))',
                border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
                boxShadow: 'var(--liquid-glass-highlight, inset 0 1px 0 rgba(255,255,255,0.34))',
                color: 'var(--brand-primary)',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                letterSpacing: '0.06em',
              }}
            >
              {latestMovies.length > 0
                ? `✦ LANÇAMENTO • ${activeSlide + 1}/${latestMovies.length}`
                : `✦ ${brand.appName.toUpperCase()}`}
            </span>

            {latestMovies.length > 1 && (
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  aria-label="Lançamento anterior"
                  className="tv-focusable"
                  onClick={() => stepSlide(-1)}
                  style={carouselArrowBtnStyle}
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Próximo lançamento"
                  className="tv-focusable"
                  onClick={() => stepSlide(1)}
                  style={carouselArrowBtnStyle}
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Bottom Content do Showcase: Título, Metadados, CTAs e Indicadores */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              marginTop: 'auto',
            }}
          >
            {loadingMovies ? (
              <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
                Carregando últimos lançamentos...
              </div>
            ) : activeMovie ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {activeMovie.rating && (
                    <span style={showcaseChipAccentStyle}>★ {activeMovie.rating}</span>
                  )}
                  <span style={showcaseChipStyle}>
                    {(activeMovie.container_extension || 'VOD').toUpperCase()}
                  </span>
                </div>

                <h1
                  style={{
                    fontSize: 'var(--text-xl)',
                    fontWeight: 800,
                    letterSpacing: '-0.025em',
                    lineHeight: 1.15,
                    textShadow: '0 4px 18px rgba(0, 0, 0, 0.7)',
                  }}
                >
                  {activeMovie.name || 'Filme em Destaque'}
                </h1>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    marginTop: '0.15rem',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="tv-focusable"
                      onClick={() => onPlayMovie(activeMovie)}
                      style={heroPrimaryBtnStyle}
                    >
                      ▶ Assistir Agora
                    </button>
                    <button
                      type="button"
                      className="tv-focusable"
                      onClick={() => onNavigate('movies')}
                      style={heroGlassBtnStyle}
                    >
                      Ver Filmes
                    </button>
                  </div>

                  {latestMovies.length > 1 && (
                    <div className="release-carousel-dots" role="tablist" aria-label="Lançamentos em destaque">
                      {latestMovies.map((movie, idx) => (
                        <button
                          key={movie.stream_id}
                          type="button"
                          role="tab"
                          aria-selected={idx === activeSlide}
                          aria-label={`Ver lançamento ${idx + 1}: ${movie.name || 'Filme'}`}
                          className={`tv-focusable release-carousel-dot${idx === activeSlide ? ' is-active' : ''}`}
                          onClick={() => setActiveSlide(idx)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
                  {brand.appName}
                </h1>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)' }}>
                  Explore o catálogo completo de filmes, séries e canais ao vivo.
                </p>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => onNavigate('movies')}
                    style={heroPrimaryBtnStyle}
                  >
                    ▶ Explorar Filmes
                  </button>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => onNavigate('series')}
                    style={heroGlassBtnStyle}
                  >
                    Séries
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Acesso Rápido — Liquid Glass Tiles */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <h2 style={sectionTitleStyle}>Acesso Rápido</h2>
        <div className="home-shortcuts-grid">
          {[
            { id: 'live' as NavSectionId, title: 'TV ao Vivo', desc: 'Canais em tempo real e esportes', icon: '◉' },
            { id: 'movies' as NavSectionId, title: 'Filmes (VOD)', desc: 'Catálogo sob demanda em HD/4K', icon: '▶' },
            { id: 'series' as NavSectionId, title: 'Séries', desc: 'Temporadas e episódios completos', icon: '▤' },
            { id: 'epg' as NavSectionId, title: 'Guia EPG', desc: 'Grade de programação ao vivo', icon: '☷' },
          ].map((card) => (
            <button
              key={card.id}
              type="button"
              className="tv-focusable atelier-glass-card"
              onClick={() => onNavigate(card.id)}
              style={{
                padding: 'clamp(1rem, 1.6vw, 1.4rem)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                minWidth: 0,
                minHeight: '44px',
              }}
            >
              <span style={{ fontSize: 'var(--text-xl)', color: 'var(--brand-primary)' }}>{card.icon}</span>
              <span
                style={{
                  fontSize: 'var(--text-base)',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: 'var(--brand-text-primary)',
                }}
              >
                {card.title}
              </span>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
                {card.desc}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Seus Favoritos — Trilho Horizontal */}
      {favorites.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <h2 style={sectionTitleStyle}>Seus Favoritos ({favorites.length})</h2>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => onNavigate('favorites')}
              style={sectionLinkBtnStyle}
            >
              Ver todos
            </button>
          </div>
          <div className="horizontal-rail">
            {favorites.slice(0, 12).map((fav) => (
              <div
                key={fav.id}
                style={{
                  flex:
                    fav.contentType === 'live'
                      ? '0 0 clamp(210px, 22vw, 300px)'
                      : '0 0 clamp(140px, 14vw, 210px)',
                  scrollSnapAlign: 'start',
                  minWidth: 0,
                }}
              >
                <ContentCard
                  title={fav.title || 'Sem título'}
                  subtitle={contentTypeLabel(fav.contentType)}
                  imageUrl={fav.poster}
                  isFavorite
                  aspect={fav.contentType === 'live' ? 'landscape' : 'poster'}
                  onSelect={() => onPlayFavorite(fav)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Continuar Assistindo — Trilho Horizontal Compacto */}
      {history.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <h2 style={sectionTitleStyle}>Continuar Assistindo</h2>
            <button
              type="button"
              className="tv-focusable"
              onClick={() => onNavigate('history')}
              style={sectionLinkBtnStyle}
            >
              Ver histórico
            </button>
          </div>
          <div className="horizontal-rail horizontal-rail-landscape">
            {history.slice(0, 12).map((item) => {
              const pct =
                item.durationSec > 0 ? Math.round((item.positionSec / item.durationSec) * 100) : 0;
              return (
                <div
                  key={item.id}
                  style={{
                    flex: '0 0 clamp(210px, 22vw, 310px)',
                    scrollSnapAlign: 'start',
                    minWidth: 0,
                  }}
                >
                  <ContentCard
                    title={item.title || 'Sem título'}
                    subtitle={item.subtitle || contentTypeLabel(item.contentType)}
                    imageUrl={item.poster}
                    aspect="landscape"
                    progressPercent={pct}
                    onSelect={() => onResumeItem(item)}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 800,
  letterSpacing: '-0.02em',
};

const heroPrimaryBtnStyle: React.CSSProperties = {
  padding: '0.72rem 1.4rem',
  minHeight: '46px',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  boxShadow: '0 8px 24px rgba(229, 184, 105, 0.3)',
};

const heroGlassBtnStyle: React.CSSProperties = {
  padding: '0.72rem 1.25rem',
  minHeight: '46px',
  borderRadius: '999px',
  border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
  background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.72))',
  backdropFilter: 'var(--liquid-glass-blur, blur(22px) saturate(180%))',
  boxShadow: 'var(--liquid-glass-highlight, inset 0 1px 0 rgba(255, 255, 255, 0.34))',
  color: 'var(--brand-text-primary)',
  fontWeight: 700,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const compactGlassBtnStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
  background: 'var(--liquid-glass-bg, rgba(255, 255, 255, 0.08))',
  boxShadow: 'var(--liquid-glass-highlight, inset 0 1px 0 rgba(255, 255, 255, 0.28))',
  color: 'var(--brand-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const carouselArrowBtnStyle: React.CSSProperties = {
  width: '44px',
  height: '44px',
  borderRadius: '999px',
  border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.22))',
  background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.72))',
  backdropFilter: 'var(--liquid-glass-blur, blur(20px) saturate(180%))',
  boxShadow: 'var(--liquid-glass-highlight, inset 0 1px 0 rgba(255, 255, 255, 0.3))',
  color: 'var(--brand-text-primary)',
  fontSize: '1.25rem',
  fontWeight: 700,
  lineHeight: 1,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const showcaseChipStyle: React.CSSProperties = {
  padding: '0.24rem 0.65rem',
  borderRadius: '999px',
  background: 'var(--liquid-glass-bg-strong, rgba(17, 19, 26, 0.72))',
  border: '1px solid var(--liquid-glass-border, rgba(255, 255, 255, 0.2))',
  color: 'var(--brand-text-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
};

const showcaseChipAccentStyle: React.CSSProperties = {
  ...showcaseChipStyle,
  background: 'rgba(229, 184, 105, 0.2)',
  border: '1px solid rgba(229, 184, 105, 0.5)',
  color: 'var(--brand-primary)',
  fontWeight: 800,
};

const sectionLinkBtnStyle: React.CSSProperties = {
  padding: '0.5rem 0.95rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--liquid-glass-border, var(--brand-border))',
  background: 'var(--liquid-glass-bg, rgba(17, 19, 26, 0.72))',
  color: 'var(--brand-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
