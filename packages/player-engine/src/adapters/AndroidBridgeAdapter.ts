import { sanitizeErrorMessage } from '@iptv/core';
import {
  createInitialSnapshot,
  PlayerAdapter,
  PlayerListener,
  PlayerMediaSource,
  PlayerSnapshot,
  TrackOption,
  VideoAspectMode,
} from '../types';

interface AndroidNativePlayerBridge {
  load: (url: string, title: string, isLive: boolean, startPositionMs: number) => void;
  play: () => void;
  pause: () => void;
  seekTo: (positionMs: number) => void;
  stop: () => void;
  setMuted: (muted: boolean) => void;
  setAudioTrack: (trackIndex: number) => void;
  setSubtitleTrack: (trackIndex: number) => void;
  setPlaybackRate?: (rate: number) => void;
  setAspectMode?: (mode: VideoAspectMode) => void;
}

interface AndroidPlayerEventPayload {
  type: 'state' | 'progress' | 'error' | 'tracks';
  status?: PlayerSnapshot['status'];
  currentTime?: number;
  duration?: number;
  bufferedPercent?: number;
  errorMessage?: string;
  audioTracks?: TrackOption[];
  subtitleTracks?: TrackOption[];
}

function getAndroidBridge(): AndroidNativePlayerBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AndroidTvPlayer?: AndroidNativePlayerBridge };
  return w.AndroidTvPlayer ?? null;
}

export class AndroidBridgeAdapter implements PlayerAdapter {
  readonly name = 'AndroidBridgeAdapter';
  readonly platform = 'android-tv' as const;

  private snapshot: PlayerSnapshot = createInitialSnapshot('android-tv', 'AndroidBridgeAdapter');
  private listeners = new Set<PlayerListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      const w = window as unknown as {
        __onAndroidPlayerEvent?: (payload: AndroidPlayerEventPayload) => void;
      };
      w.__onAndroidPlayerEvent = (payload) => {
        if (payload.type === 'state' && payload.status) {
          this.emit({ status: payload.status });
        } else if (payload.type === 'progress') {
          this.emit({
            currentTime: payload.currentTime ?? this.snapshot.currentTime,
            duration: payload.duration ?? this.snapshot.duration,
            bufferedPercent: payload.bufferedPercent ?? this.snapshot.bufferedPercent,
          });
        } else if (payload.type === 'tracks') {
          this.emit({
            audioTracks: Array.isArray(payload.audioTracks)
              ? payload.audioTracks
              : this.snapshot.audioTracks,
            subtitleTracks: Array.isArray(payload.subtitleTracks)
              ? payload.subtitleTracks
              : this.snapshot.subtitleTracks,
          });
        } else if (payload.type === 'error') {
          this.emit({
            status: 'error',
            errorMessage: sanitizeErrorMessage(payload.errorMessage ?? 'Erro no Media3 ExoPlayer.'),
          });
        }
      };
    }
  }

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
    // O vídeo é renderizado nativamente pelo PlayerView do Jetpack Media3 atrás do WebView transparente
  }

  async load(source: PlayerMediaSource): Promise<void> {
    const bridge = getAndroidBridge();
    if (!bridge) {
      this.emit({
        status: 'error',
        errorMessage: 'Ponte nativa Android Media3/ExoPlayer não encontrada.',
      });
      return;
    }

    this.emit({ status: 'loading', isLive: source.isLive, errorMessage: null });
    bridge.load(
      source.url,
      source.title,
      source.isLive,
      Math.round((source.startPositionSec ?? 0) * 1000)
    );
  }

  async play(): Promise<void> {
    getAndroidBridge()?.play();
  }

  pause(): void {
    getAndroidBridge()?.pause();
  }

  seek(seconds: number): void {
    if (this.snapshot.isLive) return;
    const safeTarget = Number.isFinite(seconds) ? seconds : 0;
    const clamped =
      this.snapshot.duration > 0
        ? Math.max(0, Math.min(safeTarget, this.snapshot.duration))
        : Math.max(0, safeTarget);
    getAndroidBridge()?.seekTo(Math.round(clamped * 1000));
    this.emit({ currentTime: clamped });
  }

  seekRelative(deltaSeconds: number): void {
    this.seek(this.snapshot.currentTime + deltaSeconds);
  }

  setVolume(_volume: number): void {
    // Volume gerenciado pelo controle da Android TV
  }

  setMuted(muted: boolean): void {
    getAndroidBridge()?.setMuted(muted);
    this.emit({ muted });
  }

  setAudioTrack(trackId: number): void {
    getAndroidBridge()?.setAudioTrack(trackId);
  }

  setSubtitleTrack(trackId: number): void {
    getAndroidBridge()?.setSubtitleTrack(trackId);
  }

  setQualityLevel(_levelId: number): void {
    // Media3 DefaultTrackSelector gerencia ABR nativamente
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2, Number.isFinite(rate) ? rate : 1));
    getAndroidBridge()?.setPlaybackRate?.(clamped);
    this.emit({ playbackRate: clamped });
  }

  setAspectMode(mode: VideoAspectMode): void {
    getAndroidBridge()?.setAspectMode?.(mode);
    this.emit({ aspectMode: mode });
  }

  stop(): void {
    getAndroidBridge()?.stop();
    this.emit({ status: 'idle', currentTime: 0, duration: 0 });
  }

  destroy(): void {
    this.stop();
    this.listeners.clear();
  }
}
