import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, AppDestination, StorageWarningBannerState } from './components/AppShell';
import { getSignSystemLabel } from './utils/i18n';
import {
  DictionaryFilterState,
  DuoDictionaryView,
} from './components/DuoDictionaryView';
import { CURRICULUM_LEVELS, DuoLearnView } from './components/DuoLearnView';
import { DuoOnboarding, OnboardingResult } from './components/DuoOnboarding';
import type { AppSettings } from './components/DuoSettingsView';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';
import { SIGN_ENTRIES } from './data/signData';
import { useForegroundStudyTimer } from './hooks/useForegroundStudyTimer';
import { useMotionPreference } from './hooks/useMotionPreference';
import {
  DEFAULT_PROGRESS,
  DEFAULT_USER,
  loadProgressSnapshot,
  loadUserSnapshot,
  logoutUser,
  PROGRESS_KEY,
  saveProgressWithStatus,
  saveUserWithStatus,
  subscribeStorageError,
  USER_KEY,
  UserProfile,
  UserProgress,
} from './services/api';
import {
  clearOwnedStorage,
  companionStorageKey,
  CompanionState,
  createDefaultCompanionState,
  loadCompanionSnapshot,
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
  LessonReturnContext,
  PlaybackSpeed,
  PracticeLaunchContext,
  SignSystem,
} from './types/sign';
import { toLocalDayKey } from './utils/calendar';
import { resolveSignMedia } from './utils/signMedia';
import { playTap, playWin, setSoundMuted } from './utils/soundFx';
import {
  createDomainHealth,
  DomainStorageHealth,
  isFutureSchemaRecord,
  isPlainObject,
  isWriteProtectedStatus,
  safeReadRaw,
  safeWriteRaw,
  StorageDomain,
  StorageReadSnapshot,
} from './utils/storageSafety';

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

const LEVEL_LESSONS_LIST = CURRICULUM_LEVELS.map((l) => ({
  level: l.level,
  lessonIds: l.lessons.map((n) => n.id),
}));

function loadSettingsSnapshot(): StorageReadSnapshot<AppSettings> {
  const res = safeReadRaw(SETTINGS_KEY);
  if (res.status === 'denied') {
    return {
      value: { ...DEFAULT_SETTINGS },
      status: 'denied',
      key: SETTINGS_KEY,
      rawFingerprint: null,
      errorMessage: res.errorMessage,
    };
  }
  if (res.status === 'missing' || res.raw === null) {
    return {
      value: { ...DEFAULT_SETTINGS },
      status: 'missing',
      key: SETTINGS_KEY,
      rawFingerprint: null,
    };
  }
  try {
    const parsed: unknown = JSON.parse(res.raw);
    if (!isPlainObject(parsed)) {
      return {
        value: { ...DEFAULT_SETTINGS },
        status: 'malformed',
        key: SETTINGS_KEY,
        rawFingerprint: res.raw,
        errorMessage: 'Settings record is not an object',
      };
    }
    if (isFutureSchemaRecord(parsed, 1)) {
      return {
        value: { ...DEFAULT_SETTINGS },
        status: 'future-schema',
        key: SETTINGS_KEY,
        rawFingerprint: res.raw,
        errorMessage: 'Settings schema version is newer than supported',
      };
    }
    return {
      value: {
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
        dailyReminder:
          typeof parsed.dailyReminder === 'boolean'
            ? parsed.dailyReminder
            : true,
      },
      status: 'ok',
      key: SETTINGS_KEY,
      rawFingerprint: res.raw,
    };
  } catch (err) {
    return {
      value: { ...DEFAULT_SETTINGS },
      status: 'malformed',
      key: SETTINGS_KEY,
      rawFingerprint: res.raw,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

function loadOnboardingSnapshot(): StorageReadSnapshot<boolean> {
  const res = safeReadRaw(ONBOARDING_KEY);
  if (res.status === 'denied') {
    return {
      value: false,
      status: 'denied',
      key: ONBOARDING_KEY,
      rawFingerprint: null,
      errorMessage: res.errorMessage,
    };
  }
  if (res.status === 'missing' || res.raw === null) {
    return {
      value: false,
      status: 'missing',
      key: ONBOARDING_KEY,
      rawFingerprint: null,
    };
  }
  if (res.raw === '1') {
    return {
      value: true,
      status: 'ok',
      key: ONBOARDING_KEY,
      rawFingerprint: res.raw,
    };
  }
  if (res.raw === '0') {
    return {
      value: false,
      status: 'ok',
      key: ONBOARDING_KEY,
      rawFingerprint: res.raw,
    };
  }
  return {
    value: false,
    status: 'malformed',
    key: ONBOARDING_KEY,
    rawFingerprint: res.raw,
    errorMessage: 'Unexpected onboarding flag value',
  };
}

function serializeProgress(p: UserProgress): string {
  return JSON.stringify({
    signSystem: p.signSystem,
    hasSwitchedSystem: p.hasSwitchedSystem,
    completedLessons: p.completedLessons,
    claimedChests: p.claimedChests,
    claimedQuests: p.claimedQuests,
    xp: p.xp,
    gems: p.gems,
    hearts: p.hearts,
    streak: p.streak,
  });
}

function buildInitialBootState() {
  const userSnap = loadUserSnapshot();
  const progressSnap = loadProgressSnapshot();
  const settingsSnap = loadSettingsSnapshot();
  const onboardingSnap = loadOnboardingSnapshot();
  const userIdentityKnown = !isWriteProtectedStatus(userSnap.status);
  const companionSnap: StorageReadSnapshot<CompanionState> & { ownerUserId: string } =
    userIdentityKnown
      ? loadCompanionSnapshot(userSnap.value.id)
      : {
          ownerUserId: userSnap.value.id,
          value: createDefaultCompanionState(),
          status: 'missing',
          key: companionStorageKey(userSnap.value.id),
          rawFingerprint: null,
        };
  const syncedCompanion = syncLessonAndWorldUnlocks(companionSnap.value, {
    completedLessons: progressSnap.value.completedLessons,
    claimedChests: progressSnap.value.claimedChests,
    levelLessons: LEVEL_LESSONS_LIST,
  }).nextState;

  const domainHealth: Record<StorageDomain, DomainStorageHealth> = {
    user: createDomainHealth(userSnap.status, userSnap.rawFingerprint),
    progress: createDomainHealth(progressSnap.status, progressSnap.rawFingerprint),
    settings: createDomainHealth(settingsSnap.status, settingsSnap.rawFingerprint),
    onboarding: createDomainHealth(onboardingSnap.status, onboardingSnap.rawFingerprint),
    companion: userIdentityKnown
      ? createDomainHealth(companionSnap.status, companionSnap.rawFingerprint)
      : {
          readStatus: 'missing',
          writeStatus: 'ok',
          rawFingerprint: null,
          writeProtected: true,
          dirtyInMemory: false,
          conflictDetected: false,
        },
  };

  return {
    userSnap,
    progressSnap,
    settingsSnap,
    onboardingSnap,
    companionSnap,
    initialCompanion: syncedCompanion,
    domainHealth,
  };
}

const DOMAIN_LABELS_TH: Record<StorageDomain, string> = {
  progress: 'ความคืบหน้า',
  settings: 'การตั้งค่า',
  user: 'โปรไฟล์',
  companion: 'สระเคโระ/คำที่บันทึก',
  onboarding: 'สถานะหน้าเริ่มต้น',
};

const DOMAIN_LABELS_EN: Record<StorageDomain, string> = {
  progress: 'progress',
  settings: 'settings',
  user: 'profile',
  companion: 'pond/saved words',
  onboarding: 'welcome flag',
};

function computeStorageBanner(
  health: Record<StorageDomain, DomainStorageHealth>,
  externalError: boolean,
  conflictDismissed: boolean,
  uiLanguage: 'th' | 'en',
  ownerMismatch = false
): StorageWarningBannerState | null {
  const isEn = uiLanguage === 'en';
  const domains = Object.keys(health) as StorageDomain[];
  const conflictDomains = domains.filter((d) => health[d].conflictDetected);
  const quotaDomains = domains.filter((d) => health[d].writeStatus === 'quota');
  const deniedDomains = domains.filter(
    (d) => health[d].readStatus === 'denied' || health[d].writeStatus === 'denied'
  );
  const futureDomains = domains.filter((d) => health[d].readStatus === 'future-schema');
  const malformedDomains = domains.filter((d) => health[d].readStatus === 'malformed');
  const protectedDomains = domains.filter((d) => health[d].writeProtected);

  const formatDomains = (list: StorageDomain[]) =>
    list.map((d) => (isEn ? DOMAIN_LABELS_EN[d] : DOMAIN_LABELS_TH[d])).join(', ');

  if (conflictDomains.length > 0 && !conflictDismissed) {
    return {
      kind: 'conflict',
      summary: isEn
        ? 'Saved data differs from this session. Choose an option.'
        : 'พบข้อมูลที่บันทึกไว้ต่างจากรอบนี้ กรุณาเลือกวิธีจัดการ',
      message: isEn
        ? `Saved data and temporary changes differ (${formatDomains(conflictDomains)}). Choose which copy to keep.`
        : `พบข้อมูลที่บันทึกไว้ต่างจากรอบนี้ (${formatDomains(conflictDomains)}) กรุณาเลือกข้อมูลที่ต้องการเก็บ`,
    };
  }
  if (quotaDomains.length > 0) {
    return {
      kind: 'quota',
      summary: isEn
        ? 'Storage is full — temporary mode'
        : 'พื้นที่จัดเก็บเต็ม — เก็บชั่วคราว',
      message: isEn
        ? `Device storage is full (${formatDomains(quotaDomains)}). Changes stay in memory for this session.`
        : `พื้นที่จัดเก็บบนเครื่องเต็ม (${formatDomains(quotaDomains)}) การเปลี่ยนล่าสุดเก็บชั่วคราวระหว่างเปิดหน้านี้`,
    };
  }
  if (deniedDomains.length > 0 || externalError) {
    return {
      kind: 'denied',
      summary: isEn
        ? 'Device storage unavailable — temporary mode'
        : 'อ่าน/บันทึกไม่ได้ — เก็บชั่วคราว',
      message: isEn
        ? 'Unable to save to device storage. Progress stays in memory for this session.'
        : 'บันทึกหรืออ่านข้อมูลบนเครื่องไม่ได้ ระบบเก็บข้อมูลชั่วคราวระหว่างเปิดใช้งานหน้านี้เท่านั้น',
    };
  }
  if (futureDomains.length > 0) {
    return {
      kind: 'future-schema',
      summary: isEn
        ? 'Newer saved format kept — temporary mode'
        : 'พบข้อมูลรุ่นใหม่ — เก็บชั่วคราว',
      message: isEn
        ? `Newer saved data format kept untouched (${formatDomains(futureDomains)}). Changes stay temporary in memory.`
        : `พบข้อมูลรูปแบบใหม่กว่า (${formatDomains(futureDomains)}) ระบบเก็บข้อมูลเดิมไว้และทำงานแบบชั่วคราว`,
    };
  }
  if (malformedDomains.length > 0) {
    return {
      kind: 'malformed',
      summary: isEn
        ? 'Some saved data unreadable — temporary mode'
        : 'ข้อมูลเดิมบางส่วนอ่านไม่ได้ — เก็บชั่วคราว',
      message: isEn
        ? `Some saved records could not be read (${formatDomains(malformedDomains)}). Original data is preserved while using temporary values.`
        : `อ่านข้อมูลเดิมบางส่วนไม่ได้ (${formatDomains(malformedDomains)}) ระบบเก็บข้อมูลเดิมไว้และให้ใช้งานต่อแบบชั่วคราว`,
    };
  }
  if (conflictDomains.length > 0 || ownerMismatch || protectedDomains.length > 0) {
    const affected = conflictDomains.length > 0 ? conflictDomains : protectedDomains;
    const domainText = affected.length > 0 ? ` (${formatDomains(affected)})` : '';
    return {
      kind: 'denied',
      summary: isEn
        ? 'Temporary mode — existing data untouched'
        : 'ใช้งานแบบชั่วคราว — ข้อมูลเดิมปลอดภัย',
      message: isEn
        ? `Continuing in temporary mode${domainText}. Existing saved records remain untouched.`
        : `กำลังใช้งานแบบชั่วคราว${domainText} ข้อมูลเดิมบนเครื่องยังไม่ถูกเขียนทับ`,
    };
  }
  return null;
}

type NavIntent =
  | { kind: 'restore-tab'; tab: AppDestination; nonce: number }
  | { kind: 'targeted-practice'; nonce: number }
  | { kind: 'idle' };

interface PendingRecoverySnapshots {
  user?: StorageReadSnapshot<UserProfile>;
  progress?: StorageReadSnapshot<UserProgress>;
  settings?: StorageReadSnapshot<AppSettings>;
  onboarding?: StorageReadSnapshot<boolean>;
  companion?: StorageReadSnapshot<CompanionState> & { ownerUserId: string };
}

function TabMountNotifier({
  tab,
  nonce,
  onMount,
}: {
  tab: AppDestination;
  nonce: number;
  onMount: (tab: AppDestination, nonce: number) => void;
}) {
  useEffect(() => {
    onMount(tab, nonce);
  }, [tab, nonce, onMount]);
  return null;
}

export function App() {
  // Single pure, lazy boot read — zero writes, zero listener notifications, zero render-time setters
  const [boot] = useState(() => buildInitialBootState());

  const [user, setUser] = useState<UserProfile>(boot.userSnap.value);
  const userRef = useRef<UserProfile>(boot.userSnap.value);
  userRef.current = user;
  const userIdRef = useRef<string>(boot.userSnap.value.id);
  userIdRef.current = user.id;

  const [settings, setSettings] = useState<AppSettings>(boot.settingsSnap.value);
  const settingsRef = useRef<AppSettings>(boot.settingsSnap.value);
  settingsRef.current = settings;
  const { effectiveReducedMotion } = useMotionPreference(
    settings.reducedMotionOverride
  );

  const [domainHealth, setDomainHealth] = useState<
    Record<StorageDomain, DomainStorageHealth>
  >(boot.domainHealth);
  const domainHealthRef = useRef(domainHealth);
  domainHealthRef.current = domainHealth;

  const [externalStorageError, setExternalStorageError] = useState<boolean>(false);
  const [conflictDismissed, setConflictDismissed] = useState<boolean>(false);
  const pendingRecoveryRef = useRef<PendingRecoverySnapshots>({});

  const updateDomainHealth = useCallback(
    (
      domain: StorageDomain,
      patch: Partial<DomainStorageHealth>
    ) => {
      setDomainHealth((prev) => {
        const cur = prev[domain];
        const next: DomainStorageHealth = { ...cur, ...patch };
        if (
          cur.readStatus === next.readStatus &&
          cur.writeStatus === next.writeStatus &&
          cur.rawFingerprint === next.rawFingerprint &&
          cur.writeProtected === next.writeProtected &&
          cur.dirtyInMemory === next.dirtyInMemory &&
          cur.conflictDetected === next.conflictDetected
        ) {
          return prev;
        }
        const updated = { ...prev, [domain]: next };
        domainHealthRef.current = updated;
        return updated;
      });
    },
    []
  );

  // Subscribe once per effect for external storage write errors (deduplicated)
  useEffect(() => {
    return subscribeStorageError((failed) => {
      if (failed) setExternalStorageError((prev) => (prev ? prev : true));
    });
  }, []);

  const [companionEntry, setCompanionEntry] = useState<{
    ownerUserId: string;
    state: CompanionState;
  }>(() => ({
    ownerUserId: boot.userSnap.value.id,
    state: boot.initialCompanion,
  }));
  const companion = companionEntry.state;
  const companionEntryRef = useRef(companionEntry);
  companionEntryRef.current = companionEntry;

  const updateCompanionState = useCallback(
    (updater: (prev: CompanionState) => CompanionState) => {
      setCompanionEntry((prev) => {
        const nextState = updater(prev.state);
        if (nextState === prev.state) return prev;
        const nextEntry = { ownerUserId: prev.ownerUserId, state: nextState };
        companionEntryRef.current = nextEntry;
        return nextEntry;
      });
    },
    []
  );

  // Track last loaded/persisted snapshot per domain so initial mount never writes
  const lastSavedSettingsJsonRef = useRef<string>(JSON.stringify(boot.settingsSnap.value));
  const lastSavedProgressJsonRef = useRef<string>(serializeProgress(boot.progressSnap.value));
  const lastSavedCompanionStateRef = useRef<CompanionState>(boot.initialCompanion);

  const [activeTab, setActiveTab] = useState<AppDestination>('learn');
  const [navDirection, setNavDirection] = useState<'forward' | 'backward' | 'none'>('none');
  const [navNonce, setNavNonce] = useState<number>(0);
  const navNonceRef = useRef<number>(0);
  const navIntentRef = useRef<NavIntent>({ kind: 'idle' });
  const practiceLaunchNonceRef = useRef<number>(0);
  const lessonReturnNonceRef = useRef<number>(0);
  const [pendingLessonReturn, setPendingLessonReturn] = useState<
    (LessonReturnContext & { nonce: number }) | null
  >(null);

  const [immersiveLesson, setImmersiveLesson] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [learnExpandedLevel, setLearnExpandedLevel] = useState<number | undefined>(undefined);
  const [newlyBloomedKeys, setNewlyBloomedKeys] = useState<string[]>([]);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollByTabRef = useRef<Partial<Record<AppDestination, number>>>({});

  const [practiceContext, setPracticeContext] = useState<PracticeLaunchContext>({
    system: boot.progressSnap.value.signSystem,
    signId: 'hello',
    source: 'tab',
    speed: boot.settingsSnap.value.defaultSlowVideo ? 0.5 : 1,
    returnTarget: 'learn',
  });
  const practiceSourceRef = useRef(practiceContext.source);
  practiceSourceRef.current = practiceContext.source;

  const switchTabPreservingScroll = useCallback(
    (
      nextTab: AppDestination,
      opts?: { intent?: 'restore-tab' | 'targeted-practice'; saveCurrentScroll?: boolean }
    ) => {
      const intentKind = opts?.intent ?? 'restore-tab';
      const shouldSaveCurrent =
        opts?.saveCurrentScroll !== false &&
        !(activeTab === 'camera' && practiceSourceRef.current !== 'tab');

      if (shouldSaveCurrent && mainScrollRef.current) {
        scrollByTabRef.current[activeTab] = mainScrollRef.current.scrollTop;
      }

      if (nextTab !== activeTab) {
        setNavDirection(
          TAB_ORDER[nextTab] > TAB_ORDER[activeTab] ? 'forward' : 'backward'
        );
      }

      const nextNonce = ++navNonceRef.current;
      navIntentRef.current =
        intentKind === 'targeted-practice'
          ? { kind: 'targeted-practice', nonce: nextNonce }
          : { kind: 'restore-tab', tab: nextTab, nonce: nextNonce };
      setNavNonce(nextNonce);
      setActiveTab(nextTab);
    },
    [activeTab]
  );

  const handleTabViewMounted = useCallback((tab: AppDestination, nonce: number) => {
    const intent = navIntentRef.current;
    if (intent.kind === 'idle' || intent.nonce !== nonce) return;
    if (intent.kind === 'targeted-practice') {
      navIntentRef.current = { kind: 'idle' };
      return;
    }
    if (intent.kind === 'restore-tab' && intent.tab === tab) {
      navIntentRef.current = { kind: 'idle' };
      const savedTop = scrollByTabRef.current[tab] ?? 0;
      window.requestAnimationFrame(() => {
        if (navNonceRef.current !== nonce) return;
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = savedTop;
        }
      });
    }
  }, []);

  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    !boot.onboardingSnap.value
  );
  const showOnboardingRef = useRef<boolean>(showOnboarding);
  showOnboardingRef.current = showOnboarding;
  const [onboardingInitialMode, setOnboardingInitialMode] = useState<
    'first-visit' | 'setup'
  >('first-visit');

  const [showSettingsView, setShowSettingsView] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showWardrobe, setShowWardrobe] = useState<boolean>(false);
  const [wardrobeInitialSlot, setWardrobeInitialSlot] =
    useState<WardrobeSlot>('headwear');

  const [signSystem, setSignSystem] = useState<SignSystem>(
    boot.progressSnap.value.signSystem
  );
  const [hasSwitchedSystem, setHasSwitchedSystem] = useState<boolean>(
    boot.progressSnap.value.hasSwitchedSystem
  );
  const [completedLessons, setCompletedLessons] = useState<string[]>(
    boot.progressSnap.value.completedLessons
  );
  const completedLessonsRef = useRef<string[]>(completedLessons);
  completedLessonsRef.current = completedLessons;

  const [claimedChests, setClaimedChests] = useState<number[]>(
    boot.progressSnap.value.claimedChests
  );
  const claimedChestsRef = useRef<number[]>(claimedChests);
  claimedChestsRef.current = claimedChests;
  const [claimedQuests, setClaimedQuests] = useState<string[]>(
    boot.progressSnap.value.claimedQuests
  );
  const [xp, setXp] = useState<number>(boot.progressSnap.value.xp);
  const [gems, setGems] = useState<number>(boot.progressSnap.value.gems);
  const [hearts, setHearts] = useState<number>(boot.progressSnap.value.hearts);
  const [streak, setStreak] = useState<number>(boot.progressSnap.value.streak);
  const progressRef = useRef<UserProgress>({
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
  progressRef.current = {
    signSystem,
    hasSwitchedSystem,
    completedLessons,
    claimedChests,
    claimedQuests,
    xp,
    gems,
    hearts,
    streak,
  };
  const [muted, setMuted] = useState<boolean>(false);
  const [initialLevelOverride, setInitialLevelOverride] = useState<number | undefined>(
    undefined
  );
  const [triggerReviewNonce, setTriggerReviewNonce] = useState<number>(0);

  const dictionaryReturnNonceRef = useRef<number>(0);
  const [pendingDictionaryReturn, setPendingDictionaryReturn] = useState<{
    signId: string;
    nonce: number;
  } | null>(null);

  // Dictionary preserved query, filters & selection across round-trips
  const detailOpenNonceRef = useRef<number>(0);
  const [dictionaryFilterState, setDictionaryFilterState] =
    useState<DictionaryFilterState>({
      query: '',
      category: 'all',
      scope: 'all',
      videoOnly: true,
      selectedId: null,
      detailOpenNonce: 0,
    });

  // Manual word chips (no silent 7-token truncation)
  const [tokens, setTokens] = useState<DetectedToken[]>([]);
  const [customWords, setCustomWords] = useState<string[]>([]);

  const announce = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  // Apply DOM language & proportional A+ attribute (never overwrite user's root fontSize!)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (settings.largeText) {
        document.documentElement.dataset.largeText = 'true';
      } else {
        delete document.documentElement.dataset.largeText;
      }
      document.documentElement.lang = settings.uiLanguage === 'en' ? 'en' : 'th';
    }
  }, [settings.largeText, settings.uiLanguage]);

  // Persist settings only on real change and never over unreadable/unknown records
  useEffect(() => {
    const nextJson = JSON.stringify(settings);
    if (nextJson === lastSavedSettingsJsonRef.current) return;
    if (domainHealthRef.current.settings.writeProtected) {
      updateDomainHealth('settings', { dirtyInMemory: true });
      return;
    }
    const res = safeWriteRaw(SETTINGS_KEY, nextJson);
    if (res.ok) {
      lastSavedSettingsJsonRef.current = nextJson;
      updateDomainHealth('settings', {
        readStatus: 'ok',
        writeStatus: 'ok',
        rawFingerprint: nextJson,
        dirtyInMemory: false,
      });
    } else {
      updateDomainHealth('settings', {
        writeStatus: res.status,
        dirtyInMemory: true,
      });
    }
  }, [settings, updateDomainHealth]);

  // Persist core progress only on real change and never over unreadable/unknown records
  useEffect(() => {
    const payload: UserProgress = {
      signSystem,
      hasSwitchedSystem,
      completedLessons,
      claimedChests,
      claimedQuests,
      xp,
      gems,
      hearts,
      streak,
    };
    const nextJson = serializeProgress(payload);
    if (nextJson === lastSavedProgressJsonRef.current) return;
    if (domainHealthRef.current.progress.writeProtected) {
      updateDomainHealth('progress', { dirtyInMemory: true });
      return;
    }
    let cancelled = false;
    void saveProgressWithStatus(payload).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        lastSavedProgressJsonRef.current = nextJson;
        updateDomainHealth('progress', {
          readStatus: 'ok',
          writeStatus: 'ok',
          rawFingerprint: nextJson,
          dirtyInMemory: false,
        });
      } else {
        updateDomainHealth('progress', {
          writeStatus: res.status,
          dirtyInMemory: true,
        });
      }
    });
    return () => {
      cancelled = true;
    };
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
    updateDomainHealth,
  ]);

  // Persist companion state strictly under its matching ownerUserId & never over unreadable records
  useEffect(() => {
    if (companionEntry.ownerUserId !== user.id) {
      if (companionEntry.state !== lastSavedCompanionStateRef.current) {
        updateDomainHealth('companion', { writeProtected: true, dirtyInMemory: true });
      }
      return;
    }
    if (companionEntry.state === lastSavedCompanionStateRef.current) return;
    if (
      domainHealthRef.current.user.writeProtected ||
      domainHealthRef.current.companion.writeProtected
    ) {
      updateDomainHealth('companion', { dirtyInMemory: true });
      return;
    }
    const res = saveCompanionState(companionEntry.ownerUserId, companionEntry.state);
    if (res.ok) {
      lastSavedCompanionStateRef.current = companionEntry.state;
      updateDomainHealth('companion', {
        readStatus: 'ok',
        writeStatus: 'ok',
        dirtyInMemory: false,
      });
    } else {
      updateDomainHealth('companion', {
        writeStatus: res.status,
        dirtyInMemory: true,
      });
    }
  }, [companionEntry, user.id, updateDomainHealth]);

  // Reconcile lesson & world unlocks whenever lessons/chests advance
  useEffect(() => {
    updateCompanionState((prev) => {
      const synced = syncLessonAndWorldUnlocks(prev, {
        completedLessons,
        claimedChests,
        levelLessons: LEVEL_LESSONS_LIST,
      });
      return synced.nextState;
    });
  }, [completedLessons, claimedChests, updateCompanionState]);

  // Active foreground study timer on Learn & Practice (no storage reads on ticks)
  const handleTimerTick = useCallback(
    (seconds: number) => {
      updateCompanionState((prev) => recordStudySeconds(prev, seconds));
    },
    [updateCompanionState]
  );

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
    let savedOk = false;
    if (domainHealthRef.current.user.writeProtected) {
      updateDomainHealth('user', { dirtyInMemory: true });
    } else {
      const res = saveUserWithStatus(nextUser);
      savedOk = res.ok;
      if (res.ok) {
        updateDomainHealth('user', {
          readStatus: 'ok',
          writeStatus: 'ok',
          rawFingerprint: JSON.stringify(nextUser),
          dirtyInMemory: false,
        });
      } else {
        updateDomainHealth('user', {
          writeStatus: res.status,
          dirtyInMemory: true,
        });
      }
    }

    if (nextUser.id !== companionEntryRef.current.ownerUserId) {
      const loaded = loadCompanionSnapshot(nextUser.id);
      const synced = syncLessonAndWorldUnlocks(loaded.value, {
        completedLessons: completedLessonsRef.current,
        claimedChests: claimedChestsRef.current,
        levelLessons: LEVEL_LESSONS_LIST,
      });
      lastSavedCompanionStateRef.current = synced.nextState;
      const nextEntry = { ownerUserId: loaded.ownerUserId, state: synced.nextState };
      companionEntryRef.current = nextEntry;
      setCompanionEntry(nextEntry);
      updateDomainHealth('companion', createDomainHealth(loaded.status, loaded.rawFingerprint));
    }

    userRef.current = nextUser;
    userIdRef.current = nextUser.id;
    setUser(nextUser);
    return savedOk;
  };

  const handleLogout = async () => {
    playTap();
    const guest = await logoutUser();
    switchToUser(guest);
  };

  const persistOnboardingDone = () => {
    if (domainHealthRef.current.onboarding.writeProtected) {
      updateDomainHealth('onboarding', { dirtyInMemory: true });
      return;
    }
    const res = safeWriteRaw(ONBOARDING_KEY, '1');
    if (res.ok) {
      updateDomainHealth('onboarding', {
        readStatus: 'ok',
        writeStatus: 'ok',
        rawFingerprint: '1',
        dirtyInMemory: false,
      });
    } else {
      updateDomainHealth('onboarding', {
        writeStatus: res.status,
        dirtyInMemory: true,
      });
    }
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
    persistOnboardingDone();
    setShowOnboarding(false);
  };

  const handleSkipOnboarding = () => {
    persistOnboardingDone();
    setShowOnboarding(false);
  };

  // Safe recovery retry: resolve final profile ID BEFORE reading its companion, and never silently choose between conflicting saved & temporary state
  const handleRetryStorage = useCallback(() => {
    const progressSnap = loadProgressSnapshot();
    const settingsSnap = loadSettingsSnapshot();
    const userSnap = loadUserSnapshot();
    const onboardingSnap = loadOnboardingSnapshot();

    const curHealth = domainHealthRef.current;
    const pending: PendingRecoverySnapshots = {};
    let anyConflict = false;

    const curProgress = progressRef.current;
    const curSettings = settingsRef.current;
    const curShowOnboarding = showOnboardingRef.current;
    const currentProgressJson = serializeProgress(curProgress);
    const currentSettingsJson = JSON.stringify(curSettings);

    const wasDomainUnhealthy = (domain: StorageDomain) => {
      const h = curHealth[domain];
      return (
        isWriteProtectedStatus(h.readStatus) ||
        h.writeStatus !== 'ok' ||
        h.conflictDetected ||
        h.dirtyInMemory ||
        h.writeProtected
      );
    };

    // Helper for independent JSON-comparable domains (progress, settings, onboarding)
    const evaluateDomain = (
      domain: StorageDomain,
      snapStatus: DomainStorageHealth['readStatus'],
      snapRaw: string | null,
      inMemJson: string,
      applyIfClean: () => void,
      writeKey: string
    ) => {
      const h = curHealth[domain];
      if (!wasDomainUnhealthy(domain)) return;

      if (isWriteProtectedStatus(snapStatus)) {
        updateDomainHealth(domain, {
          readStatus: snapStatus,
          rawFingerprint: snapRaw,
          writeProtected: true,
          conflictDetected: false,
        });
        return;
      }

      if (snapStatus === 'ok') {
        const diskMatchesMemory = snapRaw === inMemJson;
        if (h.dirtyInMemory && !diskMatchesMemory) {
          anyConflict = true;
          updateDomainHealth(domain, {
            readStatus: 'ok',
            rawFingerprint: snapRaw,
            writeProtected: true,
            conflictDetected: true,
          });
          return;
        }
        applyIfClean();
        updateDomainHealth(domain, {
          readStatus: 'ok',
          writeStatus: 'ok',
          rawFingerprint: snapRaw,
          writeProtected: false,
          dirtyInMemory: false,
          conflictDetected: false,
        });
        return;
      }

      // snapStatus === 'missing': safe to persist current in-memory session if dirty
      if (h.dirtyInMemory) {
        const wRes = safeWriteRaw(writeKey, inMemJson);
        if (wRes.ok) {
          applyIfClean();
          updateDomainHealth(domain, {
            readStatus: 'ok',
            writeStatus: 'ok',
            rawFingerprint: inMemJson,
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        } else {
          updateDomainHealth(domain, {
            readStatus: 'missing',
            writeStatus: wRes.status,
            writeProtected: false,
            dirtyInMemory: true,
            conflictDetected: false,
          });
        }
      } else {
        updateDomainHealth(domain, {
          readStatus: 'missing',
          writeStatus: 'ok',
          rawFingerprint: null,
          writeProtected: false,
          dirtyInMemory: false,
          conflictDetected: false,
        });
      }
    };

    let effectiveCompletedLessons = completedLessonsRef.current;
    let effectiveClaimedChests = claimedChestsRef.current;

    const progressDiskJson = serializeProgress(progressSnap.value);
    pending.progress = progressSnap;
    evaluateDomain(
      'progress',
      progressSnap.status,
      progressSnap.status === 'ok' ? progressDiskJson : progressSnap.rawFingerprint,
      currentProgressJson,
      () => {
        if (progressSnap.status === 'ok') {
          lastSavedProgressJsonRef.current = progressDiskJson;
          progressRef.current = progressSnap.value;
          completedLessonsRef.current = progressSnap.value.completedLessons;
          claimedChestsRef.current = progressSnap.value.claimedChests;
          effectiveCompletedLessons = progressSnap.value.completedLessons;
          effectiveClaimedChests = progressSnap.value.claimedChests;
          setSignSystem(progressSnap.value.signSystem);
          setHasSwitchedSystem(progressSnap.value.hasSwitchedSystem);
          setCompletedLessons(progressSnap.value.completedLessons);
          setClaimedChests(progressSnap.value.claimedChests);
          setClaimedQuests(progressSnap.value.claimedQuests);
          setXp(progressSnap.value.xp);
          setGems(progressSnap.value.gems);
          setHearts(progressSnap.value.hearts);
          setStreak(progressSnap.value.streak);
        } else {
          lastSavedProgressJsonRef.current = currentProgressJson;
        }
      },
      PROGRESS_KEY
    );

    const settingsDiskJson = JSON.stringify(settingsSnap.value);
    pending.settings = settingsSnap;
    evaluateDomain(
      'settings',
      settingsSnap.status,
      settingsSnap.status === 'ok' ? settingsDiskJson : settingsSnap.rawFingerprint,
      currentSettingsJson,
      () => {
        if (settingsSnap.status === 'ok') {
          lastSavedSettingsJsonRef.current = settingsDiskJson;
          settingsRef.current = settingsSnap.value;
          setSettings(settingsSnap.value);
        } else {
          lastSavedSettingsJsonRef.current = currentSettingsJson;
        }
      },
      SETTINGS_KEY
    );

    pending.onboarding = onboardingSnap;
    evaluateDomain(
      'onboarding',
      onboardingSnap.status,
      onboardingSnap.rawFingerprint,
      curShowOnboarding ? '0' : '1',
      () => {
        if (onboardingSnap.status === 'ok') {
          const nextShow = !onboardingSnap.value;
          showOnboardingRef.current = nextShow;
          setShowOnboarding(nextShow);
        }
      },
      ONBOARDING_KEY
    );

    // Coordinate user and companion recovery together so final profile ID is resolved BEFORE reading its companion
    const curUser = userRef.current;
    const curCompanionEntry = companionEntryRef.current;
    const syncUnlocksFor = (state: CompanionState) =>
      syncLessonAndWorldUnlocks(state, {
        completedLessons: effectiveCompletedLessons,
        claimedChests: effectiveClaimedChests,
        levelLessons: LEVEL_LESSONS_LIST,
      }).nextState;

    pending.user = userSnap;

    if (isWriteProtectedStatus(userSnap.status)) {
      // User identity still unreadable — keep BOTH user and companion write-protected without reading guest's key
      updateDomainHealth('user', {
        readStatus: userSnap.status,
        rawFingerprint: userSnap.rawFingerprint,
        writeProtected: true,
        conflictDetected: false,
      });
      updateDomainHealth('companion', {
        writeProtected: true,
        conflictDetected: false,
      });
    } else {
      const resolvedDiskUser: UserProfile =
        userSnap.status === 'ok' ? userSnap.value : { ...DEFAULT_USER };
      const resolvedDiskUserId = resolvedDiskUser.id;
      const diskCompanionSnap = loadCompanionSnapshot(resolvedDiskUserId);
      pending.companion = diskCompanionSnap;

      const userDirty = curHealth.user.dirtyInMemory;
      const companionDirty = curHealth.companion.dirtyInMemory;
      const ownerWillChange =
        resolvedDiskUserId !== curCompanionEntry.ownerUserId ||
        resolvedDiskUserId !== curUser.id;
      const userDiffersFromDisk =
        userSnap.status === 'ok' &&
        JSON.stringify(resolvedDiskUser) !== JSON.stringify(curUser);
      const userHasConflict = wasDomainUnhealthy('user') && userDirty && userDiffersFromDisk;

      if (userHasConflict || (ownerWillChange && companionDirty)) {
        // Never assign temporary guest edits to a different owner or silently drop dirty changes
        anyConflict = true;
        updateDomainHealth('user', {
          readStatus: userSnap.status,
          rawFingerprint: userSnap.rawFingerprint,
          writeProtected: true,
          conflictDetected: true,
        });
        updateDomainHealth('companion', {
          readStatus: diskCompanionSnap.status,
          rawFingerprint: diskCompanionSnap.rawFingerprint,
          writeProtected: true,
          conflictDetected: true,
        });
      } else {
        // Cleanly transition user first
        if (wasDomainUnhealthy('user')) {
          if (userSnap.status === 'ok') {
            userRef.current = resolvedDiskUser;
            userIdRef.current = resolvedDiskUser.id;
            setUser(resolvedDiskUser);
            updateDomainHealth('user', {
              readStatus: 'ok',
              writeStatus: 'ok',
              rawFingerprint: userSnap.rawFingerprint,
              writeProtected: false,
              dirtyInMemory: false,
              conflictDetected: false,
            });
          } else {
            // userSnap.status === 'missing'
            if (userDirty) {
              const userJson = JSON.stringify(curUser);
              const wUser = safeWriteRaw(USER_KEY, userJson);
              if (wUser.ok) {
                updateDomainHealth('user', {
                  readStatus: 'ok',
                  writeStatus: 'ok',
                  rawFingerprint: userJson,
                  writeProtected: false,
                  dirtyInMemory: false,
                  conflictDetected: false,
                });
              } else {
                updateDomainHealth('user', {
                  readStatus: 'missing',
                  writeStatus: wUser.status,
                  writeProtected: false,
                  dirtyInMemory: true,
                  conflictDetected: false,
                });
              }
            } else {
              updateDomainHealth('user', {
                readStatus: 'missing',
                writeStatus: 'ok',
                rawFingerprint: null,
                writeProtected: false,
                dirtyInMemory: false,
                conflictDetected: false,
              });
            }
          }
        }

        // Now cleanly transition companion for finalUserId
        const finalUserId = userRef.current.id;
        if (ownerWillChange || wasDomainUnhealthy('companion')) {
          if (isWriteProtectedStatus(diskCompanionSnap.status)) {
            if (ownerWillChange) {
              const syncedDefault = syncUnlocksFor(createDefaultCompanionState());
              lastSavedCompanionStateRef.current = syncedDefault;
              const nextEntry = { ownerUserId: finalUserId, state: syncedDefault };
              companionEntryRef.current = nextEntry;
              setCompanionEntry(nextEntry);
              updateDomainHealth(
                'companion',
                createDomainHealth(diskCompanionSnap.status, diskCompanionSnap.rawFingerprint)
              );
            } else {
              updateDomainHealth('companion', {
                readStatus: diskCompanionSnap.status,
                rawFingerprint: diskCompanionSnap.rawFingerprint,
                writeProtected: true,
                conflictDetected: false,
              });
            }
          } else if (diskCompanionSnap.status === 'ok') {
            const syncedDisk = syncUnlocksFor(diskCompanionSnap.value);
            if (
              !ownerWillChange &&
              companionDirty &&
              JSON.stringify(syncedDisk) !== JSON.stringify(curCompanionEntry.state)
            ) {
              anyConflict = true;
              updateDomainHealth('companion', {
                readStatus: 'ok',
                rawFingerprint: diskCompanionSnap.rawFingerprint,
                writeProtected: true,
                conflictDetected: true,
              });
            } else {
              lastSavedCompanionStateRef.current = syncedDisk;
              const nextEntry = {
                ownerUserId: diskCompanionSnap.ownerUserId,
                state: syncedDisk,
              };
              companionEntryRef.current = nextEntry;
              setCompanionEntry(nextEntry);
              updateDomainHealth('companion', {
                readStatus: 'ok',
                writeStatus: 'ok',
                rawFingerprint: diskCompanionSnap.rawFingerprint,
                writeProtected: false,
                dirtyInMemory: false,
                conflictDetected: false,
              });
            }
          } else {
            // diskCompanionSnap.status === 'missing'
            if (!ownerWillChange && companionDirty) {
              const wComp = saveCompanionState(finalUserId, curCompanionEntry.state);
              if (wComp.ok) {
                lastSavedCompanionStateRef.current = curCompanionEntry.state;
                updateDomainHealth('companion', {
                  readStatus: 'ok',
                  writeStatus: 'ok',
                  rawFingerprint: JSON.stringify(curCompanionEntry.state),
                  writeProtected: false,
                  dirtyInMemory: false,
                  conflictDetected: false,
                });
              } else {
                updateDomainHealth('companion', {
                  readStatus: 'missing',
                  writeStatus: wComp.status,
                  writeProtected: false,
                  dirtyInMemory: true,
                  conflictDetected: false,
                });
              }
            } else {
              const syncedDefault = syncUnlocksFor(createDefaultCompanionState());
              lastSavedCompanionStateRef.current = syncedDefault;
              const nextEntry = { ownerUserId: finalUserId, state: syncedDefault };
              companionEntryRef.current = nextEntry;
              setCompanionEntry(nextEntry);
              updateDomainHealth('companion', {
                readStatus: 'missing',
                writeStatus: 'ok',
                rawFingerprint: null,
                writeProtected: false,
                dirtyInMemory: false,
                conflictDetected: false,
              });
            }
          }
        }
      }
    }

    pendingRecoveryRef.current = pending;
    setExternalStorageError(false);
    if (anyConflict) {
      setConflictDismissed(false);
    }
  }, [updateDomainHealth]);

  const handleResolveStorageConflict = useCallback(
    (choice: 'load-saved' | 'keep-session' | 'stay-memory') => {
      if (choice === 'stay-memory') {
        setConflictDismissed(true);
        return;
      }

      const pending = pendingRecoveryRef.current;
      const curHealth = domainHealthRef.current;
      let effectiveCompletedLessons = completedLessonsRef.current;
      let effectiveClaimedChests = claimedChestsRef.current;

      if (choice === 'load-saved') {
        if (curHealth.progress.conflictDetected && pending.progress?.status === 'ok') {
          const p = pending.progress.value;
          lastSavedProgressJsonRef.current = serializeProgress(p);
          progressRef.current = p;
          completedLessonsRef.current = p.completedLessons;
          claimedChestsRef.current = p.claimedChests;
          effectiveCompletedLessons = p.completedLessons;
          effectiveClaimedChests = p.claimedChests;
          setSignSystem(p.signSystem);
          setHasSwitchedSystem(p.hasSwitchedSystem);
          setCompletedLessons(p.completedLessons);
          setClaimedChests(p.claimedChests);
          setClaimedQuests(p.claimedQuests);
          setXp(p.xp);
          setGems(p.gems);
          setHearts(p.hearts);
          setStreak(p.streak);
          updateDomainHealth('progress', {
            writeStatus: 'ok',
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        }
        if (curHealth.settings.conflictDetected && pending.settings?.status === 'ok') {
          const s = pending.settings.value;
          lastSavedSettingsJsonRef.current = JSON.stringify(s);
          settingsRef.current = s;
          setSettings(s);
          updateDomainHealth('settings', {
            writeStatus: 'ok',
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        }
        if (curHealth.onboarding.conflictDetected && pending.onboarding?.status === 'ok') {
          const nextShow = !pending.onboarding.value;
          showOnboardingRef.current = nextShow;
          setShowOnboarding(nextShow);
          updateDomainHealth('onboarding', {
            writeStatus: 'ok',
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        }

        // Resolve user FIRST so companion loads strictly for the resolved owner ID
        if (curHealth.user.conflictDetected && pending.user) {
          if (pending.user.status === 'ok') {
            userRef.current = pending.user.value;
            userIdRef.current = pending.user.value.id;
            setUser(pending.user.value);
            updateDomainHealth('user', {
              readStatus: 'ok',
              writeStatus: 'ok',
              rawFingerprint: pending.user.rawFingerprint,
              writeProtected: false,
              dirtyInMemory: false,
              conflictDetected: false,
            });
          } else if (pending.user.status === 'missing') {
            const guestUser = { ...DEFAULT_USER };
            userRef.current = guestUser;
            userIdRef.current = guestUser.id;
            setUser(guestUser);
            updateDomainHealth('user', {
              readStatus: 'missing',
              writeStatus: 'ok',
              rawFingerprint: null,
              writeProtected: false,
              dirtyInMemory: false,
              conflictDetected: false,
            });
          }
        }

        const finalUserId = userRef.current.id;
        if (
          curHealth.companion.conflictDetected ||
          companionEntryRef.current.ownerUserId !== finalUserId
        ) {
          const targetSnap =
            pending.companion && pending.companion.ownerUserId === finalUserId
              ? pending.companion
              : loadCompanionSnapshot(finalUserId);
          const syncUnlocksFor = (state: CompanionState) =>
            syncLessonAndWorldUnlocks(state, {
              completedLessons: effectiveCompletedLessons,
              claimedChests: effectiveClaimedChests,
              levelLessons: LEVEL_LESSONS_LIST,
            }).nextState;

          if (targetSnap.status === 'ok') {
            const synced = syncUnlocksFor(targetSnap.value);
            lastSavedCompanionStateRef.current = synced;
            const nextEntry = { ownerUserId: targetSnap.ownerUserId, state: synced };
            companionEntryRef.current = nextEntry;
            setCompanionEntry(nextEntry);
            updateDomainHealth('companion', {
              readStatus: 'ok',
              writeStatus: 'ok',
              rawFingerprint: targetSnap.rawFingerprint,
              writeProtected: false,
              dirtyInMemory: false,
              conflictDetected: false,
            });
          } else if (targetSnap.status === 'missing') {
            const synced = syncUnlocksFor(createDefaultCompanionState());
            lastSavedCompanionStateRef.current = synced;
            const nextEntry = { ownerUserId: finalUserId, state: synced };
            companionEntryRef.current = nextEntry;
            setCompanionEntry(nextEntry);
            updateDomainHealth('companion', {
              readStatus: 'missing',
              writeStatus: 'ok',
              rawFingerprint: null,
              writeProtected: false,
              dirtyInMemory: false,
              conflictDetected: false,
            });
          } else {
            const synced = syncUnlocksFor(createDefaultCompanionState());
            lastSavedCompanionStateRef.current = synced;
            const nextEntry = { ownerUserId: finalUserId, state: synced };
            companionEntryRef.current = nextEntry;
            setCompanionEntry(nextEntry);
            updateDomainHealth(
              'companion',
              createDomainHealth(targetSnap.status, targetSnap.rawFingerprint)
            );
          }
        }

        pendingRecoveryRef.current = {};
        setExternalStorageError(false);
        setConflictDismissed(false);
        return;
      }

      // choice === 'keep-session': explicitly write current session values to conflicted domains
      if (curHealth.progress.conflictDetected) {
        const json = serializeProgress(progressRef.current);
        const w = safeWriteRaw(PROGRESS_KEY, json);
        if (w.ok) {
          lastSavedProgressJsonRef.current = json;
          updateDomainHealth('progress', {
            readStatus: 'ok',
            writeStatus: 'ok',
            rawFingerprint: json,
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        } else {
          updateDomainHealth('progress', { writeStatus: w.status, conflictDetected: false });
        }
      }
      if (curHealth.settings.conflictDetected) {
        const json = JSON.stringify(settingsRef.current);
        const w = safeWriteRaw(SETTINGS_KEY, json);
        if (w.ok) {
          lastSavedSettingsJsonRef.current = json;
          updateDomainHealth('settings', {
            readStatus: 'ok',
            writeStatus: 'ok',
            rawFingerprint: json,
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        } else {
          updateDomainHealth('settings', { writeStatus: w.status, conflictDetected: false });
        }
      }
      if (curHealth.onboarding.conflictDetected) {
        const val = showOnboardingRef.current ? '0' : '1';
        const w = safeWriteRaw(ONBOARDING_KEY, val);
        if (w.ok) {
          updateDomainHealth('onboarding', {
            readStatus: 'ok',
            writeStatus: 'ok',
            rawFingerprint: val,
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        } else {
          updateDomainHealth('onboarding', { writeStatus: w.status, conflictDetected: false });
        }
      }

      // Handle conflicted user FIRST before companion
      let userWriteOk = !curHealth.user.conflictDetected;
      if (curHealth.user.conflictDetected) {
        const json = JSON.stringify(userRef.current);
        const w = safeWriteRaw(USER_KEY, json);
        if (w.ok) {
          userWriteOk = true;
          updateDomainHealth('user', {
            readStatus: 'ok',
            writeStatus: 'ok',
            rawFingerprint: json,
            writeProtected: false,
            dirtyInMemory: false,
            conflictDetected: false,
          });
        } else {
          updateDomainHealth('user', { writeStatus: w.status, conflictDetected: false });
        }
      }

      if (curHealth.companion.conflictDetected) {
        const curEntry = companionEntryRef.current;
        const activeId = userRef.current.id;
        // Enforce owner guard: never persist temporary edits to a different owner's key
        if (userWriteOk && curEntry.ownerUserId === activeId) {
          if (curHealth.companion.dirtyInMemory) {
            const w = saveCompanionState(curEntry.ownerUserId, curEntry.state);
            if (w.ok) {
              lastSavedCompanionStateRef.current = curEntry.state;
              updateDomainHealth('companion', {
                readStatus: 'ok',
                writeStatus: 'ok',
                rawFingerprint: JSON.stringify(curEntry.state),
                writeProtected: false,
                dirtyInMemory: false,
                conflictDetected: false,
              });
            } else {
              updateDomainHealth('companion', { writeStatus: w.status, conflictDetected: false });
            }
          } else {
            // User was edited while blocked, companion was NOT dirty — load owner's real persisted companion so it is preserved
            const loaded = loadCompanionSnapshot(activeId);
            if (loaded.status === 'ok') {
              const synced = syncLessonAndWorldUnlocks(loaded.value, {
                completedLessons: effectiveCompletedLessons,
                claimedChests: effectiveClaimedChests,
                levelLessons: LEVEL_LESSONS_LIST,
              }).nextState;
              lastSavedCompanionStateRef.current = synced;
              const nextEntry = { ownerUserId: loaded.ownerUserId, state: synced };
              companionEntryRef.current = nextEntry;
              setCompanionEntry(nextEntry);
              updateDomainHealth('companion', {
                readStatus: 'ok',
                writeStatus: 'ok',
                rawFingerprint: loaded.rawFingerprint,
                writeProtected: false,
                dirtyInMemory: false,
                conflictDetected: false,
              });
            } else if (loaded.status === 'missing') {
              const synced = syncLessonAndWorldUnlocks(createDefaultCompanionState(), {
                completedLessons: effectiveCompletedLessons,
                claimedChests: effectiveClaimedChests,
                levelLessons: LEVEL_LESSONS_LIST,
              }).nextState;
              lastSavedCompanionStateRef.current = synced;
              const nextEntry = { ownerUserId: activeId, state: synced };
              companionEntryRef.current = nextEntry;
              setCompanionEntry(nextEntry);
              updateDomainHealth('companion', {
                readStatus: 'missing',
                writeStatus: 'ok',
                rawFingerprint: null,
                writeProtected: false,
                dirtyInMemory: false,
                conflictDetected: false,
              });
            } else {
              updateDomainHealth(
                'companion',
                createDomainHealth(loaded.status, loaded.rawFingerprint)
              );
            }
          }
        } else {
          updateDomainHealth('companion', {
            writeProtected: true,
            conflictDetected: false,
          });
        }
      }

      pendingRecoveryRef.current = {};
      setConflictDismissed(false);
    },
    [updateDomainHealth]
  );

  const openWardrobeTo = useCallback((slot: WardrobeSlot = 'headwear') => {
    setWardrobeInitialSlot(slot);
    setShowWardrobe(true);
  }, []);

  const handleMarkBlossomSeen = useCallback((key: string) => {
    setNewlyBloomedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : prev
    );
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

    const synced = syncLessonAndWorldUnlocks(companionEntryRef.current.state, {
      completedLessons: nextCompleted,
      claimedChests: claimedChestsRef.current,
      levelLessons: LEVEL_LESSONS_LIST,
    });
    updateCompanionState(() => synced.nextState);

    let worldCompletedLevel: number | null = null;
    let unlockedBackdropId: string | null = null;
    for (const lvl of LEVEL_LESSONS_LIST) {
      if (
        lvl.lessonIds.includes(lessonId) &&
        lvl.lessonIds.every((id) => nextCompleted.includes(id))
      ) {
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

    const synced = syncLessonAndWorldUnlocks(companionEntryRef.current.state, {
      completedLessons: completedLessonsRef.current,
      claimedChests: nextChests,
      levelLessons: LEVEL_LESSONS_LIST,
    });
    updateCompanionState(() => synced.nextState);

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
    const outcome = recordQuizOutcome(companionEntryRef.current.state, opts);
    updateCompanionState(() => outcome.nextState);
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
    const nextLaunchNonce = ++practiceLaunchNonceRef.current;
    setPracticeContext({ ...ctx, launchNonce: nextLaunchNonce });
    setSignSystem(ctx.system);
    updateCompanionState((prev) => recordRecentSign(prev, ctx.system, ctx.signId));
    switchTabPreservingScroll('camera', {
      intent: 'targeted-practice',
      saveCurrentScroll: activeTab !== 'camera',
    });
  };

  const handleResetScoped = (scopes: ResetScopes) => {
    playTap();
    clearOwnedStorage(scopes, companionEntryRef.current.ownerUserId);

    if (scopes.progress) {
      lastSavedProgressJsonRef.current = serializeProgress(DEFAULT_PROGRESS);
      setCompletedLessons(DEFAULT_PROGRESS.completedLessons);
      setClaimedChests(DEFAULT_PROGRESS.claimedChests);
      setClaimedQuests(DEFAULT_PROGRESS.claimedQuests);
      setXp(DEFAULT_PROGRESS.xp);
      setGems(DEFAULT_PROGRESS.gems);
      setHearts(DEFAULT_PROGRESS.hearts);
      setStreak(DEFAULT_PROGRESS.streak);
      setHasSwitchedSystem(false);
      updateDomainHealth('progress', createDomainHealth('missing', null));
    }

    if (scopes.companion) {
      const nextCompanion = createDefaultCompanionState();
      lastSavedCompanionStateRef.current = nextCompanion;
      updateCompanionState(() => nextCompanion);
      updateDomainHealth('companion', createDomainHealth('missing', null));
    }

    if (scopes.settings) {
      lastSavedSettingsJsonRef.current = JSON.stringify(DEFAULT_SETTINGS);
      setSettings({ ...DEFAULT_SETTINGS });
      updateDomainHealth('settings', createDomainHealth('missing', null));
    }

    if (scopes.onboarding) {
      setOnboardingInitialMode('first-visit');
      setShowOnboarding(true);
      updateDomainHealth('onboarding', createDomainHealth('missing', null));
    }

    announce(
      settings.uiLanguage === 'en'
        ? 'Selected local data cleared'
        : 'ล้างข้อมูลที่เลือกเรียบร้อยแล้ว'
    );
  };

  const openDictionarySign = (sId: string, sys: SignSystem) => {
    const entry = SIGN_ENTRIES.find((s) => s.id === sId);
    const hasClip = entry ? resolveSignMedia(entry, sys).hasVideo : false;
    const nextDetailNonce = ++detailOpenNonceRef.current;
    if (sys !== signSystem) setSignSystem(sys);
    setDictionaryFilterState((prev) => ({
      ...prev,
      scope: 'all',
      videoOnly: hasClip ? prev.videoOnly : false,
      selectedId: sId,
      detailOpenNonce: nextDetailNonce,
    }));
    switchTabPreservingScroll('dictionary', { intent: 'restore-tab' });
  };

  const todayStudySeconds =
    companion.studySecondsByDay[toLocalDayKey()] ?? 0;

  const ownerMismatch = companionEntry.ownerUserId !== user.id;
  const storageBanner = useMemo(
    () =>
      computeStorageBanner(
        domainHealth,
        externalStorageError,
        conflictDismissed,
        settings.uiLanguage,
        ownerMismatch
      ),
    [domainHealth, externalStorageError, conflictDismissed, settings.uiLanguage, ownerMismatch]
  );
  const storageWarning = Boolean(storageBanner);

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
    <div
      id="ks-viewport-stage"
      className="ks-shell-height flex w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#E6F1D8] via-[#F2F7EA] to-[#F7F1E8] min-[480px]:p-4"
    >
      <div
        id="ks-app-frame"
        className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden bg-ks-canvas text-ks-ink [transform:translateZ(0)] min-[480px]:max-h-[860px] min-[480px]:rounded-[28px] min-[480px]:border-2 min-[480px]:border-[#D2DFC2] min-[480px]:shadow-[0_24px_64px_-16px_rgba(44,52,36,0.18),0_4px_16px_-4px_rgba(44,52,36,0.08)]"
      >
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
              lessonReturn: undefined,
            }));
          }
          switchTabPreservingScroll(tab, { intent: 'restore-tab' });
        }}
        uiLanguage={settings.uiLanguage}
        immersiveMode={activeTab === 'learn' && immersiveLesson}
        reducedMotion={effectiveReducedMotion}
        storageWarning={storageWarning}
        storageBanner={storageBanner}
        onRetryStorage={handleRetryStorage}
        onResolveStorageConflict={handleResolveStorageConflict}
        statusMessage={statusMessage}
      >
        <ViewErrorBoundary
          uiLanguage={settings.uiLanguage}
          resetKey={activeTab}
          onNavigateSafe={(tab) => switchTabPreservingScroll(tab, { intent: 'restore-tab' })}
        >
          <Suspense
            key={activeTab}
            fallback={
              <p role="status" className="p-4 text-ks-ink">
                {settings.uiLanguage === 'en' ? 'Loading…' : 'กำลังโหลด…'}
              </p>
            }
          >
            <TabMountNotifier
              tab={activeTab}
              nonce={navNonce}
              onMount={handleTabViewMounted}
            />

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
                pendingLessonReturn={pendingLessonReturn}
                onConsumeLessonReturn={() => setPendingLessonReturn(null)}
                onLoseHeart={() => setHearts((h) => Math.max(1, h - 1))}
                onCompleteLesson={handleCompleteLesson}
                onClaimChest={handleClaimChest}
                onToggleSaveSign={(sys, sId) =>
                  updateCompanionState((prev) => toggleSavedSign(prev, sys, sId))
                }
                onRecordQuizOutcome={handleRecordQuizOutcome}
                onSaveResume={(sys, lessonId, signId, stepIdx) =>
                  updateCompanionState((prev) => ({
                    ...prev,
                    resume: {
                      ...prev.resume,
                      [sys]: { lessonId, signId, stepIdx },
                    },
                  }))
                }
                onClearResume={(sys) =>
                  updateCompanionState((prev) => {
                    const nextResume = { ...prev.resume };
                    delete nextResume[sys];
                    return { ...prev, resume: nextResume };
                  })
                }
                onGoToPractice={handleGoToPractice}
                onOpenSavedDictionary={() => {
                  setDictionaryFilterState((prev) => ({ ...prev, scope: 'saved' }));
                  switchTabPreservingScroll('dictionary', { intent: 'restore-tab' });
                }}
                onOpenPond={() => switchTabPreservingScroll('profile', { intent: 'restore-tab' })}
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
                onOpenInDictionary={(sId) =>
                  openDictionarySign(sId, practiceContext.system)
                }
                onReturnBack={() => {
                  if (
                    practiceContext.returnTarget === 'learn' &&
                    practiceContext.lessonReturn
                  ) {
                    setPendingLessonReturn({
                      ...practiceContext.lessonReturn,
                      nonce: ++lessonReturnNonceRef.current,
                    });
                  } else if (practiceContext.returnTarget === 'dictionary') {
                    const targetSignId =
                      practiceContext.dictionaryReturnSignId ??
                      dictionaryFilterState.selectedId ??
                      practiceContext.signId;
                    setPendingDictionaryReturn({
                      signId: targetSignId,
                      nonce: ++dictionaryReturnNonceRef.current,
                    });
                  }
                  switchTabPreservingScroll(practiceContext.returnTarget, {
                    intent: 'restore-tab',
                    saveCurrentScroll: false,
                  });
                }}
                onLogSelfPractice={(sys, sId) => {
                  updateCompanionState((prev) => recordRecentSign(prev, sys, sId));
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
                  updateCompanionState((prev) => toggleSavedSign(prev, sys, sId))
                }
                onPracticeInCamera={(sId, spd, sys) =>
                  handleGoToPractice({
                    system: sys,
                    signId: sId,
                    source: 'dictionary',
                    speed: spd,
                    returnTarget: 'dictionary',
                    dictionaryReturnSignId: sId,
                  })
                }
                pendingDictionaryReturn={pendingDictionaryReturn}
                onConsumeDictionaryReturn={() => setPendingDictionaryReturn(null)}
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
                  updateCompanionState((prev) => ({
                    ...prev,
                    snackCount: prev.snackCount + 1,
                  }))
                }
                onWaterPond={() =>
                  updateCompanionState((prev) => ({
                    ...prev,
                    waterCount: prev.waterCount + 1,
                  }))
                }
                onOpenSignInDictionary={(sId, sys) => openDictionarySign(sId, sys)}
                onRemoveSavedSign={(sys, sId) =>
                  updateCompanionState((prev) => toggleSavedSign(prev, sys, sId))
                }
                onJumpToSaved={() => {
                  setDictionaryFilterState((prev) => ({
                    ...prev,
                    scope: 'saved',
                    selectedId: null,
                  }));
                  switchTabPreservingScroll('dictionary', { intent: 'restore-tab' });
                }}
                onJumpToReview={() => {
                  switchTabPreservingScroll('learn', { intent: 'restore-tab' });
                  setTriggerReviewNonce((n) => n + 1);
                }}
                onJumpToLessons={() =>
                  switchTabPreservingScroll('learn', { intent: 'restore-tab' })
                }
              />
            )}
          </Suspense>
        </ViewErrorBoundary>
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
            switchTabPreservingScroll('dictionary', { intent: 'restore-tab' });
          }}
          onFirstTryComplete={() =>
            updateCompanionState((prev) => ({ ...prev, firstTryCompleted: true }))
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
              updateCompanionState((prev) => ({
                ...prev,
                equipped: {
                  ...prev.equipped,
                  [slot]: itemId,
                },
              }))
            }
            onRestoreDefaults={() =>
              updateCompanionState((prev) => ({
                ...prev,
                equipped: { ...STARTER_EQUIPPED },
              }))
            }
          />
        </Suspense>
      )}
        <div id="ks-portal-root" />
      </div>
    </div>
  );
}

export default App;
