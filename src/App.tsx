import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryFull,
  BookOpen,
  Camera,
  Flame,
  Gem,
  Heart,
  Home,
  Maximize2,
  Settings,
  Signal,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { DuoAuthModal } from './components/DuoAuthModal';
import { DuoCameraView } from './components/DuoCameraView';
import { DuoDictionaryView } from './components/DuoDictionaryView';
import { DuoLearnView } from './components/DuoLearnView';
import { DuoOnboarding, OnboardingResult } from './components/DuoOnboarding';
import { DuoProfileView } from './components/DuoProfileView';
import { AppSettings, DuoSettingsView } from './components/DuoSettingsView';
import { FrogSticker } from './components/FrogSticker';
import {
  DEFAULT_PROGRESS,
  loadProgress,
  loadUser,
  logoutUser,
  saveProgress,
  saveUser,
  UserProfile,
  UserProgress,
} from './services/api';
import { DetectedToken, SignSystem } from './types/sign';
import { playTap, playWin, setSoundMuted } from './utils/soundFx';

type MobileTab = 'learn' | 'camera' | 'dictionary' | 'profile';

const IS_DEV = import.meta.env.DEV;
const SETTINGS_KEY = 'kerosign_settings_v1';
const ONBOARDING_KEY = 'kerosign_onboarding_done_v1';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        dailyGoalMinutes:
          parsed.dailyGoalMinutes === 2 ||
          parsed.dailyGoalMinutes === 5 ||
          parsed.dailyGoalMinutes === 10
            ? parsed.dailyGoalMinutes
            : 5,
        defaultSlowVideo: Boolean(parsed.defaultSlowVideo),
        largeText: Boolean(parsed.largeText),
        dailyReminder: parsed.dailyReminder ?? true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    dailyGoalMinutes: 5,
    defaultSlowVideo: false,
    largeText: false,
    dailyReminder: true,
  };
}

export function App() {
  const initial = useRef<UserProgress>(loadProgress()).current;
  const [user, setUser] = useState<UserProfile>(() => loadUser());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showSettingsView, setShowSettingsView] = useState<boolean>(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [initialLevelOverride, setInitialLevelOverride] = useState<number | undefined>(
    undefined
  );

  const handleCompleteOnboarding = (res: OnboardingResult) => {
    setSignSystem(res.signSystem);
    setSettings((prev) => ({ ...prev, dailyGoalMinutes: res.dailyGoalMinutes }));
    handleUpdateUser({
      ...user,
      name: res.name,
      avatar: res.avatar,
    });
    setInitialLevelOverride(res.startLevel);
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore
    }
    setShowOnboarding(false);
  };

  const handleSkipOnboarding = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore
    }
    setShowOnboarding(false);
  };

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    document.documentElement.style.fontSize = settings.largeText ? '18px' : '16px';
  }, [settings]);

  const [activeTab, setActiveTab] = useState<MobileTab>('learn');
  const [signSystem, setSignSystem] = useState<SignSystem>(initial.signSystem);
  const [langToast, setLangToast] = useState<string | null>(null);
  const langToastTimerRef = useRef<number | null>(null);
  const [hasSwitchedSystem, setHasSwitchedSystem] = useState<boolean>(initial.hasSwitchedSystem);
  const [muted, setMuted] = useState<boolean>(false);

  // Auto-enable iPhone Simulator on localhost (DEV), pure full-screen on Vercel (PROD)
  const [iphoneMode, setIphoneMode] = useState<boolean>(IS_DEV);
  const [iosTime, setIosTime] = useState<string>(() =>
    new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
  );

  const [completedLessons, setCompletedLessons] = useState<string[]>(initial.completedLessons);
  const [claimedChests, setClaimedChests] = useState<number[]>(initial.claimedChests);
  const [claimedQuests, setClaimedQuests] = useState<string[]>(initial.claimedQuests);
  const [xp, setXp] = useState<number>(initial.xp);
  const [gems, setGems] = useState<number>(initial.gems);
  const [hearts, setHearts] = useState<number>(initial.hearts);
  const [streak] = useState<number>(initial.streak);

  const [headerVisible, setHeaderVisible] = useState<boolean>(true);
  const lastScrollYRef = useRef<number>(0);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const [focusedSignId, setFocusedSignId] = useState<string>('hello');
  const [dictOpenSignId, setDictOpenSignId] = useState<string | null>(null);
  const [tokens, setTokens] = useState<DetectedToken[]>([]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setIosTime(
        new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
      );
    }, 15000);
    return () => window.clearInterval(t);
  }, []);

  // Reset scroll & header visibility when switching tabs
  useEffect(() => {
    setHeaderVisible(true);
    lastScrollYRef.current = 0;
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  // Unified zero-jitter scroll handler (works identically on iOS, Instagram browser, Android & Desktop!)
  const handleMainScroll = (e: React.UIEvent<HTMLElement>) => {
    const currentY = e.currentTarget.scrollTop;
    if (currentY <= 16) {
      setHeaderVisible(true);
    } else if (currentY > lastScrollYRef.current + 10) {
      setHeaderVisible(false);
    } else if (currentY < lastScrollYRef.current - 10) {
      setHeaderVisible(true);
    }
    lastScrollYRef.current = currentY;
  };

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

  const handleUpdateUser = (nextUser: UserProfile) => {
    setUser(nextUser);
    saveUser(nextUser);
  };

  const handleLogout = async () => {
    playTap();
    const guest = await logoutUser();
    setUser(guest);
  };

  const handleResetProgress = () => {
    playTap();
    setCompletedLessons(DEFAULT_PROGRESS.completedLessons);
    setClaimedChests(DEFAULT_PROGRESS.claimedChests);
    setClaimedQuests(DEFAULT_PROGRESS.claimedQuests);
    setXp(DEFAULT_PROGRESS.xp);
    setGems(DEFAULT_PROGRESS.gems);
    setHearts(DEFAULT_PROGRESS.hearts);
    setHasSwitchedSystem(false);
  };

  const switchSignSystem = (next: SignSystem) => {
    if (next === signSystem) return;
    playTap();
    setSignSystem(next);
    setHasSwitchedSystem(true);
    setLangToast(next === 'thsl' ? '🇹🇭 ภาษามือไทย (ThSL)' : '🌐 ภาษามือสากล (ISL)');
    if (langToastTimerRef.current) {
      window.clearTimeout(langToastTimerRef.current);
    }
    langToastTimerRef.current = window.setTimeout(() => {
      setLangToast(null);
    }, 1800);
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

  const handleCompleteLesson = (lessonId: string, xpEarned: number, gemsEarned: number) => {
    setHearts((h) => Math.min(5, h + 1));
    if (!completedLessons.includes(lessonId)) {
      setCompletedLessons((prev) => [...prev, lessonId]);
      setXp((prev) => prev + xpEarned);
      setGems((prev) => prev + gemsEarned);
    }
  };

  const handleSimulateDetect = (signId: string) => {
    playTap();
    const newToken: DetectedToken = {
      id: `${signId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      signId,
      confidence: 0,
      timestamp: 'demo',
      system: signSystem,
    };
    setTokens((prev) => [...prev.slice(-6), newToken]);
    setFocusedSignId(signId);
  };

  const navTabs: { id: MobileTab; ariaLabel: string; renderIcon: (active: boolean) => React.ReactNode }[] = [
    {
      id: 'learn',
      ariaLabel: 'เรียน',
      renderIcon: (active) =>
        active ? (
          <svg
            viewBox="0 0 24 24"
            className="h-[22px] w-[22px] text-[#1c1c1e]"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12.71 2.29a1 1 0 0 0-1.42 0l-8 7.5A1 1 0 0 0 3 10.52V20a2 2 0 0 0 2 2h4.25a.75.75 0 0 0 .75-.75v-5.5a2 2 0 0 1 4 0v5.5a.75.75 0 0 0 .75.75H19a2 2 0 0 0 2-2v-9.48a1 1 0 0 0-.29-.73l-8-7.5Z" />
          </svg>
        ) : (
          <Home className="h-[22px] w-[22px] text-[#2c2c2e]" strokeWidth={2} />
        ),
    },
    {
      id: 'camera',
      ariaLabel: 'กล้อง AI',
      renderIcon: (active) => (
        <Camera
          className={`h-[22px] w-[22px] ${active ? 'text-[#1c1c1e]' : 'text-[#2c2c2e]'}`}
          strokeWidth={active ? 2.5 : 2}
        />
      ),
    },
    {
      id: 'dictionary',
      ariaLabel: 'พจนานุกรม',
      renderIcon: (active) => (
        <BookOpen
          className={`h-[22px] w-[22px] ${active ? 'text-[#1c1c1e]' : 'text-[#2c2c2e]'}`}
          strokeWidth={active ? 2.5 : 2}
        />
      ),
    },
    {
      id: 'profile',
      ariaLabel: 'โปรไฟล์',
      renderIcon: (active) => (
        <div
          className={`flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[#EEF6E3] ${
            active ? 'ring-2 ring-[#1c1c1e]' : 'ring-1 ring-[#DCE6CE]'
          }`}
        >
          <FrogSticker name={user.avatar} size={22} alt={user.name} />
        </div>
      ),
    },
  ];

  const appContent = (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden transition-colors ${
        activeTab === 'camera' ? 'bg-[#0e1114]' : 'bg-[#FFFDF8]'
      }`}
    >
      {/* iOS Status Bar + Dynamic Island (Localhost iPhone Preview Only) */}
      {iphoneMode && (
        <div
          className={`relative z-40 flex h-[44px] shrink-0 items-center justify-between px-7 pt-2 pb-1 text-[12px] font-extrabold select-none transition-colors ${
            activeTab === 'camera'
              ? 'bg-[#121518] text-white'
              : activeTab === 'profile'
                ? 'bg-[#E5F4CE] text-[#1c1c1e]'
                : 'bg-[#FFFDF8] text-[#1c1c1e]'
          }`}
        >
          <span className="font-mono">{iosTime}</span>
          <div className="absolute top-2 left-1/2 flex h-[28px] w-[106px] -translate-x-1/2 items-center justify-end rounded-full bg-[#111111] px-2.5 shadow-inner">
            <div className="h-2.5 w-2.5 rounded-full bg-[#1d283a] ring-1 ring-[#334155]" />
          </div>
          <div className="flex items-center gap-1.5">
            <Signal className="h-3.5 w-3.5" />
            <Wifi className="h-3.5 w-3.5" />
            <BatteryFull className="h-4 w-4" />
          </div>
        </div>
      )}

      {/* Middle Area: Floating Auto-Hide Header + Independent Scrollable Main */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* ZERO-JITTER AUTO-HIDING TOP BAR (hidden on full-screen camera & dark profile tabs) */}
      {activeTab !== 'camera' && activeTab !== 'profile' && (
        <header
          className={`absolute top-0 right-0 left-0 z-30 w-full border-b-2 border-[#EDF3E4] bg-[#FFFDF8]/95 backdrop-blur-md transition-transform duration-200 ease-out ${
            headerVisible ? 'translate-y-0' : '-translate-y-full'
          }`}
        >
          <div className="mx-auto flex h-[56px] max-w-2xl items-center justify-between px-4">
            <div className="flex items-center gap-1.5">
              {/* 2-Way Segmented Language Switcher (ไทย | สากล) */}
              <div
                role="group"
                aria-label="สลับระบบภาษามือ"
                className="inline-flex h-9 items-center rounded-2xl border-2 border-[#DCE6CE] bg-[#F3F8EB] p-0.5 text-xs font-black"
              >
                <button
                  type="button"
                  onClick={() => switchSignSystem('thsl')}
                  className={`flex h-full items-center rounded-xl px-2.5 transition-all active:scale-95 ${
                    signSystem === 'thsl'
                      ? 'bg-[#95C459] text-white shadow-sm'
                      : 'text-[#617252]'
                  }`}
                >
                  ไทย
                </button>
                <button
                  type="button"
                  onClick={() => switchSignSystem('isl')}
                  className={`flex h-full items-center gap-1 rounded-xl px-2.5 transition-all active:scale-95 ${
                    signSystem === 'isl'
                      ? 'bg-[#95C459] text-white shadow-sm'
                      : 'text-[#617252]'
                  }`}
                >
                  <span>🌐 สากล</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  playTap();
                  setShowSettingsView(true);
                }}
                aria-label="ตั้งค่า"
                title="ตั้งค่า"
                className="flex h-9 w-9 items-center justify-center rounded-2xl border-2 border-[#DCE6CE] bg-white text-[#5B674E] transition active:scale-95"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3.5 text-sm font-black">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="flex items-center gap-1 text-[#EA580C]"
                aria-label="Streak"
              >
                <Flame className="h-5 w-5 fill-[#F59E0B] text-[#EA580C]" />
                <span>{streak}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="flex items-center gap-1 text-[#C48B0A]"
                aria-label="Gems"
              >
                <Gem className="h-5 w-5 fill-[#FDE8A6] text-[#D99B0E]" />
                <span>{gems}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (hearts < 5) {
                    playTap();
                    setHearts(5);
                  }
                }}
                className="flex items-center gap-1 text-[#D96B74]"
                aria-label="Hearts"
                title={hearts < 5 ? 'แตะเพื่อเติมหัวใจเต็ม' : 'หัวใจเต็ม'}
              >
                <Heart className="h-5 w-5 fill-[#F5A7AC] text-[#D96B74]" />
                <span>{hearts}</span>
              </button>
            </div>
          </div>
        </header>
      )}

        {/* SCROLLABLE BODY — Background flows seamlessly behind the floating IG pill nav! */}
        <main
          ref={mainScrollRef}
          onScroll={handleMainScroll}
          className={`no-scrollbar min-h-0 w-full flex-1 ${
            activeTab === 'camera'
              ? 'overflow-hidden p-0'
              : activeTab === 'profile'
                ? 'overflow-y-auto overscroll-contain p-0'
                : activeTab === 'learn'
                  ? 'overflow-y-auto overscroll-contain px-0 pt-[56px] pb-0'
                  : 'mx-auto max-w-2xl overflow-y-auto overscroll-contain px-4 pt-[72px] pb-28'
          }`}
        >
          {activeTab === 'learn' && (
            <DuoLearnView
              signSystem={signSystem}
              completedLessons={completedLessons}
              claimedChests={claimedChests}
              hearts={hearts}
              isSimulator={iphoneMode}
              initialLevelOverride={initialLevelOverride}
              onLoseHeart={() => setHearts((h) => Math.max(1, h - 1))}
              onCompleteLesson={handleCompleteLesson}
              onClaimChest={(lvl, bonusGems) => {
                if (!claimedChests.includes(lvl)) {
                  setClaimedChests((prev) => [...prev, lvl]);
                  setGems((g) => g + bonusGems);
                }
              }}
              onGoToCamera={(signId) => {
                handleSimulateDetect(signId);
                setActiveTab('camera');
              }}
            />
          )}

          {activeTab === 'camera' && (
            <DuoCameraView
              signSystem={signSystem}
              tokens={tokens}
              focusedSignId={focusedSignId}
              onSelectToken={setFocusedSignId}
              onSimulateDetect={handleSimulateDetect}
              onToggleSignSystem={toggleSignSystem}
              onUndo={() => setTokens((prev) => prev.slice(0, -1))}
              onClear={() => setTokens([])}
              onOpenInDictionary={(signId) => {
                setDictOpenSignId(signId);
                setActiveTab('dictionary');
              }}
            />
          )}

          {activeTab === 'dictionary' && (
            <DuoDictionaryView
              signSystem={signSystem}
              initialSignId={dictOpenSignId}
              isSimulator={iphoneMode}
              onPracticeInCamera={(signId) => {
                handleSimulateDetect(signId);
                setActiveTab('camera');
              }}
            />
          )}

          {activeTab === 'profile' && (
            <DuoProfileView
              user={user}
              signSystem={signSystem}
              xp={xp}
              gems={gems}
              streak={streak}
              completedLessons={completedLessons}
              hasSwitchedSystem={hasSwitchedSystem}
              claimedQuests={claimedQuests}
              onClaimQuest={(id, xpR, gemR) => {
                if (!claimedQuests.includes(id)) {
                  playWin();
                  setClaimedQuests((prev) => [...prev, id]);
                  setXp((p) => p + xpR);
                  setGems((p) => p + gemR);
                }
              }}
              onOpenAuth={() => {
                playTap();
                setShowAuthModal(true);
              }}
              onOpenSettings={() => setShowSettingsView(true)}
            />
          )}
        </main>
      </div>

      {/* Language Switch Toast */}
      {langToast && (
        <div className="pointer-events-none absolute top-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#243018]/90 px-4 py-1.5 text-xs font-black text-white shadow-lg backdrop-blur-md">
          {langToast}
        </div>
      )}

      {/* First-Time Onboarding Questionnaire */}
      {showOnboarding && (
        <DuoOnboarding
          isSimulator={iphoneMode}
          onComplete={handleCompleteOnboarding}
          onSkip={handleSkipOnboarding}
        />
      )}

      {/* Full Settings Page */}
      {showSettingsView && (
        <DuoSettingsView
          user={user}
          signSystem={signSystem}
          muted={muted}
          settings={settings}
          isSimulator={iphoneMode}
          onClose={() => setShowSettingsView(false)}
          onUpdateUser={handleUpdateUser}
          onToggleSignSystem={toggleSignSystem}
          onToggleMute={toggleMute}
          onUpdateSettings={setSettings}
          onOpenAuth={() => setShowAuthModal(true)}
          onOpenOnboarding={() => {
            setShowSettingsView(false);
            setShowOnboarding(true);
          }}
          onLogout={handleLogout}
          onResetProgress={handleResetProgress}
        />
      )}

      {/* Auth Login / Register Sheet */}
      {showAuthModal && (
        <DuoAuthModal
          isSimulator={iphoneMode}
          onClose={() => setShowAuthModal(false)}
          onSuccess={handleUpdateUser}
        />
      )}

      {/* FLOATING iOS / INSTAGRAM PILL BOTTOM NAVIGATION */}
      <div
        className="pointer-events-none absolute right-0 bottom-0 left-0 z-30 flex flex-col items-center px-4 pb-2.5"
        style={{
          paddingBottom: iphoneMode
            ? '10px'
            : 'calc(12px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <nav className="pointer-events-auto flex w-full max-w-[308px] items-center justify-between rounded-full bg-white/95 p-1.5 shadow-[0_8px_26px_rgba(0,0,0,0.18)] ring-1 ring-black/5 backdrop-blur-xl">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.ariaLabel}
                title={tab.ariaLabel}
                onClick={() => {
                  playTap();
                  if (tab.id === 'dictionary') setDictOpenSignId(null);
                  setActiveTab(tab.id);
                }}
                className={`flex h-11 flex-1 items-center justify-center rounded-full transition-all duration-150 active:scale-95 ${
                  active ? 'bg-[#EEF1F4]' : 'hover:bg-black/5'
                }`}
              >
                {tab.renderIcon(active)}
              </button>
            );
          })}
        </nav>

        {iphoneMode && (
          <div className="mt-2 h-[5px] w-32 rounded-full bg-[#1c1c1e]/80" />
        )}
      </div>
    </div>
  );

  if (!iphoneMode) {
    return (
      <div className="fixed inset-0 w-full overflow-hidden bg-[#FFFDF8]">
        {IS_DEV && (
          <button
            type="button"
            onClick={() => setIphoneMode(true)}
            className="fixed right-4 bottom-20 z-40 inline-flex items-center gap-1.5 rounded-full border-2 border-[#DCE6CE] bg-white/95 px-3.5 py-2 text-xs font-black text-[#2C3424] shadow-lg hover:bg-[#F1F9E4]"
          >
            <Smartphone className="h-4 w-4 text-[#6E9938]" />
            <span>โหมด iPhone</span>
          </button>
        )}
        {appContent}
      </div>
    );
  }

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#E6F1D8] via-[#F4F9EC] to-[#FCEEEB] p-3">
      <button
        type="button"
        onClick={() => setIphoneMode(false)}
        className="fixed top-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-full border-2 border-[#DCE6CE] bg-white/95 px-3.5 py-2 text-xs font-black text-[#2C3424] shadow-md hover:bg-[#F1F9E4]"
      >
        <Maximize2 className="h-3.5 w-3.5 text-[#6E9938]" />
        <span>เต็มจอ</span>
      </button>

      {/* Fixed-Size iPhone Simulator (Localhost Dev Only) */}
      <div className="relative h-[min(780px,calc(100vh-28px))] w-[375px] max-w-[calc(100vw-24px)] shrink-0 rounded-[52px] bg-[#1c1c1e] p-[11px] shadow-[0_30px_80px_rgba(0,0,0,0.28)] ring-2 ring-[#3a3a3c]">
        <div className="pointer-events-none absolute top-28 -left-[4px] h-7 w-[4px] rounded-l bg-[#2c2c2e]" />
        <div className="pointer-events-none absolute top-40 -left-[4px] h-12 w-[4px] rounded-l bg-[#2c2c2e]" />
        <div className="pointer-events-none absolute top-56 -left-[4px] h-12 w-[4px] rounded-l bg-[#2c2c2e]" />
        <div className="pointer-events-none absolute top-44 -right-[4px] h-16 w-[4px] rounded-r bg-[#2c2c2e]" />

        <div className="relative h-full w-full overflow-hidden rounded-[42px] bg-[#FFFDF8]">
          {appContent}
        </div>
      </div>
    </div>
  );
}

export default App;
