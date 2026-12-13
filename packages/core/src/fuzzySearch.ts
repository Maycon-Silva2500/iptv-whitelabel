/**
 * Motor leve de Fuzzy Search (zero dependências externas) com normalização
 * de acentos e tolerância a erros de digitação para Busca Global (Ctrl+K).
 */

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Retorna pontuação >= 0 quanto maior melhor, ou -1 se não combinar.
 * Prioriza: match exato > prefixo > substring > subsequência tolerante a typos.
 */
export function scoreFuzzyMatch(rawText: string, rawQuery: string): number {
  const query = normalizeSearchText(rawQuery);
  if (!query) return 1;
  const text = normalizeSearchText(rawText);
  if (!text) return -1;

  if (text === query) return 1000;
  if (text.startsWith(query)) return 800 - (text.length - query.length) * 0.2;

  const idx = text.indexOf(query);
  if (idx !== -1) {
    return 600 - idx * 2 - (text.length - query.length) * 0.1;
  }

  // Subsequência com tolerância a 1 erro de digitação em queries >= 4 chars
  let qi = 0;
  let misses = 0;
  let consecutive = 0;
  let score = 200;
  const maxMisses = query.length >= 4 ? 1 : 0;

  for (let ti = 0; ti < text.length && qi < query.length; ti += 1) {
    if (text[ti] === query[qi]) {
      qi += 1;
      consecutive += 1;
      score += 12 + consecutive * 3;
    } else {
      consecutive = 0;
    }
  }

  if (qi < query.length) {
    misses = query.length - qi;
    if (misses > maxMisses) return -1;
    score -= misses * 60;
  }

  return Math.max(1, score);
}

export function fuzzyFilterTop<T>(
  items: T[],
  getText: (item: T) => string,
  query: string,
  limit = 12
): T[] {
  const q = normalizeSearchText(query);
  if (!q) return items.slice(0, limit);

  const scored: Array<{ item: T; score: number }> = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const s = scoreFuzzyMatch(getText(item), q);
    if (s >= 0) {
      scored.push({ item, score: s });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}
