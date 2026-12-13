import { describe, expect, it } from 'vitest';
import { fuzzyFilterTop, normalizeSearchText, scoreFuzzyMatch } from '@iptv/core';
import { evaluateStreamHealth } from '@iptv/player-engine';

describe('Fase 3 — Fuzzy Search (Command Palette)', () => {
  it('normaliza acentos e caixa corretamente', () => {
    expect(normalizeSearchText('  Ação & Aventura — Série  ')).toBe('acao & aventura — serie');
  });

  it('prioriza match exato > prefixo > substring > subsequência com tolerância a erro', () => {
    const exact = scoreFuzzyMatch('Globo', 'globo');
    const prefix = scoreFuzzyMatch('Globo News HD', 'globo');
    const substr = scoreFuzzyMatch('TV Globo SP', 'globo');
    const typo = scoreFuzzyMatch('Velozes e Furiosos', 'velozs');

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(substr);
    expect(substr).toBeGreaterThan(typo);
    expect(typo).toBeGreaterThan(0);
  });

  it('retorna os top resultados ordenados e filtra termos incompatíveis', () => {
    const items = [
      { id: 1, name: 'ESPN Brasil HD' },
      { id: 2, name: 'Premiere Clubes' },
      { id: 3, name: 'ESPN 2 4K' },
      { id: 4, name: 'Telecine Action' },
    ];

    const results = fuzzyFilterTop(items, (i) => i.name, 'espn', 5);
    expect(results.map((r) => r.id)).toEqual([3, 1]);
  });
});

describe('Fase 3 — Indicador de Saúde do Stream', () => {
  it('classifica conexão estável como good', () => {
    expect(evaluateStreamHealth('playing', 8.5, 0)).toBe('good');
    expect(evaluateStreamHealth('idle', 0, 0)).toBe('good');
  });

  it('classifica buffering ou buffer baixo como fair', () => {
    expect(evaluateStreamHealth('buffering', 1.2, 0)).toBe('fair');
    expect(evaluateStreamHealth('playing', 1.5, 0)).toBe('fair');
  });

  it('classifica erro ou reconexão como poor', () => {
    expect(evaluateStreamHealth('error', 0, 0)).toBe('poor');
    expect(evaluateStreamHealth('reconnecting', 0, 1)).toBe('poor');
    expect(evaluateStreamHealth('playing', 5, 2)).toBe('poor');
  });
});
