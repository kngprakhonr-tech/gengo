import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, AppDestination } from './components/AppShell';
import { getSignSystemLabel } from './utils/i18n';
import {
  DictionaryFilterState,
  DuoDictionaryView,
} from './components/DuoDictionaryView';
import { CURRICULUM_LEVELS, DuoLearnView } from './components/DuoLearnView';
import { DuoOnboarding, OnboardingResult } from './components/DuoOnboarding';
import type { AppSettings } from './components/DuoSettingsView';
import { useForegroundStudyTimer } from './hooks/useForegroundStudyTimer';
import { useMotionPreference } from './hooks/useMotionPreference';
import {
  DEFAULT_PROGRESS,
  loadProgress,
  loadUser,
  logoutUser,
  saveProgress,
  saveUserSafe,
  subscribeStorageError,
  UserProfile,
  UserProgress,
} from './services/api';
import {
  clearOwnedStorage,
  CompanionState,
  createDefaultCompanionState,
  loadCompanionState,
  recordQuizOutcome,
  recordRecentSign,
  recordStudySeconds,
  ResetScopes,
  saveCompanionState,
  STARTER_EQUIPPED,
  syncLessonAndWorldUnlocks,
  toggleSavedSign,
  WardrobeSlot,
  WORLD_BACKDROP_BY_LEVEL,
} from './state/companionStore';
import {
  DetectedToken,
  PlaybackSpeed,
  PracticeLaunchContext,
  SignSystem,
} from './types/sign';
import { toLocalDayKey } from './utils/calendar';
import { playTap, playWin, setSoundMuted } from './utils/soundFx';

const DuoCameraView = lazy(() =>
  import('./components/DuoCameraView').then((m) => ({ default: m.DuoCameraView }))
);
const DuoProfileView = lazy(() =>
  import('./components/DuoProfileView').then((m) => ({ default: m.DuoProfileView }))
);
const DuoSettingsView = lazy(() =>
  import('./components/DuoSettingsView').then((m) => ({ default: m.DuoSettingsView }))
);
const DuoAuthModal = lazy(() =>
  import('./components/DuoAuthModal').then((m) => ({ default: m.DuoAuthModal }))
);
const KeroWardrobe = lazy(() =>
  import('./components/KeroWardrobe').then((m) => ({ default: m.KeroWardrobe }))
);

const TAB_ORDER: Record<AppDestination, number> = {
  learn: 0,
  camera: 1,
  dictionary: 2,
  profile: 3,
};

const SETTINGS_KEY = 'kerosign_settings_v1';
const ONBOARDING_KEY = 'kerosign_onboarding_done_v1';

const DEFAULT_SETTINGS: AppSettings = {
  uiLanguage: 'th',
  dailyGoalMinutes: 5,
  defaultSlowVideo: false,
  largeText: false,
  reducedMotionOverride: false,
  compactCompanion: false,
  dailyReminder: true,
};

function loadSettings(): { settings: AppSettings; storageError: boolean } {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        settings: {
          uiLanguage: parsed.uiLanguage === 'en' ? 'en' : 'th',
          dailyGoalMinutes:
            parsed.dailyGoalMinutes === 2 ||
            parsed.dailyGoalMinutes === 5 ||
            parsed.dailyGoalMinutes === 10
              ? parsed.dailyGoalMinutes
              : 5,
          defaultSlowVideo: Boolean(parsed.defaultSlowVideo),
          largeText: Boolean(parsed.largeText),
          reducedMotionOverride: Boolean(parsed.reducedMotionOverride),
          compactCompanion: Boolean(parsed.compactCompanion),
          dailyReminder: parsed.dailyReminder ?? true,
        },
        storageError: false,
      };
    }
    return { settings: { ...DEFAULT_SETTINGS }, storageError: false };
  } catch {
    return { settings: { ...DEFAULT_SETTINGS }, storageError: true };
  }
}

export function App() {
  const initialProgress = useRef<UserProgress>(loadProgress()).current;
  const initialSettings = useRef(loadSettings()).current;

  const [user, setUser] = useState<UserProfile>(() => loadUser());
  const companionUserIdRef = useRef<string>(user.id);

  const [settings, setSettings] = useState<AppSettings>(initialSettings.settings);
  const { effectiveReducedMotion } = useMotionPreference(
    settings.reducedMotionOverride
  );

  const [storageWarning, setStorageWarning] = useState<boolean>(
    initialSettings.storageError
  );

  useEffect(() => {
    return subscribeStorageError((failed) => {
      if (failed) setStorageWarning(true);
    });
  }, []);

  const levelLessonsList = useMemo(
    () =>
      CURRICULUM_LEVELS.map((l) => ({
        level: l.level,
        lessonIds: l.lessons.map((n) => n.id),
      })),
    []
  );

  const [companion, setCompanion] = useState<CompanionState>(() => {
    const loaded = loadCompanionState(user.id);
    if (loaded.storageError) {
      setStorageWarning(true);
    }
    return syncLessonAndWorldUnlocks(loaded.state, {
      completedLessons: initialProgress.completedLessons,
      claimedChests: initialProgress.claimedChests,
      levelLessons: CURRICULUM_LEVELS.map((l) => ({
        level: l.level,
        lessonIds: l.lessons.map((n) => n.id),
      })),
    }).nextState;
  });
  const companionRef = useRef<CompanionState>(companion);
  companionRef.current = companion;

  const [activeTab, setActiveTab] = useState<AppDestination>('learn');
  const [navDirection, setNavDirection] = useState<'forward' | 'backward' | 'none'>('none');
  const [immersiveLesson, setImmersiveLesson] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [learnExpandedLevel, setLearnExpandedLevel] = useState<number | undefined>(undefined);
  const [newlyBloomedKeys, setNewlyBloomedKeys] = useState<string[]>([]);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollByTabRef = useRef<Partial<Record<AppDestination, number>>>({});

  const switchTabPreservingScroll = useCallback(
    (nextTab: AppDestination) => {
      if (mainScrollRef.current) {
        scrollByTabRef.current[activeTab] = mainScrollRef.current.scrollTop;
      }
      if (nextTab !== activeTab) {
        setNavDirection(TAB_ORDER[nextTab] > TAB_ORDER[activeTab] ? 'forward' : 'backward');
      }
      setActiveTab(nextTab);
    },
    [activeTab]
  );

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const savedTop = scrollByTabRef.current[activeTab] ?? 0;
    window.requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = savedTop;
      }
    });
  }, [activeTab]);

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [onboardingInitialMode, setOnboardingInitialMode] = useState<
    'first-visit' | 'setup'
  >('first-visit');

  const [showSettingsView, setShowSettingsView] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showWardrobe, setShowWardrobe] = useState<boolean>(false);
  const [wardrobeInitialSlot, setWardrobeInitialSlot] = useState<WardrobeSlot>('headwear');

  const [signSystem, setSignSystem] = useState<SignSystem>(initialProgress.signSystem);
  const [hasSwitchedSystem, setHasSwitchedSystem] = useState<boolean>(
    initialProgress.hasSwitchedSystem
  );
  const [completedLessons, setCompletedLessons] = useState<string[]>(
    initialProgress.completedLessons
  );
  const completedLessonsRef = useRef<string[]>(completedLessons);
  completedLessonsRef.current = completedLessons;

  const [claimedChests, setClaimedChests] = useState<number[]>(
    initialProgress.claimedChests
  );
  const claimedChestsRef = useRef<number[]>(claimedChests);
  claimedChestsRef.current = claimedChests;
  const [claimedQuests, setClaimedQuests] = useState<string[]>(
    initialProgress.claimedQuests
  );
  const [xp, setXp] = useState<number>(initialProgress.xp);
  const [gems, setGems] = useState<number>(initialProgress.gems);
  const [hearts, setHearts] = useState<number>(initialProgress.hearts);
  const [streak, setStreak] = useState<number>(initialProgress.streak);
  const [muted, setMuted] = useState<boolean>(false);
  const [initialLevelOverride, setInitialLevelOverride] = useState<number | undefined>(
    undefined
  );
  const [triggerReviewNonce, setTriggerReviewNonce] = useState<number>(0);

  // Dictionary preserved query, filters & selection across round-trips
  const [dictionaryFilterState, setDictionaryFilterState] =
    useState<DictionaryFilterState>({
      query: '',
      category: 'all',
      scope: 'all',
      videoOnly: true,
      selectedId: null,
    });

  // Practice context & manual word chips (no silent 7-token truncation)
  const [practiceContext, setPracticeContext] = useState<PracticeLaunchContext>({
    system: initialProgress.signSystem,
    signId: 'hello',
    source: 'tab',
    speed: initialSettings.settings.defaultSlowVideo ? 0.5 : 1,
    returnTarget: 'learn',
  });
  const [tokens, setTokens] = useState<DetectedToken[]>([]);
  const [customWords, setCustomWords] = useState<string[]>([]);

  const announce = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  // Persist settings & large text preference
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      setStorageWarning(true);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.style.fontSize = settings.largeText ? '18px' : '16px';
      document.documentElement.lang = settings.uiLanguage === 'en' ? 'en' : 'th';
    }
  }, [settings]);

  // Persist core progress (strictly existing fields)
  useEffect(() => {
    void saveProgress({
      signSystem,
      hasSwitchedSystem,
      completedLessons,
      claimedChests,
      claimedQuests,
      xp,
      gems,
      hearts,
      streak,
    });
  }, [
    signSystem,
    hasSwitchedSystem,
    completedLessons,
    claimedChests,
    claimedQuests,
    xp,
    gems,
    hearts,
    streak,
  ]);

  // Persist companion state strictly under current companionUserIdRef
  useEffect(() => {
    const res = saveCompanionState(companionUserIdRef.current, companion);
    if (!res.ok) setStorageWarning(true);
  }, [companion]);

  // Reconcile lesson & world unlocks whenever lessons/chests advance
  useEffect(() => {
    setCompanion((prev) => {
      const synced = syncLessonAndWorldUnlocks(prev, {
        completedLessons,
        claimedChests,
        levelLessons: levelLessonsList,
      });
      return synced.nextState;
    });
  }, [completedLessons, claimedChests, levelLessonsList]);

  // Active foreground study timer on Learn & Practice
  const handleTimerTick = useCallback((seconds: number) => {
    setCompanion((prev) => recordStudySeconds(prev, seconds));
  }, []);

  useForegroundStudyTimer({
    active:
      !showOnboarding &&
      !showSettingsView &&
      (activeTab === 'learn' || activeTab === 'camera'),
    onTickSeconds: handleTimerTick,
  });

  const switchSignSystem = (next: SignSystem) => {
    if (next === signSystem) return;
    playTap();
    setSignSystem(next);
    setHasSwitchedSystem(true);
    setPracticeContext((prev) => ({ ...prev, system: next }));
    announce(getSignSystemLabel(next, settings.uiLanguage));
  };

  const toggleSignSystem = () => {
    switchSignSystem(signSystem === 'thsl' ? 'isl' : 'thsl');
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  };

  const switchToUser = (nextUser: UserProfile): boolean => {
    const ok = saveUserSafe(nextUser);
    if (!ok) setStorageWarning(true);

    if (nextUser.id !== companionUserIdRef.current) {
      companionUserIdRef.current = nextUser.id;
      const loaded = loadCompanionState(nextUser.id);
      if (loaded.storageError) setStorageWarning(true);
      const synced = syncLessonAndWorldUnlocks(loaded.state, {
        completedLessons,
        claimedChests,
        levelLessons: levelLessonsList,
      });
      companionRef.current = synced.nextState;
      setCompanion(synced.nextState);
    }
    setUser(nextUser);
    return ok;
  };

  const handleLogout = async () => {
    playTap();
    const guest = await logoutUser();
    switchToUser(guest);
  };

  const handleCompleteOnboarding = (res: OnboardingResult) => {
    setSignSystem(res.signSystem);
    setPracticeContext((prev) => ({ ...prev, system: res.signSystem }));
    setSettings((prev) => ({ ...prev, dailyGoalMinutes: res.dailyGoalMinutes }));
    switchToUser({
      ...user,
      name: res.name,
      avatar: res.avatar,
    });
    setInitialLevelOverride(res.startLevel);
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      setStorageWarning(true);
    }
    setShowOnboarding(false);
  };

  const handleSkipOnboarding = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      setStorageWarning(true);
    }
    setShowOnboarding(false);
  };

  const openWardrobeTo = useCallback((slot: WardrobeSlot = 'headwear') => {
    setWardrobeInitialSlot(slot);
    setShowWardrobe(true);
  }, []);

  const handleMarkBlossomSeen = useCallback((key: string) => {
    setNewlyBloomedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev));
  }, []);

  const handleCompleteLesson = (
    lessonId: string,
    xpEarned: number,
    gemsEarned: number
  ) => {
    setHearts((h) => Math.min(5, h + 1));
    const alreadyDone = completedLessonsRef.current.includes(lessonId);
    if (alreadyDone) {
      return {
        firstTime: false,
        unlockedNow: [] as string[],
        worldCompletedLevel: null as number | null,
        unlockedBackdropId: null as string | null,
      };
    }

    const nextCompleted = [...completedLessonsRef.current, lessonId];
    completedLessonsRef.current = nextCompleted;
    setCompletedLessons(nextCompleted);
    setXp((prev) => prev + xpEarned);
    setGems((prev) => prev + gemsEarned);

    const synced = syncLessonAndWorldUnlocks(companionRef.current, {
      completedLessons: nextCompleted,
      claimedChests: claimedChestsRef.current,
      levelLessons: levelLessonsList,
    });
    companionRef.current = synced.nextState;
    setCompanion(synced.nextState);

    let worldCompletedLevel: number | null = null;
    let unlockedBackdropId: string | null = null;
    for (const lvl of levelLessonsList) {
      if (lvl.lessonIds.includes(lessonId) && lvl.lessonIds.every((id) => nextCompleted.includes(id))) {
        const bgId = WORLD_BACKDROP_BY_LEVEL[lvl.level];
        if (bgId && synced.unlockedNow.includes(bgId)) {
          worldCompletedLevel = lvl.level;
          unlockedBackdropId = bgId;
        }
      }
    }

    announce(
      settings.uiLanguage === 'en'
        ? `Completed lesson ${lessonId}, earned ${xpEarned} XP`
        : `เรียนจบบทที่ ${lessonId} ได้รับ ${xpEarned} XP`
    );

    return {
      firstTime: true,
      unlockedNow: synced.unlockedNow,
      worldCompletedLevel,
      unlockedBackdropId,
    };
  };

  const handleClaimChest = (level: number, bonusGems: number) => {
    if (claimedChestsRef.current.includes(level)) {
      return { claimed: false, bonusGems: 0, unlockedNow: [] as string[] };
    }
    const nextChests = [...claimedChestsRef.current, level];
    claimedChestsRef.current = nextChests;
    setClaimedChests(nextChests);
    setGems((g) => g + bonusGems);

    const synced = syncLessonAndWorldUnlocks(companionRef.current, {
      completedLessons: completedLessonsRef.current,
      claimedChests: nextChests,
      levelLessons: levelLessonsList,
    });
    companionRef.current = synced.nextState;
    setCompanion(synced.nextState);

    announce(
      settings.uiLanguage === 'en'
        ? `Opened LV ${level} chest, earned ${bonusGems} gems`
        : `เปิดหีบสมบัติ LV ${level} ได้รับ ${bonusGems} อัญมณี`
    );

    return {
      claimed: true,
      bonusGems,
      unlockedNow: synced.unlockedNow,
    };
  };

  const handleRecordQuizOutcome = (opts: {
    system: SignSystem;
    signId: string;
    correct: boolean;
  }) => {
    const outcome = recordQuizOutcome(companionRef.current, opts);
    companionRef.current = outcome.nextState;
    setCompanion(outcome.nextState);
    if (outcome.blossomAdded) {
      const key = outcome.blossomAdded.key;
      setNewlyBloomedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }
    return {
      blossomAdded: Boolean(outcome.blossomAdded),
      blossomKey: outcome.blossomAdded?.key ?? null,
      unlockedNow: outcome.unlockedNow,
    };
  };

  const handleGoToPractice = (ctx: PracticeLaunchContext) => {
    setPracticeContext(ctx);
    setSignSystem(ctx.system);
    setCompanion((prev) => recordRecentSign(prev, ctx.system, ctx.signId));
    switchTabPreservingScroll('camera');
  };

  const handleResetScoped = (scopes: ResetScopes) => {
    playTap();
    clearOwnedStorage(scopes, companionUserIdRef.current);

    if (scopes.progress) {
      setCompletedLessons(DEFAULT_PROGRESS.completedLessons);
      setClaimedChests(DEFAULT_PROGRESS.claimedChests);
      setClaimedQuests(DEFAULT_PROGRESS.claimedQuests);
      setXp(DEFAULT_PROGRESS.xp);
      setGems(DEFAULT_PROGRESS.gems);
      setHearts(DEFAULT_PROGRESS.hearts);
      setStreak(DEFAULT_PROGRESS.streak);
      setHasSwitchedSystem(false);
    }

    if (scopes.companion) {
      const nextCompanion = createDefaultCompanionState();
      companionRef.current = nextCompanion;
      setCompanion(nextCompanion);
    }

    if (scopes.settings) {
      setSettings({ ...DEFAULT_SETTINGS });
    }

    if (scopes.onboarding) {
      setOnboardingInitialMode('first-visit');
      setShowOnboarding(true);
    }

    announce(
      settings.uiLanguage === 'en'
        ? 'Selected local data cleared'
        : 'ล้างข้อมูลที่เลือกเรียบร้อยแล้ว'
    );
  };

  const todayStudySeconds =
    companion.studySecondsByDay[toLocalDayKey()] ?? 0;

  const overlayFallback = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182014]/30">
      <p
        role="status"
        className="rounded-control border-2 border-ks-border bg-ks-surface px-4 py-2 text-sm font-bold text-ks-ink shadow"
      >
        {settings.uiLanguage === 'en' ? 'Loading…' : 'กำลังโหลด…'}
      </p>
    </div>
  );

  return (
    <>
      <AppShell
        activeTab={activeTab}
        navDirection={navDirection}
        mainRef={mainScrollRef}
        onSelectTab={(tab) => {
          playTap();
          if (tab === 'camera' && activeTab !== 'camera') {
            setPracticeContext((prev) => ({
              ...prev,
              system: signSystem,
              source: 'tab',
            }));
          }
          switchTabPreservingScroll(tab);
        }}
        uiLanguage={settings.uiLanguage}
        immersiveMode={activeTab === 'learn' && immersiveLesson}
        reducedMotion={effectiveReducedMotion}
        storageWarning={storageWarning}
        statusMessage={statusMessage}
      >
        <Suspense key={activeTab} fallback={
          <p role="status" className="p-4 text-ks-ink">
            {settings.uiLanguage === 'en' ? 'Loading…' : 'กำลังโหลด…'}
          </p>
        }>
        {activeTab === 'learn' && (
          <DuoLearnView
            signSystem={signSystem}
            uiLanguage={settings.uiLanguage}
            onChangeSignSystem={switchSignSystem}
            completedLessons={completedLessons}
            claimedChests={claimedChests}
            hearts={hearts}
            dailyGoalMinutes={settings.dailyGoalMinutes}
            todayStudySeconds={todayStudySeconds}
            defaultSlowVideo={settings.defaultSlowVideo}
            reducedMotion={effectiveReducedMotion}
            companion={companion}
            initialLevelOverride={initialLevelOverride}
            expandedLevel={learnExpandedLevel}
            onExpandedLevelChange={setLearnExpandedLevel}
            triggerReviewNonce={triggerReviewNonce}
            onLoseHeart={() => setHearts((h) => Math.max(1, h - 1))}
            onCompleteLesson={handleCompleteLesson}
            onClaimChest={handleClaimChest}
            onToggleSaveSign={(sys, sId) =>
              setCompanion((prev) => toggleSavedSign(prev, sys, sId))
            }
            onRecordQuizOutcome={handleRecordQuizOutcome}
            onSaveResume={(sys, lessonId, signId, stepIdx) =>
              setCompanion((prev) => ({
                ...prev,
                resume: {
                  ...prev.resume,
                  [sys]: { lessonId, signId, stepIdx },
                },
              }))
            }
            onClearResume={(sys) =>
              setCompanion((prev) => {
                const nextResume = { ...prev.resume };
                delete nextResume[sys];
                return { ...prev, resume: nextResume };
              })
            }
            onGoToPractice={handleGoToPractice}
            onOpenSavedDictionary={() => {
              setDictionaryFilterState((prev) => ({ ...prev, scope: 'saved' }));
              switchTabPreservingScroll('dictionary');
            }}
            onOpenPond={() => switchTabPreservingScroll('profile')}
            onOpenWardrobe={openWardrobeTo}
            onImmersiveChange={setImmersiveLesson}
          />
        )}

        {activeTab === 'camera' && (
          <DuoCameraView
            isActiveTab={activeTab === 'camera'}
            practiceContext={practiceContext}
            uiLanguage={settings.uiLanguage}
            reducedMotion={effectiveReducedMotion}
            tokens={tokens}
            customWords={customWords}
            onAddToken={(sId) =>
              setTokens((prev) => [
                ...prev,
                {
                  id: `${sId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  signId: sId,
                  confidence: 0,
                  timestamp: 'manual',
                  system: practiceContext.system,
                },
              ])
            }
            onAddCustomPhrase={(text) => setCustomWords((prev) => [...prev, text])}
            onUndoPhrase={() => {
              if (customWords.length > 0) {
                setCustomWords((prev) => prev.slice(0, -1));
              } else {
                setTokens((prev) => prev.slice(0, -1));
              }
            }}
            onClearPhrase={() => {
              setTokens([]);
              setCustomWords([]);
            }}
            onSelectSign={(sId) =>
              setPracticeContext((prev) => ({ ...prev, signId: sId }))
            }
            onSpeedChange={(spd: PlaybackSpeed) =>
              setPracticeContext((prev) => ({ ...prev, speed: spd }))
            }
            onToggleSignSystem={toggleSignSystem}
            onOpenInDictionary={(sId) => {
              setDictionaryFilterState((prev) => ({ ...prev, selectedId: sId }));
              switchTabPreservingScroll('dictionary');
            }}
            onReturnBack={() => switchTabPreservingScroll(practiceContext.returnTarget)}
            onLogSelfPractice={(sys, sId) => {
              setCompanion((prev) => recordRecentSign(prev, sys, sId));
              announce(
                settings.uiLanguage === 'en'
                  ? 'Self-practice recorded'
                  : 'บันทึกการฝึกด้วยตนเองแล้ว'
              );
            }}
          />
        )}

        {activeTab === 'dictionary' && (
          <DuoDictionaryView
            signSystem={signSystem}
            uiLanguage={settings.uiLanguage}
            reducedMotion={effectiveReducedMotion}
            defaultSlowVideo={settings.defaultSlowVideo}
            savedKeys={companion.saved}
            recentKeys={companion.recent}
            filterState={dictionaryFilterState}
            onChangeFilterState={setDictionaryFilterState}
            onToggleSaveSign={(sys, sId) =>
              setCompanion((prev) => toggleSavedSign(prev, sys, sId))
            }
            onPracticeInCamera={(sId, spd, sys) =>
              handleGoToPractice({
                system: sys,
                signId: sId,
                source: 'dictionary',
                speed: spd,
                returnTarget: 'dictionary',
              })
            }
          />
        )}

        {activeTab === 'profile' && (
          <DuoProfileView
            user={user}
            signSystem={signSystem}
            uiLanguage={settings.uiLanguage}
            reducedMotion={effectiveReducedMotion}
            compactCompanion={settings.compactCompanion}
            pondPaused={showWardrobe || showSettingsView || showAuthModal}
            newlyBloomedKeys={newlyBloomedKeys}
            onMarkBlossomSeen={handleMarkBlossomSeen}
            xp={xp}
            gems={gems}
            legacyStreak={streak}
            completedLessons={completedLessons}
            hasSwitchedSystem={hasSwitchedSystem}
            claimedQuests={claimedQuests}
            dailyGoalMinutes={settings.dailyGoalMinutes}
            todayStudySeconds={todayStudySeconds}
            companion={companion}
            onClaimQuest={(id, xpR, gemR) => {
              if (!claimedQuests.includes(id)) {
                playWin();
                setClaimedQuests((prev) => [...prev, id]);
                setXp((p) => p + xpR);
                setGems((p) => p + gemR);
                announce(
                  settings.uiLanguage === 'en'
                    ? `Claimed milestone reward +${xpR} XP`
                    : `รับรางวัลภารกิจ +${xpR} XP แล้ว`
                );
              }
            }}
            onOpenAuth={() => {
              playTap();
              setShowAuthModal(true);
            }}
            onOpenSettings={() => setShowSettingsView(true)}
            onOpenWardrobe={() => openWardrobeTo('headwear')}
            onFeedKero={() =>
              setCompanion((prev) => ({ ...prev, snackCount: prev.snackCount + 1 }))
            }
            onWaterPond={() =>
              setCompanion((prev) => ({ ...prev, waterCount: prev.waterCount + 1 }))
            }
            onOpenSignInDictionary={(sId, sys) => {
              if (sys !== signSystem) setSignSystem(sys);
              setDictionaryFilterState((prev) => ({
                ...prev,
                scope: 'all',
                selectedId: sId,
              }));
              switchTabPreservingScroll('dictionary');
            }}
            onRemoveSavedSign={(sys, sId) =>
              setCompanion((prev) => toggleSavedSign(prev, sys, sId))
            }
            onJumpToSaved={() => {
              setDictionaryFilterState((prev) => ({
                ...prev,
                scope: 'saved',
                selectedId: null,
              }));
              switchTabPreservingScroll('dictionary');
            }}
            onJumpToReview={() => {
              switchTabPreservingScroll('learn');
              setTriggerReviewNonce((n) => n + 1);
            }}
            onJumpToLessons={() => switchTabPreservingScroll('learn')}
          />
        )}
        </Suspense>
      </AppShell>

      {showOnboarding && (
        <DuoOnboarding
          uiLanguage={settings.uiLanguage}
          reducedMotion={effectiveReducedMotion}
          initialMode={onboardingInitialMode}
          onComplete={handleCompleteOnboarding}
          onSkip={handleSkipOnboarding}
          onOpenDictionary={() => {
            handleSkipOnboarding();
            switchTabPreservingScroll('dictionary');
          }}
          onFirstTryComplete={() =>
            setCompanion((prev) => ({ ...prev, firstTryCompleted: true }))
          }
        />
      )}

      {showSettingsView && (
        <Suspense fallback={overlayFallback}>
          <DuoSettingsView
            user={user}
            signSystem={signSystem}
            muted={muted}
            settings={settings}
            storageWarning={storageWarning}
            onClose={() => setShowSettingsView(false)}
            onUpdateUser={switchToUser}
            onToggleSignSystem={toggleSignSystem}
            onToggleMute={toggleMute}
            onUpdateSettings={setSettings}
            onOpenAuth={() => setShowAuthModal(true)}
            onOpenOnboarding={() => {
              setShowSettingsView(false);
              setOnboardingInitialMode('setup');
              setShowOnboarding(true);
            }}
            onLogout={handleLogout}
            onResetScoped={handleResetScoped}
          />
        </Suspense>
      )}

      {showAuthModal && (
        <Suspense fallback={overlayFallback}>
          <DuoAuthModal
            open={showAuthModal}
            uiLanguage={settings.uiLanguage}
            currentUser={user}
            reducedMotion={effectiveReducedMotion}
            onClose={() => setShowAuthModal(false)}
            onSuccess={switchToUser}
          />
        </Suspense>
      )}

      {showWardrobe && (
        <Suspense fallback={overlayFallback}>
          <KeroWardrobe
            open={showWardrobe}
            initialSlot={wardrobeInitialSlot}
            onClose={() => setShowWardrobe(false)}
            companion={companion}
            uiLanguage={settings.uiLanguage}
            reducedMotion={effectiveReducedMotion}
            onEquipItem={(slot: WardrobeSlot, itemId: string | null) =>
              setCompanion((prev) => ({
                ...prev,
                equipped: {
                  ...prev.equipped,
                  [slot]: itemId,
                },
              }))
            }
            onRestoreDefaults={() =>
              setCompanion((prev) => ({
                ...prev,
                equipped: { ...STARTER_EQUIPPED },
              }))
            }
          />
        </Suspense>
      )}
    </>
  );
}

export default App;
