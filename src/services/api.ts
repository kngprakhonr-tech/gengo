import { FrogStickerName } from '../components/FrogSticker';
import { SIGN_ENTRIES } from '../data/signData';
import { SignEntry, SignSystem } from '../types/sign';
import {
  isFutureSchemaRecord,
  isPlainObject,
  safeReadRaw,
  safeWriteRaw,
  StorageReadSnapshot,
  StorageWriteResult,
} from '../utils/storageSafety';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: FrogStickerName;
  isGuest: boolean;
}

export interface UserProgress {
  signSystem: SignSystem;
  hasSwitchedSystem: boolean;
  completedLessons: string[];
  claimedChests: number[];
  claimedQuests: string[];
  xp: number;
  gems: number;
  hearts: number;
  streak: number;
}

export interface PredictSignResult {
  signId: string;
  confidence: number;
  system: SignSystem;
}

export const PROGRESS_KEY = 'kerosign_progress_v1';
export const USER_KEY = 'kerosign_user_v1';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || undefined;

type StorageErrorListener = (failed: boolean) => void;
const storageListeners = new Set<StorageErrorListener>();

export function subscribeStorageError(listener: StorageErrorListener): () => void {
  storageListeners.add(listener);
  return () => {
    storageListeners.delete(listener);
  };
}

function notifyStorageError(failed: boolean): void {
  storageListeners.forEach((fn) => fn(failed));
}

export const DEFAULT_USER: UserProfile = {
  id: 'guest',
  name: 'น้องกบฝึกหัด',
  email: '',
  avatar: 'peace',
  isGuest: true,
};

export const DEFAULT_PROGRESS: UserProgress = {
  signSystem: 'thsl',
  hasSwitchedSystem: false,
  completedLessons: [],
  claimedChests: [],
  claimedQuests: [],
  xp: 40,
  gems: 50,
  hearts: 5,
  streak: 1,
};

export function isBackendAuthConfigured(): boolean {
  return Boolean(API_BASE_URL);
}

export function loadUserSnapshot(): StorageReadSnapshot<UserProfile> {
  const res = safeReadRaw(USER_KEY);
  if (res.status === 'denied') {
    return {
      value: { ...DEFAULT_USER },
      status: 'denied',
      key: USER_KEY,
      rawFingerprint: null,
      errorMessage: res.errorMessage,
    };
  }
  if (res.status === 'missing' || res.raw === null) {
    return {
      value: { ...DEFAULT_USER },
      status: 'missing',
      key: USER_KEY,
      rawFingerprint: null,
    };
  }
  try {
    const parsed: unknown = JSON.parse(res.raw);
    if (!isPlainObject(parsed)) {
      return {
        value: { ...DEFAULT_USER },
        status: 'malformed',
        key: USER_KEY,
        rawFingerprint: res.raw,
        errorMessage: 'User profile record is not an object',
      };
    }
    if (isFutureSchemaRecord(parsed, 1)) {
      return {
        value: { ...DEFAULT_USER },
        status: 'future-schema',
        key: USER_KEY,
        rawFingerprint: res.raw,
        errorMessage: 'User profile schema version is newer than supported',
      };
    }
    return {
      value: {
        id:
          typeof parsed.id === 'string' && parsed.id.trim()
            ? parsed.id.trim()
            : 'guest',
        name:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : DEFAULT_USER.name,
        email: typeof parsed.email === 'string' ? parsed.email : '',
        avatar:
          typeof parsed.avatar === 'string' && parsed.avatar.trim()
            ? (parsed.avatar as FrogStickerName)
            : DEFAULT_USER.avatar,
        isGuest: typeof parsed.isGuest === 'boolean' ? parsed.isGuest : true,
      },
      status: 'ok',
      key: USER_KEY,
      rawFingerprint: res.raw,
    };
  } catch (err) {
    return {
      value: { ...DEFAULT_USER },
      status: 'malformed',
      key: USER_KEY,
      rawFingerprint: res.raw,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function loadUser(): UserProfile {
  return loadUserSnapshot().value;
}

export function saveUserWithStatus(user: UserProfile): StorageWriteResult {
  const result = safeWriteRaw(USER_KEY, JSON.stringify(user));
  if (!result.ok) {
    notifyStorageError(true);
  }
  return result;
}

export function saveUserSafe(user: UserProfile): boolean {
  return saveUserWithStatus(user).ok;
}

export function saveUser(user: UserProfile): void {
  saveUserWithStatus(user);
}

export function saveLocalProfile(input: {
  name: string;
  avatar: FrogStickerName;
  existing?: UserProfile;
}): { ok: boolean; user: UserProfile } {
  const cleanName = input.name.trim() || DEFAULT_USER.name;
  const base = input.existing ?? loadUser();
  const nextUser: UserProfile = {
    id: base.id || 'guest',
    name: cleanName,
    email: base.isGuest ? '' : base.email,
    avatar: input.avatar,
    isGuest: base.isGuest,
  };
  const ok = saveUserSafe(nextUser);
  return { ok, user: nextUser };
}

export function loadProgressSnapshot(): StorageReadSnapshot<UserProgress> {
  const res = safeReadRaw(PROGRESS_KEY);
  if (res.status === 'denied') {
    return {
      value: { ...DEFAULT_PROGRESS },
      status: 'denied',
      key: PROGRESS_KEY,
      rawFingerprint: null,
      errorMessage: res.errorMessage,
    };
  }
  if (res.status === 'missing' || res.raw === null) {
    return {
      value: { ...DEFAULT_PROGRESS },
      status: 'missing',
      key: PROGRESS_KEY,
      rawFingerprint: null,
    };
  }
  try {
    const parsed: unknown = JSON.parse(res.raw);
    if (!isPlainObject(parsed)) {
      return {
        value: { ...DEFAULT_PROGRESS },
        status: 'malformed',
        key: PROGRESS_KEY,
        rawFingerprint: res.raw,
        errorMessage: 'Progress record is not an object',
      };
    }
    if (isFutureSchemaRecord(parsed, 1)) {
      return {
        value: { ...DEFAULT_PROGRESS },
        status: 'future-schema',
        key: PROGRESS_KEY,
        rawFingerprint: res.raw,
        errorMessage: 'Progress schema version is newer than supported',
      };
    }
    return {
      value: {
        signSystem: parsed.signSystem === 'isl' ? 'isl' : 'thsl',
        hasSwitchedSystem: Boolean(parsed.hasSwitchedSystem),
        completedLessons: Array.isArray(parsed.completedLessons)
          ? parsed.completedLessons.filter((v): v is string => typeof v === 'string')
          : [],
        claimedChests: Array.isArray(parsed.claimedChests)
          ? parsed.claimedChests.filter((v): v is number => typeof v === 'number')
          : [],
        claimedQuests: Array.isArray(parsed.claimedQuests)
          ? parsed.claimedQuests.filter((v): v is string => typeof v === 'string')
          : [],
        xp:
          typeof parsed.xp === 'number' && Number.isFinite(parsed.xp)
            ? parsed.xp
            : 40,
        gems:
          typeof parsed.gems === 'number' && Number.isFinite(parsed.gems)
            ? parsed.gems
            : 50,
        hearts:
          typeof parsed.hearts === 'number' && Number.isFinite(parsed.hearts)
            ? parsed.hearts
            : 5,
        streak:
          typeof parsed.streak === 'number' && Number.isFinite(parsed.streak)
            ? parsed.streak
            : 1,
      },
      status: 'ok',
      key: PROGRESS_KEY,
      rawFingerprint: res.raw,
    };
  } catch (err) {
    return {
      value: { ...DEFAULT_PROGRESS },
      status: 'malformed',
      key: PROGRESS_KEY,
      rawFingerprint: res.raw,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function loadProgress(): UserProgress {
  return loadProgressSnapshot().value;
}

export async function saveProgressWithStatus(
  progress: UserProgress
): Promise<StorageWriteResult> {
  const payload: UserProgress = {
    signSystem: progress.signSystem,
    hasSwitchedSystem: progress.hasSwitchedSystem,
    completedLessons: progress.completedLessons,
    claimedChests: progress.claimedChests,
    claimedQuests: progress.claimedQuests,
    xp: progress.xp,
    gems: progress.gems,
    hearts: progress.hearts,
    streak: progress.streak,
  };

  const result = safeWriteRaw(PROGRESS_KEY, JSON.stringify(payload));
  if (!result.ok) {
    notifyStorageError(true);
  }

  // Ready for real Backend sync when VITE_API_BASE_URL is configured (existing payload only)
  if (API_BASE_URL) {
    try {
      await fetch(`${API_BASE_URL}/api/progress`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // fallback stays safely persisted in localStorage
    }
  }

  return result;
}

export async function saveProgress(progress: UserProgress): Promise<void> {
  await saveProgressWithStatus(progress);
}

export async function loginOrRegister(payload: {
  mode: 'login' | 'register';
  email: string;
  password: string;
  name?: string;
}): Promise<UserProfile> {
  if (!API_BASE_URL) {
    throw new Error('ระบบบัญชีออนไลน์ยังไม่ได้ตั้งค่า ใช้โปรไฟล์บนเครื่องแทนได้ทันที');
  }

  const res = await fetch(`${API_BASE_URL}/api/auth/${payload.mode}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error('เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบอีเมลและรหัสผ่าน');
  }
  const user = (await res.json()) as UserProfile;
  saveUser(user);
  return user;
}

export async function logoutUser(): Promise<UserProfile> {
  const guest = { ...DEFAULT_USER };
  const snap = loadUserSnapshot();
  if (snap.status === 'ok' || snap.status === 'missing') {
    saveUserWithStatus(guest);
  }
  return guest;
}

export async function fetchSignDictionary(): Promise<SignEntry[]> {
  if (API_BASE_URL) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/signs`);
      if (res.ok) return (await res.json()) as SignEntry[];
    } catch {
      // fallback to bundled dictionary
    }
  }
  return SIGN_ENTRIES;
}

export async function predictSignFromFrame(
  imageBase64: string,
  system: SignSystem
): Promise<PredictSignResult | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageBase64, system }),
    });
    if (!res.ok) return null;
    return (await res.json()) as PredictSignResult;
  } catch {
    return null;
  }
}
