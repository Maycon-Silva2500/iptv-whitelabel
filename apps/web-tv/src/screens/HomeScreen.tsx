import React, { useEffect, useState } from 'react';
import {
  DecodedEpgEntry,
  FavoriteItem,
  isAdultCategoryName,
  WatchHistoryItem,
  XtreamAuthResponse,
  XtreamCodesClient,
  XtreamLiveStream,
  XtreamVodInfo,
  XtreamVodStream,
} from '@iptv/core';
import { ContentCard, NavSectionId, useBrandTheme } from '@iptv/ui';
import { LivePreviewVideo } from '../components/LivePreviewVideo';

interface HomeScreenProps {
  client: XtreamCodesClient;
  authInfo: XtreamAuthResponse;
  serverOrigin: string;
  history: WatchHistoryItem[];
  favorites: FavoriteItem[];
  parentalEnabled: boolean;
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

const SPORTS_KEYWORDS = [
  'esport',
  'sport',
  'futebol',
  'premiere',
  'espn',
  'dazn',
  'combate',
  'ufc',
  'nba',
  'cazetv',
  'tnt',
  'jogos',
  'brasileir',
  'ppv',
];

function matchesSports(text?: string | null): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return SPORTS_KEYWORDS.some((kw) => lower.includes(kw));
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
  parentalEnabled,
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
  const [activeEpgIdx, setActiveEpgIdx] = useState(0);
  const [epgPaused, setEpgPaused] = useState(false);
  const [loadingEpg, setLoadingEpg] = useState(true);

  const [sportsRows, setSportsRows] = useState<LiveEpgRow[]>([]);
  const [hasDedicatedSports, setHasDedicatedSports] = useState(false);
  const [loadingSports, setLoadingSports] = useState(true);

  const [latestMovies, setLatestMovies] = useState<XtreamVodStream[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  // Carrega canais ao vivo, EPG do painel esquerdo e "Jogos do Dia" (esportes reais do servidor)
  useEffect(() => {
    let active = true;
    setLoadingEpg(true);
    setLoadingSports(true);

    Promise.all([client.getLiveCategories().catch(() => []), client.getLiveStreams()])
      .then(async ([cats, list]) => {
        if (!active) return;
        const safeCats = Array.isArray(cats) ? cats : [];
        const safeStreams = Array.isArray(list) ? list : [];

        const adultCatIds = new Set(
          safeCats
            .filter((c) => isAdultCategoryName(c.category_name))
            .map((c) => String(c.category_id ?? ''))
        );

        const allowedStreams = parentalEnabled
          ? safeStreams.filter(
              (ch) =>
                !adultCatIds.has(String(ch.category_id ?? '')) &&
                !isAdultCategoryName(ch.name)
            )
          : safeStreams;

        // Painel Esquerdo: primeiros 6 canais ao vivo (exibe até 5)
        const firstSix = allowedStreams.slice(0, 6);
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

        if (!active) return;
        setEpgRows(rows);
        setActiveEpgIdx(0);
        setLoadingEpg(false);

        // Jogos do Dia: filtra categorias e canais esportivos reais
        const sportsCatIds = new Set(
          safeCats
            .filter((c) => matchesSports(c.category_name))
            .map((c) => String(c.category_id ?? ''))
        );
        const sportsMatches = allowedStreams.filter(
          (ch) => sportsCatIds.has(String(ch.category_id ?? '')) || matchesSports(ch.name)
        );
        const isSports = sportsMatches.length > 0;
        const targetSports = (isSports ? sportsMatches : allowedStreams).slice(0, 10);

        const sportEpgRows = await Promise.all(
          targetSports.map(async (channel): Promise<LiveEpgRow> => {
            try {
              const entries = await client.getShortEpg(channel.stream_id, 1);
              const safeEntries = Array.isArray(entries) ? entries : [];
              return { channel, currentEntry: safeEntries[0] ?? null };
            } catch {
              return { channel, currentEntry: null };
            }
          })
        );

        if (!active) return;
        setHasDedicatedSports(isSports);
        setSportsRows(sportEpgRows);
      })
      .catch(() => {
        if (!active) return;
        setLiveChannels([]);
        setEpgRows([]);
        setSportsRows([]);
      })
      .finally(() => {
        if (active) {
          setLoadingEpg(false);
          setLoadingSports(false);
        }
      });

    return () => {
      active = false;
    };
  }, [client, parentalEnabled]);

  // Carrega os 5 filmes lançamentos mais recentes (filtrando adultos se Controle dos Pais ativo)
  useEffect(() => {
    let active = true;
    setLoadingMovies(true);

    Promise.all([client.getVodCategories().catch(() => []), client.getVodStreams()])
      .then(([cats, list]) => {
        if (!active) return;
        const safeCats = Array.isArray(cats) ? cats : [];
        const safeMovies = Array.isArray(list) ? list : [];

        const adultCatIds = new Set(
          safeCats
            .filter((c) => isAdultCategoryName(c.category_name))
            .map((c) => String(c.category_id ?? ''))
        );

        const allowedMovies = parentalEnabled
          ? safeMovies.filter(
              (m) =>
                !adultCatIds.has(String(m.category_id ?? '')) &&
                !isAdultCategoryName(m.name)
            )
          : safeMovies;

        const sorted = [...allowedMovies].sort((a, b) => Number(b.added || 0) - Number(a.added || 0));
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
  }, [client, parentalEnabled]);

  // Auto-ciclo dos canais no preview EPG a cada 8 segundos (pausa quando o usuário interage)
  useEffect(() => {
    if (epgRows.length <= 1 || epgPaused) return;
    const timer = window.setInterval(() => {
      setActiveEpgIdx((prev) => (prev + 1) % epgRows.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [epgRows.length, epgPaused]);

  // Auto-rotação dos 5 Filmes Lançamentos a cada 4.5 segundos
  useEffect(() => {
    if (latestMovies.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % latestMovies.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [latestMovies.length, carouselPaused]);

  const activeEpgRow = epgRows[activeEpgIdx] ?? epgRows[0] ?? null;
  const activeMovie = latestMovies[activeSlide] ?? null;

  const stepSlide = (delta: number) => {
    if (latestMovies.length <= 1) return;
    setActiveSlide((prev) => (prev + delta + latestMovies.length) % latestMovies.length);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Dual Hero Showcase: Guia EPG + Preview ao Vivo (Esquerda) | 5 Lançamentos Auto-Carrossel (Direita) */}
      <section className="home-dual-hero">
        {/* Painel Esquerdo — Guia de Programação ao Vivo + Tela de Preview */}
        <div
          className="liquid-hero-panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: 'clamp(0.95rem, 1.6vw, 1.35rem)',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.26rem 0.7rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(239, 68, 68, 0.16)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                color: 'var(--brand-danger)',
                fontSize: 'var(--text-xs)',
                fontWeight: 800,
                letterSpacing: '0.05em',
              }}
            >
              <span style={{ animation: 'pulseGlow 1.8s ease-in-out infinite' }}>●</span>
              GUIA AO VIVO
            </span>

            <button
              type="button"
              className="tv-focusable"
              onClick={() => onNavigate('epg')}
              style={compactGlassBtnStyle}
            >
              Ver Completo →
            </button>
          </div>

          {/* Tela de Preview Rodando ao Vivo */}
          {activeEpgRow && (
            <LivePreviewVideo
              streamUrl={client.buildLiveStreamUrl(activeEpgRow.channel.stream_id, 'm3u8')}
              title={activeEpgRow.channel.name || 'Canal ao Vivo'}
              subtitle={
                activeEpgRow.currentEntry
                  ? `${activeEpgRow.currentEntry.startLabel} • ${activeEpgRow.currentEntry.title}`
                  : 'Programação ao vivo'
              }
              poster={activeEpgRow.channel.stream_icon || undefined}
              onExpandFullscreen={() => onPlayChannel(activeEpgRow.channel, liveChannels)}
            />
          )}

          {/* Lista Compacta de Canais EPG (clicar/focar alterna o preview) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
              maxHeight: '190px',
              overflowY: 'auto',
              minHeight: 0,
            }}
          >
            {loadingEpg ? (
              <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', padding: '0.75rem 0' }}>
                Carregando programação ao vivo...
              </div>
            ) : epgRows.length === 0 ? (
              <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)', padding: '0.75rem 0' }}>
                Nenhum canal ao vivo disponível no momento.
              </div>
            ) : (
              epgRows.map(({ channel, currentEntry }, idx) => {
                const isSelected = idx === activeEpgIdx;
                return (
                  <button
                    key={channel.stream_id}
                    type="button"
                    className="tv-focusable"
                    onFocus={() => {
                      setEpgPaused(true);
                      setActiveEpgIdx(idx);
                    }}
                    onClick={() => {
                      setEpgPaused(true);
                      if (isSelected) {
                        onPlayChannel(channel, liveChannels);
                      } else {
                        setActiveEpgIdx(idx);
                      }
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.2rem',
                      padding: '0.55rem 0.8rem',
                      minHeight: '48px',
                      borderRadius: '12px',
                      border: isSelected
                        ? '1px solid var(--brand-primary)'
                        : '1px solid var(--brand-border)',
                      backgroundColor: isSelected
                        ? 'rgba(229, 184, 105, 0.14)'
                        : 'var(--brand-surface-elevated)',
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
                          fontSize: 'var(--text-xs)',
                          fontWeight: isSelected ? 800 : 700,
                          color: isSelected ? 'var(--brand-primary)' : 'var(--brand-text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          minWidth: 0,
                        }}
                      >
                        {isSelected ? '▶ ' : ''}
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
                  </button>
                );
              })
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
            }}
          >
            <span>{serverOrigin}</span>
            <span>Conexões: {activeCons}/{maxCons}</span>
          </div>
        </div>

        {/* Painel Direito — 5 Filmes Lançamentos Recém-Adicionados (Auto-Carrossel 4.5s) */}
        <div
          className="liquid-hero-panel"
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
            backgroundColor: '#0A0C12',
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
                opacity: 0.78,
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
                'linear-gradient(180deg, rgba(7, 8, 12, 0.55) 0%, rgba(7, 8, 12, 0.22) 38%, rgba(7, 8, 12, 0.88) 78%, rgba(7, 8, 12, 0.96) 100%)',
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
                backgroundColor: 'rgba(11, 13, 19, 0.76)',
                border: '1px solid rgba(255, 255, 255, 0.22)',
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
              <div style={{ color: '#CBD5E1', fontSize: 'var(--text-sm)' }}>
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
                    color: '#F5F5F7',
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
                <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, color: '#F5F5F7' }}>
                  {brand.appName}
                </h1>
                <p style={{ fontSize: 'var(--text-sm)', color: '#CBD5E1' }}>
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

      {/* Full-Width "⚽ Jogos do Dia — Esportes ao Vivo" Rail */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={sectionTitleStyle}>
              {hasDedicatedSports ? '⚽ Jogos do Dia — Esportes ao Vivo' : '◉ Em Destaque na TV ao Vivo'}
            </h2>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
              {hasDedicatedSports
                ? 'Transmissões esportivas ao vivo e programação oficial do servidor'
                : 'Acesso imediato aos principais canais ao vivo do seu servidor'}
            </p>
          </div>
          <button
            type="button"
            className="tv-focusable"
            onClick={() => onNavigate('live')}
            style={sectionLinkBtnStyle}
          >
            Ver TV ao Vivo →
          </button>
        </div>

        {loadingSports ? (
          <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
            Carregando transmissões esportivas ao vivo...
          </div>
        ) : sportsRows.length === 0 ? (
          <div className="atelier-glass-card" style={{ padding: '1.1rem', color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
            Nenhum canal disponível no momento.
          </div>
        ) : (
          <div className="horizontal-rail horizontal-rail-landscape">
            {sportsRows.map(({ channel, currentEntry }) => (
              <button
                key={channel.stream_id}
                type="button"
                className="tv-focusable atelier-glass-card"
                onClick={() =>
                  onPlayChannel(
                    channel,
                    sportsRows.map((r) => r.channel)
                  )
                }
                style={{
                  flex: '0 0 clamp(240px, 24vw, 330px)',
                  scrollSnapAlign: 'start',
                  padding: '0.95rem 1.05rem',
                  minHeight: '116px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.55rem',
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    {channel.stream_icon && (
                      <img
                        src={channel.stream_icon}
                        alt=""
                        loading="lazy"
                        style={{
                          width: '32px',
                          height: '32px',
                          objectFit: 'contain',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(0,0,0,0.2)',
                          padding: '2px',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span
                      style={{
                        fontSize: 'var(--text-sm)',
                        fontWeight: 800,
                        color: 'var(--brand-text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {channel.name || 'Esportes'}
                    </span>
                  </div>

                  <span
                    style={{
                      padding: '0.16rem 0.5rem',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(239, 68, 68, 0.16)',
                      border: '1px solid rgba(239, 68, 68, 0.45)',
                      color: 'var(--brand-danger)',
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    ● AO VIVO
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      color: 'var(--brand-text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {currentEntry?.title || 'Transmissão ao vivo'}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 'var(--text-xs)',
                      color: 'var(--brand-text-secondary)',
                    }}
                  >
                    <span>
                      {currentEntry
                        ? `${currentEntry.startLabel} – ${currentEntry.endLabel}`
                        : channel.num != null
                          ? `Canal #${channel.num}`
                          : 'TV ao Vivo'}
                    </span>
                    <span style={{ color: 'var(--brand-primary)', fontWeight: 700 }}>▶ Assistir</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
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
  color: 'var(--brand-text-primary)',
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
  border: '1px solid rgba(255, 255, 255, 0.25)',
  backgroundColor: 'rgba(17, 19, 26, 0.72)',
  color: '#F5F5F7',
  fontWeight: 700,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const compactGlassBtnStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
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
  border: '1px solid rgba(255, 255, 255, 0.25)',
  backgroundColor: 'rgba(11, 13, 19, 0.72)',
  color: '#F5F5F7',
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
  backgroundColor: 'rgba(11, 13, 19, 0.72)',
  border: '1px solid rgba(255, 255, 255, 0.22)',
  color: '#F5F5F7',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
};

const showcaseChipAccentStyle: React.CSSProperties = {
  ...showcaseChipStyle,
  backgroundColor: 'rgba(229, 184, 105, 0.22)',
  border: '1px solid rgba(229, 184, 105, 0.5)',
  color: 'var(--brand-primary)',
  fontWeight: 800,
};

const sectionLinkBtnStyle: React.CSSProperties = {
  padding: '0.5rem 0.95rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--brand-border)',
  backgroundColor: 'var(--brand-surface-elevated)',
  color: 'var(--brand-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
