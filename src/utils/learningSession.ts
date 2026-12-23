import { QuizMediaReadiness, SignEntry, SignSystem } from '../types/sign';
import { DeferralReason, partitionLessonTargets } from './quizEngine';
import { isEligibleForScoredAssessment, resolveSignMedia } from './signMedia';

export type SessionKind = 'lesson' | 'review' | 'scenario';
export type SessionPhase = 'observe' | 'quiz' | 'retry' | 'finished';
export type FirstAttemptOutcome = 'independent' | 'wrong' | 'unsure' | 'hint-revealed';
export type RoundStatus =
  | 'idle'
  | 'wrong'
  | 'unsure'
  | 'hint-revealed'
  | 'correct'
  | 'media-failed';

export type ReceiptOutcome = 'independent' | 'assisted' | 'observed' | 'deferred';

export interface SignSessionReceiptItem {
  signId: string;
  outcome: ReceiptOutcome;
  observed: boolean;
  firstOutcome: FirstAttemptOutcome | null;
  wrongAttempts: number;
  hintUsed: boolean;
  deferredReason: DeferralReason | null;
  wasDueReview: boolean;
  blossomOpened?: boolean;
  nextReviewDueDay?: string;
  nextIntervalDays?: number;
}

export interface PersistedAttemptCheckpoint {
  attemptId: string;
  attemptSeed: string;
  kind: SessionKind;
  system: SignSystem;
  lessonId?: string;
  levelNum?: number;
  lessonMode?: 'learn' | 'dialogue' | 'receptive';
  scenarioId?: string;
  signIds: string[];
  eligibleTargetIds: string[];
  deferredReasons: Record<string, DeferralReason>;
  phase: SessionPhase;
  observeIdx: number;
  quizIdx: number;
  retryQueue: string[];
  retryIdx: number;
  answeredTargetId?: string | null;
  retryLoopsCompleted: number;
  maxRetryLoops: number;
  observedIds: string[];
  firstOutcomes: Record<string, FirstAttemptOutcome>;
  assistedIds: string[];
  resolvedIds: string[];
  wrongCountBySign: Record<string, number>;
  hintUsedBySign: Record<string, boolean>;
  dueTargetIds: string[];
  updatedAt: string;
}

export interface LearningSessionState {
  attemptId: string;
  attemptSeed: string;
  kind: SessionKind;
  system: SignSystem;
  lessonId?: string;
  levelNum?: number;
  lessonMode?: 'learn' | 'dialogue' | 'receptive';
  scenarioId?: string;
  signIds: string[];
  eligibleTargetIds: string[];
  deferredReasons: Record<string, DeferralReason>;
  phase: SessionPhase;
  observeIdx: number;
  quizIdx: number;
  retryQueue: string[];
  retryIdx: number;
  answeredTargetId: string | null;
  retryLoopsCompleted: number;
  maxRetryLoops: number;
  observedIds: string[];
  firstOutcomes: Record<string, FirstAttemptOutcome>;
  assistedIds: string[];
  resolvedIds: string[];
  wrongCountBySign: Record<string, number>;
  hintUsedBySign: Record<string, boolean>;
  dueTargetIds: string[];
  selectedOptionId: string | null;
  roundStatus: RoundStatus;
  roundMediaStatus: QuizMediaReadiness;
  settled: boolean;
  receipt: SignSessionReceiptItem[];
}

function uniqueIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function getActionableRetryQueue(
  retryQueue: readonly string[],
  eligibleTargetIds: readonly string[],
  resolvedIds: readonly string[],
  deferredReasons: Record<string, DeferralReason>,
  excludeId?: string | null
): string[] {
  const eligibleSet = new Set(eligibleTargetIds);
  const resolvedSet = new Set(resolvedIds);
  return uniqueIds(retryQueue).filter(
    (id) =>
      id !== excludeId &&
      eligibleSet.has(id) &&
      !resolvedSet.has(id) &&
      !deferredReasons[id]
  );
}

function findNextNormalQuizIdx(
  eligibleTargetIds: readonly string[],
  startIdx: number,
  resolvedIds: readonly string[],
  deferredReasons: Record<string, DeferralReason>,
  retryQueue: readonly string[]
): number {
  const resolvedSet = new Set(resolvedIds);
  const queuedSet = new Set(retryQueue);
  const clampedStart = Math.max(0, startIdx);
  for (let i = clampedStart; i < eligibleTargetIds.length; i += 1) {
    const id = eligibleTargetIds[i];
    if (!resolvedSet.has(id) && !deferredReasons[id] && !queuedSet.has(id)) {
      return i;
    }
  }
  return -1;
}

function findNextValidObserveIdx(
  signIds: readonly string[],
  startIdx: number,
  deferredReasons: Record<string, DeferralReason>
): number {
  const clampedStart = Math.max(0, startIdx);
  for (let i = clampedStart; i < signIds.length; i += 1) {
    const id = signIds[i];
    if (deferredReasons[id] !== 'catalog-removed') {
      return i;
    }
  }
  return -1;
}

export function getActiveObserveSignId(state: LearningSessionState): string | null {
  if (state.phase !== 'observe') return null;
  const id = state.signIds[state.observeIdx] ?? null;
  if (!id || state.deferredReasons[id] === 'catalog-removed') return null;
  return id;
}

export function getActiveQuizTargetId(state: LearningSessionState): string | null {
  if (
    (state.phase === 'quiz' || state.phase === 'retry') &&
    state.roundStatus === 'correct' &&
    state.answeredTargetId
  ) {
    return state.answeredTargetId;
  }
  if (state.phase === 'quiz') {
    return state.eligibleTargetIds[state.quizIdx] ?? null;
  }
  if (state.phase === 'retry') {
    return state.retryQueue[state.retryIdx] ?? null;
  }
  return null;
}

export function getNextStepAfterCorrect(
  state: LearningSessionState
): 'next-quiz' | 'enter-retry' | 'next-retry' | 'finish' {
  const answered = state.answeredTargetId;
  const remainingRetry = getActionableRetryQueue(
    state.retryQueue,
    state.eligibleTargetIds,
    state.resolvedIds,
    state.deferredReasons,
    answered
  );

  if (state.phase === 'quiz') {
    const nextForward = findNextNormalQuizIdx(
      state.eligibleTargetIds,
      state.quizIdx + 1,
      state.resolvedIds,
      state.deferredReasons,
      remainingRetry
    );
    const nextIdx =
      nextForward >= 0
        ? nextForward
        : findNextNormalQuizIdx(
            state.eligibleTargetIds,
            0,
            state.resolvedIds,
            state.deferredReasons,
            remainingRetry
          );
    if (nextIdx >= 0) return 'next-quiz';
    if (remainingRetry.length > 0 && state.retryLoopsCompleted < state.maxRetryLoops) {
      return 'enter-retry';
    }
    return 'finish';
  }
  if (state.phase === 'retry') {
    return remainingRetry.length > 0 ? 'next-retry' : 'finish';
  }
  return 'finish';
}

export function setQuizMediaState(
  state: LearningSessionState,
  opts: { targetId: string; system: SignSystem; status: QuizMediaReadiness }
): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.system !== opts.system) return state;
  const activeId = getActiveQuizTargetId(state);
  if (!activeId || activeId !== opts.targetId) return state;
  if (state.roundStatus === 'correct') return state;

  const isFailure =
    opts.status === 'error' || opts.status === 'offline' || opts.status === 'timeout';
  const nextRoundStatus: RoundStatus = isFailure
    ? 'media-failed'
    : (opts.status === 'ready' || opts.status === 'loading') &&
        state.roundStatus === 'media-failed'
      ? 'idle'
      : state.roundStatus;

  if (
    state.roundMediaStatus === opts.status &&
    state.roundStatus === nextRoundStatus
  ) {
    return state;
  }

  return {
    ...state,
    roundMediaStatus: opts.status,
    roundStatus: nextRoundStatus,
    selectedOptionId: isFailure || opts.status === 'loading' ? null : state.selectedOptionId,
  };
}

export function buildSessionReceipt(state: LearningSessionState): SignSessionReceiptItem[] {
  const observedSet = new Set(state.observedIds);
  const resolvedSet = new Set(state.resolvedIds);
  const assistedSet = new Set(state.assistedIds);
  const dueSet = new Set(state.dueTargetIds);

  return state.signIds.map((signId) => {
    const observed = observedSet.has(signId);
    const firstOutcome = state.firstOutcomes[signId] ?? null;
    const wrongAttempts = state.wrongCountBySign[signId] ?? 0;
    const hintUsed = Boolean(state.hintUsedBySign[signId]);
    const deferredReason = state.deferredReasons[signId] ?? null;
    const wasDueReview = dueSet.has(signId);

    if (resolvedSet.has(signId)) {
      const isIndependent =
        firstOutcome === 'independent' &&
        !assistedSet.has(signId) &&
        wrongAttempts === 0 &&
        !hintUsed;
      return {
        signId,
        outcome: isIndependent ? 'independent' : 'assisted',
        observed,
        firstOutcome,
        wrongAttempts,
        hintUsed,
        deferredReason: null,
        wasDueReview,
      };
    }

    if (deferredReason) {
      return {
        signId,
        outcome: 'deferred',
        observed,
        firstOutcome,
        wrongAttempts,
        hintUsed,
        deferredReason,
        wasDueReview,
      };
    }

    if (observed) {
      return {
        signId,
        outcome: 'observed',
        observed: true,
        firstOutcome,
        wrongAttempts,
        hintUsed,
        deferredReason: null,
        wasDueReview,
      };
    }

    return {
      signId,
      outcome: 'deferred',
      observed: false,
      firstOutcome,
      wrongAttempts,
      hintUsed,
      deferredReason: 'user-deferred',
      wasDueReview,
    };
  });
}

function finalizeToFinished(state: LearningSessionState): LearningSessionState {
  const finishedState: LearningSessionState = {
    ...state,
    phase: 'finished',
    selectedOptionId: null,
    roundStatus: 'idle',
  };
  return {
    ...finishedState,
    receipt: buildSessionReceipt(finishedState),
  };
}

export function createLearningSession(opts: {
  attemptId?: string;
  attemptSeed: string;
  kind: SessionKind;
  system: SignSystem;
  catalog: SignEntry[];
  signIds: string[];
  lessonId?: string;
  levelNum?: number;
  lessonMode?: 'learn' | 'dialogue' | 'receptive';
  scenarioId?: string;
  dueReviewIds?: string[];
  maxRetryLoops?: number;
}): LearningSessionState {
  const catalogMap = new Map<string, SignEntry>();
  for (const s of opts.catalog) catalogMap.set(s.id, s);

  const distinctInputIds = uniqueIds(opts.signIds);
  const validSigns: SignEntry[] = [];
  const deferredReasons: Record<string, DeferralReason> = {};

  for (const id of distinctInputIds) {
    const found = catalogMap.get(id);
    if (!found) {
      deferredReasons[id] = 'catalog-removed';
    } else {
      validSigns.push(found);
    }
  }

  const attemptId =
    opts.attemptId ??
    `${opts.kind}:${opts.system}:${opts.lessonId ?? opts.scenarioId ?? 'queue'}:${opts.attemptSeed}`;

  const isScenario = opts.kind === 'scenario';
  const isReview = opts.kind === 'review';
  const isReceptive = opts.kind === 'lesson' && opts.lessonMode === 'receptive';

  let eligibleTargetIds: string[] = [];
  if (!isScenario) {
    const partitioned = partitionLessonTargets({
      signs: validSigns,
      catalog: opts.catalog,
      system: opts.system,
      mode: isReview ? 'receptive' : opts.lessonMode,
      seed: opts.attemptSeed,
      optionCount: 4,
    });
    eligibleTargetIds = partitioned.eligibleTargets.map((s) => s.id);
    for (const def of partitioned.deferredItems) {
      deferredReasons[def.sign.id] = def.reason;
    }
  }

  const dueSet = new Set(opts.dueReviewIds ?? (isReview ? distinctInputIds : []));
  const dueTargetIds = distinctInputIds.filter((id) => dueSet.has(id));

  let phase: SessionPhase;
  let initialObserveIdx = 0;
  if (distinctInputIds.length === 0) {
    phase = 'finished';
  } else if (isReview || isReceptive) {
    if (eligibleTargetIds.length > 0) {
      phase = 'quiz';
    } else {
      const firstValidObs = findNextValidObserveIdx(distinctInputIds, 0, deferredReasons);
      if (firstValidObs >= 0) {
        phase = 'observe';
        initialObserveIdx = firstValidObs;
      } else {
        phase = 'finished';
      }
    }
  } else {
    const firstValidObs = findNextValidObserveIdx(distinctInputIds, 0, deferredReasons);
    if (firstValidObs >= 0) {
      phase = 'observe';
      initialObserveIdx = firstValidObs;
    } else if (!isScenario && eligibleTargetIds.length > 0) {
      phase = 'quiz';
    } else {
      phase = 'finished';
    }
  }

  const base: LearningSessionState = {
    attemptId,
    attemptSeed: opts.attemptSeed,
    kind: opts.kind,
    system: opts.system,
    lessonId: opts.lessonId,
    levelNum: opts.levelNum,
    lessonMode: opts.lessonMode,
    scenarioId: opts.scenarioId,
    signIds: distinctInputIds,
    eligibleTargetIds,
    deferredReasons,
    phase,
    observeIdx: initialObserveIdx,
    quizIdx: 0,
    retryQueue: [],
    retryIdx: 0,
    answeredTargetId: null,
    retryLoopsCompleted: 0,
    maxRetryLoops: Math.max(1, opts.maxRetryLoops ?? 2),
    observedIds: [],
    firstOutcomes: {},
    assistedIds: [],
    resolvedIds: [],
    wrongCountBySign: {},
    hintUsedBySign: {},
    dueTargetIds,
    selectedOptionId: null,
    roundStatus: 'idle',
    roundMediaStatus: 'loading',
    settled: false,
    receipt: [],
  };

  if (phase === 'finished') {
    return finalizeToFinished(base);
  }
  return base;
}

export function resumeLearningSession(
  checkpoint: PersistedAttemptCheckpoint,
  opts: {
    catalog: SignEntry[];
    system: SignSystem;
  }
): LearningSessionState | null {
  // Never resume a stale attempt under a different sign system.
  if (checkpoint.system !== opts.system) return null;

  const catalogMap = new Map<string, SignEntry>();
  for (const s of opts.catalog) catalogMap.set(s.id, s);

  const distinctSignIds = uniqueIds(checkpoint.signIds);
  if (distinctSignIds.length === 0) return null;

  const resolvedSet = new Set(uniqueIds(checkpoint.resolvedIds));
  const deferredReasons: Record<string, DeferralReason> = {
    ...checkpoint.deferredReasons,
  };

  // Re-validate eligible targets against current catalog & content trust rules
  const nextEligible: string[] = [];
  for (const id of uniqueIds(checkpoint.eligibleTargetIds)) {
    const entry = catalogMap.get(id);
    if (!entry) {
      if (!resolvedSet.has(id)) deferredReasons[id] = 'catalog-removed';
      continue;
    }
    const media = resolveSignMedia(entry, opts.system);
    if (!media.hasVideo) {
      if (!resolvedSet.has(id)) deferredReasons[id] = 'missing-media';
      continue;
    }
    if (!isEligibleForScoredAssessment(media, 'ready')) {
      if (!resolvedSet.has(id)) deferredReasons[id] = 'pending-review';
      continue;
    }
    nextEligible.push(id);
  }

  for (const id of distinctSignIds) {
    // Always override stale reasons (e.g. 'pending-review') with 'catalog-removed' when the sign is absent from the current catalog.
    if (!catalogMap.has(id) && !resolvedSet.has(id)) {
      deferredReasons[id] = 'catalog-removed';
    }
  }

  const resolvedIds = Array.from(resolvedSet);
  const retryLoopsCompleted = Math.max(0, checkpoint.retryLoopsCompleted || 0);
  const maxRetryLoops = Math.max(1, checkpoint.maxRetryLoops || 2);
  const nextRetryQueue = getActionableRetryQueue(
    checkpoint.retryQueue,
    nextEligible,
    resolvedIds,
    deferredReasons
  );

  let phase = checkpoint.phase;
  let observeIdx = Math.max(0, Math.min(checkpoint.observeIdx, distinctSignIds.length - 1));
  let quizIdx = Math.max(
    0,
    Math.min(checkpoint.quizIdx, Math.max(0, nextEligible.length - 1))
  );
  let retryIdx = Math.max(
    0,
    Math.min(checkpoint.retryIdx, Math.max(0, nextRetryQueue.length - 1))
  );

  const transitionToNextQuizOrRetryOrFinish = () => {
    const nextNormal =
      checkpoint.kind !== 'scenario'
        ? findNextNormalQuizIdx(
            nextEligible,
            0,
            resolvedIds,
            deferredReasons,
            nextRetryQueue
          )
        : -1;
    if (nextNormal >= 0) {
      phase = 'quiz';
      quizIdx = nextNormal;
    } else if (nextRetryQueue.length > 0 && retryLoopsCompleted < maxRetryLoops) {
      phase = 'retry';
      retryIdx = 0;
    } else {
      phase = 'finished';
    }
  };

  if (phase === 'observe') {
    const validObsIdx = findNextValidObserveIdx(distinctSignIds, observeIdx, deferredReasons);
    if (validObsIdx >= 0) {
      observeIdx = validObsIdx;
    } else {
      transitionToNextQuizOrRetryOrFinish();
    }
  } else if (phase === 'quiz') {
    const currentId = nextEligible[quizIdx];
    const currentQueued = currentId ? nextRetryQueue.includes(currentId) : false;
    const currentActionable = Boolean(
      currentId &&
        !resolvedSet.has(currentId) &&
        !deferredReasons[currentId] &&
        !currentQueued
    );
    if (!currentActionable) {
      // Strictly exclude resolved, deferred, AND queued retry targets from normal quiz selection.
      const nextForward = findNextNormalQuizIdx(
        nextEligible,
        quizIdx + 1,
        resolvedIds,
        deferredReasons,
        nextRetryQueue
      );
      const nextNormal =
        nextForward >= 0
          ? nextForward
          : findNextNormalQuizIdx(
              nextEligible,
              0,
              resolvedIds,
              deferredReasons,
              nextRetryQueue
            );
      if (nextNormal >= 0) {
        quizIdx = nextNormal;
      } else if (nextRetryQueue.length > 0 && retryLoopsCompleted < maxRetryLoops) {
        phase = 'retry';
        retryIdx = 0;
      } else {
        phase = 'finished';
      }
    }
  } else if (phase === 'retry') {
    if (nextRetryQueue.length === 0 || retryLoopsCompleted >= maxRetryLoops) {
      phase = 'finished';
    } else {
      retryIdx = Math.min(retryIdx, nextRetryQueue.length - 1);
    }
  }

  // Filter out any unseen removed IDs from observedIds only? Keep legitimate prior observedIds; never add removed IDs.
  const observedIds = uniqueIds(checkpoint.observedIds);

  const state: LearningSessionState = {
    attemptId: checkpoint.attemptId,
    attemptSeed: checkpoint.attemptSeed,
    kind: checkpoint.kind,
    system: checkpoint.system,
    lessonId: checkpoint.lessonId,
    levelNum: checkpoint.levelNum,
    lessonMode: checkpoint.lessonMode,
    scenarioId: checkpoint.scenarioId,
    signIds: distinctSignIds,
    eligibleTargetIds: nextEligible,
    deferredReasons,
    phase,
    observeIdx,
    quizIdx,
    retryQueue: nextRetryQueue,
    retryIdx,
    answeredTargetId: null,
    retryLoopsCompleted,
    maxRetryLoops,
    observedIds,
    firstOutcomes: { ...checkpoint.firstOutcomes },
    assistedIds: uniqueIds(checkpoint.assistedIds),
    resolvedIds,
    wrongCountBySign: { ...checkpoint.wrongCountBySign },
    hintUsedBySign: { ...checkpoint.hintUsedBySign },
    dueTargetIds: uniqueIds(checkpoint.dueTargetIds),
    selectedOptionId: null,
    roundStatus: 'idle',
    roundMediaStatus: 'loading',
    settled: false,
    receipt: [],
  };

  if (state.phase === 'finished') {
    return finalizeToFinished(state);
  }
  return state;
}

export function serializeAttemptCheckpoint(
  state: LearningSessionState,
  updatedAt: string = new Date().toISOString()
): PersistedAttemptCheckpoint {
  return {
    attemptId: state.attemptId,
    attemptSeed: state.attemptSeed,
    kind: state.kind,
    system: state.system,
    lessonId: state.lessonId,
    levelNum: state.levelNum,
    lessonMode: state.lessonMode,
    scenarioId: state.scenarioId,
    signIds: [...state.signIds],
    eligibleTargetIds: [...state.eligibleTargetIds],
    deferredReasons: { ...state.deferredReasons },
    phase: state.phase,
    observeIdx: state.observeIdx,
    quizIdx: state.quizIdx,
    retryQueue: [...state.retryQueue],
    retryIdx: state.retryIdx,
    answeredTargetId: state.answeredTargetId,
    retryLoopsCompleted: state.retryLoopsCompleted,
    maxRetryLoops: state.maxRetryLoops,
    observedIds: [...state.observedIds],
    firstOutcomes: { ...state.firstOutcomes },
    assistedIds: [...state.assistedIds],
    resolvedIds: [...state.resolvedIds],
    wrongCountBySign: { ...state.wrongCountBySign },
    hintUsedBySign: { ...state.hintUsedBySign },
    dueTargetIds: [...state.dueTargetIds],
    updatedAt,
  };
}

export function advanceObservation(state: LearningSessionState): LearningSessionState {
  if (state.settled || state.phase !== 'observe') return state;
  const currentId = state.signIds[state.observeIdx];
  const canRecordObserved =
    Boolean(currentId) && state.deferredReasons[currentId] !== 'catalog-removed';
  const observedIds =
    canRecordObserved && !state.observedIds.includes(currentId)
      ? [...state.observedIds, currentId]
      : state.observedIds;

  const nextValidObs = findNextValidObserveIdx(
    state.signIds,
    state.observeIdx + 1,
    state.deferredReasons
  );
  if (nextValidObs >= 0) {
    return {
      ...state,
      observedIds,
      observeIdx: nextValidObs,
    };
  }

  // Observation complete: advance to next actionable quiz target, retry queue, or finish cleanly.
  if (state.kind !== 'scenario') {
    const actionableRetry = getActionableRetryQueue(
      state.retryQueue,
      state.eligibleTargetIds,
      state.resolvedIds,
      state.deferredReasons
    );
    const nextQuizIdx = findNextNormalQuizIdx(
      state.eligibleTargetIds,
      0,
      state.resolvedIds,
      state.deferredReasons,
      actionableRetry
    );
    if (nextQuizIdx >= 0) {
      return {
        ...state,
        observedIds,
        retryQueue: actionableRetry,
        phase: 'quiz',
        quizIdx: nextQuizIdx,
        answeredTargetId: null,
        selectedOptionId: null,
        roundStatus: 'idle',
        roundMediaStatus: 'loading',
      };
    }
    if (actionableRetry.length > 0 && state.retryLoopsCompleted < state.maxRetryLoops) {
      return {
        ...state,
        observedIds,
        retryQueue: actionableRetry,
        phase: 'retry',
        retryIdx: 0,
        answeredTargetId: null,
        selectedOptionId: null,
        roundStatus: 'idle',
        roundMediaStatus: 'loading',
      };
    }
  }

  return finalizeToFinished({
    ...state,
    observedIds,
  });
}

export function selectQuizOption(
  state: LearningSessionState,
  optionId: string
): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundMediaStatus !== 'ready') return state;
  if (state.roundStatus === 'correct' || state.roundStatus === 'media-failed') return state;
  return {
    ...state,
    selectedOptionId: optionId,
    roundStatus:
      state.roundStatus === 'wrong' ||
      state.roundStatus === 'unsure' ||
      state.roundStatus === 'hint-revealed'
        ? 'idle'
        : state.roundStatus,
  };
}

export function submitQuizAnswer(
  state: LearningSessionState,
  activeTargetId?: string
): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundMediaStatus !== 'ready') return state;
  if (state.roundStatus !== 'idle') return state;
  if (!state.selectedOptionId) return state;

  const targetId = activeTargetId ?? getActiveQuizTargetId(state);
  if (!targetId) return state;

  const alreadyResolved = state.resolvedIds.includes(targetId);
  if (alreadyResolved) return state;

  if (state.selectedOptionId === targetId) {
    const firstOutcomes = state.firstOutcomes[targetId]
      ? state.firstOutcomes
      : { ...state.firstOutcomes, [targetId]: 'independent' as FirstAttemptOutcome };
    // Preserve retryQueue & retryIdx intact during correct feedback so active target never shifts or turns blank!
    return {
      ...state,
      firstOutcomes,
      resolvedIds: [...state.resolvedIds, targetId],
      answeredTargetId: targetId,
      roundStatus: 'correct',
    };
  }

  const firstOutcomes = state.firstOutcomes[targetId]
    ? state.firstOutcomes
    : { ...state.firstOutcomes, [targetId]: 'wrong' as FirstAttemptOutcome };
  const assistedIds = state.assistedIds.includes(targetId)
    ? state.assistedIds
    : [...state.assistedIds, targetId];
  const prevWrong = state.wrongCountBySign[targetId] ?? 0;

  return {
    ...state,
    firstOutcomes,
    assistedIds,
    wrongCountBySign: {
      ...state.wrongCountBySign,
      [targetId]: prevWrong + 1,
    },
    roundStatus: 'wrong',
  };
}

export function markUnsure(
  state: LearningSessionState,
  activeTargetId?: string
): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundStatus === 'correct' || state.roundStatus === 'media-failed') return state;

  const targetId = activeTargetId ?? getActiveQuizTargetId(state);
  if (!targetId) return state;

  const firstOutcomes = state.firstOutcomes[targetId]
    ? state.firstOutcomes
    : { ...state.firstOutcomes, [targetId]: 'unsure' as FirstAttemptOutcome };
  const assistedIds = state.assistedIds.includes(targetId)
    ? state.assistedIds
    : [...state.assistedIds, targetId];

  return {
    ...state,
    firstOutcomes,
    assistedIds,
    selectedOptionId: null,
    roundStatus: 'unsure',
  };
}

export function revealAnswerHint(
  state: LearningSessionState,
  activeTargetId?: string
): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundStatus === 'correct' || state.roundStatus === 'media-failed') return state;

  const targetId = activeTargetId ?? getActiveQuizTargetId(state);
  if (!targetId) return state;

  const firstOutcomes = state.firstOutcomes[targetId]
    ? state.firstOutcomes
    : { ...state.firstOutcomes, [targetId]: 'hint-revealed' as FirstAttemptOutcome };
  const assistedIds = state.assistedIds.includes(targetId)
    ? state.assistedIds
    : [...state.assistedIds, targetId];

  return {
    ...state,
    firstOutcomes,
    assistedIds,
    hintUsedBySign: { ...state.hintUsedBySign, [targetId]: true },
    roundStatus: 'hint-revealed',
  };
}

export function retryCurrentQuestion(state: LearningSessionState): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundStatus === 'correct' || state.roundStatus === 'media-failed') return state;
  return {
    ...state,
    selectedOptionId: null,
    roundStatus: 'idle',
  };
}

export function handleQuizMediaError(state: LearningSessionState): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundStatus === 'correct') return state;
  return {
    ...state,
    selectedOptionId: null,
    roundStatus: 'media-failed',
    roundMediaStatus: 'error',
  };
}

export function handleQuizMediaRecovered(state: LearningSessionState): LearningSessionState {
  if (state.settled) return state;
  if (state.roundStatus !== 'media-failed') return state;
  return {
    ...state,
    roundStatus: 'idle',
    roundMediaStatus: 'ready',
  };
}

export function queueCurrentForRetry(state: LearningSessionState): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz') return state;
  const targetId = getActiveQuizTargetId(state);
  if (!targetId) return state;
  if (state.retryLoopsCompleted >= state.maxRetryLoops) {
    return deferCurrentTarget(state, 'retry-cap-reached');
  }

  const nextRetryQueue = getActionableRetryQueue(
    state.retryQueue.includes(targetId) ? state.retryQueue : [...state.retryQueue, targetId],
    state.eligibleTargetIds,
    state.resolvedIds,
    state.deferredReasons
  );

  const nextForward = findNextNormalQuizIdx(
    state.eligibleTargetIds,
    state.quizIdx + 1,
    state.resolvedIds,
    state.deferredReasons,
    nextRetryQueue
  );
  const nextQuizIdx =
    nextForward >= 0
      ? nextForward
      : findNextNormalQuizIdx(
          state.eligibleTargetIds,
          0,
          state.resolvedIds,
          state.deferredReasons,
          nextRetryQueue
        );

  if (nextQuizIdx >= 0) {
    return {
      ...state,
      retryQueue: nextRetryQueue,
      quizIdx: nextQuizIdx,
      answeredTargetId: null,
      selectedOptionId: null,
      roundStatus: 'idle',
      roundMediaStatus: 'loading',
    };
  }

  if (nextRetryQueue.length > 0) {
    return {
      ...state,
      retryQueue: nextRetryQueue,
      phase: 'retry',
      retryIdx: 0,
      answeredTargetId: null,
      selectedOptionId: null,
      roundStatus: 'idle',
      roundMediaStatus: 'loading',
    };
  }

  return finalizeToFinished({
    ...state,
    retryQueue: [],
    answeredTargetId: null,
  });
}

export function deferCurrentTarget(
  state: LearningSessionState,
  reason: DeferralReason = 'user-deferred'
): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;

  const targetId = getActiveQuizTargetId(state);
  if (!targetId) return state;

  const deferredReasons = { ...state.deferredReasons, [targetId]: reason };
  const remainingRetry = getActionableRetryQueue(
    state.retryQueue,
    state.eligibleTargetIds,
    state.resolvedIds,
    deferredReasons,
    targetId
  );

  if (state.phase === 'quiz') {
    const nextForward = findNextNormalQuizIdx(
      state.eligibleTargetIds,
      state.quizIdx + 1,
      state.resolvedIds,
      deferredReasons,
      remainingRetry
    );
    const nextQuizIdx =
      nextForward >= 0
        ? nextForward
        : findNextNormalQuizIdx(
            state.eligibleTargetIds,
            0,
            state.resolvedIds,
            deferredReasons,
            remainingRetry
          );
    if (nextQuizIdx >= 0) {
      return {
        ...state,
        deferredReasons,
        retryQueue: remainingRetry,
        quizIdx: nextQuizIdx,
        answeredTargetId: null,
        selectedOptionId: null,
        roundStatus: 'idle',
        roundMediaStatus: 'loading',
      };
    }
    if (remainingRetry.length > 0 && state.retryLoopsCompleted < state.maxRetryLoops) {
      return {
        ...state,
        deferredReasons,
        retryQueue: remainingRetry,
        phase: 'retry',
        retryIdx: 0,
        answeredTargetId: null,
        selectedOptionId: null,
        roundStatus: 'idle',
        roundMediaStatus: 'loading',
      };
    }
    return finalizeToFinished({
      ...state,
      deferredReasons,
      retryQueue: remainingRetry,
      answeredTargetId: null,
    });
  }

  // phase === 'retry'
  if (remainingRetry.length === 0) {
    return finalizeToFinished({
      ...state,
      deferredReasons,
      retryQueue: remainingRetry,
      answeredTargetId: null,
    });
  }
  const nextRetryIdx = Math.min(state.retryIdx, remainingRetry.length - 1);
  return {
    ...state,
    deferredReasons,
    retryQueue: remainingRetry,
    retryIdx: nextRetryIdx,
    answeredTargetId: null,
    selectedOptionId: null,
    roundStatus: 'idle',
    roundMediaStatus: 'loading',
  };
}

export function advanceAfterQuiz(state: LearningSessionState): LearningSessionState {
  if (state.settled) return state;
  if (state.phase !== 'quiz' && state.phase !== 'retry') return state;
  if (state.roundStatus !== 'correct') return state;

  // Consume answeredTargetId from retryQueue exactly once when user explicitly advances.
  const answered = state.answeredTargetId;
  const remainingRetry = getActionableRetryQueue(
    state.retryQueue,
    state.eligibleTargetIds,
    state.resolvedIds,
    state.deferredReasons,
    answered
  );

  if (state.phase === 'quiz') {
    const nextForward = findNextNormalQuizIdx(
      state.eligibleTargetIds,
      state.quizIdx + 1,
      state.resolvedIds,
      state.deferredReasons,
      remainingRetry
    );
    const nextQuizIdx =
      nextForward >= 0
        ? nextForward
        : findNextNormalQuizIdx(
            state.eligibleTargetIds,
            0,
            state.resolvedIds,
            state.deferredReasons,
            remainingRetry
          );
    if (nextQuizIdx >= 0) {
      return {
        ...state,
        retryQueue: remainingRetry,
        quizIdx: nextQuizIdx,
        answeredTargetId: null,
        selectedOptionId: null,
        roundStatus: 'idle',
        roundMediaStatus: 'loading',
      };
    }
    if (remainingRetry.length > 0 && state.retryLoopsCompleted < state.maxRetryLoops) {
      return {
        ...state,
        retryQueue: remainingRetry,
        phase: 'retry',
        retryIdx: 0,
        answeredTargetId: null,
        selectedOptionId: null,
        roundStatus: 'idle',
        roundMediaStatus: 'loading',
      };
    }
    return finalizeToFinished({
      ...state,
      retryQueue: remainingRetry,
      answeredTargetId: null,
    });
  }

  // phase === 'retry'
  if (remainingRetry.length > 0) {
    return {
      ...state,
      retryQueue: remainingRetry,
      retryIdx: 0,
      answeredTargetId: null,
      selectedOptionId: null,
      roundStatus: 'idle',
      roundMediaStatus: 'loading',
    };
  }

  return finalizeToFinished({
    ...state,
    retryQueue: [],
    retryIdx: 0,
    retryLoopsCompleted: state.retryLoopsCompleted + 1,
    answeredTargetId: null,
  });
}

export function markSessionSettled(
  state: LearningSessionState,
  receiptOverride?: SignSessionReceiptItem[]
): LearningSessionState {
  return {
    ...state,
    settled: true,
    phase: 'finished',
    receipt: receiptOverride ?? state.receipt,
  };
}
