import Hls from 'hls.js';
import { sanitizeErrorMessage } from '@iptv/core';
import {
  createInitialSnapshot,
  PlayerAdapter,
  PlayerListener,
  PlayerMediaSource,
  PlayerSnapshot,
  RuntimePlatform,
  VideoAspectMode,
} from '../types';

export class WebHlsAdapter implements PlayerAdapter {
  readonly name: string = 'WebHlsAdapter';
  readonly platform: RuntimePlatform;

  protected videoEl: HTMLVideoElement | null = null;
  protected hls: Hls | null = null;
  protected snapshot: PlayerSnapshot;
  private listeners = new Set<PlayerListener>();
  private retryCount = 0;
  private readonly maxRetries = 3;
  private boundHandlers: Array<[string, EventListener]> = [];

  constructor(platform: RuntimePlatform = 'web', adapterName = 'WebHlsAdapter') {
    this.platform = platform;
    this.name = adapterName;
    this.snapshot = createInitialSnapshot(platform, adapterName);
  }

  protected emit(partial: Partial<PlayerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): PlayerSnapshot {
    return this.snapshot;
  }

  attach(videoElement: HTMLVideoElement | null): void {
    this.detachVideoEvents();
    this.videoEl = videoElement;
    if (!videoElement) return;

    const add = (event: string, handler: EventListener) => {
      videoElement.addEventListener(event, handler);
      this.boundHandlers.push([event, handler]);
    };

    add('playing', () => {
      this.retryCount = 0;
      this.emit({ status: 'playing', errorMessage: null });
    });

    add('pause', () => {
      if (this.snapshot.status !== 'ended' && this.snapshot.status !== 'error') {
        this.emit({ status: 'paused' });
      }
    });

    add('waiting', () => {
      this.emit({ status: 'buffering' });
    });

    add('ended', () => {
      this.emit({ status: 'ended' });
    });

    add('loadedmetadata', () => {
      if (!this.videoEl) return;
      const duration = Number.isFinite(this.videoEl.duration) ? this.videoEl.duration : 0;
      if (duration > 0) {
        this.emit({ duration });
      }
      if (!this.hls) {
        this.syncNativeTextTracks();
      }
    });

    add('durationchange', () => {
      if (!this.videoEl) return;
      const duration = Number.isFinite(this.videoEl.duration) ? this.videoEl.duration : 0;
      if (duration > 0) {
        this.emit({ duration });
      }
    });

    add('ratechange', () => {
      if (!this.videoEl) return;
      this.emit({ playbackRate: this.videoEl.playbackRate || 1 });
    });

    add('timeupdate', () => {
      if (!this.videoEl) return;
      const duration = Number.isFinite(this.videoEl.duration) ? this.videoEl.duration : 0;
      let bufferedPercent = 0;
      if (duration > 0 && this.videoEl.buffered.length > 0) {
        const end = this.videoEl.buffered.end(this.videoEl.buffered.length - 1);
        bufferedPercent = Math.min(100, Math.round((end / duration) * 100));
      }
      this.emit({
        currentTime: this.videoEl.currentTime || 0,
        duration,
        bufferedPercent,
      });
    });

    add('volumechange', () => {
      if (!this.videoEl) return;
      this.emit({
        volume: this.videoEl.volume,
        muted: this.videoEl.muted,
      });
    });

    add('error', () => {
      const code = this.videoEl?.error?.code;
      const reason =
        code === 2
          ? 'Erro de rede ao carregar o fluxo de vídeo.'
          : code === 3
            ? 'Erro de decodificação de mídia neste dispositivo.'
            : code === 4
              ? 'Formato de vídeo não suportado ou fluxo indisponível.'
              : 'Não foi possível reproduzir o vídeo.';
      this.emit({ status: 'error', errorMessage: reason });
    });
  }

  private detachVideoEvents(): void {
    if (!this.videoEl) return;
    for (const [event, handler] of this.boundHandlers) {
      this.videoEl.removeEventListener(event, handler);
    }
    this.boundHandlers = [];
  }

  private destroyHls(): void {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
  }

  private syncNativeTextTracks(): void {
    if (!this.videoEl || !this.videoEl.textTracks) return;
    const tracks = Array.from(this.videoEl.textTracks);
    if (tracks.length === 0) return;

    const activeIdx = tracks.findIndex((t) => t.mode === 'showing');
    const subtitleTracks = [
      { id: -1, label: 'Desativada', active: activeIdx === -1 },
      ...tracks.map((t, index) => ({
        id: index,
        label: t.label || t.language || `Legenda ${index + 1}`,
        language: t.language || undefined,
        active: index === activeIdx,
      })),
    ];
    this.emit({ subtitleTracks });
  }

  private syncHlsTracks(): void {
    if (!this.hls) return;
    const hls = this.hls;

    const audioTracks = hls.audioTracks.map((t, index) => ({
      id: index,
      label: t.name || t.lang || `Áudio ${index + 1}`,
      language: t.lang,
      active: hls.audioTrack === index,
    }));

    const subtitleTracks = [
      { id: -1, label: 'Desativada', active: hls.subtitleTrack === -1 },
      ...hls.subtitleTracks.map((t, index) => ({
        id: index,
        label: t.name || t.lang || `Legenda ${index + 1}`,
        language: t.lang,
        active: hls.subtitleTrack === index,
      })),
    ];

    const qualityLevels = [
      { id: -1, label: 'Automático', active: hls.currentLevel === -1 },
      ...hls.levels.map((lvl, index) => ({
        id: index,
        label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)} kbps`,
        height: lvl.height,
        bitrate: lvl.bitrate,
        active: hls.currentLevel === index,
      })),
    ];

    this.emit({ audioTracks, subtitleTracks, qualityLevels });
  }

  async load(source: PlayerMediaSource): Promise<void> {
    if (!this.videoEl) {
      throw new Error('Elemento de vídeo não anexado ao player.');
    }

    this.destroyHls();
    this.retryCount = 0;

    this.videoEl.playbackRate = 1;
    this.emit({
      status: 'loading',
      isLive: source.isLive,
      currentTime: source.startPositionSec ?? 0,
      duration: 0,
      bufferedPercent: 0,
      playbackRate: 1,
      audioTracks: [],
      subtitleTracks: [],
      qualityLevels: [],
      errorMessage: null,
    });

    const isHlsUrl = /\.m3u8(\?.*)?$/i.test(source.url);

    if (isHlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: source.isLive,
        backBufferLength: 30,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        startPosition: source.isLive ? -1 : (source.startPositionSec ?? -1),
      });

      this.hls = hls;
      hls.attachMedia(this.videoEl);

      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        hls.loadSource(source.url);
      });

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        this.syncHlsTracks();
        void this.play();
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => this.syncHlsTracks());
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, () => this.syncHlsTracks());
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => this.syncHlsTracks());
      hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, () => this.syncHlsTracks());
      hls.on(Hls.Events.LEVEL_SWITCHED, () => this.syncHlsTracks());

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;

        if (this.retryCount < this.maxRetries) {
          this.retryCount += 1;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
        }

        this.destroyHls();
        this.emit({
          status: 'error',
          errorMessage: sanitizeErrorMessage(
            data.details || 'Falha fatal na reprodução do stream HLS.'
          ),
        });
      });

      return;
    }

    // Reprodução nativa (MP4, MKV suportado pelo navegador, ou HLS nativo em Safari/webOS)
    this.videoEl.src = source.url;
    if (source.startPositionSec && !source.isLive) {
      const targetTime = source.startPositionSec;
      const onLoadedMeta = () => {
        if (this.videoEl && Number.isFinite(this.videoEl.duration)) {
          this.videoEl.currentTime = Math.min(targetTime, this.videoEl.duration);
        }
        this.videoEl?.removeEventListener('loadedmetadata', onLoadedMeta);
      };
      this.videoEl.addEventListener('loadedmetadata', onLoadedMeta);
    }

    await this.play();
  }

  async play(): Promise<void> {
    if (!this.videoEl) return;
    try {
      await this.videoEl.play();
    } catch (error) {
      this.emit({
        status: 'paused',
        errorMessage: sanitizeErrorMessage(
          error,
          'Clique em Play ou pressione OK para iniciar a reprodução.'
        ),
      });
    }
  }

  pause(): void {
    this.videoEl?.pause();
  }

  seek(seconds: number): void {
    if (!this.videoEl || this.snapshot.isLive) return;
    const videoDur =
      Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0
        ? this.videoEl.duration
        : this.snapshot.duration;
    const safeTarget = Number.isFinite(seconds) ? seconds : 0;
    const clamped =
      videoDur > 0 ? Math.max(0, Math.min(safeTarget, videoDur)) : Math.max(0, safeTarget);
    this.videoEl.currentTime = clamped;
    this.emit({
      currentTime: clamped,
      ...(videoDur > 0 ? { duration: videoDur } : {}),
    });
  }

  seekRelative(deltaSeconds: number): void {
    this.seek((this.videoEl?.currentTime ?? this.snapshot.currentTime) + deltaSeconds);
  }

  setVolume(volume: number): void {
    if (!this.videoEl) return;
    const clamped = Math.max(0, Math.min(1, volume));
    this.videoEl.volume = clamped;
    this.emit({ volume: clamped });
  }

  setMuted(muted: boolean): void {
    if (!this.videoEl) return;
    this.videoEl.muted = muted;
    this.emit({ muted });
  }

  setAudioTrack(trackId: number): void {
    if (this.hls) {
      this.hls.audioTrack = trackId;
      this.syncHlsTracks();
    }
  }

  setSubtitleTrack(trackId: number): void {
    if (this.hls) {
      this.hls.subtitleTrack = trackId;
      this.syncHlsTracks();
      return;
    }
    if (this.videoEl && this.videoEl.textTracks) {
      const tracks = Array.from(this.videoEl.textTracks);
      tracks.forEach((track, index) => {
        track.mode = index === trackId ? 'showing' : 'disabled';
      });
      this.syncNativeTextTracks();
    }
  }

  setQualityLevel(levelId: number): void {
    if (this.hls) {
      this.hls.currentLevel = levelId;
      this.syncHlsTracks();
    }
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2, Number.isFinite(rate) ? rate : 1));
    if (this.videoEl) {
      this.videoEl.playbackRate = clamped;
    }
    this.emit({ playbackRate: clamped });
  }

  setAspectMode(mode: VideoAspectMode): void {
    this.emit({ aspectMode: mode });
  }

  stop(): void {
    this.destroyHls();
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
    }
    this.emit({
      status: 'idle',
      currentTime: 0,
      duration: 0,
      bufferedPercent: 0,
      errorMessage: null,
    });
  }

  destroy(): void {
    this.stop();
    this.detachVideoEvents();
    this.videoEl = null;
    this.listeners.clear();
  }
}
