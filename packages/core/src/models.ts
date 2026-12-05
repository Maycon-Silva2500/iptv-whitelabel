export interface XtreamCredentials {
  serverUrl: string;
  username: string;
  password: string;
  profileName?: string;
}

export interface XtreamUserInfo {
  username: string;
  status: string;
  exp_date: string | null;
  is_trial: string;
  active_cons: string;
  created_at: string;
  max_connections: string;
  allowed_output_formats: string[];
  message?: string;
}

export interface XtreamServerInfo {
  url: string;
  port: string;
  https_port?: string;
  server_protocol: string;
  rtmp_port?: string;
  timezone: string;
  timestamp_now: number;
  time_now: string;
}

export interface XtreamAuthResponse {
  user_info: XtreamUserInfo;
  server_info: XtreamServerInfo;
}

export interface XtreamCategory {
  category_id: string;
  category_name: string;
  parent_id: number;
}

export interface XtreamLiveStream {
  num: number;
  name: string;
  stream_type: string;
  stream_id: number;
  stream_icon: string;
  epg_channel_id: string | null;
  added: string;
  category_id: string;
  custom_sid?: string;
  tv_archive: number;
  direct_source?: string;
  tv_archive_duration: number;
}

export interface XtreamVodStream {
  num: number;
  name: string;
  stream_type: string;
  stream_id: number;
  stream_icon: string;
  rating: string;
  rating_5based: number;
  added: string;
  category_id: string;
  container_extension: string;
  custom_sid?: string;
  direct_source?: string;
}

export interface XtreamVodInfo {
  info: {
    movie_image?: string;
    tmdb_id?: string;
    backdrop_path?: string[];
    youtube_trailer?: string;
    genre?: string;
    plot?: string;
    cast?: string;
    director?: string;
    releasedate?: string;
    duration_secs?: number;
    duration?: string;
    rating?: string;
    name?: string;
  };
  movie_data: {
    stream_id: number;
    name: string;
    added: string;
    category_id: string;
    container_extension: string;
    custom_sid?: string;
    direct_source?: string;
  };
}

export interface XtreamSeries {
  num: number;
  name: string;
  series_id: number;
  cover: string;
  plot: string;
  cast: string;
  director: string;
  genre: string;
  releaseDate: string;
  last_modified: string;
  rating: string;
  rating_5based: number;
  backdrop_path?: string[];
  youtube_trailer?: string;
  episode_run_time?: string;
  category_id: string;
}

export interface XtreamEpisode {
  id: string;
  episode_num: number;
  title: string;
  container_extension: string;
  info?: {
    movie_image?: string;
    plot?: string;
    releasedate?: string;
    duration_secs?: number;
    duration?: string;
    rating?: number;
  };
  custom_sid?: string;
  added?: string;
  season: number;
  direct_source?: string;
}

export interface XtreamSeasonInfo {
  air_date?: string;
  episode_count?: number;
  id?: number;
  name: string;
  overview?: string;
  season_number: number;
  cover?: string;
}

export interface XtreamSeriesInfo {
  seasons?: XtreamSeasonInfo[];
  info: {
    name: string;
    cover?: string;
    plot?: string;
    cast?: string;
    director?: string;
    genre?: string;
    releaseDate?: string;
    rating?: string;
    backdrop_path?: string[];
  };
  episodes: Record<string, XtreamEpisode[]>;
}

export interface XtreamEpgListing {
  id: string;
  epg_id: string;
  title: string;
  lang: string;
  start: string;
  end: string;
  description: string;
  channel_id: string;
  start_timestamp: string;
  stop_timestamp: string;
}

export interface DecodedEpgEntry {
  id: string;
  title: string;
  description: string;
  startMs: number;
  endMs: number;
  startLabel: string;
  endLabel: string;
  isLiveNow: boolean;
  progressPercent: number;
}

export type MediaContentType = 'live' | 'movie' | 'series';

export interface FavoriteItem {
  id: string;
  contentType: MediaContentType;
  streamId: number | string;
  title: string;
  poster?: string;
  categoryId?: string;
  containerExtension?: string;
  addedAt: number;
}

export interface WatchHistoryItem {
  id: string;
  contentType: MediaContentType;
  streamId: number | string;
  title: string;
  subtitle?: string;
  poster?: string;
  containerExtension?: string;
  seriesId?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  positionSec: number;
  durationSec: number;
  updatedAt: number;
}
