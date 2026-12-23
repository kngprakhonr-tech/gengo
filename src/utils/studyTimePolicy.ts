export type ActiveStudySource =
  | 'none'
  | 'lesson-observe'
  | 'lesson-quiz'
  | 'review-quiz'
  | 'scenario-observe'
  | 'practice-active'
  | 'dictionary-playback';

export interface StudyTimerEligibilityInput {
  source: ActiveStudySource;
  hidden: boolean;
  hasFocus: boolean;
  hasBlockingOverlay: boolean;
  cameraRequesting: boolean;
  inactiveMs: number;
  inactivityLimitMs: number;
}

const DELIBERATE_SOURCES = new Set<ActiveStudySource>([
  'lesson-observe',
  'lesson-quiz',
  'review-quiz',
  'scenario-observe',
  'practice-active',
  'dictionary-playback',
]);

/**
 * Pure policy defining when foreground study seconds may accrue.
 * Excludes hidden tabs, unfocused windows, blocking overlays, abandoned camera
 * permission requests, idle maps, and inactive screens.
 */
export function isStudyTickEligible(input: StudyTimerEligibilityInput): boolean {
  if (!DELIBERATE_SOURCES.has(input.source)) return false;
  if (input.hidden) return false;
  if (!input.hasFocus) return false;
  if (input.hasBlockingOverlay) return false;
  if (input.cameraRequesting) return false;
  if (input.inactiveMs > input.inactivityLimitMs) return false;
  return true;
}
