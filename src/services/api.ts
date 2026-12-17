import { FrogStickerName } from '../components/FrogSticker';
import { SIGN_ENTRIES } from '../data/signData';
import { SignEntry, SignSystem } from '../types/sign';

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

const PROGRESS_KEY = 'kerosign_progress_v1';
const USER_KEY = 'kerosign_user_v1';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string | undefined;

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

export function loadUser(): UserProfile {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      return {
        id: parsed.id || 'guest',
        name: parsed.name || DEFAULT_USER.name,
        email: parsed.email || '',
        avatar: parsed.avatar || 'peace',
        isGuest: parsed.isGuest ?? true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_USER };
}

export function saveUser(user: UserProfile): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProgress>;
      return {
        signSystem: parsed.signSystem === 'isl' ? 'isl' : 'thsl',
        hasSwitchedSystem: Boolean(parsed.hasSwitchedSystem),
        completedLessons: Array.isArray(parsed.completedLessons) ? parsed.completedLessons : [],
        claimedChests: Array.isArray(parsed.claimedChests) ? parsed.claimedChests : [],
        claimedQuests: Array.isArray(parsed.claimedQuests) ? parsed.claimedQuests : [],
        xp: typeof parsed.xp === 'number' ? parsed.xp : 40,
        gems: typeof parsed.gems === 'number' ? parsed.gems : 50,
        hearts: typeof parsed.hearts === 'number' ? parsed.hearts : 5,
        streak: typeof parsed.streak === 'number' ? parsed.streak : 1,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PROGRESS };
}

export async function saveProgress(progress: UserProgress): Promise<void> {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }

  // Ready for real Backend sync when VITE_API_BASE_URL is configured
  if (API_BASE_URL) {
    try {
      await fetch(`${API_BASE_URL}/api/progress`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(progress),
      });
    } catch {
      // fallback stays safely persisted in localStorage
    }
  }
}

export async function loginOrRegister(payload: {
  mode: 'login' | 'register';
  email: string;
  password: string;
  name?: string;
}): Promise<UserProfile> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/api/auth/${payload.mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('เข้าสู่ระบบไม่สำเร็จ');
    const user = (await res.json()) as UserProfile;
    saveUser(user);
    return user;
  }

  // Frontend mock auth until Backend is connected
  const fallbackName =
    payload.name?.trim() || payload.email.split('@')[0] || 'ผู้ใช้ KeroSign';
  const user: UserProfile = {
    id: `local_${Date.now()}`,
    name: fallbackName,
    email: payload.email.trim(),
    avatar: 'hero',
    isGuest: false,
  };
  saveUser(user);
  return user;
}

export async function logoutUser(): Promise<UserProfile> {
  const guest = { ...DEFAULT_USER };
  saveUser(guest);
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
