/**
 * Armazenamento seguro com criptografia AES-GCM 256-bit (Web Crypto API)
 * e suporte opcional a ponte nativa (Android Keystore / Tizen / webOS).
 */

interface EncryptedEnvelope {
  v: 1;
  iv: string;
  salt: string;
  cipher: string;
}

interface NativeSecureBridge {
  saveSecureItem?: (key: string, value: string) => void;
  getSecureItem?: (key: string) => string | null;
  removeSecureItem?: (key: string) => void;
}

function getNativeBridge(): NativeSecureBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AndroidTvBridge?: NativeSecureBridge };
  return w.AndroidTvBridge ?? null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getDeviceSecretSeed(): string {
  if (typeof window === 'undefined') {
    return 'iptv-whitelabel-ssr-seed';
  }
  const storageKey = '__iptv_device_seed_v1';
  let seed = window.localStorage.getItem(storageKey);
  if (!seed) {
    const randomBytes = new Uint8Array(32);
    crypto.getRandomValues(randomBytes);
    seed = toBase64(randomBytes);
    window.localStorage.setItem(storageKey, seed);
  }
  return `${window.location.origin}::${seed}`;
}

async function deriveAesKey(salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getDeviceSecretSeed()),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export class SecureStorage {
  private readonly namespace: string;

  constructor(namespace = 'iptv_secure') {
    this.namespace = namespace;
  }

  private fullKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async setItem<T>(key: string, value: T): Promise<void> {
    const serialized = JSON.stringify(value);
    const nativeBridge = getNativeBridge();

    if (nativeBridge?.saveSecureItem) {
      nativeBridge.saveSecureItem(this.fullKey(key), serialized);
      return;
    }

    if (typeof window === 'undefined') return;

    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(salt);
    crypto.getRandomValues(iv);

    const aesKey = await deriveAesKey(salt);
    const encoded = new TextEncoder().encode(serialized);
    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoded
    );

    const envelope: EncryptedEnvelope = {
      v: 1,
      iv: toBase64(iv),
      salt: toBase64(salt),
      cipher: toBase64(new Uint8Array(encryptedBuffer)),
    };

    window.localStorage.setItem(this.fullKey(key), JSON.stringify(envelope));
  }

  async getItem<T>(key: string): Promise<T | null> {
    const nativeBridge = getNativeBridge();
    if (nativeBridge?.getSecureItem) {
      const raw = nativeBridge.getSecureItem(this.fullKey(key));
      return raw ? (JSON.parse(raw) as T) : null;
    }

    if (typeof window === 'undefined') return null;

    const raw = window.localStorage.getItem(this.fullKey(key));
    if (!raw) return null;

    try {
      const envelope = JSON.parse(raw) as EncryptedEnvelope;
      if (envelope.v !== 1 || !envelope.iv || !envelope.salt || !envelope.cipher) {
        return null;
      }

      const salt = fromBase64(envelope.salt);
      const iv = fromBase64(envelope.iv);
      const cipherBytes = fromBase64(envelope.cipher);
      const aesKey = await deriveAesKey(salt);

      const decryptedBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        aesKey,
        cipherBytes as BufferSource
      );

      const text = new TextDecoder().decode(decryptedBuffer);
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  removeItem(key: string): void {
    const nativeBridge = getNativeBridge();
    if (nativeBridge?.removeSecureItem) {
      nativeBridge.removeSecureItem(this.fullKey(key));
      return;
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(this.fullKey(key));
    }
  }
}

export async function hashPinSha256(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`iptv-parental::${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
