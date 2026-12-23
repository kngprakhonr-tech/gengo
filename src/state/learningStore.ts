import { SignSystem } from '../types/sign';
import { UserProgress } from '../services/api';
import {
  BlossomRecord,
  CompanionState,
  recordQuizOutcome,
  recordRecentSign,
} from './companionStore';
import { diffLocalDays, parseLocalDayKey, toLocalDayKey } from '../utils/calendar';
import {
  FirstAttemptOutcome,
  LearningSessionState,
  PersistedAttemptCheckpoint,
  SignSessionReceiptItem,
} from '../utils/learningSession';
import { DeferralReason } from '../utils/quizEngine';
import { makeSignKey } from '../utils/searchSigns';
import {
  isFutureSchemaRecord,
  isPlainObject,
  safeReadRaw,
  safeWriteRaw,
  StorageReadSnapshot,
  StorageWriteStatus,
} from '../utils/storageSafety';

export type TrackLessonActivityKind =
  | 'assessed'
  | 'preview-activity'
  | 'legacy-activity';

export interface TrackLessonActivity {
  lessonId: string;
  kind: TrackLessonActivityKind;
  completedDay: string;
  independentCount: number;
  assistedCount: number;
  observedCount: number;
  deferredCount: number;
}

export type SignMasteryStatus =
  | 'unseen'
  | 'observed'
  | 'guided-onboarding'
  | 'assisted'
  | 'independent'
  | 'delayed-recalled'
  | 'deferred';

export interface PerSignLearningRecord {
  key: string;
  system: SignSystem;
  signId: string;
  status: SignMasteryStatus;
  exposureCount: number;
  independentCount: number;
  assistedCount: number;
  delayedRecallCount: number;
  lastPracticedDay?: string;
  lastOutcome?: 'independent' | 'assisted' | 'observed' | 'deferred' | 'guided-onboarding';
  legacyUnverified?: boolean;
}

export interface LearningProgressState {
  version: 1;
  migratedFromLegacy: boolean;
  /** Durable per-owner reset boundary: blocks re-importing legacy progress/onboarding history after explicit progress reset. */
  legacyImportSuppressed?: boolean;
  resetAt?: string | null;
  legacyCompletedLessons: string[];
  trackLessons: Partial<Record<SignSystem, Record<string, TrackLessonActivity>>>;
  signRecords: Record<string, PerSignLearningRecord>;
  activeAttempt: Partial<Record<SignSystem, PersistedAttemptCheckpoint>>;
  settledAttemptIds: string[];
  trackChests: Partial<Record<SignSystem, number[]>>;
  onboardingGuidedSignIds: string[];
}

export function learningStorageKey(userId: string): string {
  const safeId = userId.trim() || 'guest';
  return `kerosign_learning_v1:${safeId}`;
}

export function createDefaultLearningState(): LearningProgressState {
  return {
    version: 1,
    migratedFromLegacy: false,
    legacyImportSuppressed: false,
    resetAt: null,
    legacyCompletedLessons: [],
    trackLessons: {},
    signRecords: {},
    activeAttempt: {},
    settledAttemptIds: [],
    trackChests: {},
    onboardingGuidedSignIds: [],
  };
}

export function createResetLearningState(resetAt?: string): LearningProgressState {
  return {
    ...createDefaultLearningState(),
    migratedFromLegacy: true,
    legacyImportSuppressed: true,
    resetAt: resetAt ?? new Date().toISOString(),
  };
}

function uniqueStrings(raw: unknown, maxLen = 1000): string[] {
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

function uniqueNumbers(raw: unknown, maxLen = 100): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const item of raw) {
    if (typeof item === 'number' && Number.isFinite(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function sanitizeCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0
    ? Math.floor(raw)
    : 0;
}

function sanitizeCheckpoint(raw: unknown): PersistedAttemptCheckpoint | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.attemptId !== 'string' || !raw.attemptId.trim()) return null;
  if (typeof raw.attemptSeed !== 'string') return null;
  const system: SignSystem = raw.system === 'isl' ? 'isl' : 'thsl';
  const kind =
    raw.kind === 'review' || raw.kind === 'scenario' ? raw.kind : 'lesson';
  const phase =
    raw.phase === 'quiz' || raw.phase === 'retry' || raw.phase === 'finished'
      ? raw.phase
      : 'observe';

  const signIds = uniqueStrings(raw.signIds, 100);
  if (signIds.length === 0) return null;

  const firstOutcomes: Record<string, FirstAttemptOutcome> = {};
  if (isPlainObject(raw.firstOutcomes)) {
    for (const [k, v] of Object.entries(raw.firstOutcomes)) {
      if (
        v === 'independent' ||
        v === 'wrong' ||
        v === 'unsure' ||
        v === 'hint-revealed'
      ) {
        firstOutcomes[k] = v;
      }
    }
  }

  const deferredReasons: Record<string, DeferralReason> = {};
  if (isPlainObject(raw.deferredReasons)) {
    for (const [k, v] of Object.entries(raw.deferredReasons)) {
      if (
        v === 'pending-review' ||
        v === 'missing-media' ||
        v === 'media-failed' ||
        v === 'insufficient-choices' ||
        v === 'catalog-removed' ||
        v === 'user-deferred' ||
        v === 'retry-cap-reached'
      ) {
        deferredReasons[k] = v;
      }
    }
  }

  const wrongCountBySign: Record<string, number> = {};
  if (isPlainObject(raw.wrongCountBySign)) {
    for (const [k, v] of Object.entries(raw.wrongCountBySign)) {
      wrongCountBySign[k] = sanitizeCount(v);
    }
  }

  const hintUsedBySign: Record<string, boolean> = {};
  if (isPlainObject(raw.hintUsedBySign)) {
    for (const [k, v] of Object.entries(raw.hintUsedBySign)) {
      if (v) hintUsedBySign[k] = true;
    }
  }

  return {
    attemptId: raw.attemptId,
    attemptSeed: raw.attemptSeed,
    kind,
    system,
    lessonId: typeof raw.lessonId === 'string' ? raw.lessonId : undefined,
    levelNum: typeof raw.levelNum === 'number' && Number.isFinite(raw.levelNum) ? raw.levelNum : undefined,
    lessonMode:
      raw.lessonMode === 'dialogue' ||
      raw.lessonMode === 'receptive' ||
      raw.lessonMode === 'learn'
        ? raw.lessonMode
        : undefined,
    scenarioId: typeof raw.scenarioId === 'string' ? raw.scenarioId : undefined,
    signIds,
    eligibleTargetIds: uniqueStrings(raw.eligibleTargetIds, 100),
    deferredReasons,
    phase,
    observeIdx: sanitizeCount(raw.observeIdx),
    quizIdx: sanitizeCount(raw.quizIdx),
    retryQueue: uniqueStrings(raw.retryQueue, 100),
    retryIdx: sanitizeCount(raw.retryIdx),
    answeredTargetId:
      typeof raw.answeredTargetId === 'string' && raw.answeredTargetId.trim()
        ? raw.answeredTargetId.trim()
        : null,
    retryLoopsCompleted: sanitizeCount(raw.retryLoopsCompleted),
    maxRetryLoops: Math.max(1, sanitizeCount(raw.maxRetryLoops) || 2),
    observedIds: uniqueStrings(raw.observedIds, 100),
    firstOutcomes,
    assistedIds: uniqueStrings(raw.assistedIds, 100),
    resolvedIds: uniqueStrings(raw.resolvedIds, 100),
    wrongCountBySign,
    hintUsedBySign,
    dueTargetIds: uniqueStrings(raw.dueTargetIds, 100),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

export function sanitizeLearningState(raw: unknown): LearningProgressState {
  const def = createDefaultLearningState();
  if (!isPlainObject(raw)) return def;

  const trackLessons: Partial<Record<SignSystem, Record<string, TrackLessonActivity>>> = {};
  if (isPlainObject(raw.trackLessons)) {
    (['thsl', 'isl'] as SignSystem[]).forEach((sys) => {
      const bucket = (raw.trackLessons as Record<string, unknown>)[sys];
      if (!isPlainObject(bucket)) return;
      const cleanBucket: Record<string, TrackLessonActivity> = {};
      for (const [lessonId, val] of Object.entries(bucket)) {
        if (!isPlainObject(val)) continue;
        const kind: TrackLessonActivityKind =
          val.kind === 'assessed' || val.kind === 'preview-activity'
            ? val.kind
            : 'legacy-activity';
        const completedDay =
          typeof val.completedDay === 'string' && parseLocalDayKey(val.completedDay)
            ? val.completedDay
            : toLocalDayKey();
        cleanBucket[lessonId] = {
          lessonId,
          kind,
          completedDay,
          independentCount: sanitizeCount(val.independentCount),
          assistedCount: sanitizeCount(val.assistedCount),
          observedCount: sanitizeCount(val.observedCount),
          deferredCount: sanitizeCount(val.deferredCount),
        };
      }
      if (Object.keys(cleanBucket).length > 0) {
        trackLessons[sys] = cleanBucket;
      }
    });
  }

  const signRecords: Record<string, PerSignLearningRecord> = {};
  if (isPlainObject(raw.signRecords)) {
    for (const [key, val] of Object.entries(raw.signRecords)) {
      if (!isPlainObject(val)) continue;
      const sys: SignSystem = val.system === 'isl' ? 'isl' : 'thsl';
      const signId = typeof val.signId === 'string' ? val.signId.trim() : '';
      if (!signId) continue;
      const validStatuses: SignMasteryStatus[] = [
        'unseen',
        'observed',
        'guided-onboarding',
        'assisted',
        'independent',
        'delayed-recalled',
        'deferred',
      ];
      const status = validStatuses.includes(val.status as SignMasteryStatus)
        ? (val.status as SignMasteryStatus)
        : 'unseen';
      const canonicalKey = makeSignKey(sys, signId);
      signRecords[key === canonicalKey ? key : canonicalKey] = {
        key: canonicalKey,
        system: sys,
        signId,
        status,
        exposureCount: sanitizeCount(val.exposureCount),
        independentCount: sanitizeCount(val.independentCount),
        assistedCount: sanitizeCount(val.assistedCount),
        delayedRecallCount: sanitizeCount(val.delayedRecallCount),
        lastPracticedDay:
          typeof val.lastPracticedDay === 'string' && parseLocalDayKey(val.lastPracticedDay)
            ? val.lastPracticedDay
            : undefined,
        lastOutcome:
          val.lastOutcome === 'independent' ||
          val.lastOutcome === 'assisted' ||
          val.lastOutcome === 'observed' ||
          val.lastOutcome === 'deferred' ||
          val.lastOutcome === 'guided-onboarding'
            ? val.lastOutcome
            : undefined,
        legacyUnverified: val.legacyUnverified ? true : undefined,
      };
    }
  }

  const activeAttempt: Partial<Record<SignSystem, PersistedAttemptCheckpoint>> = {};
  if (isPlainObject(raw.activeAttempt)) {
    (['thsl', 'isl'] as SignSystem[]).forEach((sys) => {
      const cp = sanitizeCheckpoint((raw.activeAttempt as Record<string, unknown>)[sys]);
      if (cp) activeAttempt[sys] = cp;
    });
  }

  const trackChests: Partial<Record<SignSystem, number[]>> = {};
  if (isPlainObject(raw.trackChests)) {
    (['thsl', 'isl'] as SignSystem[]).forEach((sys) => {
      const list = uniqueNumbers((raw.trackChests as Record<string, unknown>)[sys]);
      if (list.length > 0) trackChests[sys] = list;
    });
  }

  return {
    version: 1,
    migratedFromLegacy: Boolean(raw.migratedFromLegacy),
    legacyImportSuppressed: Boolean(raw.legacyImportSuppressed),
    resetAt:
      typeof raw.resetAt === 'string' && raw.resetAt.trim()
        ? raw.resetAt.trim()
        : null,
    legacyCompletedLessons: uniqueStrings(raw.legacyCompletedLessons, 200),
    trackLessons,
    signRecords,
    activeAttempt,
    settledAttemptIds: uniqueStrings(raw.settledAttemptIds, 1000),
    trackChests,
    onboardingGuidedSignIds: uniqueStrings(raw.onboardingGuidedSignIds, 20),
  };
}

export function loadLearningSnapshot(
  userId: string
): StorageReadSnapshot<LearningProgressState> & { ownerUserId: string } {
  const ownerUserId = userId.trim() || 'guest';
  const key = learningStorageKey(ownerUserId);
  const res = safeReadRaw(key);

  if (res.status === 'denied') {
    return {
      ownerUserId,
      value: createDefaultLearningState(),
      status: 'denied',
      key,
      rawFingerprint: null,
      errorMessage: res.errorMessage,
    };
  }
  if (res.status === 'missing' || res.raw === null) {
    return {
      ownerUserId,
      value: createDefaultLearningState(),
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
        value: createDefaultLearningState(),
        status: 'malformed',
        key,
        rawFingerprint: res.raw,
        errorMessage: 'Learning record is not an object',
      };
    }
    if (isFutureSchemaRecord(parsed, 1)) {
      return {
        ownerUserId,
        value: createDefaultLearningState(),
        status: 'future-schema',
        key,
        rawFingerprint: res.raw,
        errorMessage: 'Learning schema version is newer than supported',
      };
    }
    return {
      ownerUserId,
      value: sanitizeLearningState(parsed),
      status: 'ok',
      key,
      rawFingerprint: res.raw,
    };
  } catch (err) {
    return {
      ownerUserId,
      value: createDefaultLearningState(),
      status: 'malformed',
      key,
      rawFingerprint: res.raw,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export function saveLearningState(
  userId: string,
  state: LearningProgressState
): { ok: boolean; status: StorageWriteStatus } {
  const res = safeWriteRaw(learningStorageKey(userId), JSON.stringify(state));
  return { ok: res.ok, status: res.status };
}

/**
 * Pure, idempotent migration from legacy global v1 records into per-language learning records.
 * - Never copies legacy completedLessons into the pending draft track (`isl`).
 * - Never fabricates per-sign mastery from legacy lesson completions.
 * - Marks onboarding first-try named sign strictly as `guided-onboarding`.
 */
export function migrateLegacyToLearningState(opts: {
  legacyProgress: UserProgress;
  legacyCompanion: CompanionState;
  existingLearning?: LearningProgressState | null;
  today?: string;
}): LearningProgressState {
  const today = opts.today ?? toLocalDayKey();
  const base = opts.existingLearning
    ? sanitizeLearningState(opts.existingLearning)
    : createDefaultLearningState();

  // Honor explicit per-owner progress reset boundary: never re-import legacy progress or guided onboarding history.
  if (base.legacyImportSuppressed) {
    return opts.existingLearning ?? base;
  }

  const legacyLessons = uniqueStrings([
    ...base.legacyCompletedLessons,
    ...opts.legacyProgress.completedLessons,
  ]);

  const thslLessons: Record<string, TrackLessonActivity> = {
    ...(base.trackLessons.thsl ?? {}),
  };
  let changed = !base.migratedFromLegacy;

  if (legacyLessons.length !== base.legacyCompletedLessons.length) {
    changed = true;
  }

  for (const lessonId of opts.legacyProgress.completedLessons) {
    if (!thslLessons[lessonId]) {
      thslLessons[lessonId] = {
        lessonId,
        kind: 'legacy-activity',
        completedDay: today,
        independentCount: 0,
        assistedCount: 0,
        observedCount: 0,
        deferredCount: 0,
      };
      changed = true;
    }
  }

  const existingThslChests = base.trackChests.thsl ?? [];
  const nextThslChests = uniqueNumbers([
    ...existingThslChests,
    ...opts.legacyProgress.claimedChests,
  ]);
  if (nextThslChests.length !== existingThslChests.length) {
    changed = true;
  }

  const nextOnboardingGuided = uniqueStrings([
    ...base.onboardingGuidedSignIds,
    ...(opts.legacyCompanion.firstTryCompleted ? ['hello'] : []),
  ]);
  if (nextOnboardingGuided.length !== base.onboardingGuidedSignIds.length) {
    changed = true;
  }

  const nextSignRecords: Record<string, PerSignLearningRecord> = {
    ...base.signRecords,
  };
  if (opts.legacyCompanion.firstTryCompleted) {
    const helloKey = makeSignKey('thsl', 'hello');
    if (!nextSignRecords[helloKey]) {
      nextSignRecords[helloKey] = {
        key: helloKey,
        system: 'thsl',
        signId: 'hello',
        status: 'guided-onboarding',
        exposureCount: 1,
        independentCount: 0,
        assistedCount: 0,
        delayedRecallCount: 0,
        lastOutcome: 'guided-onboarding',
        legacyUnverified: true,
      };
      changed = true;
    }
  }

  if (!changed && opts.existingLearning) {
    return opts.existingLearning;
  }

  const nextTrackLessons: Partial<Record<SignSystem, Record<string, TrackLessonActivity>>> = {
    ...base.trackLessons,
  };
  if (Object.keys(thslLessons).length > 0) {
    nextTrackLessons.thsl = thslLessons;
  }

  const nextTrackChests: Partial<Record<SignSystem, number[]>> = {
    ...base.trackChests,
  };
  if (nextThslChests.length > 0) {
    nextTrackChests.thsl = nextThslChests;
  }

  return {
    ...base,
    migratedFromLegacy: true,
    legacyCompletedLessons: legacyLessons,
    trackLessons: nextTrackLessons,
    signRecords: nextSignRecords,
    trackChests: nextTrackChests,
    onboardingGuidedSignIds: nextOnboardingGuided,
  };
}

export function getAssessedSummaryForSystem(
  state: LearningProgressState,
  system: SignSystem
): {
  independentCount: number;
  delayedRecalledCount: number;
  assistedCount: number;
  observedCount: number;
  guidedCount: number;
  completedTrackLessons: string[];
  assessedTrackLessons: string[];
  legacyTrackLessons: string[];
  previewTrackLessons: string[];
} {
  let independentCount = 0;
  let delayedRecalledCount = 0;
  let assistedCount = 0;
  let observedCount = 0;
  let guidedCount = 0;

  for (const rec of Object.values(state.signRecords)) {
    if (rec.system !== system) continue;
    if (rec.status === 'delayed-recalled') delayedRecalledCount += 1;
    else if (rec.status === 'independent') independentCount += 1;
    else if (rec.status === 'assisted') assistedCount += 1;
    else if (rec.status === 'observed') observedCount += 1;
    else if (rec.status === 'guided-onboarding') guidedCount += 1;
  }

  const bucket = state.trackLessons[system] ?? {};
  const completedTrackLessons = Object.keys(bucket);
  const assessedTrackLessons = completedTrackLessons.filter(
    (id) => bucket[id].kind === 'assessed'
  );
  const legacyTrackLessons = completedTrackLessons.filter(
    (id) => bucket[id].kind === 'legacy-activity'
  );
  const previewTrackLessons = completedTrackLessons.filter(
    (id) => bucket[id].kind === 'preview-activity'
  );

  return {
    independentCount,
    delayedRecalledCount,
    assistedCount,
    observedCount,
    guidedCount,
    completedTrackLessons,
    assessedTrackLessons,
    legacyTrackLessons,
    previewTrackLessons,
  };
}

export interface SettleSessionResult {
  nextLearning: LearningProgressState;
  nextCompanion: CompanionState;
  alreadySettled: boolean;
  receipt: SignSessionReceiptItem[];
  blossomsAdded: BlossomRecord[];
  unlockedNow: string[];
  shouldAwardLessonActivity: boolean;
}

/**
 * Pure, idempotent settlement for a completed session.
 * Guarantees repeated calls with the same `attemptId` never double-count XP,
 * blossoms, wardrobe unlocks, or review advances.
 */
export function settleCompletedSession(opts: {
  learning: LearningProgressState;
  companion: CompanionState;
  session: LearningSessionState;
  today?: string;
}): SettleSessionResult {
  const today = opts.today ?? toLocalDayKey();
  const { learning, companion, session } = opts;

  if (learning.settledAttemptIds.includes(session.attemptId)) {
    return {
      nextLearning: learning,
      nextCompanion: companion,
      alreadySettled: true,
      receipt: session.receipt,
      blossomsAdded: [],
      unlockedNow: [],
      shouldAwardLessonActivity: false,
    };
  }

  let curCompanion = companion;
  const nextSignRecords: Record<string, PerSignLearningRecord> = {
    ...learning.signRecords,
  };
  const blossomsAdded: BlossomRecord[] = [];
  const unlockedSet = new Set<string>();
  const enrichedReceipt: SignSessionReceiptItem[] = [];

  for (const item of session.receipt) {
    const key = makeSignKey(session.system, item.signId);
    const prevRec: PerSignLearningRecord = nextSignRecords[key] ?? {
      key,
      system: session.system,
      signId: item.signId,
      status: 'unseen',
      exposureCount: 0,
      independentCount: 0,
      assistedCount: 0,
      delayedRecallCount: 0,
    };

    const existingReview = curCompanion.review[key];
    const wasDue =
      item.wasDueReview ||
      Boolean(existingReview && diffLocalDays(existingReview.dueDay, today) >= 0);

    if (item.outcome === 'independent') {
      const outcome = recordQuizOutcome(curCompanion, {
        system: session.system,
        signId: item.signId,
        correct: true,
        today,
      });
      curCompanion = outcome.nextState;
      if (outcome.blossomAdded) blossomsAdded.push(outcome.blossomAdded);
      for (const u of outcome.unlockedNow) unlockedSet.add(u);

      const updatedReview = curCompanion.review[key];
      const nextIntervalDays = updatedReview
        ? Math.max(0, diffLocalDays(today, updatedReview.dueDay))
        : undefined;
      const isDelayedRecall = Boolean(wasDue && existingReview);

      nextSignRecords[key] = {
        ...prevRec,
        status: isDelayedRecall ? 'delayed-recalled' : 'independent',
        exposureCount: prevRec.exposureCount + (item.observed ? 1 : 0),
        independentCount: prevRec.independentCount + 1,
        delayedRecallCount: prevRec.delayedRecallCount + (isDelayedRecall ? 1 : 0),
        lastPracticedDay: today,
        lastOutcome: 'independent',
        legacyUnverified: undefined,
      };

      enrichedReceipt.push({
        ...item,
        blossomOpened: Boolean(outcome.blossomAdded),
        nextReviewDueDay: updatedReview?.dueDay,
        nextIntervalDays,
      });
    } else if (item.outcome === 'assisted') {
      const outcome = recordQuizOutcome(curCompanion, {
        system: session.system,
        signId: item.signId,
        correct: false,
        today,
      });
      curCompanion = outcome.nextState;
      const updatedReview = curCompanion.review[key];
      const nextIntervalDays = updatedReview
        ? Math.max(0, diffLocalDays(today, updatedReview.dueDay))
        : undefined;

      nextSignRecords[key] = {
        ...prevRec,
        status: 'assisted',
        exposureCount: prevRec.exposureCount + (item.observed ? 1 : 0),
        assistedCount: prevRec.assistedCount + 1,
        lastPracticedDay: today,
        lastOutcome: 'assisted',
        legacyUnverified: undefined,
      };

      enrichedReceipt.push({
        ...item,
        blossomOpened: false,
        nextReviewDueDay: updatedReview?.dueDay,
        nextIntervalDays,
      });
    } else if (item.outcome === 'observed') {
      curCompanion = recordRecentSign(curCompanion, session.system, item.signId);
      const keepStatus: SignMasteryStatus =
        prevRec.status === 'unseen' ? 'observed' : prevRec.status;
      nextSignRecords[key] = {
        ...prevRec,
        status: keepStatus,
        exposureCount: prevRec.exposureCount + 1,
        lastPracticedDay: today,
        lastOutcome: 'observed',
      };
      enrichedReceipt.push({ ...item });
    } else {
      // deferred (never triggers quiz outcome, blossom, or mastery!)
      if (item.deferredReason === 'catalog-removed' && !item.observed) {
        // Do not create phantom unseen sign records for items removed from the catalog.
        enrichedReceipt.push({ ...item });
        continue;
      }
      if (item.observed) {
        curCompanion = recordRecentSign(curCompanion, session.system, item.signId);
      }
      const keepStatus: SignMasteryStatus =
        prevRec.status === 'unseen'
          ? item.observed
            ? 'observed'
            : 'deferred'
          : prevRec.status;
      nextSignRecords[key] = {
        ...prevRec,
        status: keepStatus,
        exposureCount: prevRec.exposureCount + (item.observed ? 1 : 0),
        lastPracticedDay: today,
        lastOutcome: 'deferred',
      };
      enrichedReceipt.push({ ...item });
    }
  }

  const nextActiveAttempt = { ...learning.activeAttempt };
  delete nextActiveAttempt[session.system];

  const nextTrackLessons: Partial<Record<SignSystem, Record<string, TrackLessonActivity>>> = {
    ...learning.trackLessons,
  };
  let shouldAwardLessonActivity = false;

  if (session.kind === 'lesson' && session.lessonId && session.system === 'thsl') {
    const indCount = enrichedReceipt.filter((r) => r.outcome === 'independent').length;
    const astCount = enrichedReceipt.filter((r) => r.outcome === 'assisted').length;
    const obsCount = enrichedReceipt.filter((r) => r.outcome === 'observed').length;
    const defCount = enrichedReceipt.filter((r) => r.outcome === 'deferred').length;
    const hasUsableActivity =
      indCount + astCount + obsCount > 0 || enrichedReceipt.some((r) => r.observed);

    if (hasUsableActivity) {
      const assessedCount = indCount + astCount;
      const kind: TrackLessonActivityKind =
        assessedCount > 0 ? 'assessed' : 'preview-activity';

      const existingBucket = { ...(nextTrackLessons.thsl ?? {}) };
      const existingLesson = existingBucket[session.lessonId];
      existingBucket[session.lessonId] = {
        lessonId: session.lessonId,
        kind:
          existingLesson?.kind === 'assessed' || kind === 'assessed'
            ? 'assessed'
            : kind,
        completedDay: today,
        independentCount: Math.max(existingLesson?.independentCount ?? 0, indCount),
        assistedCount: Math.max(existingLesson?.assistedCount ?? 0, astCount),
        observedCount: Math.max(existingLesson?.observedCount ?? 0, obsCount),
        deferredCount: defCount,
      };
      nextTrackLessons.thsl = existingBucket;
      shouldAwardLessonActivity = true;
    }
  }

  const nextSettled = [...learning.settledAttemptIds, session.attemptId].slice(-1000);

  return {
    nextLearning: {
      ...learning,
      signRecords: nextSignRecords,
      trackLessons: nextTrackLessons,
      activeAttempt: nextActiveAttempt,
      settledAttemptIds: nextSettled,
    },
    nextCompanion: curCompanion,
    alreadySettled: false,
    receipt: enrichedReceipt,
    blossomsAdded,
    unlockedNow: Array.from(unlockedSet),
    shouldAwardLessonActivity,
  };
}
