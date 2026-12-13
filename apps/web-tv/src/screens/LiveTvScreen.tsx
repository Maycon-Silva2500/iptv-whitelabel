import React, { useEffect, useMemo, useState } from 'react';
import {
  isAdultCategoryName,
  XtreamCategory,
  XtreamCodesClient,
  XtreamLiveStream,
} from '@iptv/core';
import { ContentCard, useDebouncedValue, VirtualGrid } from '@iptv/ui';

interface LiveTvScreenProps {
  client: XtreamCodesClient;
  favoriteIds: Set<string>;
  parentalEnabled: boolean;
  adultUnlocked: boolean;
  onRequestUnlock: (onUnlocked: () => void) => void;
  onPlayChannel: (channel: XtreamLiveStream, categoryChannels?: XtreamLiveStream[]) => void;
  onOpenMultiView?: (channels: XtreamLiveStream[]) => void;
}

const DRAWER_WINDOW = 60;

function sliceChannelWindow(
  list: XtreamLiveStream[],
  targetId: number
): XtreamLiveStream[] {
  if (list.length <= DRAWER_WINDOW) return list;
  const idx = list.findIndex((c) => c.stream_id === targetId);
  if (idx < 0) return list.slice(0, DRAWER_WINDOW);
  const half = Math.floor(DRAWER_WINDOW / 2);
  const start = Math.max(0, Math.min(idx - half, list.length - DRAWER_WINDOW));
  return list.slice(start, start + DRAWER_WINDOW);
}

export const LiveTvScreen: React.FC<LiveTvScreenProps> = ({
  client,
  favoriteIds,
  parentalEnabled,
  adultUnlocked,
  onRequestUnlock,
  onPlayChannel,
  onOpenMultiView,
}) => {
  const [categories, setCategories] = useState<XtreamCategory[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [streams, setStreams] = useState<XtreamLiveStream[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 180);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      client.getLiveCategories(controller.signal),
      client.getLiveStreams(undefined, controller.signal),
    ])
      .then(([cats, list]) => {
        if (!active) return;
        setCategories(Array.isArray(cats) ? cats : []);
        setStreams(Array.isArray(list) ? list : []);
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Erro ao carregar canais ao vivo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [client]);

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
    const q = debouncedSearch.trim().toLowerCase();
    return streams.filter((item) => {
      const catId = String(item.category_id ?? '');
      if (isLocked) {
        if (adultCatIds.has(catId) || isAdultCategoryName(item.name)) {
          return false;
        }
      }
      if (selectedCat !== 'ALL' && catId !== selectedCat) return false;
      if (q && !(item.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [streams, selectedCat, debouncedSearch, isLocked, adultCatIds]);

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
            TV ao Vivo
          </h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
            {filtered.length} canais disponíveis no servidor Xtream Codes
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {onOpenMultiView && filtered.length >= 2 && (
            <button
              type="button"
              className="tv-focusable"
              onClick={() => onOpenMultiView(filtered.slice(0, 60))}
              style={{
                padding: '0.55rem 1.05rem',
                minHeight: '44px',
                borderRadius: '999px',
                border: '1px solid var(--brand-primary)',
                backgroundColor: 'rgba(229, 184, 105, 0.14)',
                color: 'var(--brand-primary)',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              ⊞ Modo Multi-Tela
            </button>
          )}
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar canal..."
            className="tv-focusable screen-search-input"
          />
        </div>
      </header>

      {/* Categorias */}
      <div className="category-pills-row">
        <button
          type="button"
          className="tv-focusable"
          onClick={() => setSelectedCat('ALL')}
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
                  onRequestUnlock(() => setSelectedCat(catId));
                  return;
                }
                setSelectedCat(catId);
              }}
              style={pillStyle(selectedCat === catId)}
            >
              {isLocked && isAdultCat ? '🔒 ' : ''}
              {cat.category_name || 'Sem Categoria'}
            </button>
          );
        })}
      </div>

      {loading && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando canais...</div>}
      {error && <div style={{ color: '#FCA5A5' }}>{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div className="atelier-glass-card" style={emptyCardStyle}>
          Nenhum canal encontrado nesta categoria.
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <VirtualGrid
          items={filtered}
          aspect="landscape"
          minColumnWidth={230}
          mobileColumns={2}
          getKey={(ch) => ch.stream_id}
          renderItem={(ch) => (
            <ContentCard
              title={ch.name || 'Canal sem nome'}
              subtitle={ch.num != null ? `Canal #${ch.num}` : 'TV ao Vivo'}
              badge="AO VIVO"
              imageUrl={ch.stream_icon || undefined}
              aspect="landscape"
              isFavorite={favoriteIds.has(`live:${ch.stream_id}`)}
              onSelect={() => onPlayChannel(ch, sliceChannelWindow(filtered, ch.stream_id))}
            />
          )}
        />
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

const emptyCardStyle: React.CSSProperties = {
  padding: '1.35rem',
  color: 'var(--brand-text-secondary)',
  fontSize: 'var(--text-sm)',
};
