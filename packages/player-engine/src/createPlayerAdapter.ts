import { AndroidBridgeAdapter } from './adapters/AndroidBridgeAdapter';
import { TizenAvPlayAdapter } from './adapters/TizenAvPlayAdapter';
import { WebHlsAdapter } from './adapters/WebHlsAdapter';
import { WebOsAdapter } from './adapters/WebOsAdapter';
import { detectRuntimePlatform, PlayerAdapter, RuntimePlatform } from './types';

export function createPlayerAdapter(forcedPlatform?: RuntimePlatform): PlayerAdapter {
  const platform = forcedPlatform ?? detectRuntimePlatform();

  switch (platform) {
    case 'android-tv':
      return new AndroidBridgeAdapter();
    case 'tizen':
      return new TizenAvPlayAdapter();
    case 'webos':
      return new WebOsAdapter();
    case 'web':
    default:
      return new WebHlsAdapter('web', 'WebHlsAdapter');
  }
}
