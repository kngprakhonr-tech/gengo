import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlipHorizontal2,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { useCameraStream } from '../hooks/useCameraStream';
import {
  DetectedToken,
  PlaybackSpeed,
  PracticeLaunchContext,
  SignEntry,
  SignSystem,
  UiLanguage,
} from '../types/sign';
import { getSignSystemLabel, getUiCopy } from '../utils/i18n';
import { getSignPrimaryLabel, resolveSignMedia } from '../utils/signMedia';
import { playTap } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { SignStage } from './SignStage';

interface DuoCameraViewProps {
  isActiveTab: boolean;
  practiceContext: PracticeLaunchContext;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  tokens: DetectedToken[];
  customWords: string[];
  onAddToken: (signId: string) => void;
  onAddCustomPhrase: (text: string) => void;
  onUndoPhrase: () => void;
  onClearPhrase: () => void;
  onSelectSign: (signId: string) => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onToggleSignSystem: () => void;
  onOpenInDictionary: (signId: string) => void;
  onReturnBack?: () => void;
  onLogSelfPractice: (system: SignSystem, signId: string) => void;
  signEntries?: SignEntry[];
  onPracticeActivityChange?: (info: { active: boolean; cameraRequesting: boolean }) => void;
}

export const DuoCameraView: React.FC<DuoCameraViewProps> = ({
  isActiveTab,
  practiceContext,
  uiLanguage,
  reducedMotion,
  tokens,
  customWords,
  onAddToken,
  onAddCustomPhrase,
  onUndoPhrase,
  onClearPhrase,
  onSelectSign,
  onSpeedChange,
  onToggleSignSystem,
  onOpenInDictionary,
  onReturnBack,
  onLogSelfPractice,
  signEntries = SIGN_ENTRIES,
  onPracticeActivityChange,
}) => {
  const copy = getUiCopy(uiLanguage);
  const { system, signId, speed, source, returnTarget } = practiceContext;

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    signEntries.forEach((s) => m.set(s.id, s));
    return m;
  }, [signEntries]);

  const currentSign = useMemo(
    () => signMap.get(signId) ?? signEntries[0],
    [signMap, signId, signEntries]
  );

  const {
    videoRef,
    status: cameraStatus,
    mirrorPreview,
    supportedZoomPresets,
    activeZoom,
    startCamera,
    cancelCameraRequest,
    stopCamera,
    flipCamera,
    toggleMirror,
    setCameraZoom,
  } = useCameraStream(isActiveTab);

  const [narrowPane, setNarrowPane] = useState<'model' | 'mirror'>('model');
  const [watchOnlyMode, setWatchOnlyMode] = useState(false);
  const [modelVideoPlaying, setModelVideoPlaying] = useState(false);
  const [replayToken, setReplayToken] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const [practicedBanner, setPracticedBanner] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const stageHeadingRef = useRef<HTMLDivElement | null>(null);
  const lastHandledLaunchNonceRef = useRef<number>(0);

  useEffect(() => {
    if (!onPracticeActivityChange) return;
    if (!isActiveTab) {
      onPracticeActivityChange({ active: false, cameraRequesting: false });
      return;
    }
    const requesting = cameraStatus === 'requesting';
    const deliberateActive =
      !requesting &&
      (cameraStatus === 'live' || watchOnlyMode || modelVideoPlaying);
    onPracticeActivityChange({
      active: deliberateActive,
      cameraRequesting: requesting,
    });
  }, [isActiveTab, cameraStatus, watchOnlyMode, modelVideoPlaying, onPracticeActivityChange]);

  useEffect(() => {
    return () => {
      onPracticeActivityChange?.({ active: false, cameraRequesting: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setPracticedBanner(false);
  }, [signId, system]);

  // Focus & scroll targeted sign stage once after a contextual launch (never auto-opens camera)
  useEffect(() => {
    const nonce = practiceContext.launchNonce ?? 0;
    if (
      !isActiveTab ||
      practiceContext.source === 'tab' ||
      nonce <= 0 ||
      lastHandledLaunchNonceRef.current === nonce
    ) {
      return;
    }
    setNarrowPane('model');

    let cancelled = false;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const mainEl = document.getElementById('ks-main-content');
        if (mainEl) {
          mainEl.scrollTop = 0;
        }
        stageHeadingRef.current?.focus({ preventScroll: true });
        lastHandledLaunchNonceRef.current = nonce;
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [isActiveTab, practiceContext.launchNonce, practiceContext.source]);

  // Cancel any active speech synthesis when leaving Practice tab or unmounting
  useEffect(() => {
    if (!isActiveTab && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isActiveTab]);

  const combinedPhrase = useMemo(() => {
    const tokenWords = tokens.map((t) => {
      const entry = signMap.get(t.signId);
      return entry ? getSignPrimaryLabel(entry, system) : t.signId;
    });
    return [...tokenWords, ...customWords].join(' ').trim();
  }, [tokens, customWords, signMap, system]);

  const handleOpenMirror = () => {
    playTap();
    setWatchOnlyMode(false);
    setNarrowPane('mirror');
    void startCamera();
  };

  const handleWatchOnly = () => {
    playTap();
    setWatchOnlyMode(true);
    stopCamera();
    setNarrowPane('model');
  };

  const handleSpeak = () => {
    if (!combinedPhrase) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice(copy.common.speechUnavailable);
      return;
    }
    setSpeechNotice(null);
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(combinedPhrase);
    u.lang = system === 'thsl' ? 'th-TH' : 'en-US';
    u.rate = 0.95;
    u.onstart = () => setIsSpeaking(true);
    u.onend = () => setIsSpeaking(false);
    u.onerror = () => {
      setIsSpeaking(false);
      setSpeechNotice(copy.common.speechUnavailable);
    };
    setIsSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const params = resolveSignMedia(currentSign, system).params;

  const mirrorPanel = (
    <div className="flex flex-col gap-3 rounded-panel border-2 border-ks-border bg-ks-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-ks-ink">
          {copy.practice.mirrorTab}
        </span>
        {cameraStatus === 'live' && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ks-primary-depth bg-ks-primary-soft px-2.5 py-0.5 text-xs font-bold text-ks-ink">
            <span className="h-2 w-2 rounded-full bg-ks-primary-depth" aria-hidden="true" />
            <span>{copy.practice.liveStatus}</span>
          </span>
        )}
      </div>

      {/* Reserved 4:3 Mirror Stage (never overlaps controls over moving hands) */}
      <div className={`relative w-full overflow-hidden rounded-panel border-2 border-ks-border bg-[#1C2318] ${cameraStatus === 'live' ? 'aspect-[4/3]' : ''}`}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ transform: mirrorPreview ? 'scaleX(-1)' : 'none' }}
          className={`h-full w-full object-contain ${
            cameraStatus === 'live' ? 'block' : 'hidden'
          }`}
        />

        {cameraStatus === 'live' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-panel border-2 border-dashed border-white/35"
          />
        )}

        {cameraStatus !== 'live' && (
          <div className="flex w-full flex-col items-center justify-center gap-3 bg-ks-surface-subtle p-5 text-center text-ks-ink">
            {cameraStatus === 'requesting' && (
              <>
                <p className="text-base font-bold">{copy.practice.cameraRequesting}</p>
                <ActionButton variant="secondary" onClick={cancelCameraRequest}>
                  {copy.common.cancel}
                </ActionButton>
              </>
            )}

            {cameraStatus === 'idle' && (
              <>
                <Camera className="h-10 w-10 text-ks-primary-depth" aria-hidden="true" />
                <p className="max-w-xs text-sm font-semibold text-ks-ink-secondary">
                  {watchOnlyMode
                    ? uiLanguage === 'en'
                      ? 'Practicing without camera — follow the model clip and tap Practiced when done.'
                      : 'กำลังฝึกแบบไม่เปิดกล้อง — ดูท่าตัวอย่างแล้วกด “ฝึกแล้ว” เมื่อฝึกเสร็จ'
                    : copy.practice.mirrorSubtitle}
                </p>
                <div className="flex w-full max-w-xs flex-col gap-2">
                  <ActionButton variant="primary" fullWidth onClick={handleOpenMirror}>
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.practice.openMirror}</span>
                  </ActionButton>
                  {!watchOnlyMode && (
                    <ActionButton variant="secondary" fullWidth onClick={handleWatchOnly}>
                      <span>{copy.practice.practiceWithoutCamera}</span>
                    </ActionButton>
                  )}
                </div>
              </>
            )}

            {(cameraStatus === 'denied' ||
              cameraStatus === 'missing' ||
              cameraStatus === 'busy' ||
              cameraStatus === 'unsupported') && (
              <>
                <CameraOff className="h-9 w-9 text-ks-correction-ink" aria-hidden="true" />
                <p className="text-base font-bold text-ks-correction-ink">
                  {cameraStatus === 'denied'
                    ? copy.practice.cameraDenied
                    : cameraStatus === 'missing'
                      ? copy.practice.cameraMissing
                      : cameraStatus === 'busy'
                        ? copy.practice.cameraBusy
                        : copy.practice.cameraUnsupported}
                </p>
                <p className="max-w-xs text-sm text-ks-ink-secondary">
                  {copy.practice.cameraDeniedHint}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {cameraStatus !== 'unsupported' && (
                    <ActionButton variant="secondary" onClick={handleOpenMirror}>
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>{copy.common.retry}</span>
                    </ActionButton>
                  )}
                  <ActionButton variant="primary" onClick={handleWatchOnly}>
                    {copy.practice.practiceWithoutCamera}
                  </ActionButton>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Controls strictly BELOW live video */}
      {cameraStatus === 'live' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void flipCamera()}
              className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-border bg-white px-3 py-1.5 text-sm font-bold text-ks-ink hover:bg-ks-surface-subtle"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{copy.practice.flipCamera}</span>
            </button>

            <button
              type="button"
              aria-pressed={mirrorPreview}
              onClick={toggleMirror}
              className={`ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-sm font-bold ${
                mirrorPreview
                  ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                  : 'border-ks-border bg-white text-ks-ink-secondary'
              }`}
            >
              <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {mirrorPreview
                  ? copy.practice.mirrorToggleOn
                  : copy.practice.mirrorToggleOff}
              </span>
            </button>

            {supportedZoomPresets.length > 0 && (
              <div
                role="group"
                aria-label={uiLanguage === 'en' ? 'Camera zoom' : 'ซูมกล้องที่รองรับ'}
                className="inline-flex rounded-control border-2 border-ks-border bg-ks-surface-subtle p-0.5"
              >
                {supportedZoomPresets.map((z) => (
                  <button
                    key={z}
                    type="button"
                    aria-pressed={activeZoom === z}
                    onClick={() => void setCameraZoom(z)}
                    className={`ks-focus-ring min-h-[44px] min-w-[44px] rounded-[8px] px-2.5 text-xs font-bold tabular-nums ${
                      activeZoom === z
                        ? 'bg-ks-reward text-ks-reward-ink'
                        : 'text-ks-ink-secondary'
                    }`}
                  >
                    {z}×
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={stopCamera}
            className="ks-focus-ring duo-btn-pink inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-sm font-bold"
          >
            <CameraOff className="h-4 w-4" aria-hidden="true" />
            <span>{copy.practice.stopCamera}</span>
          </button>
        </div>
      )}
    </div>
  );

  const modelPanel = (
    <div className="flex flex-col gap-3 rounded-panel border-2 border-ks-border bg-ks-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-ks-ink">{copy.practice.modelTab}</span>
        <span className="text-xs font-bold text-ks-ink-secondary">
          {getSignSystemLabel(system, uiLanguage)}
        </span>
      </div>

      <SignStage
        sign={currentSign}
        system={system}
        uiLanguage={uiLanguage}
        speed={speed}
        onSpeedChange={onSpeedChange}
        reducedMotion={reducedMotion}
        autoPlay={!reducedMotion}
        onPlayingChange={setModelVideoPlaying}
        replayToken={replayToken}
      />
    </div>
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-3.5 pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]">
      {/* Header bar */}
      <header
        ref={stageHeadingRef}
        tabIndex={-1}
        className="flex scroll-mt-4 flex-wrap items-center justify-between gap-3 rounded-panel border-2 border-ks-border bg-ks-surface px-4 py-3 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-ks-focus focus-visible:outline-offset-2"
      >
        <div className="flex min-w-[min(100%,11rem)] flex-1 flex-wrap items-center gap-2.5">
          {source !== 'tab' && onReturnBack && (
            <button
              type="button"
              onClick={() => {
                playTap();
                stopCamera();
                onReturnBack();
              }}
              className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-border-control/50 bg-ks-surface-subtle px-3 py-1.5 text-sm font-bold text-ks-ink"
            >
              <ArrowLeft className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
              <span className="break-words">
                {returnTarget === 'dictionary'
                  ? copy.nav.dictionary
                  : returnTarget === 'profile'
                    ? copy.nav.profile
                    : copy.nav.learn}
              </span>
            </button>
          )}
          <div className="min-w-[min(100%,7.5rem)] flex-1">
            <h1 className="break-words text-xl font-bold leading-snug text-ks-ink">
              {getSignPrimaryLabel(currentSign, system)}
            </h1>
            <p className="break-words text-xs font-semibold leading-snug text-ks-ink-secondary">
              {getSignSystemLabel(system, uiLanguage)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTap();
              onToggleSignSystem();
            }}
            className="ks-focus-ring min-h-[44px] rounded-control border-2 border-ks-border bg-ks-surface-subtle px-3 py-1.5 text-xs font-bold text-ks-ink"
          >
            {system === 'thsl'
              ? copy.dictionary.openDraftNote
              : copy.systems.returnToThsl}
          </button>

          <button
            type="button"
            onClick={() => onOpenInDictionary(currentSign.id)}
            className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-border bg-white px-3 py-1.5 text-sm font-bold text-ks-ink hover:bg-ks-surface-subtle"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>{copy.practice.openDictionary}</span>
          </button>
        </div>
      </header>

      {/* Honest local-mirror notice & quick watch-only switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-ks-border bg-ks-primary-soft px-4 py-2.5 text-sm font-medium text-ks-ink">
        <span>{copy.practice.mirrorSubtitle}</span>
        {cameraStatus === 'live' && (
          <button
            type="button"
            onClick={stopCamera}
            className="ks-focus-ring rounded-control border border-ks-correction-depth bg-ks-correction-soft px-3 py-1 text-xs font-bold text-ks-correction-ink"
          >
            {copy.practice.stopCamera}
          </button>
        )}
      </div>

      {/* Narrow Phone/Portrait Switcher (always active inside 430px app frame) */}
      <div
        role="tablist"
        aria-label={uiLanguage === 'en' ? 'Practice view mode' : 'สลับมุมมองฝึกท่า'}
        className="grid grid-cols-2 gap-2 rounded-panel border-2 border-ks-border bg-ks-surface p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={narrowPane === 'model'}
          onClick={() => {
            playTap();
            setNarrowPane('model');
          }}
          className={`ks-focus-ring min-h-[48px] rounded-control text-sm font-bold ${
            narrowPane === 'model'
              ? 'bg-ks-primary text-ks-primary-ink'
              : 'text-ks-ink-secondary hover:bg-ks-surface-subtle'
          }`}
        >
          {copy.practice.modelTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={narrowPane === 'mirror'}
          onClick={() => {
            playTap();
            setNarrowPane('mirror');
          }}
          className={`ks-focus-ring min-h-[48px] rounded-control text-sm font-bold ${
            narrowPane === 'mirror'
              ? 'bg-ks-primary text-ks-primary-ink'
              : 'text-ks-ink-secondary hover:bg-ks-surface-subtle'
          }`}
        >
          {copy.practice.mirrorTab}
          {cameraStatus === 'live' ? ' ●' : ''}
        </button>
      </div>

      {/* Single reserved stage inside 430px app frame */}
      <div className="grid grid-cols-1 gap-4">
        <div className={narrowPane === 'model' ? 'block' : 'hidden'}>
          {modelPanel}
        </div>
        <div className={narrowPane === 'mirror' ? 'block' : 'hidden'}>
          {mirrorPanel}
        </div>
      </div>

      {/* Practice Action Bar */}
      <div className="space-y-3 rounded-panel border-2 border-ks-border bg-ks-surface p-4">
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
            className="ks-focus-ring inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-control border-2 border-ks-border bg-ks-surface-subtle px-4 py-2 text-sm font-bold text-ks-ink"
          >
            <span>{showDetails ? copy.practice.hideDetails : copy.practice.showDetails}</span>
            {showDetails ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
            <ActionButton
              variant="secondary"
              onClick={() => {
                playTap();
                setReplayToken((n) => n + 1);
                setPracticedBanner(false);
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{copy.practice.practiceAgain}</span>
            </ActionButton>

            <ActionButton
              variant="primary"
              onClick={() => {
                playTap();
                onLogSelfPractice(system, currentSign.id);
                setPracticedBanner(true);
              }}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{copy.practice.selfPracticed}</span>
            </ActionButton>
          </div>
        </div>

        <div aria-live="polite">
          {practicedBanner && (
            <div className="rounded-control border border-ks-primary-depth bg-ks-primary-soft px-3.5 py-2 text-sm font-bold text-ks-ink">
              {copy.practice.selfPracticedLogged}
            </div>
          )}
        </div>

        {showDetails && (
          <dl className="space-y-1.5 rounded-control border border-ks-border bg-ks-canvas p-3.5 text-sm text-ks-ink">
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
          </dl>
        )}
      </div>

      {/* Separate Manual Word Selection & Typed Speech Section */}
      <section
        aria-label={copy.practice.manualTitle}
        className="space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-4"
      >
        <div>
          <h2 className="text-lg font-bold text-ks-ink">{copy.practice.manualTitle}</h2>
          <p className="text-sm text-ks-ink-secondary">{copy.practice.manualHint}</p>
        </div>

        {/* Sign chips to switch sign and optionally append word */}
        <div className="flex flex-wrap gap-2">
          {signEntries.slice(0, 12).map((s) => {
            const active = s.id === currentSign.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  playTap();
                  onSelectSign(s.id);
                  onAddToken(s.id);
                }}
                className={`ks-focus-ring min-h-[44px] rounded-control border-2 px-3 py-1.5 text-sm font-bold transition-colors ${
                  active
                    ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                    : 'border-ks-border bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
                }`}
              >
                {getSignPrimaryLabel(s, system)}
              </button>
            );
          })}
        </div>

        {/* Manual free-text phrase entry */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = manualInput.trim();
            if (!trimmed) return;
            playTap();
            onAddCustomPhrase(trimmed);
            setManualInput('');
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor="ks-manual-phrase" className="sr-only">
            {copy.practice.manualPlaceholder}
          </label>
          <input
            id="ks-manual-phrase"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder={copy.practice.manualPlaceholder}
            className="ks-focus-ring min-h-[48px] flex-1 rounded-control border-2 border-ks-border-control bg-white px-3.5 py-2 text-base font-medium text-ks-ink"
          />
          <ActionButton type="submit" variant="secondary" disabled={!manualInput.trim()}>
            {copy.practice.addWord}
          </ActionButton>
        </form>

        {/* Written output + speech controls */}
        <div className="space-y-3 rounded-control border border-ks-border bg-ks-canvas p-3.5">
          <div className="min-h-[2.25rem] text-base font-bold text-ks-ink break-words">
            {combinedPhrase || (
              <span className="font-medium text-ks-ink-muted">
                {uiLanguage === 'en'
                  ? 'Select words or type text above to compose a message…'
                  : 'แตะคำหรือพิมพ์ข้อความด้านบนเพื่อแสดงผลและอ่านออกเสียง…'}
              </span>
            )}
          </div>

          {speechNotice && (
            <div className="rounded-control border border-ks-border bg-ks-reward-soft px-3 py-2 text-xs font-bold text-ks-reward-ink">
              {speechNotice}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <ActionButton
              variant={isSpeaking ? 'correction' : 'primary'}
              disabled={!combinedPhrase}
              onClick={handleSpeak}
              className="w-full"
            >
              {isSpeaking ? (
                <>
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{copy.common.stopSpeak}</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.practice.playVoice}</span>
                </>
              )}
            </ActionButton>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
              <ActionButton
                variant="secondary"
                disabled={tokens.length === 0 && customWords.length === 0}
                onClick={() => {
                  playTap();
                  onUndoPhrase();
                }}
                aria-label={copy.practice.undo}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{copy.practice.undo}</span>
              </ActionButton>

              <ActionButton
                variant="secondary"
                disabled={tokens.length === 0 && customWords.length === 0}
                onClick={() => {
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  setIsSpeaking(false);
                  onClearPhrase();
                }}
                aria-label={copy.practice.clear}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{copy.practice.clear}</span>
              </ActionButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
