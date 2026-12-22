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
