import React, { createContext, useContext, useEffect, useState } from 'react';
import { BrandConfig, DEFAULT_BRAND_CONFIG } from '../../../../config/brand.config';
import './tv-responsive.css';

interface ThemeContextValue {
  brand: BrandConfig;
  updateBrand: (partial: Partial<BrandConfig>) => void;
  updatePalette: (partialPalette: Partial<BrandConfig['palette']>) => void;
  resetBrand: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{
  initialBrand?: BrandConfig;
  children: React.ReactNode;
}> = ({ initialBrand = DEFAULT_BRAND_CONFIG, children }) => {
  const [brand, setBrand] = useState<BrandConfig>(initialBrand);

  useEffect(() => {
    const root = document.documentElement;
    const { palette, typography } = brand;

    root.style.setProperty('--brand-primary', palette.primary);
    root.style.setProperty('--brand-primary-hover', palette.primaryHover);
    root.style.setProperty('--brand-accent', palette.accent);
    root.style.setProperty('--brand-bg', palette.background);
    root.style.setProperty('--brand-surface', palette.surface);
    root.style.setProperty('--brand-surface-elevated', palette.surfaceElevated);
    root.style.setProperty('--brand-text-primary', palette.textPrimary);
    root.style.setProperty('--brand-text-secondary', palette.textSecondary);
    root.style.setProperty('--brand-focus-ring', palette.focusRing);
    root.style.setProperty('--brand-border', palette.borderSubtle);
    root.style.setProperty('--brand-danger', palette.danger);
    root.style.setProperty('--brand-success', palette.success);
    root.style.setProperty('--brand-font-sans', typography.fontFamilySans);
  }, [brand]);

  const updateBrand = (partial: Partial<BrandConfig>) => {
    setBrand((prev) => ({ ...prev, ...partial }));
  };

  const updatePalette = (partialPalette: Partial<BrandConfig['palette']>) => {
    setBrand((prev) => ({
      ...prev,
      palette: { ...prev.palette, ...partialPalette },
    }));
  };

  const resetBrand = () => setBrand(initialBrand);

  return (
    <ThemeContext.Provider value={{ brand, updateBrand, updatePalette, resetBrand }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useBrandTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useBrandTheme deve ser usado dentro de um ThemeProvider');
  }
  return ctx;
};
