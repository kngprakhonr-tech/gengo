export type StorageReadStatus =
  | 'ok'
  | 'missing'
  | 'denied'
  | 'malformed'
  | 'future-schema';

export type StorageWriteStatus = 'ok' | 'quota' | 'denied';

export type StorageDomain =
  | 'progress'
  | 'learning'
  | 'settings'
  | 'user'
  | 'companion'
  | 'onboarding';

const ONBOARDING_GLOBAL_READ_FALLBACK_KEY = 'kerosign_onboarding_done_v1';
let storageNamespaceOverride: string | null = null;

function isLoopbackLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function setStorageNamespaceOverride(ns: string | null): void {
  storageNamespaceOverride = ns ? (ns.endsWith(':') ? ns : `${ns}:`) : null;
}

/**
 * Returns a dedicated storage prefix when running loopback synthetic QA fixtures
 * so QA state persists across reloads within its own mode without ever touching
 * or leaking into ordinary user records.
 */
export function getActiveStorageNamespace(): string | null {
  if (storageNamespaceOverride !== null) return storageNamespaceOverride;
  if (!isLoopbackLocation()) return null;
  try {
    const val = new URLSearchParams(window.location.search).get('fixture');
    if (val === 'approved-synthetic') return 'qa:approved-synthetic:';
    if (val === 'mixed-synthetic') return 'qa:mixed-synthetic:';
  } catch {
    return null;
  }
  return null;
}

export function resolveScopedStorageKey(key: string): string {
  const ns = getActiveStorageNamespace();
  if (!ns) return key;
  if (key.startsWith(ns)) return key;
  return `${ns}${key}`;
}

export interface StorageReadSnapshot<T> {
  value: T;
  status: StorageReadStatus;
  key: string;
  rawFingerprint: string | null;
  errorMessage?: string;
}

export interface StorageWriteResult {
  ok: boolean;
  status: StorageWriteStatus;
  key: string;
  errorMessage?: string;
}

export interface DomainStorageHealth {
  readStatus: StorageReadStatus;
  writeStatus: StorageWriteStatus;
  rawFingerprint: string | null;
  writeProtected: boolean;
  dirtyInMemory: boolean;
  conflictDetected: boolean;
}

/**
 * Safely resolves window.localStorage even when the property getter itself
 * throws SecurityError or is unavailable in the runtime.
 */
export function getSafeLocalStorage(): {
  storage: Storage | null;
  errorMessage?: string;
} {
  if (typeof window === 'undefined') {
    return { storage: null, errorMessage: 'window unavailable' };
  }
  try {
    const store = window.localStorage;
    if (!store) {
      return { storage: null, errorMessage: 'localStorage unavailable' };
    }
    return { storage: store };
  } catch (err) {
    return {
      storage: null,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function classifyWriteError(
  err: unknown
): Exclude<StorageWriteStatus, 'ok'> {
  if (err && typeof err === 'object') {
    const rec = err as { name?: unknown; code?: unknown; message?: unknown };
    const name = typeof rec.name === 'string' ? rec.name : '';
    const code = typeof rec.code === 'number' ? rec.code : -1;
    const message = typeof rec.message === 'string' ? rec.message : '';
    if (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      code === 22 ||
      code === 1014 ||
      /quota/i.test(message)
    ) {
      return 'quota';
    }
  }
  return 'denied';
}

export function safeReadRaw(key: string): {
  status: 'ok' | 'missing' | 'denied';
  raw: string | null;
  errorMessage?: string;
} {
  const { storage, errorMessage } = getSafeLocalStorage();
  if (!storage) {
    return { status: 'denied', raw: null, errorMessage };
  }
  const ns = getActiveStorageNamespace();
  const scopedKey = resolveScopedStorageKey(key);
  try {
    let raw = storage.getItem(scopedKey);
    // Only allow read-only fallback for the onboarding flag so QA fixture scripts
    // that seed ordinary onboarding still skip welcome without touching user data.
    if (raw === null && ns && key === ONBOARDING_GLOBAL_READ_FALLBACK_KEY) {
      raw = storage.getItem(key);
    }
    if (raw === null) {
      return { status: 'missing', raw: null };
    }
    return { status: 'ok', raw };
  } catch (err) {
    return {
      status: 'denied',
      raw: null,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function safeWriteRaw(key: string, serialized: string): StorageWriteResult {
  const { storage, errorMessage } = getSafeLocalStorage();
  const scopedKey = resolveScopedStorageKey(key);
  if (!storage) {
    return { ok: false, status: 'denied', key: scopedKey, errorMessage };
  }
  try {
    storage.setItem(scopedKey, serialized);
    return { ok: true, status: 'ok', key: scopedKey };
  } catch (err) {
    return {
      ok: false,
      status: classifyWriteError(err),
      key: scopedKey,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function safeRemoveRaw(key: string): boolean {
  const { storage } = getSafeLocalStorage();
  if (!storage) return false;
  const scopedKey = resolveScopedStorageKey(key);
  try {
    storage.removeItem(scopedKey);
    return true;
  } catch {
    return false;
  }
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function isFutureSchemaRecord(
  obj: Record<string, unknown>,
  maxSupportedVersion = 1
): boolean {
  if (
    typeof obj.version === 'number' &&
    Number.isFinite(obj.version) &&
    obj.version > maxSupportedVersion
  ) {
    return true;
  }
  if (
    typeof obj.schemaVersion === 'number' &&
    Number.isFinite(obj.schemaVersion) &&
    obj.schemaVersion > maxSupportedVersion
  ) {
    return true;
  }
  return false;
}

export function isWriteProtectedStatus(status: StorageReadStatus): boolean {
  return (
    status === 'denied' ||
    status === 'malformed' ||
    status === 'future-schema'
  );
}

export function createDomainHealth(
  readStatus: StorageReadStatus,
  rawFingerprint: string | null = null
): DomainStorageHealth {
  return {
    readStatus,
    writeStatus: 'ok',
    rawFingerprint,
    writeProtected: isWriteProtectedStatus(readStatus),
    dirtyInMemory: false,
    conflictDetected: false,
  };
}
