import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { BrandConfig, DEFAULT_BRAND_CONFIG } from '../../../../config/brand.config';
import './tv-responsive.css';

export type ColorMode = 'dark' | 'light';
export type DeviceMode = 'tv' | 'mobile';

export type UiScaleMode = 'compact' | 'normal' | 'large';
export type OverscanLevel = 0 | 3 | 5;

export type BackgroundThemeId = 'safira' | 'obsidiana' | 'esmeralda' | 'carmesim' | 'titanio';

export interface BackgroundThemeOption {
  id: BackgroundThemeId;
  label: string;
  previewDark: string;
  previewLight: string;
}

export const BACKGROUND_THEMES: BackgroundThemeOption[] = [
  {
    id: 'safira',
    label: 'Safira Real',
    previewDark: 'linear-gradient(135deg, #0A183D 0%, #1E3A8A 55%, #4C1D95 100%)',
    previewLight: 'linear-gradient(135deg, #E0ECFF 0%, #DBEAFE 55%, #EDE9FE 100%)',
  },
  {
    id: 'obsidiana',
    label: 'Obsidiana Gold',
    previewDark: 'linear-gradient(135deg, #07080C 0%, #181410 60%, #3A2A14 100%)',
    previewLight: 'linear-gradient(135deg, #F5F2EB 0%, #EFE9DC 60%, #F4E4C1 100%)',
  },
  {
    id: 'esmeralda',
    label: 'Esmeralda',
    previewDark: 'linear-gradient(135deg, #051814 0%, #064E3B 55%, #0F3E4D 100%)',
    previewLight: 'linear-gradient(135deg, #DCFCE7 0%, #D1FAE5 55%, #CFFAFE 100%)',
  },
  {
    id: 'carmesim',
    label: 'Carmesim Cinema',
    previewDark: 'linear-gradient(135deg, #16070C 0%, #4C0519 55%, #3B0764 100%)',
    previewLight: 'linear-gradient(135deg, #FFE4E6 0%, #FCE7F3 55%, #F3E8FF 100%)',
  },
  {
    id: 'titanio',
    label: 'Titânio Apple',
    previewDark: 'linear-gradient(135deg, #0D1014 0%, #1F242D 55%, #333B48 100%)',
    previewLight: 'linear-gradient(135deg, #F1F5F9 0%, #E2E8F0 55%, #CBD5E1 100%)',
  },
];

const VALID_BG_IDS = new Set<BackgroundThemeId>(BACKGROUND_THEMES.map((t) => t.id));
const COLOR_MODE_STORAGE_KEY = 'vortex_color_mode_v1';
const BG_THEME_STORAGE_KEY = 'vortex_bg_theme_v1';
const UI_SCALE_STORAGE_KEY = 'vortex_ui_scale_v1';
const OVERSCAN_STORAGE_KEY = 'vortex_overscan_v1';

const UI_SCALE_FACTOR: Record<UiScaleMode, string> = {
  compact: '0.88',
  normal: '1',
  large: '1.12',
};

export interface BrandThemeContextValue {
  brand: BrandConfig;
  deviceMode: DeviceMode;
  colorMode: ColorMode;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  backgroundTheme: BackgroundThemeId;
  setBackgroundTheme: (id: BackgroundThemeId) => void;
  uiScale: UiScaleMode;
  setUiScale: (scale: UiScaleMode) => void;
  overscanPercent: OverscanLevel;
  setOverscanPercent: (level: OverscanLevel) => void;
  updateBrand: (partial: Partial<BrandConfig>) => void;
  updatePalette: (partialPalette: Partial<BrandConfig['palette']>) => void;
  resetBrand: () => void;
}

const ThemeContext = createContext<BrandThemeContextValue | null>(null);

function readInitialColorMode(): ColorMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function readInitialBgTheme(): BackgroundThemeId {
  if (typeof window === 'undefined') return 'safira';
  try {
    const saved = window.localStorage.getItem(BG_THEME_STORAGE_KEY) as BackgroundThemeId | null;
    return saved && VALID_BG_IDS.has(saved) ? saved : 'safira';
  } catch {
    return 'safira';
  }
}

function readInitialUiScale(): UiScaleMode {
  if (typeof window === 'undefined') return 'normal';
  try {
    const saved = window.localStorage.getItem(UI_SCALE_STORAGE_KEY);
    return saved === 'compact' || saved === 'large' ? saved : 'normal';
  } catch {
    return 'normal';
  }
}

function readInitialOverscan(): OverscanLevel {
  if (typeof window === 'undefined') return 3;
  try {
    const saved = Number(window.localStorage.getItem(OVERSCAN_STORAGE_KEY));
    return saved === 0 || saved === 5 ? saved : 3;
  } catch {
    return 3;
  }
}

function detectDeviceMode(): DeviceMode {
  if (typeof window === 'undefined') return 'tv';
  try {
    const params = new URLSearchParams(window.location.search);
    const explicit = params.get('device');
    if (explicit === 'tv' || explicit === 'mobile') return explicit;

    const w = window as unknown as {
      AndroidTvUpdater?: { getDeviceMode?: () => string };
      webapis?: unknown;
      webOS?: unknown;
    };
    const nativeMode = w.AndroidTvUpdater?.getDeviceMode?.();
    if (nativeMode === 'tv' || nativeMode === 'mobile') return nativeMode;

    if (w.webapis || w.webOS) return 'tv';
    if (window.innerWidth <= 768) return 'mobile';
  } catch {
    // fallback seguro
  }
  return 'tv';
}

export const ThemeProvider: React.FC<{
  initialBrand?: BrandConfig;
  children: React.ReactNode;
}> = ({ initialBrand = DEFAULT_BRAND_CONFIG, children }) => {
  const [brand, setBrand] = useState<BrandConfig>(initialBrand);
  const [deviceMode] = useState<DeviceMode>(() => detectDeviceMode());
  const [colorMode, setColorModeState] = useState<ColorMode>(() => readInitialColorMode());
  const [backgroundTheme, setBackgroundThemeState] = useState<BackgroundThemeId>(() =>
    readInitialBgTheme()
  );
  const [uiScale, setUiScaleState] = useState<UiScaleMode>(() => readInitialUiScale());
  const [overscanPercent, setOverscanPercentState] = useState<OverscanLevel>(() =>
    readInitialOverscan()
  );

  const setColorMode = useCallback((mode: ColorMode) => {
    setColorModeState(mode);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
      } catch {
        // ignora modo privado/quota
      }
    }
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorMode(colorMode === 'dark' ? 'light' : 'dark');
  }, [colorMode, setColorMode]);

  const setBackgroundTheme = useCallback((id: BackgroundThemeId) => {
    const safeId: BackgroundThemeId = VALID_BG_IDS.has(id) ? id : 'safira';
    setBackgroundThemeState(safeId);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BG_THEME_STORAGE_KEY, safeId);
      } catch {
        // ignora modo privado/quota
      }
    }
  }, []);

  const setUiScale = useCallback((scale: UiScaleMode) => {
    setUiScaleState(scale);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(UI_SCALE_STORAGE_KEY, scale);
      } catch {
        // ignora modo privado/quota
      }
    }
  }, []);

  const setOverscanPercent = useCallback((level: OverscanLevel) => {
    setOverscanPercentState(level);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(OVERSCAN_STORAGE_KEY, String(level));
      } catch {
        // ignora modo privado/quota
      }
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const { palette, typography } = brand;

    root.dataset.theme = colorMode;
    root.dataset.bg = backgroundTheme;
    root.dataset.device = deviceMode;

    root.style.setProperty('--tv-ui-scale', UI_SCALE_FACTOR[uiScale]);
    root.style.setProperty('--tv-overscan-x', overscanPercent === 0 ? '1vw' : `${overscanPercent}vw`);
    root.style.setProperty('--tv-overscan-y', overscanPercent === 0 ? '1vh' : `${overscanPercent}vh`);

    root.style.setProperty('--brand-primary', palette.primary);
    root.style.setProperty('--brand-primary-hover', palette.primaryHover);
    root.style.setProperty('--brand-accent', palette.accent);
    root.style.setProperty('--brand-focus-ring', palette.focusRing);
    root.style.setProperty('--brand-danger', palette.danger);
    root.style.setProperty('--brand-success', palette.success);
    root.style.setProperty('--brand-font-sans', typography.fontFamilySans);

    if (colorMode === 'light') {
      root.style.setProperty('--brand-bg', '#EEF2F7');
      root.style.setProperty('--brand-surface', 'rgba(255, 255, 255, 0.72)');
      root.style.setProperty('--brand-surface-elevated', 'rgba(255, 255, 255, 0.88)');
      root.style.setProperty('--brand-text-primary', '#0F172A');
      root.style.setProperty('--brand-text-secondary', '#475569');
      root.style.setProperty('--brand-border', 'rgba(15, 23, 42, 0.12)');
    } else {
      root.style.setProperty('--brand-bg', palette.background);
      root.style.setProperty('--brand-surface', palette.surface);
      root.style.setProperty('--brand-surface-elevated', palette.surfaceElevated);
      root.style.setProperty('--brand-text-primary', palette.textPrimary);
      root.style.setProperty('--brand-text-secondary', palette.textSecondary);
      root.style.setProperty('--brand-border', palette.borderSubtle);
    }
  }, [brand, deviceMode, colorMode, backgroundTheme, uiScale, overscanPercent]);

  const updateBrand = useCallback((partial: Partial<BrandConfig>) => {
    setBrand((prev) => ({ ...prev, ...partial }));
  }, []);

  const updatePalette = useCallback((partialPalette: Partial<BrandConfig['palette']>) => {
    setBrand((prev) => ({
      ...prev,
      palette: { ...prev.palette, ...partialPalette },
    }));
  }, []);

  const resetBrand = useCallback(() => {
    setBrand(initialBrand);
    setColorMode('dark');
    setBackgroundTheme('safira');
    setUiScale('normal');
    setOverscanPercent(3);
  }, [initialBrand, setColorMode, setBackgroundTheme, setUiScale, setOverscanPercent]);

  return (
    <ThemeContext.Provider
      value={{
        brand,
        deviceMode,
        colorMode,
        setColorMode,
        toggleColorMode,
        backgroundTheme,
        setBackgroundTheme,
        uiScale,
        setUiScale,
        overscanPercent,
        setOverscanPercent,
        updateBrand,
        updatePalette,
        resetBrand,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useBrandTheme = (): BrandThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useBrandTheme deve ser usado dentro de um ThemeProvider');
  }
  return ctx;
};
