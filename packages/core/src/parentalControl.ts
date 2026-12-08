import { hashPinSha256 } from './secureStorage';

const PARENTAL_STORAGE_KEY = 'vortex_parental_v1';

interface ParentalState {
  enabled: boolean;
  pinHash: string | null;
}

const UNAMBIGUOUS_ADULT_RE =
  /(?:adulto?|porn[oô]?|er[oó]tic[oa]?|playboy|sexy|hentai)/i;

const TOKEN_ADULT_RE =
  /(?:^|[\s\-_|/(\[.])(?:\+18|18\+|xxx|sexo|hot|priv[eê])(?:$|[\s\-_|/)\].])/i;

/**
 * Detecta nomes de categorias/pastas adultas (+18) de forma segura e case-insensitive,
 * evitando falsos positivos comuns (ex.: "Hotel", "Shot").
 */
export function isAdultCategoryName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  return UNAMBIGUOUS_ADULT_RE.test(trimmed) || TOKEN_ADULT_RE.test(trimmed);
}

/**
 * Controle dos Pais (Pastas Adultas +18) com PIN de 4 dígitos protegido por SHA-256.
 */
export class ParentalControlStore {
  private readonly storageKey: string;
  private memoryFallback: ParentalState = { enabled: false, pinHash: null };

  constructor(storageKey = PARENTAL_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  private readState(): ParentalState {
    if (typeof window === 'undefined' || !window.localStorage) {
      return this.memoryFallback;
    }
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return { enabled: false, pinHash: null };
      const parsed = JSON.parse(raw) as Partial<ParentalState>;
      return {
        enabled: Boolean(parsed.enabled && parsed.pinHash),
        pinHash: typeof parsed.pinHash === 'string' && parsed.pinHash ? parsed.pinHash : null,
      };
    } catch {
      return { enabled: false, pinHash: null };
    }
  }

  private writeState(next: ParentalState): void {
    this.memoryFallback = next;
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(this.storageKey, JSON.stringify(next));
    }
  }

  isEnabled(): boolean {
    const state = this.readState();
    return Boolean(state.enabled && state.pinHash);
  }

  hasPin(): boolean {
    return Boolean(this.readState().pinHash);
  }

  async setPin(pin: string): Promise<void> {
    const clean = typeof pin === 'string' ? pin.trim() : '';
    if (!/^\d{4}$/.test(clean)) {
      throw new Error('O PIN deve conter exatamente 4 dígitos numéricos.');
    }
    const pinHash = await hashPinSha256(clean);
    this.writeState({ enabled: true, pinHash });
  }

  async verifyPin(pin: string): Promise<boolean> {
    const state = this.readState();
    const clean = typeof pin === 'string' ? pin.trim() : '';
    if (!state.pinHash || !/^\d{4}$/.test(clean)) {
      return false;
    }
    const candidateHash = await hashPinSha256(clean);
    return candidateHash === state.pinHash;
  }

  setEnabled(enabled: boolean): void {
    const state = this.readState();
    this.writeState({
      enabled: Boolean(enabled && state.pinHash),
      pinHash: state.pinHash,
    });
  }

  clear(): void {
    this.memoryFallback = { enabled: false, pinHash: null };
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(this.storageKey);
    }
  }
}
