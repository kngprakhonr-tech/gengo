import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronLeft, Compass, SlidersHorizontal, Sparkles } from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { PlaybackSpeed, SignSystem, UiLanguage } from '../types/sign';
import { buildQuizRound } from '../utils/quizEngine';
import { getUiCopy } from '../utils/i18n';
import { playCorrect, playTap, playWin, playWrong } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { acquireBackgroundInert } from './BottomSheet';
import { ChoiceGroup } from './ChoiceGroup';
import { FrogSticker, FrogStickerName } from './FrogSticker';
import { SignStage } from './SignStage';
import { resolveSignMedia } from '../utils/signMedia';

export interface OnboardingResult {
  signSystem: SignSystem;
  startLevel: 1 | 2 | 3;
  dailyGoalMinutes: 2 | 5 | 10;
  name: string;
  avatar: FrogStickerName;
}

interface DuoOnboardingProps {
  uiLanguage?: UiLanguage;
  reducedMotion?: boolean;
  initialMode?: 'first-visit' | 'setup';
  onComplete: (result: OnboardingResult) => void;
  onSkip: () => void;
  onOpenDictionary?: () => void;
  onFirstTryComplete?: () => void;
}

export const DuoOnboarding: React.FC<DuoOnboardingProps> = ({
  uiLanguage = 'th',
  reducedMotion = false,
  initialMode = 'first-visit',
  onComplete,
  onSkip,
  onOpenDictionary,
  onFirstTryComplete,
}) => {
  const copy = getUiCopy(uiLanguage);

  useEffect(() => acquireBackgroundInert(), []);
  const [flow, setFlow] = useState<'welcome' | 'first-try' | 'after-success' | 'setup'>(
    initialMode === 'setup' ? 'setup' : 'welcome'
  );

  // Guided first sign state (verified ThSL "สวัสดี")
  const firstSign = useMemo(
    () => SIGN_ENTRIES.find((s) => s.id === 'hello') ?? SIGN_ENTRIES[0],
    []
  );
  const firstSignMedia = useMemo(() => resolveSignMedia(firstSign, 'thsl'), [firstSign]);
  const [firstPhase, setFirstPhase] = useState<'observe' | 'quiz' | 'done'>('observe');
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [replayToken, setReplayToken] = useState(0);
  const [firstVideoFailed, setFirstVideoFailed] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [quizStatus, setQuizStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');

  // Optional 4-step customization state
  const [step, setStep] = useState<number>(0);
  const [signSystem, setSignSystem] = useState<SignSystem>('thsl');
  const [startLevel, setStartLevel] = useState<1 | 2 | 3>(1);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<2 | 5 | 10>(5);
  const [name, setName] = useState<string>('');
  const [avatar, setAvatar] = useState<FrogStickerName>('peace');

  const firstQuizRound = useMemo(
    () =>
      buildQuizRound({
        target: firstSign,
        pool: SIGN_ENTRIES,
        system: 'thsl',
        seed: 'onboarding-hello-1',
        optionCount: 4,
      }),
    [firstSign]
  );

  const finishWithCurrent = () => {
    playWin();
    onComplete({
      signSystem,
      startLevel,
      dailyGoalMinutes,
      name: name.trim() || (uiLanguage === 'en' ? 'Frog Learner' : 'น้องกบฝึกหัด'),
      avatar,
    });
  };

  const handleCheckFirstQuiz = () => {
    if (!choice) return;
    if (choice === firstSign.id) {
      playCorrect();
      setQuizStatus('correct');
      onFirstTryComplete?.();
    } else {
      playWrong();
      setQuizStatus('wrong');
    }
  };

  const totalSteps = 4;
  const setupProgress = Math.round(((step + 1) / totalSteps) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={uiLanguage === 'en' ? 'Welcome to KeroSign' : 'ยินดีต้อนรับสู่ KeroSign'}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-ks-canvas text-ks-ink"
    >
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md600:px-6">
        {/* Top bar */}
        <header className="flex shrink-0 items-center justify-between gap-3">
          {flow === 'setup' && step > 0 ? (
            <button
              type="button"
              onClick={() => {
                playTap();
                setStep((s) => s - 1);
              }}
              aria-label={copy.common.back}
              className="ks-focus-ring flex h-12 w-12 items-center justify-center rounded-control border-2 border-ks-border bg-ks-surface text-ks-ink"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : flow === 'first-try' || flow === 'after-success' ? (
            <button
              type="button"
              onClick={() => {
                playTap();
                setFlow('welcome');
                setFirstPhase('observe');
                setFirstVideoFailed(false);
                setQuizStatus('idle');
                setChoice(null);
              }}
              aria-label={copy.common.back}
              className="ks-focus-ring flex h-12 w-12 items-center justify-center rounded-control border-2 border-ks-border bg-ks-surface text-ks-ink"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <FrogSticker name="peace" size={40} reducedMotion={reducedMotion} decorative />
              <span className="text-lg font-extrabold tracking-tight text-ks-ink">
                KeroSign
              </span>
            </div>
          )}

          {flow === 'setup' && (
            <div
              className="h-3 flex-1 overflow-hidden rounded-full bg-ks-border"
              role="progressbar"
              aria-valuenow={setupProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={uiLanguage === 'en' ? 'Setup progress' : 'ความคืบหน้าการตั้งค่า'}
            >
              <div
                className="h-full rounded-full bg-ks-primary-depth transition-[width] duration-200"
                style={{ width: `${setupProgress}%` }}
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              playTap();
              onSkip();
            }}
            className="ks-focus-ring inline-flex min-h-[44px] items-center rounded-control px-3 text-sm font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
          >
            {uiLanguage === 'en' ? 'Skip to lessons' : 'ข้ามไปเลือกบทเรียน'}
          </button>
        </header>

        {/* Scrollable body */}
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
          {flow === 'welcome' && (
            <div className="ks-pane-enter grid grid-cols-1 gap-5 rounded-panel border-2 border-ks-border bg-ks-surface p-5 md600:grid-cols-2 md600:items-center md600:p-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-panel border-2 border-ks-border bg-ks-primary-soft">
                    <FrogSticker name="peace" size={56} reducedMotion={reducedMotion} decorative />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-2xl font-bold leading-[2.125rem] text-ks-ink md600:text-[1.75rem] md600:leading-[2.375rem]">
                      {copy.learn.heroPrompt}
                    </h1>
                  </div>
                </div>

                <p className="text-sm font-medium leading-[1.375rem] text-ks-ink-secondary">
                  {uiLanguage === 'en'
                    ? 'Watch one verified Thai Sign Language clip, slow it down, and try your first sign right away.'
                    : 'สังเกตคลิปภาษามือไทย ปรับช้า 0.5× และลองฝึกคำแรกได้ทันทีโดยไม่ต้องสมัครบัญชี'}
                </p>

                <div className="space-y-2.5">
                  <ActionButton
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={() => {
                      playTap();
                      setFlow('first-try');
                      setFirstPhase('observe');
                    }}
                  >
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                    <span>{uiLanguage === 'en' ? 'Try your first sign' : 'ลองฝึกคำแรก'}</span>
                  </ActionButton>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ActionButton
                      variant="secondary"
                      onClick={() => {
                        playTap();
                        onSkip();
                      }}
                    >
                      <Compass className="h-4 w-4" aria-hidden="true" />
                      <span>{uiLanguage === 'en' ? 'Choose a lesson' : 'เลือกบทเรียน'}</span>
                    </ActionButton>

                    {onOpenDictionary && (
                      <ActionButton
                        variant="secondary"
                        onClick={() => {
                          playTap();
                          onOpenDictionary();
                        }}
                      >
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                        <span>{uiLanguage === 'en' ? 'Search dictionary' : 'ค้นหาคำศัพท์'}</span>
                      </ActionButton>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setFlow('setup');
                    }}
                    className="ks-focus-ring flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control text-sm font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {uiLanguage === 'en'
                        ? 'Set goal and starting level first'
                        : 'ตั้งเป้าหมายและระดับเริ่มต้นก่อนเรียน'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="rounded-panel border-2 border-ks-border bg-ks-canvas p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-ks-ink-secondary">
                      {uiLanguage === 'en' ? 'Sample sign · ThSL' : 'คำเริ่มต้น · ภาษามือไทย (ThSL)'}
                    </span>
                    <div className="text-lg font-bold text-ks-ink">
                      {firstSign.wordTh} ({firstSign.wordEn})
                    </div>
                  </div>
                  <span className="rounded-control border border-ks-border bg-ks-surface px-2.5 py-1 text-xs font-bold text-ks-ink-secondary">
                    {firstSign.phoneticTh}
                  </span>
                </div>

                <SignStage
                  sign={firstSign}
                  system="thsl"
                  uiLanguage={uiLanguage}
                  speed={speed}
                  onSpeedChange={setSpeed}
                  reducedMotion={reducedMotion}
                  autoPlay={!reducedMotion}
                  replayToken={replayToken}
                  compact
                />
              </div>
            </div>
          )}

          {flow === 'first-try' && (
            <div className="ks-pane-enter space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-5">
              {firstPhase === 'observe' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en' ? 'Step 1 · Watch closely' : 'ขั้นที่ 1 · สังเกตท่าทาง'}
                    </h1>
                    <span className="rounded-control bg-ks-primary-soft px-2.5 py-1 text-xs font-bold text-ks-ink">
                      1 / 2
                    </span>
                  </div>

                  <SignStage
                    sign={firstSign}
                    system="thsl"
                    uiLanguage={uiLanguage}
                    speed={speed}
                    onSpeedChange={setSpeed}
                    reducedMotion={reducedMotion}
                    autoPlay={!reducedMotion}
                    replayToken={replayToken}
                  />

                  {firstSignMedia.params.memoryTip && (
                    <div className="rounded-control border border-ks-border bg-ks-reward-soft p-3.5 text-sm font-medium text-ks-reward-ink">
                      {firstSignMedia.params.memoryTip}
                    </div>
                  )}

                  <ActionButton
                    variant="primary"
                    fullWidth
                    onClick={() => {
                      playTap();
                      setFirstPhase('quiz');
                      setFirstVideoFailed(false);
                      setChoice(null);
                      setQuizStatus('idle');
                    }}
                  >
                    {uiLanguage === 'en' ? 'Test this sign' : 'ลองทายคำนี้ดู'}
                  </ActionButton>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en' ? 'Step 2 · Which sign is this?' : 'ขั้นที่ 2 · ท่านี้หมายถึงคำไหน'}
                    </h1>
                    <span className="rounded-control bg-ks-primary-soft px-2.5 py-1 text-xs font-bold text-ks-ink">
                      2 / 2
                    </span>
                  </div>

                  <SignStage
                    sign={firstSign}
                    system="thsl"
                    uiLanguage={uiLanguage}
                    speed={speed}
                    onSpeedChange={setSpeed}
                    reducedMotion={reducedMotion}
                    autoPlay={!reducedMotion}
                    hideSpoiler
                    onVideoError={setFirstVideoFailed}
                    replayToken={replayToken}
                    compact
                  />

                  <ChoiceGroup
                    options={firstQuizRound.options}
                    system="thsl"
                    uiLanguage={uiLanguage}
                    selectedId={choice}
                    status={quizStatus}
                    onSelect={(id) => {
                      playTap();
                      setChoice(id);
                      if (quizStatus === 'wrong') setQuizStatus('idle');
                    }}
                    onSubmit={handleCheckFirstQuiz}
                    submitLabel={copy.learn.checkAnswer}
                  />

                  <div aria-live="polite">
                    {quizStatus === 'wrong' && (
                      <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-correction-depth bg-ks-correction-soft p-4 text-ks-correction-ink">
                        <p className="text-sm font-bold">
                          {uiLanguage === 'en'
                            ? 'Not quite yet — look at the hands coming together at chest level.'
                            : 'ยังไม่ตรง ลองสังเกตมือทั้งสองประกบกันที่ระดับอกอีกครั้ง'}
                        </p>
                        <ActionButton
                          variant="correction"
                          fullWidth
                          onClick={() => {
                            if (firstSignMedia.hasVideo && !firstVideoFailed) {
                              setSpeed(0.5);
                              setReplayToken((n) => n + 1);
                            }
                            setChoice(null);
                            setQuizStatus('idle');
                          }}
                        >
                          {firstSignMedia.hasVideo && !firstVideoFailed
                            ? copy.learn.watchSlowAgain
                            : uiLanguage === 'en'
                              ? 'Review clues'
                              : 'ดูคำใบ้อีกครั้ง'}
                        </ActionButton>
                      </div>
                    )}

                    {quizStatus === 'correct' && (
                      <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-primary-depth bg-ks-primary-soft p-4 text-ks-ink">
                        <div className="flex items-center gap-2 font-bold">
                          <CheckCircle2 className="h-5 w-5 text-ks-primary-depth" aria-hidden="true" />
                          <span>
                            {uiLanguage === 'en'
                              ? 'Great job! You recognized "Hello" in ThSL.'
                              : 'เยี่ยมเลย คุณจดจำท่า "สวัสดี" ได้แล้ว'}
                          </span>
                        </div>
                        <ActionButton
                          variant="primary"
                          fullWidth
                          onClick={() => {
                            playTap();
                            setFlow('after-success');
                          }}
                        >
                          {copy.learn.nextStep}
                        </ActionButton>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {flow === 'after-success' && (
            <div className="ks-pane-enter space-y-5 rounded-panel border-2 border-ks-border bg-ks-surface p-5">
              <div className="flex flex-col items-center text-center">
                <FrogSticker
                  name="hero"
                  size={96}
                  preferStatic={false}
                  reducedMotion={reducedMotion}
                  className="ks-hop-reward"
                />
                <h1 className="mt-2 text-2xl font-bold text-ks-ink">
                  {uiLanguage === 'en' ? 'Set a light daily goal?' : 'ตั้งเป้าหมายเวลาสั้นๆ ต่อวันไหม'}
                </h1>
                <p className="mt-1 text-sm text-ks-ink-secondary">
                  {uiLanguage === 'en'
                    ? 'You can change your track, goal, or nickname anytime in Settings.'
                    : 'ปรับเปลี่ยนเป้าหมาย ระบบภาษามือ หรือชื่อเล่นได้ทุกเมื่อในหน้าตั้งค่า'}
                </p>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-bold text-ks-ink">
                  {uiLanguage === 'en' ? 'Daily goal' : 'เป้าหมายเวลาต่อวัน'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 5, 10] as const).map((mins) => {
                    const active = dailyGoalMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playTap();
                          setDailyGoalMinutes(mins);
                        }}
                        className={`ks-focus-ring min-h-[52px] rounded-control border-2 px-3 py-2 text-sm font-bold tabular-nums transition-colors ${
                          active
                            ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                            : 'border-ks-border bg-ks-surface-raised text-ks-ink-secondary hover:bg-ks-surface-subtle'
                        }`}
                      >
                        {uiLanguage === 'en' ? `${mins} min` : `${mins} นาที`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ks-first-name" className="block text-sm font-bold text-ks-ink">
                  {uiLanguage === 'en' ? 'Nickname on this device (optional)' : 'ชื่อเล่นบนเครื่องนี้ (ไม่บังคับ)'}
                </label>
                <input
                  id="ks-first-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={uiLanguage === 'en' ? 'e.g. Mint…' : 'เช่น มินท์ หรือ น้องกบ…'}
                  className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border-control bg-white px-3.5 py-2 text-base font-medium text-ks-ink"
                />
              </div>

              <ActionButton variant="primary" size="lg" fullWidth onClick={finishWithCurrent}>
                {uiLanguage === 'en' ? 'Go to learning pond' : 'เข้าสู่หน้าบทเรียน'}
              </ActionButton>
            </div>
          )}

          {flow === 'setup' && (
            <div className="ks-pane-enter space-y-5 rounded-panel border-2 border-ks-border bg-ks-surface p-5">
              {step === 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <FrogSticker name="hero" size={56} reducedMotion={reducedMotion} decorative />
                    <h1 className="text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en'
                        ? 'Which sign track would you like first?'
                        : 'อยากเริ่มฝึกภาษามือระบบไหนก่อน'}
                    </h1>
                  </div>
                  <div className="space-y-3">
                    {(
                      [
                        {
                          id: 'thsl' as SignSystem,
                          title: copy.systems.thslFull,
                          sub:
                            uiLanguage === 'en'
                              ? 'Signs used in Thailand with TH-SL reference clips'
                              : 'คำศัพท์ใช้ในไทย พร้อมคลิปอ้างอิงจาก TH-SL',
                        },
                        {
                          id: 'isl' as SignSystem,
                          title: copy.systems.islFull,
                          sub: copy.systems.islReviewNote,
                        },
                      ] as const
                    ).map((opt) => {
                      const active = signSystem === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playTap();
                            setSignSystem(opt.id);
                          }}
                          className={`ks-focus-ring flex min-h-[68px] w-full flex-col justify-center rounded-panel border-2 p-4 text-left transition-colors ${
                            active
                              ? 'border-ks-primary-depth bg-ks-primary-soft'
                              : 'border-ks-border bg-white hover:bg-ks-surface-subtle'
                          }`}
                        >
                          <div className="text-base font-bold text-ks-ink">{opt.title}</div>
                          <div className="text-sm font-medium text-ks-ink-secondary">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <FrogSticker name="laptop" size={56} reducedMotion={reducedMotion} decorative />
                    <h1 className="text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en' ? 'Your current experience?' : 'พื้นฐานภาษามือของคุณตอนนี้'}
                    </h1>
                  </div>
                  <div className="space-y-3">
                    {(
                      [
                        {
                          lvl: 1 as const,
                          title: uiLanguage === 'en' ? 'Starting from scratch' : 'เริ่มต้นจากศูนย์',
                          sub:
                            uiLanguage === 'en'
                              ? 'Build greeting foundations in LV 1'
                              : 'ปูพื้นฐานคำทักทายใน LV 1',
                        },
                        {
                          lvl: 2 as const,
                          title: uiLanguage === 'en' ? 'Know some basics' : 'พอรู้คำพื้นฐานบ้าง',
                          sub:
                            uiLanguage === 'en'
                              ? 'Practice everyday vocabulary in LV 2'
                              : 'ฝึกคำศัพท์ชีวิตประจำวัน LV 2',
                        },
                        {
                          lvl: 3 as const,
                          title:
                            uiLanguage === 'en'
                              ? 'Practice conversations'
                              : 'อยากฝึกสื่อสารเป็นประโยค',
                          sub:
                            uiLanguage === 'en'
                              ? 'Start dialogue sequences in LV 3'
                              : 'เริ่มลำดับบทสนทนาที่ LV 3',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = startLevel === opt.lvl;
                      return (
                        <button
                          key={opt.lvl}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playTap();
                            setStartLevel(opt.lvl);
                          }}
                          className={`ks-focus-ring flex min-h-[68px] w-full flex-col justify-center rounded-panel border-2 p-4 text-left transition-colors ${
                            active
                              ? 'border-ks-primary-depth bg-ks-primary-soft'
                              : 'border-ks-border bg-white hover:bg-ks-surface-subtle'
                          }`}
                        >
                          <div className="text-base font-bold text-ks-ink">{opt.title}</div>
                          <div className="text-sm font-medium text-ks-ink-secondary">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <FrogSticker name="peace" size={56} reducedMotion={reducedMotion} decorative />
                    <h1 className="text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en' ? 'Daily study goal' : 'อยากฝึกวันละกี่นาที'}
                    </h1>
                  </div>
                  <div className="space-y-3">
                    {(
                      [
                        {
                          mins: 2 as const,
                          title: uiLanguage === 'en' ? '2 min / day' : '2 นาที / วัน',
                          sub: uiLanguage === 'en' ? 'Short daily review' : 'ทบทวนสั้นๆ ทุกวัน',
                        },
                        {
                          mins: 5 as const,
                          title: uiLanguage === 'en' ? '5 min / day' : '5 นาที / วัน',
                          sub:
                            uiLanguage === 'en'
                              ? 'Balanced pace, recommended for beginners'
                              : 'จังหวะกำลังดี แนะนำเริ่มต้น',
                        },
                        {
                          mins: 10 as const,
                          title: uiLanguage === 'en' ? '10 min / day' : '10 นาที / วัน',
                          sub:
                            uiLanguage === 'en'
                              ? 'Steady multi-lesson practice'
                              : 'ฝึกต่อเนื่องหลายบท',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = dailyGoalMinutes === opt.mins;
                      return (
                        <button
                          key={opt.mins}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playTap();
                            setDailyGoalMinutes(opt.mins);
                          }}
                          className={`ks-focus-ring flex min-h-[68px] w-full flex-col justify-center rounded-panel border-2 p-4 text-left transition-colors ${
                            active
                              ? 'border-ks-primary-depth bg-ks-primary-soft'
                              : 'border-ks-border bg-white hover:bg-ks-surface-subtle'
                          }`}
                        >
                          <div className="text-base font-bold text-ks-ink tabular-nums">{opt.title}</div>
                          <div className="text-sm font-medium text-ks-ink-secondary">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="flex flex-col items-center text-center">
                    <FrogSticker name={avatar} size={84} reducedMotion={reducedMotion} />
                    <h1 className="mt-2 text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en' ? 'Nickname & companion pose' : 'ตั้งชื่อเล่นและเลือกท่าเคโระ'}
                    </h1>
                  </div>

                  <div>
                    <label htmlFor="ks-setup-name" className="mb-1 block text-sm font-bold text-ks-ink">
                      {uiLanguage === 'en' ? 'Nickname' : 'ชื่อเล่น'}
                    </label>
                    <input
                      id="ks-setup-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={uiLanguage === 'en' ? 'Frog Learner…' : 'น้องกบฝึกหัด…'}
                      className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border-control bg-white px-4 py-2 text-base font-medium text-ks-ink"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {(['peace', 'hero', 'ily', 'dj'] as FrogStickerName[]).map((av) => {
                      const active = avatar === av;
                      return (
                        <button
                          key={av}
                          type="button"
                          aria-pressed={active}
                          aria-label={av}
                          onClick={() => {
                            playTap();
                            setAvatar(av);
                          }}
                          className={`ks-focus-ring flex h-16 items-center justify-center rounded-control border-2 ${
                            active
                              ? 'border-ks-primary-depth bg-ks-primary-soft'
                              : 'border-ks-border bg-white hover:bg-ks-surface-subtle'
                          }`}
                        >
                          <FrogSticker name={av} size={42} preferStatic decorative />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <ActionButton
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => {
                  if (step < totalSteps - 1) {
                    playTap();
                    setStep((s) => s + 1);
                  } else {
                    finishWithCurrent();
                  }
                }}
              >
                {step === totalSteps - 1
                  ? uiLanguage === 'en'
                    ? 'Start learning'
                    : 'เริ่มเรียนเลย'
                  : copy.learn.nextStep}
              </ActionButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
