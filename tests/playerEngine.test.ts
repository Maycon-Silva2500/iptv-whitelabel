import { describe, expect, it } from 'vitest';
import { createPlayerAdapter, detectRuntimePlatform } from '@iptv/player-engine';

describe('Player Engine Factory', () => {
  it('defaults to web platform in Node/SSR environment', () => {
    expect(detectRuntimePlatform()).toBe('web');
  });

  it('instantiates correct adapter per platform', () => {
    expect(createPlayerAdapter('web').name).toBe('WebHlsAdapter');
    expect(createPlayerAdapter('android-tv').name).toBe('AndroidBridgeAdapter');
    expect(createPlayerAdapter('tizen').name).toBe('TizenAvPlayAdapter');
    expect(createPlayerAdapter('webos').name).toBe('WebOsAdapter');
  });
});
