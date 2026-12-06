import { sanitizeErrorMessage } from '@iptv/core';
import {
  createInitialSnapshot,
  PlayerAdapter,
  PlayerListener,
  PlayerMediaSource,
  PlayerSnapshot,
  VideoAspectMode,
} from '../types';

interface TizenAvPlayApi {
  open: (url: string) => void;
  setDisplayRect: (x: number, y: number, w: number, h: number) => void;
  setDisplayMethod?: (method: string) => void;
  setListener: (listener: {
    onbufferingstart?: () => void;
    onbufferingprogress?: (percent: number) => void;
    onbufferingcomplete?: () => void;
    oncurrentplaytime?: (currentTimeMs: number) => void;
    onstreamcompleted?: () => void;
    onerror?: (errorType: string) => void;
  }) => void;
  prepareAsync: (onSuccess: () => void, onError: (err: unknown) => void) => void;
  play: () => void;
  pause: () => void;
  stop: () => void;
  close: () => void;
  seekTo: (ms: number, onSuccess?: () => void, onError?: (err: unknown) => void) => void;
  getDuration: () => number;
  getTotalTrackInfo?: () => Array<{ type: string; index: number; extra_info?: string }>;
  setSelectTrack?: (type: 'AUDIO' | 'TEXT', index: number) => void;
  setSpeed?: (speed: number) => void;
}

function getAvPlay(): TizenAvPlayApi | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { webapis?: { avplay?: TizenAvPlayApi } };
  return w.webapis?.avplay ?? null;
}

export class TizenAvPlayAdapter implements PlayerAdapter {
  readonly name = 'TizenAvPlayAdapter';
  readonly platform = 'tizen' as const;

  private snapshot: PlayerSnapshot = createInitialSnapshot('tizen', 'TizenAvPlayAdapter');
  private listeners = new Set<PlayerListener>();

  private emit(partial: Partial<PlayerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): PlayerSnapshot {
    return this.snapshot;
  }

  attach(_videoElement: HTMLVideoElement | null): void {
    // Tizen AVPlay renderiza via superfície nativa <object id="av-player" type="application/avplayer">
  }

  async load(source: PlayerMediaSource): Promise<void> {
    const avplay = getAvPlay();
    if (!avplay) {
      this.emit({
        status: 'error',
        errorMessage: 'API Samsung Tizen AVPlay indisponível neste dispositivo.',
      });
      return;
    }

    this.stop();
    this.emit({ status: 'loading', isLive: source.isLive, errorMessage: null });

    try {
      avplay.open(source.url);
      avplay.setDisplayRect(0, 0, window.innerWidth || 1920, window.innerHeight || 1080);
      avplay.setDisplayMethod?.('PLAYER_DISPLAY_MODE_LETTER_BOX');

      avplay.setListener({
        onbufferingstart: () => this.emit({ status: 'buffering' }),
        onbufferingprogress: (percent) => this.emit({ bufferedPercent: percent }),
        onbufferingcomplete: () => this.emit({ status: 'playing' }),
        oncurrentplaytime: (currentTimeMs) => {
          const durationSec = Math.max(0, avplay.getDuration() / 1000);
          this.emit({
            currentTime: currentTimeMs / 1000,
            duration: durationSec,
          });
        },
        onstreamcompleted: () => {
          this.emit({ status: 'ended' });
        },
        onerror: (errType) => {
          this.emit({
            status: 'error',
            errorMessage: sanitizeErrorMessage(`Tizen AVPlay: ${errType}`),
          });
        },
      });

      await new Promise<void>((resolve, reject) => {
        avplay.prepareAsync(
          () => {
            if (source.startPositionSec && !source.isLive) {
              avplay.seekTo(Math.round(source.startPositionSec * 1000));
            }
            this.syncTracks(avplay);
            avplay.play();
            this.emit({ status: 'playing' });
            resolve();
          },
          (err) => reject(err)
        );
      });
    } catch (error) {
      this.emit({
        status: 'error',
        errorMessage: sanitizeErrorMessage(error, 'Falha ao iniciar reprodução no Tizen AVPlay.'),
      });
    }
  }

  private syncTracks(avplay: TizenAvPlayApi): void {
    const tracks = avplay.getTotalTrackInfo?.() ?? [];
    const audioTracks = tracks
      .filter((t) => t.type === 'AUDIO')
      .map((t, i) => ({
        id: t.index,
        label: `Áudio ${i + 1}`,
        active: i === 0,
      }));
    const subtitleTracks = tracks
      .filter((t) => t.type === 'TEXT')
      .map((t, i) => ({
        id: t.index,
        label: `Legenda ${i + 1}`,
        active: false,
      }));
    this.emit({ audioTracks, subtitleTracks });
  }

  async play(): Promise<void> {
    getAvPlay()?.play();
    this.emit({ status: 'playing' });
  }

  pause(): void {
    getAvPlay()?.pause();
    this.emit({ status: 'paused' });
  }

  seek(seconds: number): void {
    if (this.snapshot.isLive) return;
    const safeTarget = Number.isFinite(seconds) ? seconds : 0;
    const clamped =
      this.snapshot.duration > 0
        ? Math.max(0, Math.min(safeTarget, this.snapshot.duration))
        : Math.max(0, safeTarget);
    getAvPlay()?.seekTo(Math.round(clamped * 1000));
    this.emit({ currentTime: clamped });
  }

  seekRelative(deltaSeconds: number): void {
    this.seek(this.snapshot.currentTime + deltaSeconds);
  }

  setVolume(_volume: number): void {
    // Em Smart TVs Samsung, o volume é controlado nativamente pelo hardware da TV (tizen.tvaudiocontrol)
  }

  setMuted(_muted: boolean): void {
    // Controlado pelo hardware da TV Samsung
  }

  setAudioTrack(trackId: number): void {
    getAvPlay()?.setSelectTrack?.('AUDIO', trackId);
  }

  setSubtitleTrack(trackId: number): void {
    if (trackId >= 0) {
      getAvPlay()?.setSelectTrack?.('TEXT', trackId);
    }
  }

  setQualityLevel(_levelId: number): void {
    // AVPlay gerencia ABR automaticamente
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2, Number.isFinite(rate) ? rate : 1));
    try {
      getAvPlay()?.setSpeed?.(clamped);
    } catch {
      // ignora se o estado atual não suportar mudança de velocidade
    }
    this.emit({ playbackRate: clamped });
  }

  setAspectMode(mode: VideoAspectMode): void {
    const method =
      mode === 'fill'
        ? 'PLAYER_DISPLAY_MODE_FULL_SCREEN'
        : mode === 'cover'
          ? 'PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO'
          : 'PLAYER_DISPLAY_MODE_LETTER_BOX';
    try {
      getAvPlay()?.setDisplayMethod?.(method);
    } catch {
      // ignora se não suportado
    }
    this.emit({ aspectMode: mode });
  }

  stop(): void {
    const avplay = getAvPlay();
    if (!avplay) return;
    try {
      avplay.stop();
      avplay.close();
    } catch {
      // ignora estado idle
    }
    this.emit({ status: 'idle', currentTime: 0, duration: 0 });
  }

  destroy(): void {
    this.stop();
    this.listeners.clear();
  }
}
