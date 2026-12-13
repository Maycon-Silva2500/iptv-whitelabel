export type PlayerStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'reconnecting'
  | 'ended'
  | 'error';

export type RuntimePlatform = 'android-tv' | 'tizen' | 'webos' | 'web';

export type VideoAspectMode = 'contain' | 'cover' | 'fill';
export type StreamHealthLevel = 'good' | 'fair' | 'poor';

export interface StreamHealthInfo {
  level: StreamHealthLevel;
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  bufferAheadSec: number;
  droppedFrames: number;
}

export interface PlayerMediaSource {
  url: string;
  title: string;
  subtitle?: string;
  isLive: boolean;
  startPositionSec?: number;
  poster?: string;
}

export interface TrackOption {
  id: number;
  label: string;
  language?: string;
  active: boolean;
}

export interface QualityOption {
  id: number; // -1 = Auto
  label: string;
  height?: number;
  bitrate?: number;
  active: boolean;
}

export interface PlayerSnapshot {
  status: PlayerStatus;
  platform: RuntimePlatform;
  adapterName: string;
  currentTime: number;
  duration: number;
  bufferedPercent: number;
  bufferAheadSec: number;
  reconnectAttempt: number;
  volume: number;
  muted: boolean;
  isLive: boolean;
  playbackRate: number;
  aspectMode: VideoAspectMode;
  audioTracks: TrackOption[];
  subtitleTracks: TrackOption[];
  qualityLevels: QualityOption[];
  health: StreamHealthInfo;
  errorMessage: string | null;
}

export type PlayerListener = (snapshot: PlayerSnapshot) => void;

export interface PlayerAdapter {
  readonly name: string;
  readonly platform: RuntimePlatform;
  attach(videoElement: HTMLVideoElement | null): void;
  load(source: PlayerMediaSource): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  seekRelative(deltaSeconds: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setAudioTrack(trackId: number): void;
  setSubtitleTrack(trackId: number): void;
  setQualityLevel(levelId: number): void;
  setPlaybackRate(rate: number): void;
  setAspectMode(mode: VideoAspectMode): void;
  stop(): void;
  destroy(): void;
  getSnapshot(): PlayerSnapshot;
  subscribe(listener: PlayerListener): () => void;
}

export function createInitialSnapshot(
  platform: RuntimePlatform,
  adapterName: string
): PlayerSnapshot {
  return {
    status: 'idle',
    platform,
    adapterName,
    currentTime: 0,
    duration: 0,
    bufferedPercent: 0,
    bufferAheadSec: 0,
    reconnectAttempt: 0,
    volume: 1,
    muted: false,
    isLive: false,
    playbackRate: 1,
    aspectMode: 'contain',
    audioTracks: [],
    subtitleTracks: [],
    qualityLevels: [],
    health: {
      level: 'good',
      width: 0,
      height: 0,
      fps: 0,
      bitrateKbps: 0,
      bufferAheadSec: 0,
      droppedFrames: 0,
    },
    errorMessage: null,
  };
}

export function evaluateStreamHealth(
  status: PlayerStatus,
  bufferAheadSec: number,
  reconnectAttempt: number
): StreamHealthLevel {
  if (status === 'error' || status === 'reconnecting' || reconnectAttempt > 0) return 'poor';
  if (status === 'buffering' || (status === 'playing' && bufferAheadSec > 0 && bufferAheadSec < 2.5)) {
    return 'fair';
  }
  return 'good';
}

export function computeReconnectDelayMs(attempt: number): number {
  const schedule = [1000, 2000, 4000, 8000, 15000];
  const idx = Math.max(0, Math.min(schedule.length - 1, attempt - 1));
  return schedule[idx];
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web';
  const w = window as unknown as Record<string, unknown>;
  if (w.AndroidTvPlayer) return 'android-tv';
  if (w.webapis && (w.webapis as Record<string, unknown>).avplay) return 'tizen';
  if (w.webOS || (typeof navigator !== 'undefined' && /web0s|webos/i.test(navigator.userAgent))) {
    return 'webos';
  }
  return 'web';
}
