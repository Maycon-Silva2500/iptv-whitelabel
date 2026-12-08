import { describe, expect, it } from 'vitest';
import { isAdultCategoryName, ParentalControlStore } from '@iptv/core';

describe('Parental Control — isAdultCategoryName', () => {
  it('detects adult category names case-insensitively', () => {
    const adultNames = [
      'Canais +18',
      'Filmes 18+ VIP',
      'ADULTO HD',
      'Adult Channels',
      'XXX Premium',
      'Porno Brasil',
      'Sexo ao Vivo',
      'Erótico',
      'Erotic Cinema',
      'Hot Club',
      'Playboy TV',
      'Sexy Hot',
      'Privê HD',
      'Prive',
      'Hentai Anime',
    ];

    for (const name of adultNames) {
      expect(isAdultCategoryName(name), `Expected "${name}" to be adult`).toBe(true);
    }
  });

  it('does not flag regular categories or false positives', () => {
    const safeNames = [
      '',
      null,
      undefined,
      'Esportes Ao Vivo',
      'Filmes Lançamentos',
      'Hotel Transilvânia',
      'Infantil & Kids',
      'Documentários',
      'Séries 2026',
    ];

    for (const name of safeNames) {
      expect(isAdultCategoryName(name), `Expected "${String(name)}" to be safe`).toBe(false);
    }
  });
});

describe('ParentalControlStore', () => {
  it('validates 4-digit PIN, hashes with SHA-256, verifies, toggles, and clears', async () => {
    const store = new ParentalControlStore('vortex_parental_test');
    store.clear();

    expect(store.hasPin()).toBe(false);
    expect(store.isEnabled()).toBe(false);

    await expect(store.setPin('123')).rejects.toThrow(/4 dígitos/);
    await expect(store.setPin('abcd')).rejects.toThrow(/4 dígitos/);

    await store.setPin('2580');
    expect(store.hasPin()).toBe(true);
    expect(store.isEnabled()).toBe(true);

    expect(await store.verifyPin('2580')).toBe(true);
    expect(await store.verifyPin('0000')).toBe(false);

    store.setEnabled(false);
    expect(store.isEnabled()).toBe(false);
    expect(store.hasPin()).toBe(true);

    store.setEnabled(true);
    expect(store.isEnabled()).toBe(true);

    store.clear();
    expect(store.hasPin()).toBe(false);
    expect(store.isEnabled()).toBe(false);
  });
});
