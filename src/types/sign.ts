import { FrogStickerName } from '../components/FrogSticker';

export type SignSystem = 'thsl' | 'isl';

export type UiLanguage = 'th' | 'en';

export type PlaybackSpeed = 0.5 | 1;

export type PracticeSource = 'tab' | 'lesson' | 'dictionary' | 'profile';

export type ReturnTarget = 'learn' | 'dictionary' | 'profile';

export interface LessonReturnContext {
  kind: 'lesson' | 'scenario';
  lessonId?: string;
  levelNum?: number;
  scenarioId?: string;
  signId: string;
  stepIdx: number;
  slowMode: boolean;
  attemptId?: string;
  system?: SignSystem;
}

export interface PracticeLaunchContext {
  system: SignSystem;
  signId: string;
  source: PracticeSource;
  speed: PlaybackSpeed;
  returnTarget: ReturnTarget;
  launchNonce?: number;
  lessonReturn?: LessonReturnContext;
  dictionaryReturnSignId?: string;
}

export type ScreenId =
  | 'home'
  | 'levels'
  | 'lesson'
  | 'partner'
  | 'quests'
  | 'community'
  | 'history'
  | 'dictionary';

export type TrackType = 'beginner' | 'intermediate';

export type AppTab = 'learn' | 'translate' | 'dictionary';

export type SignCategory =
  | 'greetings'
  | 'daily'
  | 'feelings'
  | 'family'
  | 'emergency'
  | 'sentences';

export type DifficultyLevel = 'beginner' | 'everyday' | 'sentence';

export type MotionPattern =
  | 'wave'
  | 'chin_out'
  | 'chest_circle'
  | 'fingers_mouth'
  | 'thumbs_up'
  | 'open_hands'
  | 'point_heart'
  | 'palm_lift'
  | 'pray_wai'
  | 'tap_temple';

export type TargetSignLanguage = 'thsl' | 'asl' | 'isl' | 'unclassified-draft';

export type EditorialDecision = 'approved' | 'pending' | 'needs-revision' | 'rejected';

export type ReviewerRole =
  | 'deaf-educator'
  | 'deaf-native-signer'
  | 'certified-interpreter'
  | 'linguistic-reviewer'
  | 'unassigned';

export type MediaRightsStatus =
  | 'cleared'
  | 'external-link-only'
  | 'pending'
  | 'restricted'
  | 'no-media';

export type AllowedMediaUse =
  | 'instructional-assessment'
  | 'reference-preview'
  | 'external-link-only'
  | 'none';

export interface ObservationCueTiming {
  id: string;
  startSec: number;
  endSec: number;
  focus: 'handshape' | 'location' | 'movement' | 'orientation' | 'expression';
  noteTh: string;
  noteEn?: string;
}

export interface SignProvenance {
  /** Display target language (may carry legacy track fallback for preview labels only). */
  targetLanguage: TargetSignLanguage;
  /** Explicit validated target language declared in provenance metadata; required for scoring & comparison. */
  declaredTargetLanguage?: Exclude<TargetSignLanguage, 'unclassified-draft'> | null;
  variant: string | null;
  sourceName: string;
  sourceUrl: string | null;
  sourceEntryId: string | null;
  attribution: string | null;
  reviewerRole: ReviewerRole;
  reviewDecision: EditorialDecision;
  reviewDate: string | null;
  reviewNotes: string | null;
  mediaRightsStatus: MediaRightsStatus;
  allowedUse: AllowedMediaUse[];
  cueTimings: ObservationCueTiming[];
  syntheticFixture?: boolean;
}

export type RuntimeMediaState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'ended'
  | 'offline'
  | 'failed'
  | 'unavailable';

export type QuizMediaReadiness =
  | 'loading'
  | 'ready'
  | 'error'
  | 'offline'
  | 'timeout';

export interface SignStageMediaEvent {
  signId: string;
  system: SignSystem;
  generation: number;
  state: QuizMediaReadiness;
  readyState: number;
  videoWidth: number;
  hasFrame: boolean;
}

export type ContentTrustLevel =
  | 'reviewed-video'
  | 'external-link-pending'
  | 'text-only-pending'
  | 'restricted'
  | 'unavailable';

export interface SignParameters {
  handshape: string;
  location: string;
  movement: string;
  orientation: string;
  expression: string;
  memoryTip: string;
  steps: string[];
  differenceNote?: string;
  videoUrl?: string;
  sourcePageUrl?: string;
  provenance?: Partial<SignProvenance>;
}

export interface SignEntry {
  id: string;
  wordTh: string;
  wordEn: string;
  phoneticTh: string;
  category: SignCategory;
  level: DifficultyLevel;
  emoji: string;
  sticker: FrogStickerName;
  motionPattern: MotionPattern;
  thsl: SignParameters;
  isl: SignParameters;
  exampleSentence: {
    th: string;
    glossThsl: string;
    en: string;
    glossIsl: string;
  };
}

export interface LessonModule {
  id: string;
  unitNumber: number;
  stage: 'basics' | 'daily' | 'phrases';
  stageLabel: string;
  titleTh: string;
  titleEn: string;
  description: string;
  durationMinutes: number;
  xpReward: number;
  signIds: string[];
  badgeName: string;
  gradient: string;
}

export interface DetectedToken {
  id: string;
  signId: string;
  confidence: number;
  timestamp: string;
  system: SignSystem;
}
