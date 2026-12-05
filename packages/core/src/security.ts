/**
 * Utilitários de segurança: sanitização de URLs e erros para garantir
 * que credenciais (username/password) nunca vazem em logs, UI ou analytics.
 */

export function normalizeServerUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('URL do servidor Xtream Codes é obrigatória.');
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `http://${normalized}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('URL do servidor inválida. Use o formato http://servidor:porta');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protocolo não suportado. Utilize HTTP ou HTTPS.');
  }

  // Remove trailing slash and any accidental player_api.php suffix
  const cleanPath = parsed.pathname
    .replace(/\/player_api\.php.*$/i, '')
    .replace(/\/+$/, '');

  return `${parsed.protocol}//${parsed.host}${cleanPath}`;
}

export function sanitizeSensitiveText(input: string): string {
  if (!input) return '';
  return input
    // Redact query params username=... and password=...
    .replace(/(username|password)=([^&\s]+)/gi, '$1=[REDACTED]')
    // Redact Xtream path credentials: /(live|movie|series)/user/pass/id
    .replace(/(\/(?:live|movie|series)\/)([^/\s]+)\/([^/\s]+)(\/)/gi, '$1[REDACTED]/[REDACTED]$4');
}

export function sanitizeErrorMessage(error: unknown, fallback = 'Erro de comunicação com o servidor.'): string {
  if (error instanceof Error) {
    return sanitizeSensitiveText(error.message) || fallback;
  }
  if (typeof error === 'string') {
    return sanitizeSensitiveText(error) || fallback;
  }
  return fallback;
}

export function decodeBase64Utf8(value: string): string {
  if (!value) return '';
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    // Alguns servidores retornam EPG em texto puro em vez de base64
    return value;
  }
}
