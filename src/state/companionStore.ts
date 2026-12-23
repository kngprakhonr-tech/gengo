import { SignSystem } from '../types/sign';
import { addLocalDays, computeVerifiedStreaks, diffLocalDays, parseLocalDayKey, toLocalDayKey } from '../utils/calendar';
import { makeSignKey } from '../utils/searchSigns';
import {
  isFutureSchemaRecord,
  isPlainObject,
  safeReadRaw,
  safeRemoveRaw,
  safeWriteRaw,
  StorageReadSnapshot,
  StorageReadStatus,
  StorageWriteStatus,
} from '../utils/storageSafety';

export type WardrobeSlot = 'headwear' | 'scarf' | 'pin' | 'background';

export interface WardrobeItemDef {
  id: string;
  slot: WardrobeSlot;
  nameTh: string;
  nameEn: string;
  criteriaTh: string;
  criteriaEn: string;
  isStarter?: boolean;
  worldMapImage?: string;
}

export const WARDROBE_ITEMS: WardrobeItemDef[] = [
  {
    id: 'hat-lily',
    slot: 'headwear',
    nameTh: 'หมวกใบบัว',
    nameEn: 'Lily Cap',
    criteriaTh: 'ชุดเริ่มต้นฟรี',
    criteriaEn: 'Free starter item',
    isStarter: true,
  },
  {
    id: 'hat-lotus',
    slot: 'headwear',
    nameTh: 'มงกุฎดอกบัว',
    nameEn: 'Lotus Crown',
    criteriaTh: 'ทบทวนคำที่เคยพลาดจนออกดอกบัว 1 ดอก',
    criteriaEn: 'Open 1 blossom by completing a due review',
  },
  {
    id: 'hat-sun',
    slot: 'headwear',
    nameTh: 'หมวกฟางกันแดด',
    nameEn: 'Straw Sunhat',
    criteriaTh: 'เรียนจบครบ 5 บทเรียน',
    criteriaEn: 'Complete 5 distinct lessons',
  },
  {
    id: 'leaf-scarf',
    slot: 'scarf',
    nameTh: 'ผ้าพันคอใบไม้',
    nameEn: 'Leaf Scarf',
    criteriaTh: 'ชุดเริ่มต้นฟรี',
    criteriaEn: 'Free starter item',
    isStarter: true,
  },
  {
    id: 'pink-scarf',
    slot: 'scarf',
    nameTh: 'ผ้าพันคอสีชมพู',
    nameEn: 'Pink Scarf',
    criteriaTh: 'ทบทวนคำที่เคยพลาดจนออกดอกบัวครบ 3 คำ',
    criteriaEn: 'Recover 3 distinct missed signs',
  },
  {
    id: 'leaf-pin',
    slot: 'pin',
    nameTh: 'เข็มกลัดใบไม้',
    nameEn: 'Leaf Pin',
    criteriaTh: 'เรียนจบบทเรียนแรกสำเร็จ',
    criteriaEn: 'Complete your first distinct lesson',
  },
  {
    id: 'star-pin',
    slot: 'pin',
    nameTh: 'เข็มกลัดดาวนำทาง',
    nameEn: 'Star Pin',
    criteriaTh: 'เปิดหีบสมบัติท้ายบทครั้งแรก',
    criteriaEn: 'Claim your first end-of-level chest',
  },
  {
    id: 'bg-pond',
    slot: 'background',
    nameTh: 'สระบัวเคโระ',
    nameEn: 'Kero Pond',
    criteriaTh: 'ฉากเริ่มต้นฟรี',
    criteriaEn: 'Free starter backdrop',
    isStarter: true,
  },
  {
    id: 'bg-meadow',
    slot: 'background',
    nameTh: 'ฉากทุ่งหญ้า (LV 1)',
    nameEn: 'Meadow (LV 1)',
    criteriaTh: 'เรียนจบทุกบทใน LV 1',
    criteriaEn: 'Complete all lessons in LV 1',
    worldMapImage: '/maps/lv1-meadow.webp',
  },
  {
    id: 'bg-desert',
    slot: 'background',
    nameTh: 'ฉากทะเลทราย (LV 2)',
    nameEn: 'Desert (LV 2)',
    criteriaTh: 'เรียนจบทุกบทใน LV 2',
    criteriaEn: 'Complete all lessons in LV 2',
    worldMapImage: '/maps/lv2-desert.webp',
  },
  {
    id: 'bg-ocean',
    slot: 'background',
    nameTh: 'ฉากมหาสมุทร (LV 3)',
    nameEn: 'Ocean (LV 3)',
    criteriaTh: 'เรียนจบทุกบทใน LV 3',
    criteriaEn: 'Complete all lessons in LV 3',
    worldMapImage: '/maps/lv3-ocean.webp',
  },
  {
    id: 'bg-snow',
    slot: 'background',
    nameTh: 'ฉากหิมะ (LV 4)',
    nameEn: 'Snow (LV 4)',
    criteriaTh: 'เรียนจบทุกบทใน LV 4',
    criteriaEn: 'Complete all lessons in LV 4',
    worldMapImage: '/maps/lv4-snow.webp',
  },
  {
    id: 'bg-night',
    slot: 'background',
    nameTh: 'ฉากราตรี (LV 5)',
    nameEn: 'Night Sky (LV 5)',
    criteriaTh: 'เรียนจบทุกบทใน LV 5',
    criteriaEn: 'Complete all lessons in LV 5',
    worldMapImage: '/maps/lv5-night.jpg',
  },
  {
    id: 'bg-sunset',
    slot: 'background',
    nameTh: 'ฉากยามเย็น (LV 6)',
    nameEn: 'Sunset (LV 6)',
    criteriaTh: 'เรียนจบทุกบทใน LV 6',
    criteriaEn: 'Complete all lessons in LV 6',
    worldMapImage: '/maps/lv6-sunset.webp',
  },
];

export const WORLD_BACKDROP_BY_LEVEL: Record<number, string> = {
  1: 'bg-meadow',
  2: 'bg-desert',
  3: 'bg-ocean',
  4: 'bg-snow',
  5: 'bg-night',
  6: 'bg-sunset',
};

export const STARTER_UNLOCKED_IDS = ['bg-pond', 'hat-lily', 'leaf-scarf'];

export const STARTER_EQUIPPED = {
  headwear: 'hat-lily',
  scarf: null as string | null,
  pin: null as string | null,
  background: 'bg-pond',
};

export interface ReviewRecord {
  stage: number;
  dueDay: string;
  missed: boolean;
  lastPracticedDay?: string;
}

export interface BlossomRecord {
  key: string;
  system: SignSystem;
  signId: string;
  bloomedDay: string;
}

export interface ResumeCheckpoint {
  lessonId: string;
  signId: string;
  stepIdx: number;
}

export interface CompanionState {
  version: 1;
  saved: string[];
  recent: string[];
  review: Record<string, ReviewRecord>;
  studySecondsByDay: Record<string, number>;
  observedStudyDays: string[];
  bestVerifiedStreak: number;
  unlocked: string[];
  equipped: {
    headwear: string | null;
    scarf: string | null;
    pin: string | null;
    background: string | null;
  };
  blossoms: BlossomRecord[];
  rewardEvents: string[];
  resume: Partial<Record<SignSystem, ResumeCheckpoint>>;
  snackCount: number;
  waterCount: number;
  firstTryCompleted: boolean;
}

export function createDefaultCompanionState(): CompanionState {
  return {
    version: 1,
    saved: [],
    recent: [],
    review: {},
    studySecondsByDay: {},
    observedStudyDays: [],
    bestVerifiedStreak: 0,
    unlocked: [...STARTER_UNLOCKED_IDS],
    equipped: { ...STARTER_EQUIPPED },
    blossoms: [],
    rewardEvents: [],
    resume: {},
    snackCount: 0,
    waterCount: 0,
    firstTryCompleted: false,
  };
}

export function companionStorageKey(userId: string): string {
  const safeId = userId.trim() || 'guest';
  return `kerosign_companion_v1:${safeId}`;
}

function validateStringArray(raw: unknown, maxLen = 500): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim() && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

export function sanitizeCompanionState(raw: unknown): CompanionState {
  const def = createDefaultCompanionState();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;

  const saved = validateStringArray(obj.saved);
  const recent = validateStringArray(obj.recent, 40);

  const review: Record<string, ReviewRecord> = {};
  if (obj.review && typeof obj.review === 'object' && !Array.isArray(obj.review)) {
    for (const [k, v] of Object.entries(obj.review as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const rec = v as Record<string, unknown>;
      const dueDay = typeof rec.dueDay === 'string' && parseLocalDayKey(rec.dueDay) ? rec.dueDay : null;
      if (!dueDay) continue;
      review[k] = {
        stage: typeof rec.stage === 'number' && Number.isFinite(rec.stage) ? Math.max(0, Math.min(3, rec.stage)) : 0,
        dueDay,
        missed: Boolean(rec.missed),
        lastPracticedDay:
          typeof rec.lastPracticedDay === 'string' && parseLocalDayKey(rec.lastPracticedDay)
            ? rec.lastPracticedDay
            : undefined,
      };
    }
  }

  const studySecondsByDay: Record<string, number> = {};
  if (obj.studySecondsByDay && typeof obj.studySecondsByDay === 'object' && !Array.isArray(obj.studySecondsByDay)) {
    for (const [day, sec] of Object.entries(obj.studySecondsByDay as Record<string, unknown>)) {
      if (parseLocalDayKey(day) && typeof sec === 'number' && Number.isFinite(sec) && sec >= 0) {
        studySecondsByDay[day] = Math.round(sec);
      }
    }
  }

  const observedStudyDays = validateStringArray(obj.observedStudyDays).filter((d) => Boolean(parseLocalDayKey(d)));
  const unlockedSet = new Set([...STARTER_UNLOCKED_IDS, ...validateStringArray(obj.unlocked)]);

  const rawEquipped =
    obj.equipped && typeof obj.equipped === 'object'
      ? (obj.equipped as Record<string, unknown>)
      : {};
  const pickEquipped = (val: unknown, fallback: string | null): string | null => {
    if (val === null) return null;
    if (typeof val === 'string' && unlockedSet.has(val)) return val;
    return fallback;
  };

  const blossoms: BlossomRecord[] = [];
  const seenBlossomKeys = new Set<string>();
  if (Array.isArray(obj.blossoms)) {
    for (const b of obj.blossoms) {
      if (!b || typeof b !== 'object') continue;
      const item = b as Record<string, unknown>;
      const sys: SignSystem = item.system === 'isl' ? 'isl' : 'thsl';
      const signId = typeof item.signId === 'string' ? item.signId : '';
      const bloomedDay =
        typeof item.bloomedDay === 'string' && parseLocalDayKey(item.bloomedDay)
          ? item.bloomedDay
          : toLocalDayKey();
      if (!signId) continue;
      const key = makeSignKey(sys, signId);
      if (seenBlossomKeys.has(key)) continue;
      seenBlossomKeys.add(key);
      blossoms.push({ key, system: sys, signId, bloomedDay });
    }
  }

  const resume: Partial<Record<SignSystem, ResumeCheckpoint>> = {};
  if (obj.resume && typeof obj.resume === 'object') {
    const r = obj.resume as Record<string, unknown>;
    (['thsl', 'isl'] as SignSystem[]).forEach((sys) => {
      const cp = r[sys];
      if (cp && typeof cp === 'object') {
        const cObj = cp as Record<string, unknown>;
        if (typeof cObj.lessonId === 'string' && typeof cObj.signId === 'string') {
          resume[sys] = {
            lessonId: cObj.lessonId,
            signId: cObj.signId,
            stepIdx: typeof cObj.stepIdx === 'number' && Number.isFinite(cObj.stepIdx) ? Math.max(0, cObj.stepIdx) : 0,
          };
        }
      }
    });
  }

  const bestVerifiedStreak =
    typeof obj.bestVerifiedStreak === 'number' && Number.isFinite(obj.bestVerifiedStreak)
      ? Math.max(0, Math.round(obj.bestVerifiedStreak))
      : 0;

  return {
    version: 1,
    saved,
    recent,
    review,
    studySecondsByDay,
    observedStudyDays,
    bestVerifiedStreak,
    unlocked: Array.from(unlockedSet),
    equipped: {
      headwear: pickEquipped(rawEquipped.headwear, STARTER_EQUIPPED.headwear),
      scarf: pickEquipped(rawEquipped.scarf, STARTER_EQUIPPED.scarf),
      pin: pickEquipped(rawEquipped.pin, STARTER_EQUIPPED.pin),
      background: pickEquipped(rawEquipped.background, STARTER_EQUIPPED.background),
    },
    blossoms,
    rewardEvents: validateStringArray(obj.rewardEvents, 1000),
    resume,
    snackCount: typeof obj.snackCount === 'number' && Number.isFinite(obj.snackCount) ? Math.max(0, obj.snackCount) : 0,
    waterCount: typeof obj.waterCount === 'number' && Number.isFinite(obj.waterCount) ? Math.max(0, obj.waterCount) : 0,
    firstTryCompleted: Boolean(obj.firstTryCompleted),
  };
}

export function loadCompanionSnapshot(
  userId: string
): StorageReadSnapshot<CompanionState> & { ownerUserId: string } {
  const ownerUserId = userId.trim() || 'guest';
  const key = companionStorageKey(ownerUserId);
  const res = safeReadRaw(key);

  if (res.status === 'denied') {
    return {
      ownerUserId,
      value: createDefaultCompanionState(),
      status: 'denied',
      key,
      rawFingerprint: null,
      errorMessage: res.errorMessage,
    };
  }
  if (res.status === 'missing' || res.raw === null) {
    return {
      ownerUserId,
      value: createDefaultCompanionState(),
      status: 'missing',
      key,
      rawFingerprint: null,
    };
  }

  try {
    const parsed: unknown = JSON.parse(res.raw);
    if (!isPlainObject(parsed)) {
      return {
        ownerUserId,
        value: createDefaultCompanionState(),
        status: 'malformed',
        key,
        rawFingerprint: res.raw,
        errorMessage: 'Companion record is not an object',
      };
    }
    if (isFutureSchemaRecord(parsed, 1)) {
      return {
        ownerUserId,
        value: createDefaultCompanionState(),
        status: 'future-schema',
        key,
        rawFingerprint: res.raw,
        errorMessage: 'Companion schema version is newer than supported',
      };
    }
    return {
      ownerUserId,
      value: sanitizeCompanionState(parsed),
      status: 'ok',
      key,
      rawFingerprint: res.raw,
    };
  } catch (err) {
    return {
      ownerUserId,
      value: createDefaultCompanionState(),
      status: 'malformed',
      key,
      rawFingerprint: res.raw,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function loadCompanionState(userId: string): {
  state: CompanionState;
  storageError: boolean;
  status: StorageReadStatus;
} {
  const snap = loadCompanionSnapshot(userId);
  return {
    state: snap.value,
    storageError: snap.status !== 'ok' && snap.status !== 'missing',
    status: snap.status,
  };
}

export function saveCompanionState(
  userId: string,
  state: CompanionState
): { ok: boolean; status: StorageWriteStatus } {
  const res = safeWriteRaw(companionStorageKey(userId), JSON.stringify(state));
  return { ok: res.ok, status: res.status };
}

export function toggleSavedSign(
  state: CompanionState,
  system: SignSystem,
  signId: string
): CompanionState {
  const key = makeSignKey(system, signId);
  const exists = state.saved.includes(key);
  return {
    ...state,
    saved: exists ? state.saved.filter((k) => k !== key) : [key, ...state.saved],
  };
}

export function recordRecentSign(
  state: CompanionState,
  system: SignSystem,
  signId: string
): CompanionState {
  const key = makeSignKey(system, signId);
  const nextRecent = [key, ...state.recent.filter((k) => k !== key)].slice(0, 30);
  return { ...state, recent: nextRecent };
}

export function clearCompanionResume(state: CompanionState): CompanionState {
  if (Object.keys(state.resume).length === 0) return state;
  return {
    ...state,
    resume: {},
  };
}

export function recordStudySeconds(
  state: CompanionState,
  secondsToAdd: number,
  today: string = toLocalDayKey()
): CompanionState {
  if (secondsToAdd <= 0) return state;
  const prev = state.studySecondsByDay[today] ?? 0;
  const nextSec = prev + Math.round(secondsToAdd);
  const hasToday = state.observedStudyDays.includes(today);
  const nextObserved = hasToday
    ? state.observedStudyDays
    : [...state.observedStudyDays, today];
  const streaks = computeVerifiedStreaks(nextObserved, today);

  return {
    ...state,
    studySecondsByDay: {
      ...state.studySecondsByDay,
      [today]: nextSec,
    },
    observedStudyDays: nextObserved,
    bestVerifiedStreak: Math.max(state.bestVerifiedStreak, streaks.best),
  };
}

export interface QuizOutcomeResult {
  nextState: CompanionState;
  blossomAdded: BlossomRecord | null;
  unlockedNow: string[];
}

/**
 * Updates spaced-review schedule and triggers idempotent blossom/wardrobe unlocks.
 */
export function recordQuizOutcome(
  state: CompanionState,
  opts: {
    system: SignSystem;
    signId: string;
    correct: boolean;
    today?: string;
  }
): QuizOutcomeResult {
  const today = opts.today ?? toLocalDayKey();
  const key = makeSignKey(opts.system, opts.signId);
  const existing = state.review[key];
  const withRecent = recordRecentSign(state, opts.system, opts.signId);

  if (!opts.correct) {
    const nextReview: ReviewRecord = {
      stage: 0,
      dueDay: addLocalDays(today, 1),
      missed: true,
      lastPracticedDay: today,
    };
    return {
      nextState: {
        ...withRecent,
        review: { ...withRecent.review, [key]: nextReview },
      },
      blossomAdded: null,
      unlockedNow: [],
    };
  }

  // Correct response
  if (!existing) {
    const eventKey = `${opts.system}:${opts.signId}:${today}:new-correct`;
    const nextEvents = withRecent.rewardEvents.includes(eventKey)
      ? withRecent.rewardEvents
      : [...withRecent.rewardEvents, eventKey];
    return {
      nextState: {
        ...withRecent,
        review: {
          ...withRecent.review,
          [key]: {
            stage: 0,
            dueDay: addLocalDays(today, 1),
            missed: false,
            lastPracticedDay: today,
          },
        },
        rewardEvents: nextEvents,
      },
      blossomAdded: null,
      unlockedNow: [],
    };
  }

  // Immediate retry before dueDay cannot advance the due schedule
  const daysPastDue = diffLocalDays(existing.dueDay, today);
  if (daysPastDue < 0) {
    return {
      nextState: {
        ...withRecent,
        review: {
          ...withRecent.review,
          [key]: {
            ...existing,
            lastPracticedDay: today,
          },
        },
      },
      blossomAdded: null,
      unlockedNow: [],
    };
  }

  // Due review succeeded: advance 3 -> 7 -> 14 days (capped at 14)
  const intervalDays = existing.stage === 0 ? 3 : existing.stage === 1 ? 7 : 14;
  const nextStage = Math.min(3, existing.stage + 1);
  const nextDueDay = addLocalDays(today, intervalDays);
  const eventKey = `${opts.system}:${opts.signId}:${existing.dueDay}:due-correct`;

  const alreadyBloomed = withRecent.blossoms.some((b) => b.key === key);
  const alreadyProcessedEvent = withRecent.rewardEvents.includes(eventKey);

  let blossomAdded: BlossomRecord | null = null;
  let nextBlossoms = withRecent.blossoms;
  if (existing.missed && !alreadyBloomed && !alreadyProcessedEvent) {
    blossomAdded = {
      key,
      system: opts.system,
      signId: opts.signId,
      bloomedDay: today,
    };
    nextBlossoms = [...withRecent.blossoms, blossomAdded];
  }

  const nextUnlocked = new Set(withRecent.unlocked);
  const unlockedNow: string[] = [];
  if (nextBlossoms.length >= 1 && !nextUnlocked.has('hat-lotus')) {
    nextUnlocked.add('hat-lotus');
    unlockedNow.push('hat-lotus');
  }
  if (nextBlossoms.length >= 3 && !nextUnlocked.has('pink-scarf')) {
    nextUnlocked.add('pink-scarf');
    unlockedNow.push('pink-scarf');
  }

  const nextEvents = alreadyProcessedEvent
    ? withRecent.rewardEvents
    : [...withRecent.rewardEvents, eventKey];

  return {
    nextState: {
      ...withRecent,
      review: {
        ...withRecent.review,
        [key]: {
          stage: nextStage,
          dueDay: nextDueDay,
          missed: false,
          lastPracticedDay: today,
        },
      },
      blossoms: nextBlossoms,
      unlocked: Array.from(nextUnlocked),
      rewardEvents: nextEvents,
    },
    blossomAdded,
    unlockedNow,
  };
}

export interface DueReviewItem {
  key: string;
  system: SignSystem;
  signId: string;
  record: ReviewRecord;
}

/**
 * Selects up to `limit` due entries for the active study track, ordered by oldest dueDay
 * then stable key, skipping retired sign IDs.
 */
export function selectDueReviews(
  state: CompanionState,
  system: SignSystem,
  validSignIds: Set<string>,
  today: string = toLocalDayKey(),
  limit = 5
): DueReviewItem[] {
  const prefix = `${system}:`;
  const due: DueReviewItem[] = [];

  for (const [key, record] of Object.entries(state.review)) {
    if (!key.startsWith(prefix)) continue;
    const signId = key.slice(prefix.length);
    if (!validSignIds.has(signId)) continue;
    if (diffLocalDays(record.dueDay, today) >= 0) {
      due.push({ key, system, signId, record });
    }
  }

  due.sort((a, b) => {
    const cmpDay = a.record.dueDay.localeCompare(b.record.dueDay);
    if (cmpDay !== 0) return cmpDay;
    return a.key.localeCompare(b.key);
  });

  return due.slice(0, limit);
}

export function syncLessonAndWorldUnlocks(
  state: CompanionState,
  opts: {
    completedLessons: string[];
    claimedChests: number[];
    levelLessons: { level: number; lessonIds: string[] }[];
  }
): { nextState: CompanionState; unlockedNow: string[] } {
  const nextUnlocked = new Set(state.unlocked);
  const nextEvents = new Set(state.rewardEvents);
  const unlockedNow: string[] = [];

  const grantOnce = (itemId: string, eventId: string) => {
    if (!nextEvents.has(eventId) && !nextUnlocked.has(itemId)) {
      nextEvents.add(eventId);
      nextUnlocked.add(itemId);
      unlockedNow.push(itemId);
    } else if (!nextEvents.has(eventId)) {
      nextEvents.add(eventId);
      nextUnlocked.add(itemId);
    }
  };

  if (opts.completedLessons.length >= 1) {
    grantOnce('leaf-pin', 'milestone:first-lesson');
  }
  if (opts.completedLessons.length >= 5) {
    grantOnce('hat-sun', 'milestone:five-lessons');
  }
  if (opts.claimedChests.length >= 1) {
    grantOnce('star-pin', 'milestone:first-chest');
  }

  for (const lvl of opts.levelLessons) {
    const bgId = WORLD_BACKDROP_BY_LEVEL[lvl.level];
    if (!bgId || lvl.lessonIds.length === 0) continue;
    const allDone = lvl.lessonIds.every((id) => opts.completedLessons.includes(id));
    if (allDone) {
      grantOnce(bgId, `world-complete:lv${lvl.level}`);
    }
  }

  if (unlockedNow.length === 0 && nextEvents.size === state.rewardEvents.length) {
    return { nextState: state, unlockedNow: [] };
  }

  return {
    nextState: {
      ...state,
      unlocked: Array.from(nextUnlocked),
      rewardEvents: Array.from(nextEvents),
    },
    unlockedNow,
  };
}

export interface ResetScopes {
  progress?: boolean;
  companion?: boolean;
  settings?: boolean;
  onboarding?: boolean;
}

export const OWNED_STORAGE_KEYS = {
  progress: 'kerosign_progress_v1',
  settings: 'kerosign_settings_v1',
  onboarding: 'kerosign_onboarding_done_v1',
} as const;

/**
 * Deletes only explicitly selected owned KeroSign keys. Never calls localStorage.clear().
 */
export function clearOwnedStorage(scopes: ResetScopes, userId: string): string[] {
  const removed: string[] = [];
  const targets: string[] = [];
  const safeId = userId.trim() || 'guest';
  if (scopes.progress) {
    targets.push(OWNED_STORAGE_KEYS.progress);
    targets.push(`kerosign_learning_v1:${safeId}`);
  }
  if (scopes.companion) {
    targets.push(companionStorageKey(userId));
  }
  if (scopes.settings) targets.push(OWNED_STORAGE_KEYS.settings);
  if (scopes.onboarding) targets.push(OWNED_STORAGE_KEYS.onboarding);

  for (const key of targets) {
    if (safeRemoveRaw(key)) {
      removed.push(key);
    }
  }
  return removed;
}
