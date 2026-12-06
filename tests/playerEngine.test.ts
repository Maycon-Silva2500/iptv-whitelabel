import { describe, expect, it } from 'vitest';
import { createPlayerAdapter, detectRuntimePlatform } from '@iptv/player-engine';

describe('Player Engine Factory', () => {
  it('defaults to web platform in Node/SSR environment', () => {
    expect(detectRuntimePlatform()).toBe('web');
  });

  it('instantiates correct adapter per platform with default playbackRate and aspectMode', () => {
    const web = createPlayerAdapter('web');
    const android = createPlayerAdapter('android-tv');
    const tizen = createPlayerAdapter('tizen');
    const webos = createPlayerAdapter('webos');

    expect(web.name).toBe('WebHlsAdapter');
    expect(android.name).toBe('AndroidBridgeAdapter');
    expect(tizen.name).toBe('TizenAvPlayAdapter');
    expect(webos.name).toBe('WebOsAdapter');

    for (const adapter of [web, android, tizen, webos]) {
      const snap = adapter.getSnapshot();
      expect(snap.playbackRate).toBe(1);
      expect(snap.aspectMode).toBe('contain');
      adapter.destroy();
    }
  });

  it('clamps playbackRate to [0.5, 2] and updates aspectMode across adapters', () => {
    for (const platform of ['web', 'android-tv', 'tizen'] as const) {
      const adapter = createPlayerAdapter(platform);

      adapter.setPlaybackRate(1.5);
      expect(adapter.getSnapshot().playbackRate).toBe(1.5);

      adapter.setPlaybackRate(4);
      expect(adapter.getSnapshot().playbackRate).toBe(2);

      adapter.setPlaybackRate(0.1);
      expect(adapter.getSnapshot().playbackRate).toBe(0.5);

      adapter.setAspectMode('cover');
      expect(adapter.getSnapshot().aspectMode).toBe('cover');

      adapter.setAspectMode('fill');
      expect(adapter.getSnapshot().aspectMode).toBe('fill');

      adapter.setAspectMode('contain');
      expect(adapter.getSnapshot().aspectMode).toBe('contain');

      adapter.destroy();
    }
  });

  it('emits optimistic currentTime on seek in AndroidBridgeAdapter', () => {
    const android = createPlayerAdapter('android-tv');
    android.seek(125);
    expect(android.getSnapshot().currentTime).toBe(125);
    android.seek(-10);
    expect(android.getSnapshot().currentTime).toBe(0);
    android.destroy();
  });
});
