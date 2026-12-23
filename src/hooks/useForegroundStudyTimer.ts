import { useEffect, useRef } from 'react';
import { ActiveStudySource, isStudyTickEligible } from '../utils/studyTimePolicy';

interface UseForegroundStudyTimerOptions {
  active: boolean;
  source?: ActiveStudySource;
  hasBlockingOverlay?: boolean;
  cameraRequesting?: boolean;
  onTickSeconds: (seconds: number) => void;
  inactivityLimitMs?: number;
}

/**
 * Counts deliberate foreground active study seconds only during active learning
 * sources (observation, quiz, review, scenario, active mirror/watch practice,
 * or active dictionary playback). Pauses on hidden tabs, blur, blocking overlays,
 * pending camera permissions, and inactivity.
 */
export function useForegroundStudyTimer({
  active,
  source = 'lesson-observe',
  hasBlockingOverlay = false,
  cameraRequesting = false,
  onTickSeconds,
  inactivityLimitMs = 45_000,
}: UseForegroundStudyTimerOptions): void {
  const lastActivityRef = useRef<number>(Date.now());
  const blurredRef = useRef<boolean>(false);
  const onTickRef = useRef(onTickSeconds);
  onTickRef.current = onTickSeconds;

  const isEffectivelyActive =
    active &&
    !hasBlockingOverlay &&
    !cameraRequesting &&
    source !== 'none';

  useEffect(() => {
    if (!isEffectivelyActive) return;

    blurredRef.current = false;
    lastActivityRef.current = Date.now();
    const markActive = () => {
      blurredRef.current = false;
      lastActivityRef.current = Date.now();
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        markActive();
      }
    };
    const onBlur = () => {
      blurredRef.current = true;
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    window.addEventListener('focus', markActive);
    window.addEventListener('blur', onBlur);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    const interval = window.setInterval(() => {
      const hidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
      const docHasFocus =
        typeof document !== 'undefined' && typeof document.hasFocus === 'function'
          ? document.hasFocus()
          : true;
      const eligible = isStudyTickEligible({
        source,
        hidden,
        hasFocus: !blurredRef.current && docHasFocus,
        hasBlockingOverlay,
        cameraRequesting,
        inactiveMs: Date.now() - lastActivityRef.current,
        inactivityLimitMs,
      });
      if (!eligible) return;
      onTickRef.current(5);
    }, 5000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.removeEventListener('focus', markActive);
      window.removeEventListener('blur', onBlur);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      window.clearInterval(interval);
    };
  }, [isEffectivelyActive, source, hasBlockingOverlay, cameraRequesting, inactivityLimitMs]);
}
