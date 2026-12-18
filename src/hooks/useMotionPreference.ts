import { useEffect, useState } from 'react';

export function useMotionPreference(userReducedMotion: boolean): {
  osReducedMotion: boolean;
  effectiveReducedMotion: boolean;
} {
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setOsReducedMotion(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  const effectiveReducedMotion = osReducedMotion || userReducedMotion;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.reducedMotion = String(effectiveReducedMotion);
    }
  }, [effectiveReducedMotion]);

  return { osReducedMotion, effectiveReducedMotion };
}
