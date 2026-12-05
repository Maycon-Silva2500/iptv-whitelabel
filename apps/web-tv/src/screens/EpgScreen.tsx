import React, { useEffect, useState } from 'react';
import { DecodedEpgEntry, XtreamCodesClient, XtreamLiveStream } from '@iptv/core';

interface EpgScreenProps {
  client: XtreamCodesClient;
  onPlayChannel: (channel: XtreamLiveStream) => void;
}

export const EpgScreen: React.FC<EpgScreenProps> = ({ client, onPlayChannel }) => {
  const [channels, setChannels] = useState<XtreamLiveStream[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<XtreamLiveStream | null>(null);
  const [epgEntries, setEpgEntries] = useState<DecodedEpgEntry[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingEpg, setLoadingEpg] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingChannels(true);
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
        if (active) setEpgEntries(entries);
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
        <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Guia de Programação (EPG)</h1>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)' }}>
          Programação oficial obtida via endpoint <code>get_short_epg</code> do servidor Xtream Codes
        </p>
      </header>

      {loadingChannels ? (
        <div style={{ color: 'var(--brand-text-secondary)' }}>Carregando lista de canais...</div>
      ) : (
        <div className="epg-split-grid">
          {/* Lista de canais */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '72vh', overflowY: 'auto' }}>
            {channels.map((ch) => {
              const active = selectedChannel?.stream_id === ch.stream_id;
              return (
                <button
                  key={ch.stream_id}
                  type="button"
                  className="tv-focusable"
                  onClick={() => setSelectedChannel(ch)}
                  style={{
                    padding: '0.7rem 0.9rem',
                    borderRadius: '8px',
                    border: active ? '1px solid var(--brand-primary)' : '1px solid var(--brand-border)',
                    backgroundColor: active ? 'var(--brand-surface-elevated)' : 'var(--brand-surface)',
                    color: active ? 'var(--brand-primary)' : 'var(--brand-text-primary)',
                    textAlign: 'left',
                    fontSize: 'var(--text-xs)',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {ch.num}. {ch.name}
                </button>
              );
            })}
          </div>

          {/* Grade EPG do canal selecionado */}
          <div
            style={{
              backgroundColor: 'var(--brand-surface)',
              border: '1px solid var(--brand-border)',
              borderRadius: 'var(--card-radius)',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            {selectedChannel && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}>{selectedChannel.name}</h2>
                <button
                  type="button"
                  className="tv-focusable"
                  onClick={() => onPlayChannel(selectedChannel)}
                  style={{
                    padding: '0.6rem 1.15rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--brand-primary)',
                    color: '#05080F',
                    fontWeight: 800,
                    fontSize: 'var(--text-xs)',
                    cursor: 'pointer',
                  }}
                >
                  ▶ Assistir Agora
                </button>
              </div>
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
                    padding: '0.85rem 1rem',
                    borderRadius: '8px',
                    backgroundColor: item.isLiveNow
                      ? 'var(--brand-surface-elevated)'
                      : 'rgba(255,255,255,0.02)',
                    border: item.isLiveNow
                      ? '1px solid var(--brand-primary)'
                      : '1px solid var(--brand-border)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                      {item.isLiveNow ? '● AGORA: ' : ''}
                      {item.title}
                    </span>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-primary)', fontWeight: 700 }}>
                      {item.startLabel} – {item.endLabel}
                    </span>
                  </div>

                  {item.description && (
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-text-secondary)', marginTop: '0.3rem' }}>
                      {item.description}
                    </p>
                  )}

                  {item.isLiveNow && (
                    <div
                      style={{
                        marginTop: '0.55rem',
                        height: '5px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(255,255,255,0.12)',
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
