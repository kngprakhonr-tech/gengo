import { useEffect, useRef } from 'react';

interface UseForegroundStudyTimerOptions {
  active: boolean;
  onTickSeconds: (seconds: number) => void;
  inactivityLimitMs?: number;
}

/**
 * Counts foreground active study seconds only while on Learn or Practice,
 * when the browser tab is visible, window is focused (or recently active),
 * and pauses automatically during inactivity or hidden tabs.
 */
export function useForegroundStudyTimer({
  active,
  onTickSeconds,
  inactivityLimitMs = 60_000,
}: UseForegroundStudyTimerOptions): void {
  const lastActivityRef = useRef<number>(Date.now());
  const onTickRef = useRef(onTickSeconds);
  onTickRef.current = onTickSeconds;

  useEffect(() => {
    if (!active) return;

    lastActivityRef.current = Date.now();
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    window.addEventListener('focus', markActive);

    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof document !== 'undefined' && document.hasFocus && !document.hasFocus()) {
        return;
      }
      if (Date.now() - lastActivityRef.current > inactivityLimitMs) return;
      onTickRef.current(5);
    }, 5000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.removeEventListener('focus', markActive);
      window.clearInterval(interval);
    };
  }, [active, inactivityLimitMs]);
}
