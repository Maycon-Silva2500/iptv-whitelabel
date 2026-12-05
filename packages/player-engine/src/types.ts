export type PlayerStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'ended'
  | 'error';

export type RuntimePlatform = 'android-tv' | 'tizen' | 'webos' | 'web';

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
  volume: number;
  muted: boolean;
  isLive: boolean;
  audioTracks: TrackOption[];
  subtitleTracks: TrackOption[];
  qualityLevels: QualityOption[];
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
    volume: 1,
    muted: false,
    isLive: false,
    audioTracks: [],
    subtitleTracks: [],
    qualityLevels: [],
    errorMessage: null,
  };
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
