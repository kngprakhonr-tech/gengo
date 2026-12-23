import React from 'react';
import {
  Bookmark,
  Check,
  ChevronRight,
  Flame,
  Flower2,
  Gem,
  GraduationCap,
  Settings,
  Sparkles,
  Trophy,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { isBackendAuthConfigured, UserProfile } from '../services/api';
import { CompanionState, selectDueReviews } from '../state/companionStore';
import {
  createDefaultLearningState,
  getAssessedSummaryForSystem,
  LearningProgressState,
} from '../state/learningStore';
import { SIGN_ENTRIES } from '../data/signData';
import { SignEntry, SignSystem, UiLanguage } from '../types/sign';
import { computeVerifiedStreaks } from '../utils/calendar';
import { getUiCopy } from '../utils/i18n';
import { playTap } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { TOTAL_LESSONS_COUNT } from './DuoLearnView';
import { FrogSticker } from './FrogSticker';
import { KeroPond } from './KeroPond';

const EMPTY_LEARNING_STATE = createDefaultLearningState();

interface DuoProfileViewProps {
  user: UserProfile;
  signSystem: SignSystem;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  compactCompanion: boolean;
  pondPaused?: boolean;
  newlyBloomedKeys?: string[];
  onMarkBlossomSeen?: (key: string) => void;
  xp: number;
  gems: number;
  legacyStreak: number;
  completedLessons: string[];
  hasSwitchedSystem: boolean;
  claimedQuests: string[];
  dailyGoalMinutes: 2 | 5 | 10;
  todayStudySeconds: number;
  companion: CompanionState;
  learningState?: LearningProgressState;
  signEntries?: SignEntry[];
  onClaimQuest: (questId: string, xpReward: number, gemReward: number) => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onOpenWardrobe: () => void;
  onFeedKero: () => void;
  onWaterPond: () => void;
  onOpenSignInDictionary: (signId: string, system: SignSystem) => void;
  onRemoveSavedSign: (system: SignSystem, signId: string) => void;
  onJumpToSaved: () => void;
  onJumpToReview: () => void;
  onJumpToLessons: () => void;
}

export const DuoProfileView: React.FC<DuoProfileViewProps> = ({
  user,
  signSystem,
  uiLanguage,
  reducedMotion,
  compactCompanion,
  pondPaused = false,
  newlyBloomedKeys,
  onMarkBlossomSeen,
  xp,
  gems,
  legacyStreak,
  completedLessons,
  hasSwitchedSystem,
  claimedQuests,
  dailyGoalMinutes,
  todayStudySeconds,
  companion,
  learningState,
  signEntries = SIGN_ENTRIES,
  onClaimQuest,
  onOpenAuth,
  onOpenSettings,
  onOpenWardrobe,
  onFeedKero,
  onWaterPond,
  onOpenSignInDictionary,
  onRemoveSavedSign,
  onJumpToSaved,
  onJumpToReview,
  onJumpToLessons,
}) => {
  const copy = getUiCopy(uiLanguage);
  const authConfigured = isBackendAuthConfigured();
  const displayName =
    uiLanguage === 'en' && user.name === 'น้องกบฝึกหัด' ? 'Frog Learner' : user.name;

  const streaks = computeVerifiedStreaks(companion.observedStudyDays);
  const bestStreak = Math.max(companion.bestVerifiedStreak, streaks.best);
  const validIds = React.useMemo(() => new Set(signEntries.map((s) => s.id)), [signEntries]);
  const dueTrack: SignSystem = 'thsl';
  const dueItems = selectDueReviews(companion, dueTrack, validIds);
  const dueCount = dueItems.length;
  const savedCount = companion.saved.length;
  const effectiveLearning = learningState ?? EMPTY_LEARNING_STATE;
  const thslSummary = React.useMemo(
    () => getAssessedSummaryForSystem(effectiveLearning, 'thsl'),
    [effectiveLearning]
  );
  const totalAssessedUnique =
    thslSummary.independentCount + thslSummary.delayedRecalledCount;
  const isDraftView = signSystem === 'isl';

  const doneMinutes = Math.floor(todayStudySeconds / 60);
  const goalPct = Math.min(100, Math.round((todayStudySeconds / (dailyGoalMinutes * 60)) * 100));

  // Existing one-time milestone IDs preserved for backward compatibility
  const milestones = [
    {
      id: 'q-checkin',
      title: uiLanguage === 'en' ? 'First device check-in' : 'เริ่มต้นใช้งานครั้งแรก',
      rewardLabel: `+20 XP · +15 ${copy.common.gemsUnit}`,
      xpReward: 20,
      gemReward: 15,
      done: true,
    },
    {
      id: 'q-lv1',
      title: uiLanguage === 'en' ? 'Complete lesson 1.1' : 'เรียนจบบทที่ 1.1',
      rewardLabel: `+40 XP · +25 ${copy.common.gemsUnit}`,
      xpReward: 40,
      gemReward: 25,
      done: completedLessons.includes('1.1'),
    },
    {
      id: 'q-dual',
      title: uiLanguage === 'en' ? 'Explore both collections' : 'ลองดูคำศัพท์ทั้งสองชุด',
      rewardLabel: `+30 XP · +20 ${copy.common.gemsUnit}`,
      xpReward: 30,
      gemReward: 20,
      done: hasSwitchedSystem,
    },
    {
      id: 'q-streak7',
      title: uiLanguage === 'en' ? 'Study on 7 consecutive days' : 'ฝึกต่อเนื่องครบ 7 วัน',
      rewardLabel: `+50 XP · +35 ${copy.common.gemsUnit}`,
      xpReward: 50,
      gemReward: 35,
      done: bestStreak >= 7,
    },
  ];

  const isUntouchedWelcomeBalance =
    xp === 40 && gems === 50 && completedLessons.length === 0 && claimedQuests.length === 0;

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-[12px] pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]">
      {/* Header Row */}
      <header className="flex flex-wrap items-start justify-between gap-3 rounded-panel border-2 border-ks-border bg-ks-surface p-[12px]">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-panel border-2 border-ks-border bg-ks-primary-soft">
            <FrogSticker
              name={user.avatar}
              size={44}
              reducedMotion={reducedMotion}
              equipped={companion.equipped}
              decorative
            />
          </div>
          <div className="min-w-[min(100%,10rem)] flex-1">
            <h1 className="break-words [overflow-wrap:anywhere] text-xl font-bold leading-snug text-ks-ink">
              {displayName}
            </h1>
            <p className="break-words [overflow-wrap:anywhere] text-xs font-semibold text-ks-ink-secondary">
              {user.isGuest
                ? uiLanguage === 'en'
                  ? 'Local device learner'
                  : 'โปรไฟล์บนเครื่องนี้'
                : user.email || displayName}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2">
          <ActionButton
            variant="secondary"
            className="max-w-full min-h-[48px] text-center whitespace-normal break-words"
            onClick={() => {
              playTap();
              onOpenAuth();
            }}
          >
            <UserIcon className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              {authConfigured && user.isGuest
                ? copy.profile.signInAction
                : copy.profile.localProfileAction}
            </span>
          </ActionButton>

          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenSettings();
            }}
            aria-label={copy.profile.settingsBtn}
            className="ks-focus-ring inline-flex min-h-[48px] max-w-full items-center justify-center gap-1.5 rounded-control border-2 border-ks-border-control/60 bg-white px-3.5 py-2 text-sm font-bold text-ks-ink hover:bg-ks-surface-subtle whitespace-normal break-words"
          >
            <Settings className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{copy.profile.settingsBtn}</span>
          </button>
        </div>
      </header>

      {/* Single-column mobile stack inside 430px app frame */}
      <div className="flex flex-col gap-4">
        {/* Pond / Compact Companion + Daily Goal */}
        <div className="space-y-4">
          {compactCompanion ? (
            <section
              aria-label={copy.profile.pondTitle}
              className="flex flex-wrap items-center justify-between gap-3 rounded-panel border-2 border-ks-border bg-ks-surface p-4"
            >
              <div>
                <h2 className="text-base font-bold text-ks-ink">{copy.profile.pondTitle}</h2>
                <p className="text-xs text-ks-ink-secondary">
                  {uiLanguage === 'en'
                    ? `${companion.blossoms.length} blossoms · Compact mode active`
                    : `ดอกบัว ${companion.blossoms.length} ดอก · เปิดโหมดกะทัดรัดอยู่`}
                </p>
              </div>
              <ActionButton variant="reward" onClick={onOpenWardrobe}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{copy.profile.wardrobeBtn}</span>
              </ActionButton>
            </section>
          ) : (
            <KeroPond
              companion={companion}
              uiLanguage={uiLanguage}
              reducedMotion={reducedMotion}
              paused={pondPaused}
              newlyBloomedKeys={newlyBloomedKeys}
              onMarkBlossomSeen={onMarkBlossomSeen}
              onFeedKero={onFeedKero}
              onWaterPond={onWaterPond}
              onOpenSign={onOpenSignInDictionary}
              onRemoveSavedSign={onRemoveSavedSign}
              onOpenWardrobe={onOpenWardrobe}
            />
          )}

          {/* Daily Foreground Activity Goal */}
          <section
            aria-label={copy.profile.dailySectionTitle}
            className="rounded-panel border-2 border-ks-border bg-ks-surface p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 break-words text-base font-bold text-ks-ink">
                {copy.profile.dailyGoalTitle}
              </h2>
              <span className="text-sm font-bold text-ks-ink tabular-nums">
                {copy.learn.goalLabel(doneMinutes, dailyGoalMinutes)}
              </span>
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-ks-border">
              <div
                className="h-full rounded-full bg-ks-primary-depth"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs font-medium text-ks-ink-secondary">
              {uiLanguage === 'en'
                ? 'Counts deliberate observation, quizzes, active mirror/watch practice, and clip playback only. Hidden tabs, idle maps, overlays, and pending camera prompts are excluded.'
                : 'นับเฉพาะเวลาที่ดูท่า ทำแบบทดสอบ ฝึกในกระจก/แบบดูคลิป หรือเล่นคลิปในพจนานุกรมจริงเท่านั้น ไม่นับแท็บที่ซ่อน หน้าแผนที่ที่เปิดค้าง หน้าต่างทับซ้อน หรือระหว่างรออนุญาตกล้อง'}
            </p>
          </section>
        </div>

        {/* Right Column: Assessed Progress vs Activity History + Quick Links + One-Time Milestones */}
        <div className="space-y-5">
          {/* Separated Per-Language Assessed Progress vs Global Activity */}
          <section
            aria-label={uiLanguage === 'en' ? 'Assessed progress by language' : 'ความคืบหน้าที่ประเมินแล้วแยกตามภาษา'}
            className="space-y-2.5 rounded-panel border-2 border-ks-border bg-ks-surface p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ks-ink">
                {uiLanguage === 'en'
                  ? 'Thai Sign Language (ThSL) progress'
                  : 'ผลการประเมินภาษามือไทย (ThSL)'}
              </h2>
              {isDraftView && (
                <span className="rounded-md bg-ks-reward-soft px-2 py-0.5 text-xs font-bold text-ks-reward-ink">
                  {uiLanguage === 'en' ? 'Draft shelf: 0 assessed' : 'คลังร่าง: 0 ประเมิน'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-control border border-ks-border bg-ks-primary-soft p-2.5">
                <div className="text-lg font-bold text-ks-ink tabular-nums">
                  {totalAssessedUnique}
                </div>
                <div className="text-xs font-semibold text-ks-ink-secondary">
                  {uiLanguage === 'en' ? 'Independent' : 'จำได้เอง'}
                </div>
              </div>
              <div className="rounded-control border border-ks-border bg-ks-reward-soft p-2.5">
                <div className="text-lg font-bold text-ks-reward-ink tabular-nums">
                  {thslSummary.assistedCount}
                </div>
                <div className="text-xs font-semibold text-ks-reward-ink">
                  {uiLanguage === 'en' ? 'Assisted' : 'ใช้ตัวช่วย'}
                </div>
              </div>
              <div className="rounded-control border border-ks-border bg-ks-surface-subtle p-2.5">
                <div className="text-lg font-bold text-ks-ink tabular-nums">
                  {thslSummary.delayedRecalledCount}
                </div>
                <div className="text-xs font-semibold text-ks-ink-secondary">
                  {uiLanguage === 'en' ? 'Delayed' : 'ทบทวนผ่าน'}
                </div>
              </div>
            </div>
            <p className="text-xs font-medium text-ks-ink-secondary">
              {uiLanguage === 'en'
                ? 'Activity history (completed lessons, XP, gems, outfits) is tracked separately from per-sign recognition.'
                : 'ประวัติกิจกรรม (บทที่เคยเข้าเรียน แต้ม XP อัญมณี และชุด) แยกออกจากผลการจำคำศัพท์รายคำ'}
            </p>
          </section>
          {/* Quick Links */}
          <section
            aria-label={copy.profile.quickLinksTitle}
            className="space-y-2 rounded-panel border-2 border-ks-border bg-ks-surface p-3.5"
          >
            <h2 className="break-words text-base font-bold text-ks-ink">
              {copy.profile.quickLinksTitle}
            </h2>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onJumpToSaved();
                }}
                className="ks-focus-ring flex min-h-[48px] w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-control border-2 border-ks-border-control/45 bg-ks-surface-subtle px-3 py-2.5 text-left text-sm font-bold text-ks-ink hover:bg-ks-primary-soft"
              >
                <span className="flex min-w-0 flex-1 items-start gap-2">
                  <Bookmark
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ks-primary-depth"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
                    {uiLanguage === 'en' ? 'Saved signs' : 'คำศัพท์ที่บันทึกไว้'}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1 tabular-nums">
                  {savedCount}
                  <ChevronRight className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTap();
                  onJumpToReview();
                }}
                className="ks-focus-ring flex min-h-[48px] w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-control border-2 border-ks-border-control/45 bg-ks-surface-subtle px-3 py-2.5 text-left text-sm font-bold text-ks-ink hover:bg-ks-primary-soft"
              >
                <span className="flex min-w-0 flex-1 items-start gap-2">
                  <Flower2
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ks-correction-ink"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
                    {uiLanguage === 'en' ? 'Due review queue' : 'คำที่ถึงกำหนดทบทวน'}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1 tabular-nums">
                  {dueCount}
                  <ChevronRight className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTap();
                  onJumpToLessons();
                }}
                className="ks-focus-ring flex min-h-[48px] w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-control border-2 border-ks-border-control/45 bg-ks-surface-subtle px-3 py-2.5 text-left text-sm font-bold text-ks-ink hover:bg-ks-primary-soft"
              >
                <span className="flex min-w-0 flex-1 items-start gap-2">
                  <GraduationCap
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ks-ink"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
                    {uiLanguage === 'en' ? 'Completed lessons' : 'บทเรียนที่ผ่านแล้ว'}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1 tabular-nums">
                  {completedLessons.length}/{TOTAL_LESSONS_COUNT}
                  <ChevronRight className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
                </span>
              </button>
            </div>
          </section>

          {/* Honest Stats Card */}
          <section
            aria-label={uiLanguage === 'en' ? 'Study records' : 'สถิติการฝึก'}
            className="space-y-3 rounded-panel border-2 border-ks-border bg-ks-surface p-3.5"
          >
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2.5">
              <div className="min-w-0 rounded-control border border-ks-border bg-ks-canvas p-3">
                <div className="flex items-start gap-1.5 text-xs font-bold text-ks-ink-secondary">
                  <Flame className="mt-0.5 h-[16px] w-[16px] shrink-0 text-[#C2410C]" aria-hidden="true" />
                  <span className="min-w-0 break-words leading-snug">{copy.profile.verifiedStreakLabel}</span>
                </div>
                <div className="mt-1 text-2xl font-bold text-ks-ink tabular-nums">
                  {streaks.current}
                </div>
              </div>

              <div className="min-w-0 rounded-control border border-ks-border bg-ks-canvas p-3">
                <div className="flex items-start gap-1.5 text-xs font-bold text-ks-ink-secondary">
                  <Trophy className="mt-0.5 h-[16px] w-[16px] shrink-0 text-ks-reward-ink" aria-hidden="true" />
                  <span className="min-w-0 break-words leading-snug">{copy.profile.bestStreakLabel}</span>
                </div>
                <div className="mt-1 text-2xl font-bold text-ks-ink tabular-nums">
                  {bestStreak}
                </div>
              </div>

              <div className="min-w-0 rounded-control border border-ks-border bg-ks-canvas p-3">
                <div className="flex items-start gap-1.5 text-xs font-bold text-ks-ink-secondary">
                  <Zap className="mt-0.5 h-[16px] w-[16px] shrink-0 text-ks-primary-depth" aria-hidden="true" />
                  <span className="min-w-0 break-words leading-snug">XP</span>
                </div>
                <div className="mt-1 text-xl font-bold text-ks-ink tabular-nums">{xp}</div>
              </div>

              <div className="min-w-0 rounded-control border border-ks-border bg-ks-canvas p-3">
                <div className="flex items-start gap-1.5 text-xs font-bold text-ks-ink-secondary">
                  <Gem className="mt-0.5 h-[16px] w-[16px] shrink-0 text-ks-correction-ink" aria-hidden="true" />
                  <span className="min-w-0 break-words leading-snug">{uiLanguage === 'en' ? 'Gems' : 'อัญมณี'}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-ks-ink tabular-nums">{gems}</div>
              </div>
            </div>

            {legacyStreak > streaks.current && (
              <p className="text-xs font-medium text-ks-ink-secondary">
                {copy.profile.legacyStreakNote(legacyStreak)}
              </p>
            )}
            {isUntouchedWelcomeBalance && (
              <p className="text-xs font-medium text-ks-ink-secondary">
                {copy.profile.welcomeGrantNote}
              </p>
            )}
          </section>

          {/* One-Time Milestones (preserving legacy quest IDs cleanly) */}
          <section
            aria-label={copy.profile.milestonesSectionTitle}
            className="space-y-2.5 rounded-panel border-2 border-ks-border bg-ks-surface p-4"
          >
            <h2 className="text-base font-bold text-ks-ink">
              {copy.profile.milestonesSectionTitle}
            </h2>

            <div className="space-y-2">
              {milestones.map((m) => {
                const claimed = claimedQuests.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-ks-border bg-ks-canvas px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1 break-words">
                      <div className="text-sm font-bold leading-snug text-ks-ink">{m.title}</div>
                      <div className="text-xs font-medium text-ks-ink-secondary tabular-nums">
                        {m.rewardLabel}
                      </div>
                    </div>

                    {claimed ? (
                      <span className="inline-flex items-center gap-1 rounded-control bg-ks-primary-soft px-2.5 py-1 text-xs font-bold text-ks-ink">
                        <Check className="h-3.5 w-3.5 text-ks-primary-depth" aria-hidden="true" />
                        <span>{uiLanguage === 'en' ? 'Claimed' : 'รับแล้ว'}</span>
                      </span>
                    ) : m.done ? (
                      <ActionButton
                        variant="primary"
                        onClick={() => onClaimQuest(m.id, m.xpReward, m.gemReward)}
                      >
                        {uiLanguage === 'en' ? 'Claim' : 'รับรางวัล'}
                      </ActionButton>
                    ) : (
                      <span className="rounded-control border border-ks-border bg-white px-2.5 py-1 text-xs font-semibold text-ks-ink-muted">
                        {uiLanguage === 'en' ? 'In progress' : 'กำลังสะสม'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
