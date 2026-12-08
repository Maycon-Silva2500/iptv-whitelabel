import React, { useEffect, useState } from 'react';
import { DecodedEpgEntry, XtreamCodesClient, XtreamLiveStream } from '@iptv/core';
import { LivePreviewVideo } from '../components/LivePreviewVideo';

interface EpgScreenProps {
  client: XtreamCodesClient;
  onPlayChannel: (channel: XtreamLiveStream, categoryChannels?: XtreamLiveStream[]) => void;
}

export const EpgScreen: React.FC<EpgScreenProps> = ({ client, onPlayChannel }) => {
  const [channels, setChannels] = useState<XtreamLiveStream[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<XtreamLiveStream | null>(null);
  const [epgEntries, setEpgEntries] = useState<DecodedEpgEntry[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingEpg, setLoadingEpg] = useState(false);
  const [channelsError, setChannelsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingChannels(true);
    setChannelsError(null);
    client
      .getLiveStreams()
      .then((list) => {
        if (!active) return;
        const safe = Array.isArray(list) ? list.slice(0, 80) : [];
        setChannels(safe);
        if (safe.length > 0) {
          setSelectedChannel(safe[0]);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setChannels([]);
        setChannelsError(err instanceof Error ? err.message : 'Erro ao carregar canais para o guia EPG.');
      })
      .finally(() => {
        if (active) setLoadingChannels(false);
      });
    return () => {
      active = false;
    };
  }, [client]);

  useEffect(() => {
    if (!selectedChannel) return;
    let active = true;
    setLoadingEpg(true);
    client
      .getShortEpg(selectedChannel.stream_id, 12)
      .then((entries) => {
        if (active) setEpgEntries(Array.isArray(entries) ? entries : []);
      })
      .catch(() => {
        if (active) setEpgEntries([]);
      })
      .finally(() => {
        if (active) setLoadingEpg(false);
      });
    return () => {
      active = false;
    };
  }, [client, selectedChannel]);

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', height: '100%' }}>
      <header>
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800, letterSpacing: '-0.025em' }}>
          Guia de Programação (EPG)
        </h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Programação oficial obtida via endpoint <code>get_short_epg</code> do servidor Xtream Codes
        </p>
      </header>

      {loadingChannels ? (
        <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando lista de canais...</div>
      ) : channelsError ? (
        <div style={{ color: '#FCA5A5', fontSize: 'var(--text-sm)' }}>{channelsError}</div>
      ) : (
        <div className="epg-split-grid">
          {/* Lista de canais */}
          <div className="epg-channel-list">
            {channels.map((ch) => {
              const active = selectedChannel?.stream_id === ch.stream_id;
              return (
                <button
                  key={ch.stream_id}
                  type="button"
                  className="tv-focusable"
                  onClick={() => setSelectedChannel(ch)}
                  style={{
                    padding: '0.72rem 0.95rem',
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: active
                      ? '1px solid var(--brand-primary)'
                      : '1px solid var(--glass-border, var(--brand-border))',
                    backgroundColor: active
                      ? 'rgba(229, 184, 105, 0.16)'
                      : 'var(--brand-surface)',
                    color: active ? 'var(--brand-primary)' : 'var(--brand-text-primary)',
                    textAlign: 'left',
                    fontSize: 'var(--text-xs)',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <span style={{ opacity: 0.7, marginRight: '0.4rem' }}>
                    {ch.num != null ? `${ch.num}.` : '•'}
                  </span>
                  {ch.name || 'Canal sem nome'}
                </button>
              );
            })}
          </div>

          {/* Grade EPG do canal selecionado */}
          <div
            className="atelier-glass-card"
            style={{
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            {selectedChannel && (
              <>
                <LivePreviewVideo
                  streamUrl={client.buildLiveStreamUrl(selectedChannel.stream_id, 'm3u8')}
                  title={selectedChannel.name || 'Canal ao Vivo'}
                  subtitle={
                    epgEntries.find((e) => e.isLiveNow)?.title ||
                    epgEntries[0]?.title ||
                    (selectedChannel.num != null ? `Canal #${selectedChannel.num}` : 'TV ao Vivo')
                  }
                  poster={selectedChannel.stream_icon || undefined}
                  onExpandFullscreen={() => onPlayChannel(selectedChannel, channels)}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-primary)', fontWeight: 700 }}>
                      {selectedChannel.num != null ? `CANAL #${selectedChannel.num}` : 'CANAL AO VIVO'}
                    </div>
                    <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800, letterSpacing: '-0.02em', minWidth: 0 }}>
                      {selectedChannel.name || 'Canal sem nome'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    className="tv-focusable"
                    onClick={() => onPlayChannel(selectedChannel, channels)}
                    style={{
                      padding: '0.68rem 1.25rem',
                      minHeight: '44px',
                      borderRadius: '999px',
                      border: 'none',
                      backgroundColor: 'var(--brand-primary)',
                      color: '#07080C',
                      fontWeight: 800,
                      fontSize: 'var(--text-xs)',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    ▶ Assistir em Tela Cheia
                  </button>
                </div>
              </>
            )}

            {loadingEpg && <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando grade EPG...</div>}

            {!loadingEpg && epgEntries.length === 0 && (
              <div style={{ color: 'var(--brand-text-secondary)', fontSize: 'var(--text-sm)' }}>
                O servidor Xtream Codes não retornou programação EPG para este canal no momento.
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {epgEntries.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '0.9rem 1.05rem',
                    borderRadius: '10px',
                    backgroundColor: item.isLiveNow
                      ? 'rgba(229, 184, 105, 0.12)'
                      : 'var(--brand-surface-elevated)',
                    border: item.isLiveNow
                      ? '1px solid rgba(229, 184, 105, 0.48)'
                      : '1px solid var(--glass-border, var(--brand-border))',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                      {item.isLiveNow && (
                        <span style={{ color: 'var(--brand-primary)', marginRight: '0.35rem' }}>
                          ● AGORA:
                        </span>
                      )}
                      {item.title}
                    </span>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-primary)', fontWeight: 700 }}>
                      {item.startLabel} – {item.endLabel}
                    </span>
                  </div>

                  {item.description && (
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginTop: '0.35rem', lineHeight: 1.45 }}>
                      {item.description}
                    </p>
                  )}

                  {item.isLiveNow && (
                    <div
                      style={{
                        marginTop: '0.6rem',
                        height: '4px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(255, 255, 255, 0.14)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${item.progressPercent}%`,
                          height: '100%',
                          backgroundColor: 'var(--brand-primary)',
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
