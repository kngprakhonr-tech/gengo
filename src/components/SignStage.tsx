import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Lock, Pause, Play, RefreshCw, RotateCcw, Square } from 'lucide-react';
import {
  PlaybackSpeed,
  QuizMediaReadiness,
  SignEntry,
  SignStageMediaEvent,
  SignSystem,
  UiLanguage,
} from '../types/sign';
import { getUiCopy } from '../utils/i18n';
import { buildSpoilerSafeClues } from '../utils/quizEngine';
import {
  getContentTrustBadgeText,
  isEligibleForPreview,
  resolveSignMedia,
} from '../utils/signMedia';

interface SignStageProps {
  sign: SignEntry;
  system: SignSystem;
  uiLanguage: UiLanguage;
  speed: PlaybackSpeed;
  onSpeedChange?: (speed: PlaybackSpeed) => void;
  reducedMotion?: boolean;
  autoPlay?: boolean;
  hideSpoiler?: boolean;
  compact?: boolean;
  /** Optional increment token to trigger replay from t=0 externally */
  replayToken?: number;
  /** Optional increment token to force a fresh media reload from parent retry controls */
  reloadToken?: number;
  /** Unique key per quiz/retry attempt so stale video readiness never leaks across steps */
  attemptKey?: string;
  /** Milliseconds to wait for a real decodable video frame before entering timeout state */
  loadTimeoutMs?: number;
  /** Inform parent when media load error status changes */
  onVideoError?: (hasError: boolean) => void;
  /** Inform parent of verified frame readiness transitions (guarded by generation) */
  onMediaStateChange?: (event: SignStageMediaEvent) => void;
  /** Inform parent when playback actively starts/stops (used for deliberate study timer) */
  onPlayingChange?: (playing: boolean) => void;
}

const DEFAULT_LOAD_TIMEOUT_MS = 8000;

function hasDecodableFrame(v: HTMLVideoElement | null): boolean {
  return Boolean(v && v.readyState >= 2 && v.videoWidth > 0);
}

export const SignStage: React.FC<SignStageProps> = ({
  sign,
  system,
  uiLanguage,
  speed,
  onSpeedChange,
  reducedMotion = false,
  autoPlay = false,
  hideSpoiler = false,
  compact = false,
  replayToken = 0,
  reloadToken = 0,
  attemptKey,
  loadTimeoutMs = DEFAULT_LOAD_TIMEOUT_MS,
  onVideoError,
  onMediaStateChange,
  onPlayingChange,
}) => {
  const copy = getUiCopy(uiLanguage);
  const media = resolveSignMedia(sign, system);
  const mediaRestricted =
    media.trustLevel === 'restricted' || !isEligibleForPreview(media);
  const clues = buildSpoilerSafeClues(sign, system);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const generationRef = useRef<number>(0);
  const timeoutRef = useRef<number | null>(null);
  const hasReadyFrameRef = useRef<boolean>(false);
  const failureKindRef = useRef<'none' | 'error' | 'offline' | 'timeout'>('none');

  const onVideoErrorRef = useRef(onVideoError);
  onVideoErrorRef.current = onVideoError;
  const onMediaStateChangeRef = useRef(onMediaStateChange);
  onMediaStateChangeRef.current = onMediaStateChange;
  const onPlayingChangeRef = useRef(onPlayingChange);
  onPlayingChangeRef.current = onPlayingChange;

  const [loading, setLoading] = useState<boolean>(!mediaRestricted && media.hasVideo);
  const [failed, setFailed] = useState<boolean>(false);
  const [loadFailureKind, setLoadFailureKind] = useState<
    'none' | 'error' | 'offline' | 'timeout'
  >('none');
  const [playing, setPlaying] = useState<boolean>(false);
  const [ended, setEnded] = useState<boolean>(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [retrySeed, setRetrySeed] = useState<number>(0);

  failureKindRef.current = loadFailureKind;

  const clearLoadTimer = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const emitMediaState = (
    gen: number,
    state: QuizMediaReadiness,
    videoEl: HTMLVideoElement | null
  ) => {
    if (generationRef.current !== gen) return;
    const readyState = videoEl ? videoEl.readyState : 0;
    const videoWidth = videoEl ? videoEl.videoWidth : 0;
    const hasFrame = hasDecodableFrame(videoEl);
    if (state === 'ready' && !hasFrame) return;
    onMediaStateChangeRef.current?.({
      signId: sign.id,
      system,
      generation: gen,
      state,
      readyState,
      videoWidth,
      hasFrame,
    });
  };

  const markReadyIfDecoded = (gen: number) => {
    if (generationRef.current !== gen) return;
    const v = videoRef.current;
    if (!hasDecodableFrame(v)) return;
    const wasAlreadyReady = hasReadyFrameRef.current;
    hasReadyFrameRef.current = true;
    clearLoadTimer();
    if (v) v.playbackRate = speed;
    setLoading(false);
    setFailed(false);
    setLoadFailureKind('none');
    onVideoErrorRef.current?.(false);
    if (!wasAlreadyReady) {
      emitMediaState(gen, 'ready', v);
    }
  };

  const markLoadFailure = (
    gen: number,
    kind: 'error' | 'offline' | 'timeout',
    videoEl: HTMLVideoElement | null
  ) => {
    if (generationRef.current !== gen) return;
    clearLoadTimer();
    hasReadyFrameRef.current = false;
    setLoading(false);
    setFailed(true);
    setLoadFailureKind(kind);
    setPlaying(false);
    setEnded(false);
    onVideoErrorRef.current?.(true);
    emitMediaState(gen, kind, videoEl);
  };

  useEffect(() => {
    onPlayingChangeRef.current?.(playing && !failed && !mediaRestricted && media.hasVideo);
  }, [playing, failed, mediaRestricted, media.hasVideo]);

  useEffect(() => {
    return () => {
      onPlayingChangeRef.current?.(false);
    };
  }, []);

  // Reset stage cleanly whenever sign, system, URL, attemptKey, or retry changes (monotonic generation guard)
  useEffect(() => {
    clearLoadTimer();
    generationRef.current += 1;
    const myGen = generationRef.current;
    hasReadyFrameRef.current = false;

    setFailed(false);
    setLoadFailureKind('none');
    setEnded(false);
    setAutoplayBlocked(false);
    setPlaying(false);
    onVideoErrorRef.current?.(false);

    if (mediaRestricted || !media.hasVideo || !media.videoUrl) {
      setLoading(false);
      emitMediaState(myGen, 'error', null);
      return () => {
        clearLoadTimer();
        generationRef.current += 1;
      };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLoading(false);
      setFailed(true);
      setLoadFailureKind('offline');
      onVideoErrorRef.current?.(true);
      emitMediaState(myGen, 'offline', null);
    } else {
      const v = videoRef.current;
      if (hasDecodableFrame(v)) {
        hasReadyFrameRef.current = true;
        setLoading(false);
        setPlaying(Boolean(v && !v.paused && !v.ended));
        emitMediaState(myGen, 'ready', v);
      } else {
        setLoading(true);
        emitMediaState(myGen, 'loading', v);
        timeoutRef.current = window.setTimeout(() => {
          if (generationRef.current !== myGen || hasReadyFrameRef.current) return;
          markLoadFailure(myGen, 'timeout', videoRef.current);
        }, loadTimeoutMs);
      }
    }

    const onOffline = () => {
      if (generationRef.current !== myGen || hasReadyFrameRef.current) return;
      markLoadFailure(myGen, 'offline', videoRef.current);
    };
    const onOnline = () => {
      if (generationRef.current !== myGen) return;
      if (failureKindRef.current === 'offline') {
        setRetrySeed((n) => n + 1);
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    return () => {
      clearLoadTimer();
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      generationRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sign.id, system, media.hasVideo, media.videoUrl, mediaRestricted, retrySeed, reloadToken, attemptKey, loadTimeoutMs]);

  // Apply playbackRate without resetting currentTime
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, retrySeed, reloadToken, attemptKey]);

  const safePlay = (v: HTMLVideoElement, gen: number) => {
    const playResult = v.play();
    if (playResult && typeof playResult.then === 'function') {
      playResult
        .then(() => {
          if (generationRef.current !== gen) return;
          setPlaying(true);
          setAutoplayBlocked(false);
          markReadyIfDecoded(gen);
        })
        .catch(() => {
          if (generationRef.current !== gen) return;
          setPlaying(false);
          setAutoplayBlocked(true);
        });
    } else {
      setPlaying(!v.paused);
      markReadyIfDecoded(gen);
    }
  };

  const lastReplay = useRef(replayToken);
  useEffect(() => {
    if (lastReplay.current === replayToken) return;
    lastReplay.current = replayToken;
    if (
      replayToken <= 0 ||
      !videoRef.current ||
      mediaRestricted ||
      !media.hasVideo ||
      failed
    ) {
      return;
    }
    const v = videoRef.current;
    v.currentTime = 0;
    v.playbackRate = speed;
    setEnded(false);
    setAutoplayBlocked(false);
    safePlay(v, generationRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayToken, mediaRestricted, media.hasVideo, failed, speed]);

  const handleTogglePlay = () => {
    const v = videoRef.current;
    if (!v || failed) return;
    if (v.paused || v.ended || ended) {
      if (v.ended || ended) v.currentTime = 0;
      v.playbackRate = speed;
      setEnded(false);
      setAutoplayBlocked(false);
      safePlay(v, generationRef.current);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const handleReplay = () => {
    const v = videoRef.current;
    if (!v || failed) return;
    v.currentTime = 0;
    v.playbackRate = speed;
    setEnded(false);
    setAutoplayBlocked(false);
    safePlay(v, generationRef.current);
  };

  const showVideo = !mediaRestricted && media.hasVideo && Boolean(media.videoUrl) && !failed;
  const stageMaxW = compact ? 'max-w-[240px]' : 'max-w-[340px]';
  const trustBadgeText = getContentTrustBadgeText(media, uiLanguage);
  const trustBadgeClass =
    media.trustLevel === 'reviewed-video'
      ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
      : 'border-ks-reward-depth bg-ks-reward-soft text-ks-reward-ink';
  const mediaStateAttr = mediaRestricted
    ? 'restricted'
    : !media.hasVideo
      ? 'unavailable'
      : failed
        ? loadFailureKind
        : loading
          ? 'loading'
          : 'ready';

  return (
    <div className="flex w-full flex-col items-center gap-2.5" data-media-state={mediaStateAttr}>
      {/* Intrinsic reserved aspect frame (prevents CLS and avoids cropping hands) */}
      <div
        className={`relative flex w-full flex-col ${
          showVideo
            ? 'aspect-[4/3] bg-[#1C2318]'
            : `${compact ? 'min-h-[180px]' : 'min-h-[220px]'} bg-ks-surface`
        } ${stageMaxW} overflow-hidden rounded-panel border-2 border-ks-border`}
      >
        {mediaRestricted ? (
          <div
            role="status"
            data-restricted-media="true"
            className="flex w-full flex-1 flex-col justify-center gap-2 bg-ks-surface p-4 text-left"
          >
            <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-ks-border-strong bg-ks-surface-subtle px-2.5 py-1 text-xs font-bold text-ks-ink">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{trustBadgeText}</span>
            </span>
            <p className="break-words text-sm font-medium leading-5 text-ks-ink-secondary">
              {uiLanguage === 'en'
                ? 'This entry is restricted and cannot be previewed, linked, or assessed until usage rights are cleared.'
                : 'รายการนี้ถูกจำกัดสิทธิ์การใช้งาน จึงไม่สามารถแสดงสื่อ เปิดลิงก์ภายนอก หรือนำมาประเมินคะแนนได้'}
            </p>
          </div>
        ) : showVideo && media.videoUrl ? (
          <>
            <video
              ref={videoRef}
              key={`${media.videoUrl}:${retrySeed}:${reloadToken}:${attemptKey ?? ''}`}
              src={media.videoUrl}
              muted
              playsInline
              preload="auto"
              autoPlay={autoPlay && !reducedMotion}
              aria-label={
                hideSpoiler
                  ? uiLanguage === 'en'
                    ? 'Sign demonstration clip'
                    : 'วิดีโอสาธิตท่าภาษามือ'
                  : `${sign.wordTh} (${sign.wordEn})`
              }
              onLoadedData={() => {
                markReadyIfDecoded(generationRef.current);
              }}
              onCanPlay={() => {
                markReadyIfDecoded(generationRef.current);
              }}
              onCanPlayThrough={() => {
                markReadyIfDecoded(generationRef.current);
              }}
              onPlay={() => {
                setEnded(false);
                setAutoplayBlocked(false);
                setPlaying(true);
                markReadyIfDecoded(generationRef.current);
              }}
              onPlaying={() => {
                setEnded(false);
                setAutoplayBlocked(false);
                setPlaying(true);
                markReadyIfDecoded(generationRef.current);
              }}
              onTimeUpdate={() => {
                if (!hasReadyFrameRef.current) {
                  markReadyIfDecoded(generationRef.current);
                }
              }}
              onPause={() => setPlaying(false)}
              onEnded={() => {
                setPlaying(false);
                setEnded(true);
              }}
              onError={() => {
                markLoadFailure(generationRef.current, 'error', videoRef.current);
              }}
              className="min-h-0 w-full flex-1 object-contain"
            />
            {loading && !ended && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#1C2318]/75 p-2">
                <span className="max-w-[92%] break-words rounded-control bg-ks-surface px-3 py-1.5 text-center text-sm font-semibold text-ks-ink">
                  {copy.common.clipLoading}
                </span>
              </div>
            )}
            {ended && !playing && !loading && (
              <div className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-control bg-[#1C2318]/85 px-2.5 py-1 text-xs font-bold text-white">
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>{copy.common.clipEnded}</span>
              </div>
            )}
          </>
        ) : (
          <div className="flex w-full flex-1 flex-col justify-between bg-ks-surface p-4 text-left">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="inline-flex items-center rounded-lg border border-ks-reward-depth bg-ks-reward-soft px-2.5 py-1 text-xs font-bold text-ks-reward-ink">
                {failed
                  ? loadFailureKind === 'offline'
                    ? uiLanguage === 'en'
                      ? 'Offline — cannot load clip'
                      : 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต'
                    : loadFailureKind === 'timeout'
                      ? uiLanguage === 'en'
                        ? 'Clip took too long to load'
                        : 'โหลดวิดีโอนานเกินกำหนด'
                      : uiLanguage === 'en'
                        ? 'Clip failed to load'
                        : 'โหลดวิดีโอไม่สำเร็จ'
                  : trustBadgeText}
              </span>

              {failed && (
                <button
                  type="button"
                  onClick={() => setRetrySeed((n) => n + 1)}
                  className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1 rounded-control border border-ks-border-control/60 bg-ks-surface-raised px-2.5 py-1 text-xs font-bold text-ks-ink hover:bg-ks-surface-subtle"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.common.retry}</span>
                </button>
              )}
            </div>

            {!hideSpoiler && (
              <dl className="mt-2 space-y-1.5 break-words text-sm leading-5 text-ks-ink">
                {clues.slice(0, 4).map((c) => (
                  <div key={c.labelEn}>
                    <dt className="inline font-bold text-ks-ink-secondary">
                      {uiLanguage === 'en' ? c.labelEn : c.labelTh}:{' '}
                    </dt>
                    <dd className="inline text-ks-ink">{c.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {!hideSpoiler && media.sourcePageUrl && (
              <a
                href={media.sourcePageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ks-focus-ring mt-2 inline-flex min-h-[44px] items-center gap-1 self-start text-xs font-bold text-ks-focus underline underline-offset-2"
              >
                <span>{media.sourceEntryId ?? copy.common.sourceLabel}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Controls and provenance badge strictly BELOW stage so moving hands are never obscured */}
      <div className={`flex w-full ${stageMaxW} flex-col gap-2`}>
        {showVideo && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="ks-focus-ring duo-btn-white inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-sm font-semibold"
              >
                {playing ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.common.pause}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.common.play}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReplay}
                className="ks-focus-ring duo-btn-white inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-sm font-semibold"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{copy.common.replay}</span>
              </button>

              {onSpeedChange && (
                <button
                  type="button"
                  aria-pressed={speed === 0.5}
                  onClick={() => onSpeedChange(speed === 0.5 ? 1 : 0.5)}
                  className={`ks-focus-ring inline-flex min-h-[44px] items-center rounded-control border-2 px-3 py-1.5 text-sm font-bold tabular-nums transition-colors ${
                    speed === 0.5
                      ? 'border-ks-reward-depth bg-ks-reward text-ks-reward-ink'
                      : 'border-ks-border bg-ks-surface text-ks-ink hover:bg-ks-surface-subtle'
                  }`}
                >
                  {speed === 0.5 ? copy.common.slowSpeed : copy.common.normalSpeed}
                </button>
              )}
            </div>

            {media.sourcePageUrl && (
              <a
                href={media.sourcePageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1 rounded-control border border-ks-border-control/50 bg-ks-surface px-2.5 py-1 text-xs font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
              >
                <span>{media.sourceEntryId ?? copy.common.sourceLabel}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {autoplayBlocked && showVideo && (
          <p className="text-xs font-semibold text-ks-ink-secondary">
            {uiLanguage === 'en'
              ? 'Tap Play to start the demonstration clip.'
              : 'แตะปุ่ม “เล่น” เพื่อเริ่มดูคลิปสาธิต'}
          </p>
        )}

        {showVideo && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              data-content-trust={media.trustLevel}
              className={`inline-flex max-w-full break-words items-center rounded-lg border px-2.5 py-0.5 text-xs font-bold ${trustBadgeClass}`}
            >
              {trustBadgeText}
            </span>
          </div>
        )}

        {!showVideo && !mediaRestricted && system === 'isl' && (
          <p className="text-xs font-semibold text-ks-ink-secondary">
            {copy.systems.islReviewNote}
          </p>
        )}
      </div>
    </div>
  );
};
