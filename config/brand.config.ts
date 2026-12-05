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
}

export const DEFAULT_BRAND_CONFIG: BrandConfig = {
  appId: 'br.com.suaempresa.iptv',
  appName: 'NOVA STREAM TV',
  tagline: 'Entretenimento em Ultra Definição',
  version: '1.0.0',
  splashDurationMs: 2200,
  logo: {
    symbolVariant: 'prism',
    showWordmark: true,
  },
  palette: {
    primary: '#00E5FF',
    primaryHover: '#33ECFF',
    accent: '#7C4DFF',
    background: '#090B10',
    surface: '#111622',
    surfaceElevated: '#1A2234',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    focusRing: '#00E5FF',
    borderSubtle: 'rgba(255, 255, 255, 0.08)',
    danger: '#EF4444',
    success: '#10B981',
  },
  typography: {
    fontFamilySans: "'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    baseScaleFactor: 1.0,
  },
};
