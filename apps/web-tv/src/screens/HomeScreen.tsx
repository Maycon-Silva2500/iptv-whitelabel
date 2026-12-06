import React from 'react';
import {
  FavoriteItem,
  WatchHistoryItem,
  XtreamAuthResponse,
} from '@iptv/core';
import { ContentCard, NavSectionId, useBrandTheme } from '@iptv/ui';

interface HomeScreenProps {
  authInfo: XtreamAuthResponse;
  serverOrigin: string;
  history: WatchHistoryItem[];
  favorites: FavoriteItem[];
  onNavigate: (section: NavSectionId) => void;
  onResumeItem: (item: WatchHistoryItem) => void;
  onPlayFavorite: (item: FavoriteItem) => void;
}

function contentTypeLabel(type: 'live' | 'movie' | 'series'): string {
  if (type === 'live') return 'AO VIVO';
  if (type === 'movie') return 'FILME';
  return 'SÉRIE';
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  authInfo,
  serverOrigin,
  history,
  favorites,
  onNavigate,
  onResumeItem,
  onPlayFavorite,
}) => {
  const { brand } = useBrandTheme();
  const userInfo = authInfo?.user_info;
  const expTimestamp = userInfo?.exp_date ? Number(userInfo.exp_date) * 1000 : null;
  const expLabel =
    expTimestamp && Number.isFinite(expTimestamp)
      ? new Date(expTimestamp).toLocaleDateString('pt-BR')
      : 'Ilimitado';
  const activeCons = userInfo?.active_cons ?? '0';
  const maxCons = userInfo?.max_connections ?? '1';

  const heroItem = history[0] ?? null;
  const heroProgress =
    heroItem && heroItem.durationSec > 0
      ? Math.min(100, Math.round((heroItem.positionSec / heroItem.durationSec) * 100))
      : 0;

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Editorial Hero Stage */}
      <section
        className="atelier-hero"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 'calc(var(--card-radius) + 4px)',
          border: '1px solid var(--glass-border, var(--brand-border))',
          backgroundColor: 'var(--brand-surface)',
          minHeight: 'clamp(230px, 42vh, 440px)',
          display: 'flex',
          alignItems: 'flex-end',
          padding: 'clamp(1.25rem, 3vw, 2.5rem)',
        }}
      >
        {/* Ambient Backdrop */}
        {heroItem?.poster ? (
          <img
            src={heroItem.poster}
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'blur(14px) saturate(1.15)',
              transform: 'scale(1.08)',
              opacity: 0.42,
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
                'radial-gradient(circle at 80% 20%, rgba(229, 184, 105, 0.18), transparent 48%), radial-gradient(circle at 18% 82%, rgba(124, 92, 255, 0.16), transparent 52%)',
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Scrim gradient */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(90deg, rgba(7, 8, 12, 0.94) 0%, rgba(7, 8, 12, 0.72) 55%, rgba(7, 8, 12, 0.35) 100%), linear-gradient(180deg, rgba(7, 8, 12, 0.25) 0%, rgba(7, 8, 12, 0.92) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* Hero Foreground */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
            maxWidth: '680px',
            width: '100%',
          }}
        >
          {heroItem ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <span
                  style={{
                    padding: '0.24rem 0.65rem',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(229, 184, 105, 0.16)',
                    border: '1px solid rgba(229, 184, 105, 0.45)',
                    color: 'var(--brand-primary)',
                    fontWeight: 800,
                    fontSize: 'var(--text-xs)',
                    letterSpacing: '0.06em',
                  }}
                >
                  {contentTypeLabel(heroItem.contentType)}
                </span>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
                  Retomar reprodução
                </span>
              </div>

              <h1
                style={{
                  fontSize: 'var(--text-2xl)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.12,
                }}
              >
                {heroItem.title}
              </h1>

              {heroItem.subtitle && (
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)' }}>
                  {heroItem.subtitle}
                </p>
              )}

              {heroProgress > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', maxWidth: '360px' }}>
                  <div
                    style={{
                      flex: 1,
                      height: '4px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(255, 255, 255, 0.16)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${heroProgress}%`,
                        height: '100%',
                        backgroundColor: 'var(--brand-primary)',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-primary)', fontWeight: 700 }}>
                    {heroProgress}%
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onResumeItem(heroItem)}
                  style={heroPrimaryBtnStyle}
                >
                  ▶ Continuar Assistindo
                </button>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onNavigate('live')}
                  style={heroGlassBtnStyle}
                >
                  ◉ TV ao Vivo
                </button>
              </div>
            </>
          ) : (
            <>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  alignSelf: 'flex-start',
                  padding: '0.3rem 0.75rem',
                  borderRadius: '999px',
                  backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
                  border: '1px solid var(--glass-border, var(--brand-border))',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--brand-text-secondary)',
                }}
              >
                <span style={{ color: 'var(--brand-success)' }}>●</span>
                <span>{serverOrigin}</span>
                <span>•</span>
                <span>Validade: {expLabel}</span>
              </div>

              <h1
                style={{
                  fontSize: 'var(--text-2xl)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.12,
                }}
              >
                {brand.appName}
              </h1>

              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--brand-text-secondary)', lineHeight: 1.5 }}>
                Cinema sob demanda, séries completas e canais ao vivo com guia EPG oficial.
                Conexões ativas: {activeCons}/{maxCons}.
              </p>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onNavigate('live')}
                  style={heroPrimaryBtnStyle}
                >
                  ▶ Explorar TV ao Vivo
                </button>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onNavigate('movies')}
                  style={heroGlassBtnStyle}
                >
                  Catálogo de Filmes
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Continuar Assistindo — Trilho Horizontal */}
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
          <div className="horizontal-rail">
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
                    title={item.title}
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
                  title={fav.title}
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

      {/* Acesso Rápido */}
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
                borderRadius: 'var(--card-radius)',
                border: '1px solid var(--glass-border, var(--brand-border))',
                backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
                backdropFilter: 'blur(var(--glass-blur, 18px))',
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
    </div>
  );
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 800,
  letterSpacing: '-0.02em',
};

const heroPrimaryBtnStyle: React.CSSProperties = {
  padding: '0.75rem 1.45rem',
  minHeight: '46px',
  borderRadius: '999px',
  border: 'none',
  backgroundColor: 'var(--brand-primary)',
  color: '#07080C',
  fontWeight: 800,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const heroGlassBtnStyle: React.CSSProperties = {
  padding: '0.75rem 1.3rem',
  minHeight: '46px',
  borderRadius: '999px',
  border: '1px solid var(--glass-border, rgba(255, 255, 255, 0.14))',
  backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
  backdropFilter: 'blur(var(--glass-blur, 16px))',
  color: 'var(--brand-text-primary)',
  fontWeight: 700,
  fontSize: 'var(--text-sm)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const sectionLinkBtnStyle: React.CSSProperties = {
  padding: '0.5rem 0.95rem',
  minHeight: '44px',
  borderRadius: '999px',
  border: '1px solid var(--glass-border, var(--brand-border))',
  backgroundColor: 'var(--glass-bg, rgba(17, 19, 26, 0.72))',
  color: 'var(--brand-primary)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
