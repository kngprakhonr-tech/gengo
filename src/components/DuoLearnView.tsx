import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  List,
  Lock,
  Map as MapIcon,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import {
  CURRICULUM_LEVELS,
  CurriculumLevel,
  findDemonstratedAlternativeLesson,
  findLessonById,
  findNextLesson,
  LESSON_TITLES_EN,
  LEVEL_TITLES_EN,
  SCENARIO_PACKS,
  ScenarioPack,
  SubLessonNode,
  summarizeLessonContentTrust,
  TOTAL_LESSONS_COUNT,
  WORLD_BIOMES_EN,
  WORLD_BIOMES_TH,
} from '../data/curriculum';
import { SIGN_ENTRIES } from '../data/signData';
import { CompanionState, selectDueReviews, WARDROBE_ITEMS, WardrobeSlot } from '../state/companionStore';
import {
  createDefaultLearningState,
  getAssessedSummaryForSystem,
  LearningProgressState,
  SettleSessionResult,
} from '../state/learningStore';
import {
  LessonReturnContext,
  PracticeLaunchContext,
  SignEntry,
  SignSystem,
  UiLanguage,
} from '../types/sign';
import { getUiCopy } from '../utils/i18n';
import {
  advanceAfterQuiz,
  advanceObservation,
  createLearningSession,
  deferCurrentTarget,
  getActiveObserveSignId,
  getActiveQuizTargetId,
  getNextStepAfterCorrect,
  LearningSessionState,
  markSessionSettled,
  markUnsure,
  PersistedAttemptCheckpoint,
  queueCurrentForRetry,
  resumeLearningSession,
  retryCurrentQuestion,
  revealAnswerHint,
  selectQuizOption,
  serializeAttemptCheckpoint,
  setQuizMediaState,
  submitQuizAnswer,
} from '../utils/learningSession';
import { buildQuizRound } from '../utils/quizEngine';
import { makeSignKey } from '../utils/searchSigns';
import {
  getSignPrimaryLabel,
  getSignSecondaryLabel,
  resolveSignMedia,
} from '../utils/signMedia';
import { playCorrect, playTap, playWin, playWrong } from '../utils/soundFx';
import { ActiveStudySource } from '../utils/studyTimePolicy';
import { ActionButton } from './ActionButton';
import { ChoiceGroup } from './ChoiceGroup';
import { FrogSticker } from './FrogSticker';
import { SessionReceipt } from './SessionReceipt';
import { SignStage } from './SignStage';

const WorldSceneOverlay = React.lazy(() =>
  import('./WorldSceneOverlay').then((m) => ({ default: m.WorldSceneOverlay }))
);

export { CURRICULUM_LEVELS, TOTAL_LESSONS_COUNT };
export type { CurriculumLevel, SubLessonNode };

const EMPTY_LEARNING_STATE = createDefaultLearningState();

export interface LessonCompletionOutcome {
  firstTime: boolean;
  unlockedNow: string[];
  worldCompletedLevel: number | null;
  unlockedBackdropId: string | null;
}

export interface ChestClaimOutcome {
  claimed: boolean;
  bonusGems: number;
  unlockedNow: string[];
}

interface DuoLearnViewProps {
  signSystem: SignSystem;
  uiLanguage: UiLanguage;
  onChangeSignSystem: (next: SignSystem) => void;
  completedLessons: string[];
  claimedChests: number[];
  dailyGoalMinutes: 2 | 5 | 10;
  todayStudySeconds: number;
  defaultSlowVideo: boolean;
  reducedMotion: boolean;
  companion: CompanionState;
  learningState?: LearningProgressState;
  signEntries?: SignEntry[];
  qaSeedOverride?: string;
  initialLevelOverride?: number;
  expandedLevel?: number;
  onExpandedLevelChange?: (lvl: number) => void;
  triggerReviewNonce?: number;
  onCompleteLesson: (lessonId: string, xp: number, gems: number) => LessonCompletionOutcome;
  onClaimChest: (level: number, gems: number) => ChestClaimOutcome;
  onToggleSaveSign: (system: SignSystem, signId: string) => void;
  onSettleSession?: (session: LearningSessionState) => SettleSessionResult;
  onSaveAttemptCheckpoint?: (
    system: SignSystem,
    checkpoint: PersistedAttemptCheckpoint | null
  ) => void;
  onSaveResume: (system: SignSystem, lessonId: string, signId: string, stepIdx: number) => void;
  onClearResume: (system: SignSystem) => void;
  onGoToPractice: (ctx: PracticeLaunchContext) => void;
  onOpenSavedDictionary: () => void;
  onOpenSignInDictionary?: (signId: string, system: SignSystem) => void;
  onOpenPond?: () => void;
  onOpenWardrobe?: (initialSlot?: WardrobeSlot) => void;
  onImmersiveChange?: (immersive: boolean) => void;
  onStudyActivityChange?: (source: ActiveStudySource) => void;
  pendingLessonReturn?: (LessonReturnContext & { nonce: number }) | null;
  onConsumeLessonReturn?: () => void;
  /** @deprecated Hearts are preserved in storage only; never penalized during learning. */
  hearts?: number;
  /** @deprecated Hearts are no longer deducted during quiz answers. */
  onLoseHeart?: () => void;
}

export const DuoLearnView: React.FC<DuoLearnViewProps> = ({
  signSystem,
  uiLanguage,
  onChangeSignSystem,
  completedLessons,
  claimedChests,
  dailyGoalMinutes,
  todayStudySeconds,
  defaultSlowVideo,
  reducedMotion,
  companion,
  learningState,
  signEntries = SIGN_ENTRIES,
  qaSeedOverride,
  initialLevelOverride,
  expandedLevel: controlledExpandedLevel,
  onExpandedLevelChange,
  triggerReviewNonce = 0,
  onCompleteLesson,
  onClaimChest,
  onToggleSaveSign,
  onSettleSession,
  onSaveAttemptCheckpoint,
  onSaveResume,
  onClearResume,
  onGoToPractice,
  onOpenSavedDictionary,
  onOpenSignInDictionary,
  onOpenPond,
  onOpenWardrobe,
  onImmersiveChange,
  onStudyActivityChange,
  pendingLessonReturn = null,
  onConsumeLessonReturn,
}) => {
  const copy = getUiCopy(uiLanguage);
  const isEn = uiLanguage === 'en';
  const effectiveLearning = learningState ?? EMPTY_LEARNING_STATE;

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    signEntries.forEach((s) => m.set(s.id, s));
    return m;
  }, [signEntries]);

  const validSignIds = useMemo(
    () => new Set(signEntries.map((s) => s.id)),
    [signEntries]
  );

  // Separate assessed per-language progress from legacy/global activity
  const isDraftBrowse = signSystem === 'isl';
  const trackSummary = useMemo(
    () => getAssessedSummaryForSystem(effectiveLearning, signSystem),
    [effectiveLearning, signSystem]
  );
  const displayedCompletedLessons = useMemo(() => {
    if (isDraftBrowse) return [] as string[];
    const merged = new Set([
      ...completedLessons,
      ...trackSummary.completedTrackLessons,
    ]);
    return Array.from(merged);
  }, [isDraftBrowse, completedLessons, trackSummary.completedTrackLessons]);

  const dueReviews = useMemo(() => {
    if (isDraftBrowse) return [];
    return selectDueReviews(companion, signSystem, validSignIds);
  }, [isDraftBrowse, companion, signSystem, validSignIds]);

  const hasAssistedDue = useMemo(
    () => dueReviews.some((d) => d.record.missed),
    [dueReviews]
  );

  const savedInSystem = useMemo(
    () => companion.saved.filter((k) => k.startsWith(`${signSystem}:`)),
    [companion.saved, signSystem]
  );

  const latestTarget = useMemo(() => {
    for (const lvl of CURRICULUM_LEVELS) {
      for (const lesson of lvl.lessons) {
        if (!displayedCompletedLessons.includes(lesson.id)) {
          return { level: lvl, lesson };
        }
      }
    }
    const lastLvl = CURRICULUM_LEVELS[CURRICULUM_LEVELS.length - 1];
    return { level: lastLvl, lesson: lastLvl.lessons[lastLvl.lessons.length - 1] };
  }, [displayedCompletedLessons]);

  const persistedAttempt = effectiveLearning.activeAttempt[signSystem] ?? null;
  const resumableAttemptMeta = useMemo(() => {
    if (!persistedAttempt || persistedAttempt.system !== signSystem) return null;
    if (persistedAttempt.phase === 'finished') return null;
    if (persistedAttempt.kind === 'lesson' && persistedAttempt.lessonId) {
      const found = findLessonById(persistedAttempt.lessonId);
      if (found) return { kind: 'lesson' as const, level: found.level, lesson: found.lesson, checkpoint: persistedAttempt };
    }
    if (persistedAttempt.kind === 'review') {
      return { kind: 'review' as const, checkpoint: persistedAttempt };
    }
    if (persistedAttempt.kind === 'scenario' && persistedAttempt.scenarioId) {
      const pack = SCENARIO_PACKS.find((p) => p.id === persistedAttempt.scenarioId);
      if (pack) return { kind: 'scenario' as const, pack, checkpoint: persistedAttempt };
    }
    return null;
  }, [persistedAttempt, signSystem]);

  const allowLegacyCompanionResume = !effectiveLearning.legacyImportSuppressed;
  const resumeCheckpoint =
    !isDraftBrowse && allowLegacyCompanionResume
      ? companion.resume[signSystem]
      : undefined;
  const resumeLessonNode = useMemo(() => {
    if (!resumeCheckpoint) return null;
    const found = findLessonById(resumeCheckpoint.lessonId);
    if (!found) return null;
    return { level: found.level, lesson: found.lesson, stepIdx: resumeCheckpoint.stepIdx };
  }, [resumeCheckpoint]);

  const heroLevel =
    resumableAttemptMeta?.kind === 'lesson'
      ? resumableAttemptMeta.level
      : resumeLessonNode?.level ?? latestTarget.level;
  const heroLesson =
    resumableAttemptMeta?.kind === 'lesson'
      ? resumableAttemptMeta.lesson
      : resumeLessonNode?.lesson ?? latestTarget.lesson;

  const [uncontrolledExpandedLevel, setUncontrolledExpandedLevel] = useState<number>(
    initialLevelOverride ?? heroLevel.level
  );
  const expandedLevel = controlledExpandedLevel ?? uncontrolledExpandedLevel;
  const setExpandedLevel = (lvl: number) => {
    setUncontrolledExpandedLevel(lvl);
    onExpandedLevelChange?.(lvl);
  };
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [selectedInspectorLessonId, setSelectedInspectorLessonId] = useState<string>(
    heroLesson.id
  );

  // Sync local lesson selection/expansion if an explicit progress reset occurred while mounted
  const lastResetAtRef = useRef<string | null | undefined>(effectiveLearning.resetAt);
  useEffect(() => {
    if (effectiveLearning.resetAt && effectiveLearning.resetAt !== lastResetAtRef.current) {
      lastResetAtRef.current = effectiveLearning.resetAt;
      setSelectedInspectorLessonId(heroLesson.id);
      setUncontrolledExpandedLevel(heroLevel.level);
      setSession(null);
      onImmersiveChange?.(false);
    }
  }, [effectiveLearning.resetAt, heroLesson.id, heroLevel.level, onImmersiveChange]);

  // Active Learning Session State Machine
  const [session, setSession] = useState<LearningSessionState | null>(null);
  const sessionRef = useRef<LearningSessionState | null>(session);
  sessionRef.current = session;
  const [slowMode, setSlowMode] = useState<boolean>(defaultSlowVideo);
  const [replayToken, setReplayToken] = useState(0);
  const [mediaReloadToken, setMediaReloadToken] = useState(0);
  const [showGuidance, setShowGuidance] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [celebrationSkipped, setCelebrationSkipped] = useState(false);
  const [sessionCompletedFirstTime, setSessionCompletedFirstTime] = useState(false);
  const [sessionUnlockedIds, setSessionUnlockedIds] = useState<string[]>([]);
  const [sessionBlossomLabels, setSessionBlossomLabels] = useState<string[]>([]);
  const [sessionWorldBackdropId, setSessionWorldBackdropId] = useState<string | null>(null);
  const [sessionWorldCompletedLvl, setSessionWorldCompletedLvl] = useState<number | null>(null);
  const [chestCelebration, setChestCelebration] = useState<{
    level: number;
    gems: number;
    unlockedIds: string[];
  } | null>(null);
  const [recentCompletedNode, setRecentCompletedNode] = useState<{
    level: number;
    index: number;
  } | null>(null);
  const [pendingMapHop, setPendingMapHop] = useState<{
    level: number;
    fromNodeId: string;
    toKind: 'node' | 'chest' | 'world-done';
    toNodeId?: string;
    nonce: number;
  } | null>(null);
  const [activeHopTarget, setActiveHopTarget] = useState<string | null>(null);

  const sessionBody = useRef<HTMLDivElement>(null);
  const settlingAttemptIdRef = useRef<string | null>(null);
  const hopNonceRef = useRef(0);
  const levelMapRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const nodeBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const chestBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const hopSpriteRef = useRef<HTMLDivElement | null>(null);
  const hopShadowRef = useRef<HTMLDivElement | null>(null);
  const chestTimerRef = useRef<number | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const sessionDialogRef = useRef<HTMLDivElement | null>(null);
  const sessionCloseRef = useRef<HTMLButtonElement | null>(null);
  const levelRefs = useRef<Record<number, HTMLElement | null>>({});

  useEffect(() => {
    return () => {
      if (chestTimerRef.current !== null) {
        window.clearTimeout(chestTimerRef.current);
      }
    };
  }, []);

  // Report deliberate study activity accurately to App's foreground timer
  useEffect(() => {
    if (!onStudyActivityChange) return;
    if (!session || session.phase === 'finished') {
      onStudyActivityChange('none');
      return;
    }
    if (session.kind === 'scenario') {
      onStudyActivityChange('scenario-observe');
    } else if (session.kind === 'review') {
      onStudyActivityChange('review-quiz');
    } else if (session.phase === 'observe') {
      onStudyActivityChange('lesson-observe');
    } else {
      onStudyActivityChange('lesson-quiz');
    }
  }, [session, onStudyActivityChange]);

  useEffect(() => {
    return () => {
      onStudyActivityChange?.('none');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close stale session safely if user switches sign system externally
  useEffect(() => {
    if (session && session.system !== signSystem) {
      setSession(null);
      onImmersiveChange?.(false);
    }
  }, [signSystem, session, onImmersiveChange]);

  const activeObserveId = session ? getActiveObserveSignId(session) : null;
  const activeQuizId = session ? getActiveQuizTargetId(session) : null;

  useEffect(() => {
    if (sessionBody.current) sessionBody.current.scrollTop = 0;
  }, [session?.phase, session?.observeIdx, session?.quizIdx, session?.retryIdx]);

  useEffect(() => {
    if (initialLevelOverride) {
      setExpandedLevel(initialLevelOverride);
    }
  }, [initialLevelOverride]);

  const lessonTitleFor = (node: SubLessonNode) =>
    isEn ? LESSON_TITLES_EN[node.id] ?? node.title : node.title;

  const levelTitleFor = (lvl: CurriculumLevel) =>
    isEn ? LEVEL_TITLES_EN[lvl.level] ?? lvl.title : lvl.title;

  const biomeNameFor = (levelNum: number) =>
    isEn ? WORLD_BIOMES_EN[levelNum] ?? '' : WORLD_BIOMES_TH[levelNum] ?? '';

  const resetSessionUiFlags = () => {
    setSlowMode(defaultSlowVideo);
    setReplayToken(0);
    setMediaReloadToken(0);
    setShowGuidance(false);
    setSpeechNotice(null);
    setCelebrationSkipped(false);
    setSessionCompletedFirstTime(false);
    setSessionUnlockedIds([]);
    setSessionBlossomLabels([]);
    setSessionWorldBackdropId(null);
    setSessionWorldCompletedLvl(null);
    settlingAttemptIdRef.current = null;
  };

  const persistCheckpointFor = useCallback(
    (next: LearningSessionState) => {
      if (next.phase === 'finished' || next.settled) {
        onSaveAttemptCheckpoint?.(next.system, null);
        return;
      }
      onSaveAttemptCheckpoint?.(next.system, serializeAttemptCheckpoint(next));
    },
    [onSaveAttemptCheckpoint]
  );

  const settleSessionOnce = useCallback(
    (finishedState: LearningSessionState) => {
      if (finishedState.settled) return finishedState;
      if (settlingAttemptIdRef.current === finishedState.attemptId) {
        return markSessionSettled(finishedState);
      }
      settlingAttemptIdRef.current = finishedState.attemptId;
      playWin();

      let nextState = finishedState;
      if (onSettleSession) {
        const res = onSettleSession(finishedState);
        nextState = markSessionSettled(finishedState, res.receipt);
        setSessionBlossomLabels(
          res.blossomsAdded.map((b) => {
            const entry = signMap.get(b.signId);
            return entry ? getSignPrimaryLabel(entry, b.system) : b.signId;
          })
        );
        if (res.unlockedNow.length > 0) {
          setSessionUnlockedIds((prev) =>
            Array.from(new Set([...prev, ...res.unlockedNow]))
          );
        }
        if (
          res.shouldAwardLessonActivity &&
          finishedState.kind === 'lesson' &&
          finishedState.lessonId &&
          finishedState.system === 'thsl'
        ) {
          const found = findLessonById(finishedState.lessonId);
          if (found) {
            const outcome = onCompleteLesson(
              found.lesson.id,
              found.lesson.xp,
              found.lesson.gems
            );
            setSessionCompletedFirstTime(outcome.firstTime);
            if (outcome.unlockedNow.length > 0) {
              setSessionUnlockedIds((prev) =>
                Array.from(new Set([...prev, ...outcome.unlockedNow]))
              );
            }
            setSessionWorldBackdropId(outcome.unlockedBackdropId);
            setSessionWorldCompletedLvl(outcome.worldCompletedLevel);
            onClearResume(finishedState.system);

            const idx = found.level.lessons.findIndex((n) => n.id === found.lesson.id);
            if (idx >= 0) {
              setRecentCompletedNode({ level: found.level.level, index: idx });
              const nextNode = found.level.lessons[idx + 1];
              setPendingMapHop({
                level: found.level.level,
                fromNodeId: found.lesson.id,
                toKind: nextNode ? 'node' : 'chest',
                toNodeId: nextNode?.id,
                nonce: ++hopNonceRef.current,
              });
            }
          }
        }
      } else {
        // Standalone fallback (unit test without App wrapper)
        if (
          finishedState.kind === 'lesson' &&
          finishedState.lessonId &&
          finishedState.system === 'thsl'
        ) {
          const found = findLessonById(finishedState.lessonId);
          if (found) {
            const outcome = onCompleteLesson(
              found.lesson.id,
              found.lesson.xp,
              found.lesson.gems
            );
            setSessionCompletedFirstTime(outcome.firstTime);
            setSessionUnlockedIds(outcome.unlockedNow);
            setSessionWorldBackdropId(outcome.unlockedBackdropId);
            setSessionWorldCompletedLvl(outcome.worldCompletedLevel);
            onClearResume(finishedState.system);
          }
        }
        nextState = markSessionSettled(finishedState);
      }

      onSaveAttemptCheckpoint?.(finishedState.system, null);
      return nextState;
    },
    [onSettleSession, onCompleteLesson, onClearResume, onSaveAttemptCheckpoint, signMap]
  );

  const commitSessionTransition = useCallback(
    (next: LearningSessionState) => {
      if (next.phase === 'finished' && !next.settled) {
        const settled = settleSessionOnce(next);
        sessionRef.current = settled;
        setSession(settled);
        return;
      }
      persistCheckpointFor(next);
      sessionRef.current = next;
      setSession(next);
    },
    [persistCheckpointFor, settleSessionOnce]
  );

  const startLesson = (
    node: SubLessonNode,
    levelNum: number,
    initialStep = 0,
    triggerEl?: HTMLElement | null,
    useCheckpoint = initialStep === 0
  ) => {
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    setExpandedLevel(levelNum);
    setSelectedInspectorLessonId(node.id);
    resetSessionUiFlags();

    if (
      useCheckpoint &&
      persistedAttempt &&
      persistedAttempt.system === signSystem &&
      persistedAttempt.kind === 'lesson' &&
      persistedAttempt.lessonId === node.id
    ) {
      const resumed = resumeLearningSession(persistedAttempt, {
        catalog: signEntries,
        system: signSystem,
      });
      if (resumed) {
        if (resumed.phase === 'finished') {
          const settled = settleSessionOnce(resumed);
          sessionRef.current = settled;
          setSession(settled);
        } else {
          persistCheckpointFor(resumed);
          sessionRef.current = resumed;
          setSession(resumed);
        }
        return;
      }
    }

    const attemptSeed = qaSeedOverride
      ? `${node.id}:${qaSeedOverride}`
      : `${node.id}:${displayedCompletedLessons.length}:${Date.now()}`;
    const created = createLearningSession({
      attemptSeed,
      kind: 'lesson',
      system: signSystem,
      catalog: signEntries,
      signIds: node.signIds,
      lessonId: node.id,
      levelNum,
      lessonMode: node.mode,
    });

    const clampedStep = Math.min(initialStep, Math.max(0, created.signIds.length - 1));
    const started: LearningSessionState =
      created.phase === 'observe' && clampedStep > 0
        ? { ...created, observeIdx: clampedStep }
        : created;

    persistCheckpointFor(started);
    setSession(started);

    const firstSignId = started.signIds[clampedStep] ?? started.signIds[0];
    if (firstSignId && !isDraftBrowse) {
      onSaveResume(signSystem, node.id, firstSignId, clampedStep);
    }
  };

  const startDueReviewSession = (triggerEl?: HTMLElement | null) => {
    if (dueReviews.length === 0) return;
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    resetSessionUiFlags();

    const attemptSeed = qaSeedOverride ? `review:${qaSeedOverride}` : `review:${Date.now()}`;
    const created = createLearningSession({
      attemptSeed,
      kind: 'review',
      system: signSystem,
      catalog: signEntries,
      signIds: dueReviews.map((d) => d.signId),
      dueReviewIds: dueReviews.map((d) => d.signId),
    });
    persistCheckpointFor(created);
    setSession(created);
  };

  const startScenarioSession = (
    pack: ScenarioPack,
    triggerEl?: HTMLElement | null,
    initialStep = 0,
    useCheckpoint = initialStep === 0
  ) => {
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    resetSessionUiFlags();

    if (
      useCheckpoint &&
      persistedAttempt &&
      persistedAttempt.system === signSystem &&
      persistedAttempt.kind === 'scenario' &&
      persistedAttempt.scenarioId === pack.id
    ) {
      const resumed = resumeLearningSession(persistedAttempt, {
        catalog: signEntries,
        system: signSystem,
      });
      if (resumed) {
        if (resumed.phase === 'finished') {
          const settled = settleSessionOnce(resumed);
          sessionRef.current = settled;
          setSession(settled);
        } else {
          persistCheckpointFor(resumed);
          sessionRef.current = resumed;
          setSession(resumed);
        }
        return;
      }
    }

    const attemptSeed = qaSeedOverride ? `${pack.id}:${qaSeedOverride}` : `${pack.id}:${Date.now()}`;
    const created = createLearningSession({
      attemptSeed,
      kind: 'scenario',
      system: signSystem,
      catalog: signEntries,
      signIds: pack.signIds,
      scenarioId: pack.id,
    });
    const clampedStep = Math.min(initialStep, Math.max(0, created.signIds.length - 1));
    const started: LearningSessionState =
      clampedStep > 0 ? { ...created, observeIdx: clampedStep } : created;
    persistCheckpointFor(started);
    sessionRef.current = started;
    setSession(started);
  };

  const resumeSavedAttempt = (triggerEl?: HTMLElement | null) => {
    if (!resumableAttemptMeta) return;
    const resumed = resumeLearningSession(resumableAttemptMeta.checkpoint, {
      catalog: signEntries,
      system: signSystem,
    });
    if (!resumed) return;
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    resetSessionUiFlags();
    if (resumed.phase === 'finished') {
      const settled = settleSessionOnce(resumed);
      sessionRef.current = settled;
      setSession(settled);
    } else {
      persistCheckpointFor(resumed);
      sessionRef.current = resumed;
      setSession(resumed);
    }
  };

  useEffect(() => {
    if (triggerReviewNonce > 0 && dueReviews.length > 0) {
      startDueReviewSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerReviewNonce]);

  const lastHandledLessonReturnNonceRef = useRef<number>(0);
  useEffect(() => {
    if (
      !pendingLessonReturn ||
      pendingLessonReturn.nonce <= 0 ||
      lastHandledLessonReturnNonceRef.current === pendingLessonReturn.nonce
    ) {
      return;
    }
    lastHandledLessonReturnNonceRef.current = pendingLessonReturn.nonce;

    const checkpointMatchesReturn =
      persistedAttempt &&
      persistedAttempt.system === signSystem &&
      (!pendingLessonReturn.system ||
        persistedAttempt.system === pendingLessonReturn.system) &&
      (!pendingLessonReturn.attemptId ||
        persistedAttempt.attemptId === pendingLessonReturn.attemptId) &&
      persistedAttempt.kind === pendingLessonReturn.kind &&
      ((pendingLessonReturn.kind === 'lesson' &&
        persistedAttempt.lessonId === pendingLessonReturn.lessonId) ||
        (pendingLessonReturn.kind === 'scenario' &&
          persistedAttempt.scenarioId === pendingLessonReturn.scenarioId));

    let restoredFromCheckpoint = false;
    if (checkpointMatchesReturn && persistedAttempt) {
      const resumed = resumeLearningSession(persistedAttempt, {
        catalog: signEntries,
        system: signSystem,
      });
      if (resumed) {
        resetSessionUiFlags();
        setSlowMode(pendingLessonReturn.slowMode);
        if (pendingLessonReturn.kind === 'lesson' && pendingLessonReturn.lessonId) {
          const found = findLessonById(pendingLessonReturn.lessonId);
          if (found) {
            setExpandedLevel(pendingLessonReturn.levelNum ?? found.level.level);
            setSelectedInspectorLessonId(found.lesson.id);
          }
        }
        if (resumed.phase === 'finished') {
          const settled = settleSessionOnce(resumed);
          sessionRef.current = settled;
          setSession(settled);
        } else {
          const clampedStep = Math.max(
            0,
            Math.min(pendingLessonReturn.stepIdx, Math.max(0, resumed.signIds.length - 1))
          );
          const targetSignId = resumed.signIds[clampedStep];
          const canRestoreStep =
            resumed.phase === 'observe' &&
            Boolean(targetSignId) &&
            resumed.deferredReasons[targetSignId] !== 'catalog-removed' &&
            signMap.has(targetSignId);
          const restored: LearningSessionState = canRestoreStep
            ? { ...resumed, observeIdx: clampedStep }
            : resumed;
          persistCheckpointFor(restored);
          sessionRef.current = restored;
          setSession(restored);
        }
        restoredFromCheckpoint = true;
      }
    }

    if (!restoredFromCheckpoint) {
      if (pendingLessonReturn.kind === 'lesson' && pendingLessonReturn.lessonId) {
        const found = findLessonById(pendingLessonReturn.lessonId);
        if (found) {
          startLesson(
            found.lesson,
            pendingLessonReturn.levelNum ?? found.level.level,
            pendingLessonReturn.stepIdx,
            undefined,
            false
          );
          setSlowMode(pendingLessonReturn.slowMode);
        }
      } else if (pendingLessonReturn.kind === 'scenario' && pendingLessonReturn.scenarioId) {
        const pack = SCENARIO_PACKS.find((p) => p.id === pendingLessonReturn.scenarioId);
        if (pack) {
          startScenarioSession(pack, undefined, pendingLessonReturn.stepIdx, false);
          setSlowMode(pendingLessonReturn.slowMode);
        }
      }
    }

    onConsumeLessonReturn?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLessonReturn]);

  const closeSession = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onImmersiveChange?.(false);
    setSession(null);
    const prev = returnFocusRef.current;
    if (prev && typeof prev.focus === 'function') {
      window.requestAnimationFrame(() => prev.focus());
    }
  };

  useEffect(() => {
    return () => {
      onImmersiveChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus close button + Escape + Tab trap during active session
  useEffect(() => {
    onImmersiveChange?.(Boolean(session));
    if (!session) return;
    const tid = window.setTimeout(() => sessionCloseRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSession();
        return;
      }
      if (e.key === 'Tab' && sessionDialogRef.current) {
        const focusables = Array.from(
          sessionDialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!sessionDialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
          return;
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(tid);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session !== null]);

  // Map hop animation (preserved from Phase 1/7)
  useEffect(() => {
    if (!pendingMapHop || session !== null || viewMode !== 'map') return;
    if (expandedLevel !== pendingMapHop.level) return;

    const mapEl = levelMapRefs.current[pendingMapHop.level];
    const fromEl = nodeBtnRefs.current[pendingMapHop.fromNodeId];
    const toEl =
      pendingMapHop.toKind === 'node' && pendingMapHop.toNodeId
        ? nodeBtnRefs.current[pendingMapHop.toNodeId]
        : chestBtnRefs.current[pendingMapHop.level];

    if (!mapEl || !fromEl || !toEl) {
      setPendingMapHop(null);
      return;
    }

    const targetKey =
      pendingMapHop.toKind === 'node' && pendingMapHop.toNodeId
        ? `node:${pendingMapHop.toNodeId}`
        : `chest:${pendingMapHop.level}`;

    if (reducedMotion) {
      setActiveHopTarget(targetKey);
      const t = window.setTimeout(() => setActiveHopTarget(null), 900);
      setPendingMapHop(null);
      return () => window.clearTimeout(t);
    }

    const measure = () => {
      const mRect = mapEl.getBoundingClientRect();
      const fRect = fromEl.getBoundingClientRect();
      const tRect = toEl.getBoundingClientRect();
      return {
        fx: fRect.left - mRect.left + fRect.width / 2,
        fy: fRect.top - mRect.top + fRect.height / 2,
        tx: tRect.left - mRect.left + tRect.width / 2,
        ty: tRect.top - mRect.top + tRect.height / 2,
      };
    };

    let coords = measure();
    let rafId = 0;
    let settled = false;
    const startTs = performance.now();
    const duration = 920;
    const scrollParent = document.getElementById('ks-main-content');

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      scrollParent?.removeEventListener('scroll', onUserScroll);
    };

    const finish = (showPulse: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (showPulse) {
        setActiveHopTarget(targetKey);
        window.setTimeout(() => setActiveHopTarget((c) => (c === targetKey ? null : c)), 800);
      }
      setPendingMapHop(null);
    };

    const onResize = () => {
      coords = measure();
    };
    const onUserScroll = () => finish(false);

    window.addEventListener('resize', onResize);
    scrollParent?.addEventListener('scroll', onUserScroll, { passive: true });

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTs) / duration);
      const sprite = hopSpriteRef.current;
      const shadow = hopShadowRef.current;
      if (!sprite || !shadow) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      let x = coords.fx;
      let y = coords.fy;
      let sx = 1;
      let sy = 1;
      let shadowScale = 1;
      let shadowOpacity = 0.28;

      if (p < 0.18) {
        const k = p / 0.18;
        sx = 1 + 0.12 * Math.sin(k * Math.PI * 0.5);
        sy = 1 - 0.14 * Math.sin(k * Math.PI * 0.5);
        y = coords.fy + 4 * k;
      } else if (p < 0.8) {
        const t = (p - 0.18) / 0.62;
        const midX = (coords.fx + coords.tx) / 2;
        const midY = Math.min(coords.fy, coords.ty) - 52;
        const u = 1 - t;
        x = u * u * coords.fx + 2 * u * t * midX + t * t * coords.tx;
        y = u * u * coords.fy + 2 * u * t * midY + t * t * coords.ty;
        const heightFactor = Math.sin(t * Math.PI);
        sx = 0.94;
        sy = 1.07;
        shadowScale = 1 - heightFactor * 0.42;
        shadowOpacity = 0.26 - heightFactor * 0.14;
      } else {
        const t = (p - 0.8) / 0.2;
        const bounce = Math.sin(t * Math.PI);
        x = coords.tx;
        y = coords.ty + bounce * 3;
        sx = 1 + bounce * 0.12;
        sy = 1 - bounce * 0.12;
        shadowScale = 1 + bounce * 0.12;
      }

      sprite.style.transform = `translate3d(${Math.round(x - 24)}px, ${Math.round(y - 38)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      shadow.style.transform = `translate3d(${Math.round(x - 20)}px, ${Math.round(coords.fy + (coords.ty - coords.fy) * Math.min(1, Math.max(0, (p - 0.18) / 0.62)) + 16)}px, 0) scale(${shadowScale.toFixed(3)}, 1)`;
      shadow.style.opacity = shadowOpacity.toFixed(2);

      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        finish(true);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return cleanup;
  }, [pendingMapHop, session, viewMode, expandedLevel, reducedMotion]);

  const activeObserveSign = activeObserveId ? signMap.get(activeObserveId) : undefined;
  const activeQuizTarget = activeQuizId ? signMap.get(activeQuizId) : undefined;

  const quizRound = useMemo(() => {
    if (!session || !activeQuizTarget) return null;
    if (session.phase !== 'quiz' && session.phase !== 'retry') return null;
    const roundSeed = `${session.attemptSeed}:${session.phase}:${activeQuizTarget.id}:${
      session.phase === 'retry' ? `r-${session.retryLoopsCompleted}` : session.quizIdx
    }`;
    return buildQuizRound({
      target: activeQuizTarget,
      pool: signEntries,
      system: session.system,
      seed: roundSeed,
      optionCount: 4,
    });
  }, [session, activeQuizTarget, signEntries]);

  const speakWord = (sign: SignEntry) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice(copy.common.speechUnavailable);
      return;
    }
    setSpeechNotice(null);
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(getSignPrimaryLabel(sign, signSystem));
    u.lang = signSystem === 'thsl' ? 'th-TH' : 'en-US';
    u.onerror = () => setSpeechNotice(copy.common.speechUnavailable);
    window.speechSynthesis.speak(u);
  };

  const doneMinutes = Math.floor(todayStudySeconds / 60);
  const goalRatio = Math.min(
    100,
    Math.round((todayStudySeconds / (dailyGoalMinutes * 60)) * 100)
  );

  const allLessonsFlat = useMemo(() => {
    const rows: {
      level: CurriculumLevel;
      lesson: SubLessonNode;
      prevLesson: SubLessonNode | null;
      completed: boolean;
      recommendedNext: boolean;
    }[] = [];
    let prev: SubLessonNode | null = null;
    for (const lvl of CURRICULUM_LEVELS) {
      for (const lesson of lvl.lessons) {
        rows.push({
          level: lvl,
          lesson,
          prevLesson: prev,
          completed: displayedCompletedLessons.includes(lesson.id),
          recommendedNext: !isDraftBrowse && lesson.id === latestTarget.lesson.id,
        });
        prev = lesson;
      }
    }
    return rows;
  }, [displayedCompletedLessons, latestTarget.lesson.id, isDraftBrowse]);

  // Active Immersive Session Screen
  if (session) {
    const isScenarioSession = session.kind === 'scenario';
    const isReviewSession = session.kind === 'review';
    const isReceptiveLesson =
      session.kind === 'lesson' && session.lessonMode === 'receptive';
    const isFinished = session.phase === 'finished';

    const observeTotal = isReviewSession || isReceptiveLesson ? 0 : session.signIds.length;
    const quizTotal = isScenarioSession ? 0 : session.eligibleTargetIds.length;
    const totalStepsCount = Math.max(1, observeTotal + quizTotal);
    const doneSteps = isFinished
      ? totalStepsCount
      : session.phase === 'observe'
        ? session.observeIdx + 1
        : session.phase === 'quiz'
          ? observeTotal + session.quizIdx + 1
          : totalStepsCount;
    const progressPct = Math.min(100, Math.round((doneSteps / totalStepsCount) * 100));

    const currentLessonMeta = session.lessonId ? findLessonById(session.lessonId) : null;
    const currentScenarioPack = session.scenarioId
      ? SCENARIO_PACKS.find((p) => p.id === session.scenarioId)
      : undefined;
    const activeLessonTitle = currentLessonMeta
      ? lessonTitleFor(currentLessonMeta.lesson)
      : currentScenarioPack
        ? isEn
          ? currentScenarioPack.titleEn
          : currentScenarioPack.titleTh
        : copy.learn.reviewDue(session.signIds.length);

    const activeSubjectSign = activeObserveSign ?? activeQuizTarget ?? signMap.get(session.signIds[0]);
    const activeSaved = activeSubjectSign
      ? companion.saved.includes(makeSignKey(session.system, activeSubjectSign.id))
      : false;

    const lessonTrust = currentLessonMeta
      ? summarizeLessonContentTrust(currentLessonMeta.lesson, signMap, session.system)
      : null;
    const isPreviewOnlyLesson =
      session.kind === 'lesson' && session.eligibleTargetIds.length === 0;
    const nextLessonMeta = session.lessonId ? findNextLesson(session.lessonId) : null;

    const isQuizAssisted = activeQuizId ? session.assistedIds.includes(activeQuizId) : false;
    const mediaLoadingGate =
      session.roundStatus !== 'correct' &&
      session.roundStatus !== 'media-failed' &&
      session.roundMediaStatus !== 'ready';
    const nextStepAfterCorrect =
      session.roundStatus === 'correct' ? getNextStepAfterCorrect(session) : 'finish';

    return (
      <div
        ref={sessionDialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={activeLessonTitle}
        className="fixed inset-0 z-50 flex h-full flex-col bg-ks-canvas text-ks-ink"
      >
        <div className="mx-auto flex h-full w-full flex-col px-[12px] pt-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
          {/* Session Top Bar (No punitive heart counter) */}
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              ref={sessionCloseRef}
              type="button"
              onClick={closeSession}
              aria-label={copy.common.close}
              className="ks-focus-ring flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-control border-2 border-ks-border bg-ks-surface text-ks-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={isEn ? 'Lesson progress' : 'ความคืบหน้าบทเรียน'}
              className="h-3 min-w-[48px] flex-1 overflow-hidden rounded-full bg-ks-border"
            >
              <div
                className="h-full rounded-full bg-ks-primary-depth transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {session.eligibleTargetIds.length > 0 && !isFinished && (
              <span className="max-w-full shrink-0 break-words rounded-control border border-ks-border bg-ks-surface px-2.5 py-1.5 text-xs font-bold text-ks-ink-secondary tabular-nums">
                {session.phase === 'retry'
                  ? copy.learn.retryLoopLabel(
                      session.retryLoopsCompleted + 1,
                      session.maxRetryLoops
                    )
                  : session.phase === 'quiz'
                    ? `${session.quizIdx + 1}/${session.eligibleTargetIds.length}`
                    : `${session.observeIdx + 1}/${session.signIds.length}`}
              </span>
            )}
          </div>

          {/* Session Body */}
          <div
            ref={sessionBody}
            className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"
          >
            {isFinished ? (
              <SessionReceipt
                kind={session.kind}
                system={session.system}
                uiLanguage={uiLanguage}
                reducedMotion={reducedMotion}
                receipt={session.receipt}
                signMap={signMap}
                lessonXp={currentLessonMeta?.lesson.xp ?? 0}
                lessonGems={currentLessonMeta?.lesson.gems ?? 0}
                completedFirstTime={sessionCompletedFirstTime}
                isPreviewOnlyLesson={isPreviewOnlyLesson}
                celebrationSkipped={celebrationSkipped}
                onSkipCelebration={() => setCelebrationSkipped(true)}
                unlockedIds={sessionUnlockedIds}
                blossomSignLabels={sessionBlossomLabels}
                worldBackdropId={sessionWorldBackdropId}
                worldCompletedLevel={sessionWorldCompletedLvl}
                nextLessonTitle={
                  nextLessonMeta ? lessonTitleFor(nextLessonMeta.lesson) : null
                }
                dueReviewCount={dueReviews.length}
                onStartNextLesson={
                  nextLessonMeta
                    ? () =>
                        startLesson(
                          nextLessonMeta.lesson,
                          nextLessonMeta.level.level,
                          0
                        )
                    : undefined
                }
                onStartDueReview={
                  dueReviews.length > 0 ? () => startDueReviewSession() : undefined
                }
                onOpenPond={
                  onOpenPond
                    ? () => {
                        closeSession();
                        onOpenPond();
                      }
                    : undefined
                }
                onOpenWardrobe={
                  onOpenWardrobe
                    ? () => {
                        closeSession();
                        onOpenWardrobe('background');
                      }
                    : undefined
                }
                onPracticeSign={(sId) => {
                  closeSession();
                  onGoToPractice({
                    system: session.system,
                    signId: sId,
                    source: 'lesson',
                    speed: slowMode ? 0.5 : 1,
                    returnTarget: 'learn',
                  });
                }}
                onClose={closeSession}
              />
            ) : (session.phase === 'quiz' || session.phase === 'retry') &&
              quizRound &&
              activeQuizTarget ? (
              <div
                key={`quiz-${session.phase}-${activeQuizTarget.id}-${session.quizIdx}-${session.retryIdx}`}
                className="ks-step-enter space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-[12px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 max-w-full basis-[180px] flex-1">
                    <span className="block break-words text-xs font-bold text-ks-ink-secondary">
                      {session.phase === 'retry'
                        ? isEn
                          ? 'Optional retry round'
                          : 'ลองทวนคำที่ยังไม่แน่ใจอีกครั้ง'
                        : isReviewSession
                          ? isEn
                            ? 'Due review check'
                            : 'ทบทวนตามกำหนด'
                          : isEn
                            ? 'Recognition check'
                            : 'เช็กความเข้าใจท่า'}
                    </span>
                    <h1 className="break-words [overflow-wrap:anywhere] text-xl font-bold leading-snug text-ks-ink">
                      {isEn
                        ? 'Which meaning matches this sign?'
                        : 'ท่านี้ตรงกับความหมายใด'}
                    </h1>
                  </div>

                  <button
                    type="button"
                    aria-pressed={activeSaved}
                    onClick={() => {
                      playTap();
                      onToggleSaveSign(session.system, activeQuizTarget.id);
                    }}
                    className={`ks-focus-ring inline-flex min-h-[44px] max-w-full items-center gap-1.5 whitespace-normal break-words rounded-control border-2 px-3 py-1.5 text-left text-sm font-bold ${
                      activeSaved
                        ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                        : 'border-ks-border bg-white text-ks-ink-secondary'
                    }`}
                  >
                    <Bookmark
                      className={`h-4 w-4 shrink-0 ${activeSaved ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 break-words">
                      {activeSaved ? copy.dictionary.savedWord : copy.dictionary.saveWord}
                    </span>
                  </button>
                </div>

                {/* Signer stays pinned above choices so replay keeps face & hands visible */}
                <SignStage
                  sign={activeQuizTarget}
                  system={session.system}
                  uiLanguage={uiLanguage}
                  speed={slowMode ? 0.5 : 1}
                  onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                  reducedMotion={reducedMotion}
                  autoPlay={!reducedMotion}
                  hideSpoiler
                  attemptKey={`${session.attemptId}:${session.phase}:${activeQuizTarget.id}:${session.quizIdx}:${session.retryIdx}`}
                  reloadToken={mediaReloadToken}
                  onMediaStateChange={(evt) => {
                    setSession((cur) => {
                      if (!cur) return cur;
                      const next = setQuizMediaState(cur, {
                        targetId: evt.signId,
                        system: evt.system,
                        status: evt.state,
                      });
                      sessionRef.current = next;
                      return next;
                    });
                  }}
                  replayToken={replayToken}
                />

                {session.roundStatus === 'media-failed' ? (
                  <div
                    role="alert"
                    className="space-y-3 rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft p-[12px] text-ks-reward-ink"
                  >
                    <p className="break-words text-sm font-bold">
                      {session.roundMediaStatus === 'offline'
                        ? isEn
                          ? 'You appear to be offline, so the demonstration clip cannot load. Scored choices stay paused to prevent guessing from text.'
                          : 'ขณะนี้ไม่มีการเชื่อมต่ออินเทอร์เน็ต จึงโหลดคลิปสาธิตไม่ได้และพักการให้คะแนนชั่วคราว'
                        : session.roundMediaStatus === 'timeout'
                          ? isEn
                            ? 'The demonstration clip took too long to load a video frame, so scored choices are paused.'
                            : 'โหลดเฟรมวิดีโอสาธิตนานเกินกำหนด จึงพักการให้คะแนนชั่วคราวเพื่อไม่ให้เดาจากข้อความ'
                          : isEn
                            ? 'The demonstration clip could not load, so scored choices are paused to avoid grading from text clues.'
                            : 'โหลดคลิปสาธิตไม่สำเร็จ จึงพักการให้คะแนนชั่วคราวเพื่อไม่ให้เดาจากคำใบ้ข้อความ'}
                    </p>
                    <div className="flex flex-col gap-2">
                      <ActionButton
                        variant="secondary"
                        fullWidth
                        onClick={() => {
                          playTap();
                          setMediaReloadToken((n) => n + 1);
                          setSession((cur) => {
                            if (!cur) return cur;
                            const next = setQuizMediaState(cur, {
                              targetId: activeQuizTarget.id,
                              system: cur.system,
                              status: 'loading',
                            });
                            sessionRef.current = next;
                            return next;
                          });
                        }}
                      >
                        <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{copy.common.retry}</span>
                      </ActionButton>
                      <ActionButton
                        variant="primary"
                        fullWidth
                        onClick={() => {
                          playTap();
                          commitSessionTransition(
                            deferCurrentTarget(session, 'media-failed')
                          );
                        }}
                      >
                        {copy.learn.deferMediaFailedAction}
                      </ActionButton>
                    </div>
                  </div>
                ) : !quizRound.scoredEligible || quizRound.mode === 'self-review' ? (
                  <div className="space-y-3 rounded-panel border-2 border-ks-border bg-ks-reward-soft p-[12px]">
                    <h2 className="break-words text-base font-bold text-ks-reward-ink">
                      {copy.learn.selfReviewTitle}
                    </h2>
                    <p className="break-words text-sm text-ks-reward-ink">
                      {copy.learn.selfReviewDesc}
                    </p>
                    <ActionButton
                      variant="primary"
                      fullWidth
                      onClick={() => {
                        playTap();
                        commitSessionTransition(
                          deferCurrentTarget(
                            session,
                            quizRound.ineligibilityReason ?? 'pending-review'
                          )
                        );
                      }}
                    >
                      {copy.learn.nextStep}
                    </ActionButton>
                  </div>
                ) : (
                  <>
                    {mediaLoadingGate && (
                      <div
                        role="status"
                        data-media-loading-gate="true"
                        className="space-y-2.5 rounded-control border-2 border-ks-border bg-ks-surface-subtle p-3 text-ks-ink-secondary"
                      >
                        <p className="break-words text-xs font-bold">
                          {isEn
                            ? 'Waiting for a video frame to load before unlocking scored choices.'
                            : 'รอให้เฟรมวิดีโอสาธิตโหลดเสร็จก่อนจึงจะปลดล็อกตัวเลือกให้คะแนน'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              setMediaReloadToken((n) => n + 1);
                            }}
                            className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center gap-1.5 whitespace-normal break-words rounded-control border border-ks-border-control/60 bg-white px-3 py-1.5 text-left text-xs font-bold text-ks-ink hover:bg-ks-surface-subtle"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{copy.common.retry}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              commitSessionTransition(
                                deferCurrentTarget(session, 'media-failed')
                              );
                            }}
                            className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center whitespace-normal break-words rounded-control border border-ks-border-control/60 bg-white px-3 py-1.5 text-left text-xs font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
                          >
                            {isEn ? 'Skip unscored for now' : 'พักไว้ก่อน (ไม่นับคะแนน)'}
                          </button>
                        </div>
                      </div>
                    )}

                    <ChoiceGroup
                      options={quizRound.options}
                      system={session.system}
                      uiLanguage={uiLanguage}
                      selectedId={session.selectedOptionId}
                      status={
                        session.roundStatus === 'correct'
                          ? 'correct'
                          : session.roundStatus === 'wrong'
                            ? 'wrong'
                            : 'idle'
                      }
                      assistedMode={isQuizAssisted}
                      disabled={session.settled || mediaLoadingGate}
                      onSelect={(id) => {
                        playTap();
                        setSession((cur) => {
                          if (!cur) return cur;
                          const next = selectQuizOption(cur, id);
                          sessionRef.current = next;
                          return next;
                        });
                      }}
                      onSubmit={() => {
                        const cur = sessionRef.current;
                        if (
                          !cur ||
                          cur.settled ||
                          cur.roundStatus !== 'idle' ||
                          cur.roundMediaStatus !== 'ready' ||
                          !cur.selectedOptionId
                        ) {
                          return;
                        }
                        const targetId = getActiveQuizTargetId(cur);
                        if (!targetId) return;
                        const next = submitQuizAnswer(cur, targetId);
                        if (next !== cur) {
                          if (next.roundStatus === 'correct') playCorrect();
                          else if (next.roundStatus === 'wrong') playWrong();
                          persistCheckpointFor(next);
                          sessionRef.current = next;
                          setSession(next);
                        }
                      }}
                      submitLabel={copy.learn.checkAnswer}
                    />

                    {/* Separate quiet secondary controls for Unsure / Hint / Defer */}
                    {session.roundStatus === 'idle' && !mediaLoadingGate && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            const next = markUnsure(session, activeQuizTarget.id);
                            persistCheckpointFor(next);
                            setSession(next);
                          }}
                          className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center gap-1.5 whitespace-normal break-words rounded-control border border-ks-border-control/50 bg-white px-3 py-1.5 text-left text-xs font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
                        >
                          <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{copy.learn.unsureAction}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            commitSessionTransition(
                              deferCurrentTarget(session, 'user-deferred')
                            );
                          }}
                          className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center whitespace-normal break-words rounded-control px-3 py-1.5 text-left text-xs font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
                        >
                          {copy.learn.deferAction}
                        </button>
                      </div>
                    )}
                  </>
                )}

                <div aria-live="polite">
                  {session.roundStatus === 'wrong' && (
                    <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-correction-depth bg-ks-correction-soft p-4 text-ks-correction-ink">
                      <p className="text-base font-bold">
                        {isEn
                          ? 'Not quite yet — try watching the handshape and movement again.'
                          : 'ยังไม่ตรง ลองสังเกตรูปมือและการเคลื่อนไหวอีกครั้ง'}
                      </p>
                      <p className="text-sm font-medium">
                        {quizRound.clueLines[0]?.value} · {quizRound.clueLines[2]?.value}
                      </p>
                      <div className="flex flex-col gap-2">
                        <ActionButton
                          variant="correction"
                          fullWidth
                          onClick={() => {
                            playTap();
                            setSlowMode(true);
                            setReplayToken((n) => n + 1);
                            if (sessionBody.current) sessionBody.current.scrollTop = 0;
                            const next = retryCurrentQuestion(session);
                            persistCheckpointFor(next);
                            setSession(next);
                          }}
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>{copy.learn.watchSlowAgain}</span>
                        </ActionButton>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              const next = revealAnswerHint(session, activeQuizTarget.id);
                              persistCheckpointFor(next);
                              setSession(next);
                            }}
                            className="ks-focus-ring min-h-[44px] flex-1 rounded-control border border-ks-correction-depth bg-white px-3 py-1.5 text-xs font-bold text-ks-correction-ink hover:bg-ks-surface-subtle"
                          >
                            {copy.learn.revealHintAction}
                          </button>

                          {session.phase === 'quiz' &&
                            session.eligibleTargetIds.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  playTap();
                                  commitSessionTransition(queueCurrentForRetry(session));
                                }}
                                className="ks-focus-ring min-h-[44px] flex-1 rounded-control border border-ks-border-control/50 bg-white px-3 py-1.5 text-xs font-bold text-ks-ink"
                              >
                                {copy.learn.queueRetryAction}
                              </button>
                            )}

                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              commitSessionTransition(
                                deferCurrentTarget(session, 'user-deferred')
                              );
                            }}
                            className="ks-focus-ring min-h-[44px] rounded-control px-3 py-1.5 text-xs font-bold text-ks-correction-ink underline underline-offset-2"
                          >
                            {copy.learn.deferAction}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {session.roundStatus === 'unsure' && (
                    <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft p-4 text-ks-reward-ink">
                      <p className="text-sm font-bold">
                        {isEn
                          ? 'That is completely okay — here is a clue without losing progress. Marked as assisted.'
                          : 'ไม่เป็นไรเลย ลองดูคำใบ้ด้านล่างแล้วตอบต่อได้เลย (บันทึกเป็นใช้ตัวช่วย)'}
                      </p>
                      <p className="text-sm font-medium">
                        {quizRound.clueLines[0]?.value} · {quizRound.clueLines[1]?.value}
                      </p>
                      <div className="flex flex-col gap-2">
                        <ActionButton
                          variant="reward"
                          fullWidth
                          onClick={() => {
                            playTap();
                            setSlowMode(true);
                            setReplayToken((n) => n + 1);
                            if (sessionBody.current) sessionBody.current.scrollTop = 0;
                            const next = retryCurrentQuestion(session);
                            persistCheckpointFor(next);
                            setSession(next);
                          }}
                        >
                          {copy.learn.watchSlowAgain}
                        </ActionButton>
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            const next = revealAnswerHint(session, activeQuizTarget.id);
                            persistCheckpointFor(next);
                            setSession(next);
                          }}
                          className="ks-focus-ring min-h-[44px] w-full rounded-control border border-ks-reward-depth bg-white px-3 py-1.5 text-xs font-bold text-ks-reward-ink"
                        >
                          {copy.learn.revealHintAction}
                        </button>
                      </div>
                    </div>
                  )}

                  {session.roundStatus === 'hint-revealed' && (
                    <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft p-4 text-ks-reward-ink">
                      <p className="text-sm font-bold">
                        {isEn
                          ? `Hint (assisted): "${getSignPrimaryLabel(activeQuizTarget, session.system)}"`
                          : `คำใบ้เฉลย (นับเป็นใช้ตัวช่วย): “${getSignPrimaryLabel(activeQuizTarget, session.system)}”`}
                      </p>
                      <ActionButton
                        variant="reward"
                        fullWidth
                        onClick={() => {
                          playTap();
                          if (sessionBody.current) sessionBody.current.scrollTop = 0;
                          const next = retryCurrentQuestion(session);
                          persistCheckpointFor(next);
                          setSession(next);
                        }}
                      >
                        {isEn ? 'Select matching option to continue' : 'กลับไปเลือกคำตอบที่ตรงกัน'}
                      </ActionButton>
                    </div>
                  )}

                  {session.roundStatus === 'correct' && (
                    <div
                      className={`ks-retry-reveal space-y-3 rounded-panel border-2 p-4 ${
                        isQuizAssisted
                          ? 'border-ks-reward-depth bg-ks-reward-soft text-ks-reward-ink'
                          : 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-base font-bold">
                        {isQuizAssisted ? (
                          <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2
                            className="h-5 w-5 shrink-0 text-ks-primary-depth"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {isQuizAssisted
                            ? isEn
                              ? `Resolved with assistance — ${getSignPrimaryLabel(activeQuizTarget, session.system)}`
                              : `ตอบถูกโดยใช้ตัวช่วย — ${getSignPrimaryLabel(activeQuizTarget, session.system)}`
                            : isEn
                              ? `Recognized independently — ${getSignPrimaryLabel(activeQuizTarget, session.system)}`
                              : `จำได้ด้วยตนเอง — ${getSignPrimaryLabel(activeQuizTarget, session.system)}`}
                        </span>
                      </div>
                      {isQuizAssisted && (
                        <p className="text-xs font-medium">
                          {isEn
                            ? 'Scheduled for a calm check tomorrow — no instant mastery claimed.'
                            : 'จะชวนกลับมาทบทวนอีกครั้งในวันถัดไป ยังไม่นับว่าจำได้เองแล้ว'}
                        </p>
                      )}
                      <ActionButton
                        variant="primary"
                        fullWidth
                        onClick={() => {
                          const cur = sessionRef.current;
                          if (!cur || cur.settled || cur.roundStatus !== 'correct') return;
                          playTap();
                          commitSessionTransition(advanceAfterQuiz(cur));
                        }}
                      >
                        {nextStepAfterCorrect === 'next-quiz' ||
                        nextStepAfterCorrect === 'next-retry'
                          ? copy.learn.nextStep
                          : nextStepAfterCorrect === 'enter-retry'
                            ? isEn
                              ? 'Review queued items'
                              : 'ทวนคำที่เก็บไว้'
                            : copy.learn.finishLesson}
                      </ActionButton>
                    </div>
                  )}
                </div>
              </div>
            ) : activeObserveSign ? (
              <div
                key={`obs-${session.observeIdx}-${activeObserveSign.id}`}
                className="ks-step-enter space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-[12px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 max-w-full basis-[180px] flex-1">
                    <span className="block break-words text-xs font-bold text-ks-ink-secondary">
                      {activeLessonTitle} · {session.observeIdx + 1}/{session.signIds.length}
                    </span>
                    <h1 className="break-words [overflow-wrap:anywhere] text-2xl font-bold leading-snug text-ks-ink">
                      {getSignPrimaryLabel(activeObserveSign, session.system)}
                    </h1>
                    <p className="break-words text-sm font-medium text-ks-ink-secondary">
                      {getSignSecondaryLabel(activeObserveSign, session.system)} ·{' '}
                      {activeObserveSign.phoneticTh}
                    </p>
                  </div>

                  <div className="flex max-w-full flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakWord(activeObserveSign)}
                      aria-label={copy.common.speak}
                      className="ks-focus-ring flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-control border-2 border-ks-border bg-ks-correction-soft text-ks-correction-ink"
                    >
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeSaved}
                      onClick={() => {
                        playTap();
                        onToggleSaveSign(session.system, activeObserveSign.id);
                      }}
                      className={`ks-focus-ring inline-flex min-h-[44px] max-w-full items-center gap-1.5 whitespace-normal break-words rounded-control border-2 px-3 py-1.5 text-left text-sm font-bold ${
                        activeSaved
                          ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                          : 'border-ks-border bg-white text-ks-ink-secondary'
                      }`}
                    >
                      <Bookmark
                        className={`h-4 w-4 shrink-0 ${activeSaved ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">
                        {activeSaved
                          ? copy.dictionary.savedWord
                          : copy.dictionary.saveWord}
                      </span>
                    </button>
                  </div>
                </div>

                {speechNotice && (
                  <div className="rounded-control border border-ks-border bg-ks-reward-soft px-3 py-2 text-xs font-bold text-ks-reward-ink">
                    {speechNotice}
                  </div>
                )}

                {isPreviewOnlyLesson && (
                  <div className="rounded-control border border-ks-reward-depth bg-ks-reward-soft px-3 py-2 text-xs font-bold text-ks-reward-ink">
                    {copy.learn.previewOnlyNotice}
                  </div>
                )}

                {isScenarioSession && (
                  <div className="rounded-control border border-ks-border bg-ks-surface-subtle px-3 py-2 text-xs font-semibold text-ks-ink-secondary">
                    {copy.learn.scenarioTurnNote}
                  </div>
                )}

                <SignStage
                  sign={activeObserveSign}
                  system={session.system}
                  uiLanguage={uiLanguage}
                  speed={slowMode ? 0.5 : 1}
                  onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                  reducedMotion={reducedMotion}
                  autoPlay={!reducedMotion}
                  replayToken={replayToken}
                />

                {(() => {
                  const media = resolveSignMedia(activeObserveSign, session.system);
                  const params = media.params;
                  const noteText =
                    params.memoryTip ||
                    (session.system === 'isl'
                      ? copy.systems.islReviewNote
                      : media.observationNote);
                  return (
                    <div className="space-y-2.5">
                      {noteText && (
                        <div className="rounded-control border border-ks-border bg-ks-reward-soft p-3 text-sm font-medium text-ks-reward-ink">
                          {noteText}
                        </div>
                      )}

                      <button
                        type="button"
                        aria-expanded={showGuidance}
                        onClick={() => setShowGuidance((v) => !v)}
                        className="ks-focus-ring flex min-h-[44px] w-full items-center justify-between rounded-control border border-ks-border bg-ks-surface-subtle px-3.5 py-2 text-sm font-bold text-ks-ink"
                      >
                        <span>
                          {showGuidance ? copy.learn.hideGuide : copy.learn.showGuide}
                        </span>
                        {showGuidance ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>

                      {showGuidance && (
                        <dl className="space-y-1.5 rounded-control border border-ks-border bg-white p-3.5 text-sm text-ks-ink">
                          <div>
                            <dt className="inline font-bold">{copy.common.handshape}: </dt>
                            <dd className="inline">{params.handshape}</dd>
                          </div>
                          <div>
                            <dt className="inline font-bold">{copy.common.location}: </dt>
                            <dd className="inline">{params.location}</dd>
                          </div>
                          <div>
                            <dt className="inline font-bold">{copy.common.movement}: </dt>
                            <dd className="inline">{params.movement}</dd>
                          </div>
                          <div>
                            <dt className="inline font-bold">{copy.common.orientation}: </dt>
                            <dd className="inline">{params.orientation}</dd>
                          </div>
                          <div>
                            <dt className="inline font-bold">{copy.common.expression}: </dt>
                            <dd className="inline">{params.expression}</dd>
                          </div>
                          {params.differenceNote && (
                            <div className="pt-1 text-xs font-semibold text-ks-ink-secondary">
                              {params.differenceNote}
                            </div>
                          )}
                        </dl>
                      )}
                    </div>
                  );
                })()}

                <div className="flex flex-col gap-2.5 pt-1">
                  {lessonTrust?.allTextOnly && currentLessonMeta && (() => {
                    const alt = findDemonstratedAlternativeLesson(
                      currentLessonMeta.lesson.id,
                      signMap,
                      session.system
                    );
                    if (!alt) return null;
                    return (
                      <ActionButton
                        variant="reward"
                        onClick={() =>
                          startLesson(alt.lesson, alt.level.level, 0)
                        }
                      >
                        {copy.learn.tryClipLesson(lessonTitleFor(alt.lesson))}
                      </ActionButton>
                    );
                  })()}

                  <ActionButton
                    variant="secondary"
                    onClick={() => {
                      const signId = activeObserveSign.id;
                      if (session.kind === 'lesson' && session.lessonId && !isDraftBrowse) {
                        onSaveResume(
                          session.system,
                          session.lessonId,
                          signId,
                          session.observeIdx
                        );
                      }
                      // Persist the active attempt checkpoint (attemptId, observedIds, observeIdx) BEFORE leaving to Mirror Practice.
                      persistCheckpointFor(session);
                      closeSession();
                      onGoToPractice({
                        system: session.system,
                        signId,
                        source: 'lesson',
                        speed: slowMode ? 0.5 : 1,
                        returnTarget: 'learn',
                        lessonReturn:
                          session.kind === 'lesson' && session.lessonId
                            ? {
                                kind: 'lesson',
                                lessonId: session.lessonId,
                                levelNum: session.levelNum,
                                signId,
                                stepIdx: session.observeIdx,
                                slowMode,
                                attemptId: session.attemptId,
                                system: session.system,
                              }
                            : session.kind === 'scenario' && session.scenarioId
                              ? {
                                  kind: 'scenario',
                                  scenarioId: session.scenarioId,
                                  signId,
                                  stepIdx: session.observeIdx,
                                  slowMode,
                                  attemptId: session.attemptId,
                                  system: session.system,
                                }
                              : undefined,
                      });
                    }}
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.learn.practiceInMirror}</span>
                  </ActionButton>

                  <ActionButton
                    variant="primary"
                    onClick={() => {
                      playTap();
                      setShowGuidance(false);
                      const next = advanceObservation(session);
                      if (
                        next.phase === 'observe' &&
                        next.kind === 'lesson' &&
                        next.lessonId &&
                        !isDraftBrowse
                      ) {
                        const nextSignId = next.signIds[next.observeIdx];
                        if (nextSignId) {
                          onSaveResume(
                            next.system,
                            next.lessonId,
                            nextSignId,
                            next.observeIdx
                          );
                        }
                      }
                      commitSessionTransition(next);
                    }}
                  >
                    {session.observeIdx >= session.signIds.length - 1
                      ? isScenarioSession || session.eligibleTargetIds.length === 0
                        ? isEn
                          ? 'View summary'
                          : 'ดูสรุปผลการดู'
                        : isEn
                          ? 'Go to quiz'
                          : 'ไปทำแบบทดสอบ'
                      : copy.learn.nextStep}
                  </ActionButton>
                </div>
              </div>
            ) : (
              <div
                role="status"
                data-session-recovery-fallback="true"
                className="space-y-3 rounded-panel border-2 border-ks-border bg-ks-surface p-4 text-center"
              >
                <h1 className="break-words text-xl font-bold text-ks-ink">
                  {isEn
                    ? 'This saved session could not be resumed'
                    : 'ไม่สามารถเปิดแบบฝึกหัดที่บันทึกไว้ต่อได้'}
                </h1>
                <p className="break-words text-sm text-ks-ink-secondary">
                  {isEn
                    ? 'Some signs in this saved attempt were updated or removed. No score or reward was added.'
                    : 'รายการคำศัพท์บางส่วนในรอบที่บันทึกไว้ถูกปรับเปลี่ยนหรือนำออกแล้ว ระบบจึงไม่นับคะแนนหรือรางวัลเพิ่ม'}
                </p>
                <ActionButton
                  variant="primary"
                  fullWidth
                  onClick={() => {
                    playTap();
                    onSaveAttemptCheckpoint?.(session.system, null);
                    closeSession();
                  }}
                >
                  {isEn ? 'Back to map' : 'กลับไปหน้าบทเรียน'}
                </ActionButton>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Main Learn Workspace
  const level1PreviewIds =
    CURRICULUM_LEVELS[0].lessons.flatMap((l) => l.previewOnlySignIds ?? []);

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-[12px] pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]">
      {/* Top Active Study Track & Goal Bar (NO peer Pending Language switcher, NO heart penalty counter) */}
      <div className="flex flex-col gap-2.5 rounded-panel border-2 border-ks-border bg-ks-surface px-[12px] py-[10px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-xs font-bold text-ks-ink-secondary">
              {isDraftBrowse
                ? isEn
                  ? 'Reference shelf'
                  : 'ชั้นวางดูประกอบ'
                : isEn
                  ? 'Active track'
                  : 'เส้นทางเรียนหลัก'}
            </span>
            <div className="break-words text-sm font-bold text-ks-ink">
              {isDraftBrowse ? copy.systems.islFull : copy.systems.thslFull}
            </div>
          </div>

          <div className="min-w-0 text-left">
            <div className="text-sm font-bold text-ks-ink tabular-nums">
              {copy.learn.goalLabel(doneMinutes, dailyGoalMinutes)}
            </div>
            <div className="mt-1 h-2 w-[112px] max-w-full overflow-hidden rounded-full bg-ks-border">
              <div
                className="h-full rounded-full bg-ks-primary-depth"
                style={{ width: `${goalRatio}%` }}
              />
            </div>
          </div>
        </div>

        {/* Clearly separated non-peer reference toggle for pending draft notes */}
        {isDraftBrowse ? (
          <div
            role="status"
            data-draft-shelf-banner="true"
            className="space-y-2 rounded-control border border-ks-reward-depth bg-ks-reward-soft p-2.5 text-xs font-semibold text-ks-reward-ink"
          >
            <p>{copy.systems.draftShelfActiveBanner}</p>
            <button
              type="button"
              onClick={() => {
                playTap();
                onChangeSignSystem('thsl');
              }}
              className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center gap-1.5 whitespace-normal break-words rounded-control border-2 border-ks-primary-depth bg-ks-primary px-3 py-1.5 text-left text-xs font-bold text-ks-primary-ink"
            >
              <span className="min-w-0 break-words">{copy.systems.returnToThsl}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="open-draft-shelf-btn"
            onClick={() => {
              playTap();
              onChangeSignSystem('isl');
            }}
            className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center justify-between gap-2 self-start whitespace-normal break-words rounded-control border border-ks-border-control/50 bg-ks-surface-subtle px-3 py-1.5 text-left text-xs font-bold text-ks-ink-secondary hover:bg-ks-border"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{copy.systems.draftShelfToggle}</span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Hero Pond Card */}
      <section
        aria-label={isEn ? 'Current learning stop' : 'บทเรียนปัจจุบัน'}
        className="rounded-panel border-2 border-ks-border bg-ks-surface p-[12px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 max-w-full basis-[180px] flex-1">
            <p className="break-words text-xs font-bold text-ks-ink-secondary">
              {biomeNameFor(heroLevel.level)} ·{' '}
              {isEn ? `Unit ${heroLevel.level}` : `บทที่ ${heroLevel.level}`}
              {isDraftBrowse
                ? isEn
                  ? ' · Draft preview (0 assessed)'
                  : ' · ดูประกอบ (0 ประเมิน)'
                : ''}
            </p>
            <h1 className="break-words [overflow-wrap:anywhere] text-2xl font-bold leading-snug text-ks-ink">
              {lessonTitleFor(heroLesson)}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              setViewMode((v) => (v === 'map' ? 'list' : 'map'));
            }}
            className="ks-focus-ring inline-flex min-h-[44px] max-w-full items-center gap-1.5 whitespace-normal break-words rounded-control border-2 border-ks-border bg-ks-surface-subtle px-3 py-1.5 text-left text-sm font-bold text-ks-ink hover:bg-ks-border"
          >
            {viewMode === 'map' ? (
              <>
                <List className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{copy.learn.viewAllLessons}</span>
              </>
            ) : (
              <>
                <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{copy.learn.viewMapMode}</span>
              </>
            )}
          </button>
        </div>

        {/* Unit nodes */}
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 py-1">
          <FrogSticker
            name="peace"
            size={52}
            reducedMotion={reducedMotion}
            className="hidden shrink-0 min-[370px]:block"
            decorative
          />
          <div
            className="flex w-full min-w-0 flex-1 flex-wrap items-center gap-2"
            role="group"
            aria-label={isEn ? 'Unit lessons' : 'ด่านในบทนี้'}
          >
            {heroLevel.lessons.map((node) => {
              const isDone = displayedCompletedLessons.includes(node.id);
              const isCurrent = node.id === heroLesson.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={(e) => startLesson(node, heroLevel.level, 0, e.currentTarget)}
                  title={`${node.code} · ${lessonTitleFor(node)}`}
                  aria-label={`${node.code} ${lessonTitleFor(node)}${
                    isDone ? (isEn ? ' (Visited)' : ' (เรียนแล้ว)') : ''
                  }`}
                  className={`ks-focus-ring flex min-h-[44px] min-w-[44px] max-w-full items-center justify-center whitespace-normal break-words rounded-full border-2 px-3 py-1.5 text-center text-xs font-bold transition-colors ${
                    isDone
                      ? 'border-ks-reward-depth bg-ks-reward text-ks-reward-ink'
                      : isCurrent
                        ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink ring-4 ring-ks-primary-soft'
                        : 'border-ks-border bg-ks-surface-subtle text-ks-ink-secondary'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                  ) : (
                    node.code
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {resumableAttemptMeta && (
          <p className="mt-2 text-xs font-bold text-ks-focus">
            {copy.learn.resumeUnresolvedLabel(
              resumableAttemptMeta.kind === 'lesson'
                ? lessonTitleFor(resumableAttemptMeta.lesson)
                : resumableAttemptMeta.kind === 'scenario'
                  ? isEn
                    ? resumableAttemptMeta.pack.titleEn
                    : resumableAttemptMeta.pack.titleTh
                  : copy.learn.reviewDue(resumableAttemptMeta.checkpoint.signIds.length)
            )}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          {resumableAttemptMeta ? (
            <ActionButton
              variant="primary"
              size="lg"
              onClick={(e) => resumeSavedAttempt(e.currentTarget)}
            >
              {isEn ? 'Resume check' : 'ทำแบบฝึกหัดที่ค้างไว้ต่อ'}
            </ActionButton>
          ) : (
            <ActionButton
              variant="primary"
              size="lg"
              onClick={(e) =>
                startLesson(
                  heroLesson,
                  heroLevel.level,
                  resumeLessonNode?.stepIdx ?? 0,
                  e.currentTarget
                )
              }
            >
              <span className="min-[370px]:hidden">
                {displayedCompletedLessons.length > 0 || resumeLessonNode
                  ? isEn
                    ? 'Continue'
                    : 'เรียนต่อ'
                  : isEn
                    ? 'Start lesson'
                    : 'เริ่มเรียน'}
              </span>
              <span className="hidden min-[370px]:inline">
                {displayedCompletedLessons.length > 0 || resumeLessonNode
                  ? copy.learn.continueLesson(lessonTitleFor(heroLesson))
                  : copy.learn.startLesson(lessonTitleFor(heroLesson))}
              </span>
            </ActionButton>
          )}

          {dueReviews.length > 0 ? (
            <div className="space-y-1.5 rounded-control border border-ks-reward-depth bg-ks-reward-soft p-3">
              <p className="text-xs font-semibold text-ks-reward-ink">
                {hasAssistedDue
                  ? copy.learn.dueRationaleAssisted
                  : copy.learn.dueRationaleRecall}{' '}
                · {copy.learn.dueEstimate(Math.max(1, Math.ceil(dueReviews.length * 0.5)))}
              </p>
              <ActionButton
                variant="reward"
                fullWidth
                onClick={(e) => startDueReviewSession(e.currentTarget)}
              >
                <span>{copy.learn.reviewDue(dueReviews.length)}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </ActionButton>
            </div>
          ) : savedInSystem.length > 0 && !isDraftBrowse ? (
            <ActionButton variant="secondary" onClick={onOpenSavedDictionary}>
              <span>{copy.learn.savedQuickLink}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
          ) : null}
        </div>
      </section>

      {/* Single-column mobile curriculum stack inside 430px app frame */}
      <div className="flex flex-col gap-5">
        <div className="min-w-0 flex-1 space-y-5">
          {viewMode === 'list' ? (
            <section
              aria-label={copy.learn.viewAllLessons}
              className="space-y-2.5 rounded-panel border-2 border-ks-border bg-ks-surface p-4"
            >
              <h2 className="text-lg font-bold text-ks-ink">{copy.learn.viewAllLessons}</h2>
              <div className="divide-y divide-ks-border">
                {allLessonsFlat.map(
                  ({ level, lesson, prevLesson, completed, recommendedNext }) => {
                    const prevDone =
                      !prevLesson || displayedCompletedLessons.includes(prevLesson.id);
                    const trust = summarizeLessonContentTrust(lesson, signMap, signSystem);
                    return (
                      <div
                        key={lesson.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-ks-surface-subtle px-2 py-0.5 text-xs font-bold text-ks-ink-secondary">
                              LV {level.level} · {lesson.code}
                            </span>
                            {trust.allTextOnly && (
                              <span className="rounded-md bg-ks-reward-soft px-2 py-0.5 text-xs font-bold text-ks-reward-ink">
                                {isEn ? 'Text preview' : 'คำอธิบาย · รอคลิป'}
                              </span>
                            )}
                            {!trust.allTextOnly && trust.allPending && (
                              <span className="rounded-md bg-ks-reward-soft px-2 py-0.5 text-xs font-bold text-ks-reward-ink">
                                {isEn ? 'Pending review' : 'ดูประกอบ · รอตรวจ'}
                              </span>
                            )}
                            {completed && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-ks-primary-soft px-2 py-0.5 text-xs font-bold text-ks-ink">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                {isEn ? 'Visited' : 'เคยเรียนแล้ว'}
                              </span>
                            )}
                            {!prevDone && !completed && !isDraftBrowse && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-ks-ink-muted">
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                {copy.learn.lockedReason(lessonTitleFor(prevLesson!))}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-base font-bold text-ks-ink">
                            {lessonTitleFor(lesson)}
                          </div>
                        </div>

                        <ActionButton
                          variant={recommendedNext ? 'primary' : 'secondary'}
                          aria-label={`${
                            completed
                              ? isEn
                                ? 'Practice'
                                : 'ฝึกซ้ำ'
                              : isEn
                                ? 'Open'
                                : 'เปิดดู'
                          } ${lesson.id} ${lessonTitleFor(lesson)}`}
                          onClick={(e) =>
                            startLesson(lesson, level.level, 0, e.currentTarget)
                          }
                        >
                          {completed
                            ? isEn
                              ? 'Practice'
                              : 'ฝึกซ้ำ'
                            : isEn
                              ? 'Open'
                              : 'เรียน'}
                        </ActionButton>
                      </div>
                    );
                  }
                )}
              </div>
            </section>
          ) : (
            <div className="space-y-4">
              {CURRICULUM_LEVELS.map((lvl) => {
                const doneCount = lvl.lessons.filter((l) =>
                  displayedCompletedLessons.includes(l.id)
                ).length;
                const totalCount = lvl.lessons.length;
                const isOpen = expandedLevel === lvl.level;
                const allDone = !isDraftBrowse && doneCount === totalCount;
                const chestClaimed = !isDraftBrowse && claimedChests.includes(lvl.level);

                return (
                  <section
                    key={lvl.level}
                    ref={(el) => {
                      levelRefs.current[lvl.level] = el;
                    }}
                    className="overflow-hidden rounded-panel border-2 border-ks-border bg-ks-surface"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => {
                        playTap();
                        setExpandedLevel(isOpen ? 0 : lvl.level);
                      }}
                      className={`ks-focus-ring flex w-full min-w-0 items-center justify-between gap-2 px-[12px] py-[12px] text-left transition-colors ${lvl.bannerStyle}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="max-w-full break-words rounded-full bg-black/20 px-2.5 py-0.5 text-xs font-bold tabular-nums">
                            LV {lvl.level} · {biomeNameFor(lvl.level)}
                          </span>
                          <span className="max-w-full break-words rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#2C3424] tabular-nums">
                            {doneCount}/{totalCount}
                          </span>
                        </div>
                        <h2 className="mt-1 break-words [overflow-wrap:anywhere] text-lg font-bold leading-snug">
                          {levelTitleFor(lvl)}
                        </h2>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        ref={(el) => {
                          levelMapRefs.current[lvl.level] = el;
                        }}
                        className="relative overflow-hidden px-4 py-5"
                        style={{
                          backgroundImage: `url(${lvl.mapImage})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }}
                      >
                        <React.Suspense fallback={null}>
                          <WorldSceneOverlay
                            level={lvl.level}
                            completedNodeIndices={lvl.lessons
                              .map((n, i) =>
                                displayedCompletedLessons.includes(n.id) ? i : -1
                              )
                              .filter((i) => i >= 0)}
                            recentCompletedIndex={
                              recentCompletedNode?.level === lvl.level
                                ? recentCompletedNode.index
                                : null
                            }
                            totalNodes={lvl.lessons.length}
                            reducedMotion={reducedMotion}
                            paused={Boolean(session) || viewMode !== 'map'}
                          />
                        </React.Suspense>

                        {pendingMapHop &&
                          pendingMapHop.level === lvl.level &&
                          !reducedMotion && (
                            <>
                              <div
                                ref={hopShadowRef}
                                aria-hidden="true"
                                className="pointer-events-none absolute top-0 left-0 z-20 h-3 w-10 rounded-full bg-[#2C3424]"
                                style={{ opacity: 0.2 }}
                              />
                              <div
                                ref={hopSpriteRef}
                                aria-hidden="true"
                                data-kero-map-hop="true"
                                className="pointer-events-none absolute top-0 left-0 z-30"
                              >
                                <FrogSticker name="hero" size={48} preferStatic decorative />
                              </div>
                            </>
                          )}

                        <div className="relative z-10 flex flex-col items-center gap-4">
                          {lvl.lessons.map((node) => {
                            const isDone = displayedCompletedLessons.includes(node.id);
                            const isSelected = selectedInspectorLessonId === node.id;
                            const isHopDest = activeHopTarget === `node:${node.id}`;
                            return (
                              <div
                                key={node.id}
                                className={`relative flex max-w-full flex-col items-center ${node.offsetClass}`}
                              >
                                {isHopDest && !reducedMotion && (
                                  <span
                                    aria-hidden="true"
                                    className="ks-node-pulse pointer-events-none absolute -inset-1 h-[72px] w-[72px] rounded-full border-4 border-ks-reward"
                                  />
                                )}
                                <button
                                  ref={(el) => {
                                    nodeBtnRefs.current[node.id] = el;
                                  }}
                                  type="button"
                                  onClick={(e) => {
                                    setSelectedInspectorLessonId(node.id);
                                    startLesson(node, lvl.level, 0, e.currentTarget);
                                  }}
                                  className={`ks-focus-ring flex h-[64px] w-[64px] items-center justify-center rounded-full border-2 border-white shadow-md transition-transform active:translate-y-0.5 ${
                                    isDone
                                      ? 'border-b-[5px] border-b-[#B68B1E] bg-[#FFE394] text-[#4A3406]'
                                      : `${lvl.nodeStyle} ${isSelected ? 'ring-4 ring-white/85' : ''}`
                                  }`}
                                  aria-label={`${node.id} ${lessonTitleFor(node)}`}
                                >
                                  {isDone ? (
                                    <Check className="h-7 w-7 stroke-[3]" aria-hidden="true" />
                                  ) : (
                                    <FrogSticker
                                      name={node.sticker}
                                      size={46}
                                      preferStatic={!isSelected}
                                      reducedMotion={reducedMotion}
                                      decorative
                                    />
                                  )}
                                </button>
                                <span className="mt-1.5 max-w-full break-words [overflow-wrap:anywhere] rounded-full border border-ks-border bg-ks-surface px-3 py-0.5 text-center text-xs font-bold text-ks-ink shadow-sm">
                                  {lessonTitleFor(node)}
                                </span>
                              </div>
                            );
                          })}

                          {/* End-of-Level Chest (hidden from claiming inside draft reference browse) */}
                          {!isDraftBrowse && (
                            <div className="relative flex flex-col items-center gap-2 pt-2 text-center">
                              <div
                                className="relative flex h-14 w-16 items-center justify-center"
                                aria-hidden="true"
                              >
                                {chestCelebration?.level === lvl.level && !reducedMotion && (
                                  <span className="ks-chest-glow absolute inset-0 rounded-full bg-ks-reward" />
                                )}
                                <svg
                                  viewBox="0 0 64 52"
                                  className="relative h-14 w-16 overflow-visible"
                                >
                                  <rect
                                    x="8"
                                    y="22"
                                    width="48"
                                    height="24"
                                    rx="4"
                                    fill={chestClaimed ? '#C9B182' : '#D8A348'}
                                    stroke="#6B4712"
                                    strokeWidth="2.5"
                                  />
                                  <rect
                                    x="27"
                                    y="22"
                                    width="10"
                                    height="24"
                                    fill="#FFE394"
                                    stroke="#6B4712"
                                    strokeWidth="1.5"
                                  />
                                  <circle cx="32" cy="31" r="4" fill="#4A3406" />
                                  <g
                                    className={
                                      chestCelebration?.level === lvl.level && !reducedMotion
                                        ? 'ks-chest-lid-open'
                                        : undefined
                                    }
                                    style={
                                      chestClaimed && chestCelebration?.level !== lvl.level
                                        ? {
                                            transform: 'rotate(-42deg)',
                                            transformBox: 'fill-box',
                                            transformOrigin: 'left bottom',
                                          }
                                        : undefined
                                    }
                                  >
                                    <path
                                      d="M8 22 C8 10 56 10 56 22 Z"
                                      fill={chestClaimed ? '#DAC394' : '#E8B85C'}
                                      stroke="#6B4712"
                                      strokeWidth="2.5"
                                    />
                                    <rect
                                      x="27"
                                      y="13"
                                      width="10"
                                      height="9"
                                      fill="#FFE394"
                                      stroke="#6B4712"
                                      strokeWidth="1.5"
                                    />
                                  </g>
                                </svg>
                              </div>

                              <button
                                ref={(el) => {
                                  chestBtnRefs.current[lvl.level] = el;
                                }}
                                type="button"
                                disabled={!allDone || chestClaimed}
                                onClick={() => {
                                  const res = onClaimChest(lvl.level, lvl.chestGems);
                                  if (res.claimed) {
                                    playWin();
                                    setChestCelebration({
                                      level: lvl.level,
                                      gems: res.bonusGems,
                                      unlockedIds: res.unlockedNow,
                                    });
                                    if (chestTimerRef.current !== null) {
                                      window.clearTimeout(chestTimerRef.current);
                                    }
                                    chestTimerRef.current = window.setTimeout(() => {
                                      chestTimerRef.current = null;
                                    }, 1200);
                                  }
                                }}
                                className={`ks-focus-ring min-h-[48px] max-w-full whitespace-normal break-words rounded-control border-2 px-4 py-2 text-sm font-bold shadow-sm tabular-nums ${
                                  activeHopTarget === `chest:${lvl.level}`
                                    ? 'ring-4 ring-ks-reward'
                                    : ''
                                } ${
                                  chestClaimed
                                    ? 'border-ks-border bg-ks-surface text-ks-ink-secondary'
                                    : allDone
                                      ? 'duo-btn-yellow'
                                      : 'border-ks-border bg-ks-surface text-ks-ink-muted'
                                }`}
                              >
                                {chestClaimed
                                  ? isEn
                                    ? 'Chest opened'
                                    : 'เปิดหีบสมบัติแล้ว'
                                  : allDone
                                    ? isEn
                                      ? `Open chest (+${lvl.chestGems} gems)`
                                      : `เปิดหีบรับ +${lvl.chestGems} อัญมณี`
                                    : isEn
                                      ? `Complete LV ${lvl.level} to unlock (+${lvl.chestGems})`
                                      : `จบ LV ${lvl.level} เพื่อเปิดหีบ (+${lvl.chestGems})`}
                              </button>

                              {chestCelebration?.level === lvl.level && (
                                <div
                                  role="status"
                                  aria-live="polite"
                                  className="ks-retry-reveal mt-1 flex flex-wrap items-center justify-center gap-2 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-3.5 py-2 text-xs font-bold text-ks-reward-ink shadow"
                                >
                                  <span className="tabular-nums">
                                    {isEn
                                      ? `Credited +${chestCelebration.gems} gems`
                                      : `ได้รับ +${chestCelebration.gems} อัญมณีแล้ว`}
                                  </span>
                                  {chestCelebration.unlockedIds.length > 0 && (
                                    <span>
                                      ·{' '}
                                      {chestCelebration.unlockedIds
                                        .map((id) => {
                                          const def = WARDROBE_ITEMS.find((i) => i.id === id);
                                          return def
                                            ? isEn
                                              ? def.nameEn
                                              : def.nameTh
                                            : id;
                                        })
                                        .join(', ')}
                                    </span>
                                  )}
                                  {onOpenWardrobe &&
                                    chestCelebration.unlockedIds.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenWardrobe('pin')}
                                        className="ks-focus-ring rounded-md border border-ks-reward-depth bg-ks-reward px-2 py-1 text-xs font-bold text-ks-reward-ink"
                                      >
                                        {isEn ? 'Open wardrobe' : 'เปิดตู้เสื้อผ้า'}
                                      </button>
                                    )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {/* Reachable preview shelf for original text-only items moved out of Lesson 1.2 */}
          {level1PreviewIds.length > 0 && (
            <section
              aria-label={copy.learn.level1PreviewShelfTitle}
              className="rounded-panel border-2 border-ks-border bg-ks-surface p-4"
            >
              <h2 className="text-base font-bold text-ks-ink">
                {copy.learn.level1PreviewShelfTitle}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-ks-ink-secondary">
                {copy.learn.level1PreviewShelfDesc}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {level1PreviewIds.map((id) => {
                  const entry = signMap.get(id);
                  if (!entry) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        playTap();
                        if (onOpenSignInDictionary) {
                          onOpenSignInDictionary(id, signSystem);
                        } else {
                          onOpenSavedDictionary();
                        }
                      }}
                      className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-3 py-1.5 text-sm font-bold text-ks-reward-ink"
                    >
                      <span>{getSignPrimaryLabel(entry, signSystem)}</span>
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Scenario Packs (practice-only observation turns) */}
          <section
            aria-label={copy.learn.scenariosTitle}
            className="rounded-panel border-2 border-ks-border bg-ks-surface p-4"
          >
            <h2 className="text-base font-bold text-ks-ink">{copy.learn.scenariosTitle}</h2>
            <p className="mt-0.5 text-xs font-medium text-ks-ink-secondary">
              {copy.learn.scenariosDesc}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5">
              {SCENARIO_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={(e) => startScenarioSession(pack, e.currentTarget)}
                  className="ks-focus-ring flex min-h-[56px] w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-control border-2 border-ks-border bg-ks-surface-subtle px-3 py-2.5 text-left hover:bg-ks-primary-soft"
                >
                  <div className="min-w-0 flex-1">
                    <div className="break-words [overflow-wrap:anywhere] text-sm font-bold text-ks-ink">
                      {isEn ? pack.titleEn : pack.titleTh}
                    </div>
                    <div className="break-words text-xs font-semibold text-ks-ink-secondary tabular-nums">
                      {pack.signIds.length}{' '}
                      {isEn ? 'turns · practice only' : 'ท่าต่อเนื่อง · ฝึกสังเกต'}
                    </div>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-ks-ink-secondary"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
