export interface BrandPalette {
  primary: string;
  primaryHover: string;
  accent: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  textPrimary: string;
  textSecondary: string;
  focusRing: string;
  borderSubtle: string;
  danger: string;
  success: string;
}

export interface DnsServerEntry {
  name: string;
  url: string;
}

export interface BrandDnsConfig {
  remoteConfigUrl?: string;
  servers: DnsServerEntry[];
  allowManualServer?: boolean;
}

export interface BrandConfig {
  appId: string;
  appName: string;
  tagline: string;
  version: string;
  splashDurationMs: number;
  logo: {
    symbolVariant: 'prism' | 'wave' | 'pulse';
    showWordmark: boolean;
  };
  palette: BrandPalette;
  typography: {
    fontFamilySans: string;
    baseScaleFactor: number;
  };
  dns?: BrandDnsConfig;
}

export const DEFAULT_BRAND_CONFIG: BrandConfig = {
  appId: 'br.com.suaempresa.iptv',
  appName: 'VORTEX STREAM',
  tagline: 'Ao Vivo, Filmes e Séries em Alta Performance',
  version: '1.0.0',
  splashDurationMs: 2200,
  logo: {
    symbolVariant: 'prism',
    showWordmark: true,
  },
  palette: {
    primary: '#E5B869',
    primaryHover: '#F2CD8A',
    accent: '#7C5CFF',
    background: '#07080C',
    surface: '#11131A',
    surfaceElevated: '#1A1E29',
    textPrimary: '#F5F5F7',
    textSecondary: '#98A0B3',
    focusRing: '#E5B869',
    borderSubtle: 'rgba(255, 255, 255, 0.09)',
    danger: '#EF4444',
    success: '#10B981',
  },
  typography: {
    fontFamilySans: "'Plus Jakarta Sans', 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    baseScaleFactor: 1.0,
  },
  dns: {
    remoteConfigUrl: 'https://maycon-silva2500.github.io/iptv-whitelabel/dns.json',
    servers: [
      { name: 'Servidor 1', url: 'http://posmuxc.top' },
      { name: 'Servidor 2', url: 'http://hipopotas.online' },
      { name: 'Servidor 3', url: 'http://drastcdn.online:80' },
    ],
    allowManualServer: true,
  },
};
