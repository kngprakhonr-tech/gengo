import { KERO_LOOP_MS } from '../data/keroRigData';

/**
 * Synchronize all CSS Web Animations sharing a repeating cycle (default 1,920 ms)
 * inside `root` onto a single phase clock without per-frame React state updates.
 */
export function syncAnimationGroup(
  root: Element | null,
  options: {
    periodMs?: number;
    anchorAnimNamePrefix?: string;
    resetToZero?: boolean;
  } = {}
): number | null {
  if (!root || typeof root.getAnimations !== 'function') return null;

  const periodMs = options.periodMs ?? KERO_LOOP_MS;
  const prefix = options.anchorAnimNamePrefix ?? 'ksKeroSprite';

  let animations: Animation[] = [];
  try {
    animations = root.getAnimations({ subtree: true });
  } catch {
    return null;
  }

  const linked = animations.filter((anim) => {
    const timing = anim.effect?.getTiming();
    return timing?.duration === periodMs && anim.playState !== 'finished';
  });

  if (linked.length === 0) return null;

  let targetTime = 0;
  if (!options.resetToZero) {
    const anchor = linked.find((anim) => {
      const name = (anim as CSSAnimation).animationName ?? '';
      return name.startsWith(prefix);
    }) ?? linked[0];

    const rawTime = typeof anchor.currentTime === 'number' ? anchor.currentTime : 0;
    targetTime = Number.isFinite(rawTime)
      ? ((rawTime % periodMs) + periodMs) % periodMs
      : 0;
  }

  for (const anim of linked) {
    try {
      anim.currentTime = targetTime;
    } catch {
      // Ignore animations whose timeline does not allow seeking in older engines
    }
  }

  return targetTime;
}
