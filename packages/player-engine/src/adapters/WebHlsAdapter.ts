import Hls from 'hls.js';
import { sanitizeErrorMessage } from '@iptv/core';
import {
  computeReconnectDelayMs,
  createInitialSnapshot,
  evaluateStreamHealth,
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
  private currentSource: PlayerMediaSource | null = null;
  private retryCount = 0;
  private readonly maxRetries = 5;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private lastQualitySampleAt = 0;
  private lastTotalFrames = 0;
  private estimatedFps = 0;
  private isDestroyed = false;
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
      this.clearRecoveryTimers();
      this.emit({ status: 'playing', reconnectAttempt: 0, errorMessage: null });
    });

    add('pause', () => {
      this.clearStallTimer();
      if (
        this.snapshot.status !== 'ended' &&
        this.snapshot.status !== 'error' &&
        this.snapshot.status !== 'reconnecting'
      ) {
        this.emit({ status: 'paused' });
      }
    });

    add('waiting', () => {
      if (this.snapshot.status !== 'reconnecting') {
        this.emit({ status: 'buffering' });
      }
      this.armStallWatchdog();
    });

    add('stalled', () => {
      this.armStallWatchdog();
    });

    add('ended', () => {
      this.clearRecoveryTimers();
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
      const nowTime = this.videoEl.currentTime || 0;
      const duration = Number.isFinite(this.videoEl.duration) ? this.videoEl.duration : 0;
      let bufferedPercent = 0;
      let bufferAheadSec = 0;
      if (this.videoEl.buffered.length > 0) {
        for (let i = 0; i < this.videoEl.buffered.length; i += 1) {
          const start = this.videoEl.buffered.start(i);
          const end = this.videoEl.buffered.end(i);
          if (nowTime >= start - 0.5 && nowTime <= end + 0.5) {
            bufferAheadSec = Math.max(0, Number((end - nowTime).toFixed(1)));
            break;
          }
        }
        if (duration > 0) {
          const end = this.videoEl.buffered.end(this.videoEl.buffered.length - 1);
          bufferedPercent = Math.min(100, Math.round((end / duration) * 100));
        }
      }
      let fps = this.estimatedFps;
      let droppedFrames = 0;
      const qualityApi = this.videoEl as HTMLVideoElement & {
        getVideoPlaybackQuality?: () => { totalVideoFrames: number; droppedVideoFrames: number };
      };
      if (typeof qualityApi.getVideoPlaybackQuality === 'function') {
        const q = qualityApi.getVideoPlaybackQuality();
        droppedFrames = q.droppedVideoFrames || 0;
        const nowTs = Date.now();
        if (this.lastQualitySampleAt > 0 && nowTs - this.lastQualitySampleAt >= 900) {
          const dt = (nowTs - this.lastQualitySampleAt) / 1000;
          const df = Math.max(0, (q.totalVideoFrames || 0) - this.lastTotalFrames);
          fps = Math.min(120, Math.round(df / dt));
          this.estimatedFps = fps;
          this.lastQualitySampleAt = nowTs;
          this.lastTotalFrames = q.totalVideoFrames || 0;
        } else if (this.lastQualitySampleAt === 0) {
          this.lastQualitySampleAt = nowTs;
          this.lastTotalFrames = q.totalVideoFrames || 0;
        }
      }

      let bitrateKbps = 0;
      if (this.hls && this.hls.levels.length > 0) {
        const lvlIdx = this.hls.currentLevel >= 0 ? this.hls.currentLevel : this.hls.loadLevel;
        const lvl = this.hls.levels[lvlIdx];
        if (lvl?.bitrate) {
          bitrateKbps = Math.round(lvl.bitrate / 1000);
        }
      }

      const healthLevel = evaluateStreamHealth(
        this.snapshot.status,
        bufferAheadSec,
        this.retryCount
      );

      this.emit({
        currentTime: nowTime,
        duration,
        bufferedPercent,
        bufferAheadSec,
        health: {
          level: healthLevel,
          width: this.videoEl.videoWidth || 0,
          height: this.videoEl.videoHeight || 0,
          fps,
          bitrateKbps,
          bufferAheadSec,
          droppedFrames,
        },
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

      if (code === 2 && this.scheduleSmartReconnect(reason)) {
        return;
      }
      this.emit({ status: 'error', errorMessage: reason });
    });
  }

  private clearStallTimer(): void {
    if (this.stallTimer !== null) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
  }

  private clearRecoveryTimers(): void {
    this.clearStallTimer();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private armStallWatchdog(): void {
    if (this.isDestroyed || !this.currentSource || this.stallTimer !== null) return;
    this.stallTimer = setTimeout(() => {
      this.stallTimer = null;
      if (this.isDestroyed || !this.videoEl || this.videoEl.paused) return;
      if (this.snapshot.status === 'buffering') {
        this.scheduleSmartReconnect('Conexão instável — recuperando buffer...');
      }
    }, 12000);
  }

  private scheduleSmartReconnect(fallbackReason: string): boolean {
    if (this.isDestroyed || !this.currentSource || this.retryCount >= this.maxRetries) {
      return false;
    }
    this.clearRecoveryTimers();
    this.retryCount += 1;
    const attempt = this.retryCount;
    const delayMs = computeReconnectDelayMs(attempt);

    this.emit({
      status: 'reconnecting',
      reconnectAttempt: attempt,
      errorMessage: null,
    });

    const sourceSnapshot = this.currentSource;
    const resumeTime = !sourceSnapshot.isLive
      ? Math.max(0, this.videoEl?.currentTime ?? this.snapshot.currentTime)
      : undefined;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.isDestroyed || !this.videoEl || !this.currentSource) return;
      void this.loadInternal(
        {
          ...sourceSnapshot,
          startPositionSec: resumeTime ?? sourceSnapshot.startPositionSec,
        },
        true
      ).catch(() => {
        if (!this.scheduleSmartReconnect(fallbackReason)) {
          this.emit({
            status: 'error',
            errorMessage: sanitizeErrorMessage(fallbackReason),
          });
        }
      });
    }, delayMs);

    return true;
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
    this.retryCount = 0;
    return this.loadInternal(source, false);
  }

  private async loadInternal(source: PlayerMediaSource, isReconnect: boolean): Promise<void> {
    if (!this.videoEl) {
      throw new Error('Elemento de vídeo não anexado ao player.');
    }

    this.clearRecoveryTimers();
    this.destroyHls();
    this.currentSource = source;

    if (!isReconnect) {
      this.videoEl.playbackRate = 1;
    }

    this.emit({
      status: isReconnect ? 'reconnecting' : 'loading',
      isLive: source.isLive,
      currentTime: source.startPositionSec ?? 0,
      duration: isReconnect ? this.snapshot.duration : 0,
      bufferedPercent: 0,
      bufferAheadSec: 0,
      reconnectAttempt: isReconnect ? this.retryCount : 0,
      playbackRate: isReconnect ? this.snapshot.playbackRate : 1,
      audioTracks: isReconnect ? this.snapshot.audioTracks : [],
      subtitleTracks: isReconnect ? this.snapshot.subtitleTracks : [],
      qualityLevels: isReconnect ? this.snapshot.qualityLevels : [],
      errorMessage: null,
    });

    const isHlsUrl = /\.m3u8(\?.*)?$/i.test(source.url);

    if (isHlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: source.isLive,
        startFragPrefetch: true,
        backBufferLength: 20,
        maxBufferLength: 20,
        maxMaxBufferLength: 45,
        liveSyncDurationCount: 2,
        fragLoadingMaxRetry: 4,
        manifestLoadingMaxRetry: 4,
        levelLoadingMaxRetry: 4,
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

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && this.retryCount < 2) {
          this.retryCount += 1;
          hls.recoverMediaError();
          return;
        }

        const reason = sanitizeErrorMessage(
          data.details || 'Falha na reprodução do stream HLS.'
        );
        if (this.scheduleSmartReconnect(reason)) {
          return;
        }

        this.destroyHls();
        this.emit({
          status: 'error',
          errorMessage: reason,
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
    this.clearRecoveryTimers();
    this.currentSource = null;
    this.retryCount = 0;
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
      bufferAheadSec: 0,
      reconnectAttempt: 0,
      errorMessage: null,
    });
  }

  destroy(): void {
    this.isDestroyed = true;
    this.stop();
    this.detachVideoEvents();
    this.videoEl = null;
    this.listeners.clear();
  }
}
