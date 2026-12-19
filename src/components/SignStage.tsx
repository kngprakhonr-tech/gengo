import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Pause, Play, RefreshCw, RotateCcw, Square } from 'lucide-react';
import { PlaybackSpeed, SignEntry, SignSystem, UiLanguage } from '../types/sign';
import { getUiCopy } from '../utils/i18n';
import { buildSpoilerSafeClues } from '../utils/quizEngine';
import { resolveSignMedia } from '../utils/signMedia';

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
  /** Inform parent when another player takes over or media status changes */
  onVideoError?: (hasError: boolean) => void;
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
  onVideoError,
}) => {
  const copy = getUiCopy(uiLanguage);
  const media = resolveSignMedia(sign, system);
  const clues = buildSpoilerSafeClues(sign, system);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onVideoErrorRef = useRef(onVideoError);
  onVideoErrorRef.current = onVideoError;

  const [loading, setLoading] = useState<boolean>(media.hasVideo);
  const [failed, setFailed] = useState<boolean>(false);
  const [playing, setPlaying] = useState<boolean>(false);
  const [ended, setEnded] = useState<boolean>(false);
  const [retrySeed, setRetrySeed] = useState<number>(0);

  // Reset stage cleanly whenever sign, system, or retry changes (stable across parent re-renders)
  useEffect(() => {
    setFailed(false);
    setEnded(false);
    const v = videoRef.current;
    const alreadyReady = Boolean(v && v.readyState >= 2);
    setLoading(media.hasVideo && !alreadyReady);
    setPlaying(Boolean(v && !v.paused && !v.ended));
    onVideoErrorRef.current?.(false);
  }, [sign.id, system, media.hasVideo, retrySeed]);

  // Apply playbackRate without resetting currentTime
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, retrySeed]);

  const lastReplay = useRef(replayToken);
  useEffect(() => {
    if (lastReplay.current === replayToken) return;
    lastReplay.current = replayToken;
    if (replayToken <= 0 || !videoRef.current || !media.hasVideo || failed) return;
    const v = videoRef.current;
    v.currentTime = 0;
    v.playbackRate = speed;
    setEnded(false);
    setLoading(false);
    v.play().then(() => setPlaying(true)).catch(() => {});
  }, [replayToken, media.hasVideo, failed, speed]);

  const handleTogglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended || ended) {
      if (v.ended || ended) v.currentTime = 0;
      v.playbackRate = speed;
      setEnded(false);
      setLoading(false);
      v.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const handleReplay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.playbackRate = speed;
    setEnded(false);
    setLoading(false);
    v.play().then(() => setPlaying(true)).catch(() => {});
  };

  const showVideo = media.hasVideo && !failed;
  const stageMaxW = compact ? 'max-w-[240px]' : 'max-w-[340px]';

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {/* Intrinsic reserved aspect frame (prevents CLS and avoids cropping hands) */}
      <div
        className={`relative flex w-full flex-col ${
          showVideo
            ? 'aspect-[4/3] bg-[#1C2318]'
            : `${compact ? 'min-h-[180px]' : 'min-h-[220px]'} bg-ks-surface`
        } ${stageMaxW} overflow-hidden rounded-panel border-2 border-ks-border`}
      >
        {showVideo && media.videoUrl ? (
          <>
            <video
              ref={videoRef}
              key={`${media.videoUrl}:${retrySeed}`}
              src={media.videoUrl}
              muted
              playsInline
              preload="metadata"
              autoPlay={autoPlay && !reducedMotion}
              aria-label={
                hideSpoiler
                  ? uiLanguage === 'en'
                    ? 'Sign demonstration clip'
                    : 'วิดีโอสาธิตท่าภาษามือ'
                  : `${sign.wordTh} (${sign.wordEn})`
              }
              onLoadedData={() => {
                setLoading(false);
                if (videoRef.current) {
                  videoRef.current.playbackRate = speed;
                }
              }}
              onCanPlay={() => {
                setLoading(false);
                if (videoRef.current) {
                  videoRef.current.playbackRate = speed;
                }
              }}
              onCanPlayThrough={() => {
                setLoading(false);
                if (videoRef.current) {
                  videoRef.current.playbackRate = speed;
                }
              }}
              onPlay={() => {
                setLoading(false);
                setEnded(false);
                setPlaying(true);
              }}
              onPlaying={() => {
                setLoading(false);
                setEnded(false);
                setPlaying(true);
              }}
              onTimeUpdate={() => {
                if (loading) setLoading(false);
              }}
              onPause={() => setPlaying(false)}
              onEnded={() => {
                setPlaying(false);
                setEnded(true);
                setLoading(false);
              }}
              onError={() => {
                setLoading(false);
                setFailed(true);
                setPlaying(false);
                setEnded(false);
                onVideoErrorRef.current?.(true);
              }}
              className="min-h-0 w-full flex-1 object-contain"
            />
            {loading && !playing && !ended && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#1C2318]/75">
                <span className="rounded-control bg-ks-surface px-3 py-1.5 text-sm font-semibold text-ks-ink">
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
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center rounded-lg border border-ks-border bg-ks-reward-soft px-2.5 py-1 text-xs font-bold text-ks-reward-ink">
                {failed
                  ? uiLanguage === 'en'
                    ? 'Clip failed to load'
                    : 'โหลดวิดีโอไม่สำเร็จ'
                  : system === 'isl'
                    ? uiLanguage === 'en'
                      ? 'Text guide · Pending Deaf review'
                      : 'คำอธิบายท่า · รอตรวจทาน'
                    : uiLanguage === 'en'
                      ? 'Text guide · Clip pending'
                      : 'คำอธิบายท่า · ยังไม่มีคลิปในคลัง'}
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

            <dl className="mt-2 space-y-1.5 break-words text-sm leading-5 text-ks-ink">
              {(hideSpoiler ? clues.slice(0, 3) : clues.slice(0, 4)).map((c) => (
                <div key={c.labelEn}>
                  <dt className="inline font-bold text-ks-ink-secondary">
                    {uiLanguage === 'en' ? c.labelEn : c.labelTh}:{' '}
                  </dt>
                  <dd className="inline text-ks-ink">{c.value}</dd>
                </div>
              ))}
            </dl>

            {media.sourcePageUrl && (
              <a
                href={media.sourcePageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ks-focus-ring mt-2 inline-flex items-center gap-1 self-start text-xs font-bold text-ks-focus underline underline-offset-2"
              >
                <span>
                  {media.sourceEntryId ?? copy.common.sourceLabel}
                </span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Controls strictly BELOW stage so moving hands are never obscured */}
      <div className={`flex w-full ${stageMaxW} flex-wrap items-center justify-between gap-2`}>
        {showVideo ? (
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
        ) : (
          <div className="text-xs font-semibold text-ks-ink-secondary">
            {system === 'isl' ? copy.systems.islReviewNote : null}
          </div>
        )}

        {media.sourcePageUrl && showVideo && (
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
    </div>
  );
};
