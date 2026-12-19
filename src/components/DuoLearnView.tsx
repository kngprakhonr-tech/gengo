import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Flower2,
  Heart,
  List,
  Lock,
  Map as MapIcon,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { CompanionState, selectDueReviews, WARDROBE_ITEMS, WardrobeSlot } from '../state/companionStore';
import {
  LessonReturnContext,
  PlaybackSpeed,
  PracticeLaunchContext,
  SignEntry,
  SignSystem,
  UiLanguage,
} from '../types/sign';
import { getUiCopy } from '../utils/i18n';
import { buildQuizRound, selectQuizTargets } from '../utils/quizEngine';
import { makeSignKey } from '../utils/searchSigns';
import { getSignPrimaryLabel, getSignSecondaryLabel, resolveSignMedia } from '../utils/signMedia';
import { playCorrect, playTap, playWin, playWrong } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { ChoiceGroup } from './ChoiceGroup';
import { FrogSticker, FrogStickerName } from './FrogSticker';
import { SignStage } from './SignStage';
import { WorldSceneOverlay } from './WorldSceneOverlay';

const LEVEL_TITLES_EN: Record<number, string> = {
  1: 'Foundations',
  2: 'Daily Vocabulary',
  3: 'Start Conversation',
  4: 'Grammar & Expression',
  5: 'Real-World Practice',
  6: 'Receptive & Assessment',
};

const WORLD_BIOMES_TH: Record<number, string> = {
  1: 'ทุ่งหญ้า',
  2: 'ทะเลทราย',
  3: 'มหาสมุทร',
  4: 'ทุ่งหิมะ',
  5: 'ค่ำคืนดวงดาว',
  6: 'อาทิตย์อัสดง',
};

const WORLD_BIOMES_EN: Record<number, string> = {
  1: 'Meadow',
  2: 'Desert',
  3: 'Ocean',
  4: 'Snowfield',
  5: 'Starry Night',
  6: 'Sunset',
};

const LESSON_TITLES_EN: Record<string, string> = {
  '1.1': 'First Greetings & Basics',
  '1.2': 'Numbers, Days & Time',
  '1.3': 'Greetings, Thanks & Sorry',
  '1.4': 'Basics Review',
  '2.1': 'Family & People',
  '2.2': 'Food & Drinks',
  '2.3': 'Places & Travel',
  '2.4': 'School & Daily Life',
  '3.1': 'Self Introduction',
  '3.2': 'Question Sentences',
  '3.3': 'App Dialogue (1)',
  '3.4': 'App Dialogue (2)',
  '4.1': 'Sentence Structure',
  '4.2': 'Longer Questions',
  '4.3': 'Facial Expressions',
  '4.4': 'Opinions & Needs',
  '5.1': 'Shopping',
  '5.2': 'Getting Around',
  '5.3': 'Storytelling',
  '5.4': 'Open Conversation',
  '6.1': 'Read & Translate Signs',
  '6.2': 'Final Assessment',
};

export interface SubLessonNode {
  id: string;
  code: string;
  title: string;
  sticker: FrogStickerName;
  signIds: string[];
  xp: number;
  gems: number;
  offsetClass: string;
  mode?: 'learn' | 'dialogue' | 'receptive';
}

export interface CurriculumLevel {
  level: number;
  monthLabel: string;
  title: string;
  bannerStyle: string;
  nodeStyle: string;
  pathColor: string;
  bannerSticker: FrogStickerName;
  mapImage: string;
  sideStickerLeft: FrogStickerName;
  sideStickerRight: FrogStickerName;
  chestGems: number;
  lessons: SubLessonNode[];
}

export const CURRICULUM_LEVELS: CurriculumLevel[] = [
  {
    level: 1,
    monthLabel: 'เดือนที่ 1',
    title: 'ปูพื้นฐาน',
    bannerStyle: 'bg-[#2E7232] border-b-4 border-[#1F5322] text-white',
    nodeStyle: 'bg-[#95C459] border-b-[5px] border-b-[#558A28] text-[#2C3424]',
    pathColor: 'rgba(255,255,255,0.9)',
    bannerSticker: 'hero',
    mapImage: '/maps/lv1-meadow.webp',
    sideStickerLeft: 'peace',
    sideStickerRight: 'flex',
    chestGems: 40,
    lessons: [
      {
        id: '1.1',
        code: '1/4',
        title: 'ทักทาย & ท่าพื้นฐาน',
        sticker: 'peace',
        signIds: ['hello', 'good-job'],
        xp: 30,
        gems: 10,
        offsetClass: 'translate-x-0',
      },
      {
        id: '1.2',
        code: '2/4',
        title: 'ตัวเลข วัน เวลา',
        sticker: 'laptop',
        signIds: ['one-to-five', 'today'],
        xp: 30,
        gems: 10,
        offsetClass: '-translate-x-8',
      },
      {
        id: '1.3',
        code: '3/4',
        title: 'ทักทาย ขอบคุณ ขอโทษ',
        sticker: 'heart-beam',
        signIds: ['hello', 'thank-you', 'sorry', 'name'],
        xp: 40,
        gems: 15,
        offsetClass: 'translate-x-8',
      },
      {
        id: '1.4',
        code: '4/4',
        title: 'ทบทวนพื้นฐาน',
        sticker: 'flex',
        signIds: ['hello', 'thank-you', 'good-job'],
        xp: 50,
        gems: 20,
        offsetClass: 'translate-x-0',
      },
    ],
  },
  {
    level: 2,
    monthLabel: 'เดือนที่ 2',
    title: 'คำศัพท์ชีวิตประจำวัน',
    bannerStyle: 'bg-[#E5A95C] border-b-4 border-[#B87B2D] text-[#3B2104]',
    nodeStyle: 'bg-[#F4B956] border-b-[5px] border-b-[#B87B20] text-[#3B2104]',
    pathColor: 'rgba(255,255,255,0.92)',
    bannerSticker: 'eat',
    mapImage: '/maps/lv2-desert.webp',
    sideStickerLeft: 'drink',
    sideStickerRight: 'skate',
    chestGems: 50,
    lessons: [
      {
        id: '2.1',
        code: '2.1',
        title: 'ครอบครัว & บุคคล',
        sticker: 'pair-heart',
        signIds: ['family', 'love'],
        xp: 40,
        gems: 15,
        offsetClass: 'translate-x-0',
      },
      {
        id: '2.2',
        code: '2.2',
        title: 'อาหาร & เครื่องดื่ม',
        sticker: 'eat',
        signIds: ['eat', 'water'],
        xp: 40,
        gems: 15,
        offsetClass: '-translate-x-8',
      },
      {
        id: '2.3',
        code: '2.3',
        title: 'สถานที่ & เดินทาง',
        sticker: 'car',
        signIds: ['go-travel', 'help'],
        xp: 45,
        gems: 15,
        offsetClass: 'translate-x-8',
      },
      {
        id: '2.4',
        code: '2.4',
        title: 'โรงเรียน & กิจกรรม',
        sticker: 'skate',
        signIds: ['school', 'good-job'],
        xp: 50,
        gems: 20,
        offsetClass: 'translate-x-0',
      },
    ],
  },
  {
    level: 3,
    monthLabel: 'เดือนที่ 3',
    title: 'เริ่ม Conversation',
    bannerStyle: 'bg-[#096473] border-b-4 border-[#064853] text-white',
    nodeStyle: 'bg-[#56D2E4] border-b-[5px] border-b-[#0B7789] text-[#0D3038]',
    pathColor: 'rgba(218,248,255,0.88)',
    bannerSticker: 'pair-heart',
    mapImage: '/maps/lv3-ocean.webp',
    sideStickerLeft: 'mirror',
    sideStickerRight: 'angel',
    chestGems: 60,
    lessons: [
      {
        id: '3.1',
        code: '3.1',
        title: 'แนะนำตัว',
        sticker: 'mirror',
        signIds: ['hello', 'name', 'nice-to-meet'],
        xp: 45,
        gems: 15,
        offsetClass: 'translate-x-0',
      },
      {
        id: '3.2',
        code: '3.2',
        title: 'ประโยคคำถาม',
        sticker: 'blep',
        signIds: ['eat', 'help'],
        xp: 45,
        gems: 15,
        offsetClass: '-translate-x-8',
      },
      {
        id: '3.3',
        code: '3.3',
        title: 'โต้ตอบแอป (1)',
        sticker: 'angel',
        signIds: ['hello', 'happy'],
        xp: 50,
        gems: 20,
        offsetClass: 'translate-x-8',
        mode: 'dialogue',
      },
      {
        id: '3.4',
        code: '3.4',
        title: 'โต้ตอบแอป (2)',
        sticker: 'dj',
        signIds: ['thank-you', 'understand'],
        xp: 60,
        gems: 25,
        offsetClass: 'translate-x-0',
        mode: 'dialogue',
      },
    ],
  },
  {
    level: 4,
    monthLabel: 'เดือนที่ 4',
    title: 'Grammar & Expression',
    bannerStyle: 'bg-[#6BC5E0] border-b-4 border-[#3D93AE] text-[#0D3342]',
    nodeStyle: 'bg-[#8BD9EF] border-b-[5px] border-b-[#328CA9] text-[#0D3342]',
    pathColor: 'rgba(92,193,227,0.75)',
    bannerSticker: 'big-heart',
    mapImage: '/maps/lv4-snow.webp',
    sideStickerLeft: 'blep',
    sideStickerRight: 'ily',
    chestGems: 70,
    lessons: [
      {
        id: '4.1',
        code: '4.1',
        title: 'เรียงคำประโยค',
        sticker: 'laptop',
        signIds: ['eat', 'water'],
        xp: 50,
        gems: 20,
        offsetClass: 'translate-x-0',
      },
      {
        id: '4.2',
        code: '4.2',
        title: 'คำถามยาวขึ้น',
        sticker: 'blep',
        signIds: ['help', 'understand'],
        xp: 50,
        gems: 20,
        offsetClass: '-translate-x-8',
      },
      {
        id: '4.3',
        code: '4.3',
        title: 'สีหน้า & อารมณ์',
        sticker: 'sorry',
        signIds: ['happy', 'sorry', 'love'],
        xp: 55,
        gems: 20,
        offsetClass: 'translate-x-8',
      },
      {
        id: '4.4',
        code: '4.4',
        title: 'ความเห็น-ความต้องการ',
        sticker: 'ily',
        signIds: ['water', 'good-job'],
        xp: 60,
        gems: 25,
        offsetClass: 'translate-x-0',
      },
    ],
  },
  {
    level: 5,
    monthLabel: 'เดือนที่ 5',
    title: 'เน้นใช้งานจริง',
    bannerStyle: 'bg-[#104A8E] border-b-4 border-[#093061] text-white',
    nodeStyle: 'bg-[#6EA8FE] border-b-[5px] border-b-[#1D4ED8] text-[#0E2244]',
    pathColor: 'rgba(255,255,255,0.82)',
    bannerSticker: 'car',
    mapImage: '/maps/lv5-night.jpg',
    sideStickerLeft: 'guitar',
    sideStickerRight: 'dj',
    chestGems: 80,
    lessons: [
      {
        id: '5.1',
        code: '5.1',
        title: 'ซื้อของ',
        sticker: 'drink',
        signIds: ['buy-price', 'one-to-five', 'thank-you'],
        xp: 55,
        gems: 20,
        offsetClass: 'translate-x-0',
      },
      {
        id: '5.2',
        code: '5.2',
        title: 'การเดินทาง',
        sticker: 'car',
        signIds: ['go-travel', 'help', 'understand'],
        xp: 55,
        gems: 20,
        offsetClass: '-translate-x-8',
      },
      {
        id: '5.3',
        code: '5.3',
        title: 'เล่าเรื่อง',
        sticker: 'guitar',
        signIds: ['family', 'happy', 'love'],
        xp: 60,
        gems: 25,
        offsetClass: 'translate-x-8',
      },
      {
        id: '5.4',
        code: '5.4',
        title: 'สนทนากับแอป',
        sticker: 'dj',
        signIds: ['hello', 'nice-to-meet', 'thank-you'],
        xp: 70,
        gems: 30,
        offsetClass: 'translate-x-0',
        mode: 'dialogue',
      },
    ],
  },
  {
    level: 6,
    monthLabel: 'เดือนที่ 6',
    title: 'Practice & ประเมินผล',
    bannerStyle: 'bg-[#694494] border-b-4 border-[#4F3173] text-white',
    nodeStyle: 'bg-[#F5A7AC] border-b-[5px] border-b-[#B55460] text-[#4C171E]',
    pathColor: 'rgba(255,250,240,0.9)',
    bannerSticker: 'fire',
    mapImage: '/maps/lv6-sunset.webp',
    sideStickerLeft: 'gym',
    sideStickerRight: 'fire',
    chestGems: 120,
    lessons: [
      {
        id: '6.1',
        code: '6.1',
        title: 'อ่านท่าแปลไทย',
        sticker: 'gym',
        signIds: ['thank-you', 'water', 'happy'],
        xp: 80,
        gems: 35,
        offsetClass: '-translate-x-6',
        mode: 'receptive',
      },
      {
        id: '6.2',
        code: '6.2',
        title: 'ประเมินผล',
        sticker: 'fire',
        signIds: ['hello', 'help', 'understand', 'love'],
        xp: 120,
        gems: 60,
        offsetClass: 'translate-x-6',
        mode: 'receptive',
      },
    ],
  },
];

export const TOTAL_LESSONS_COUNT = CURRICULUM_LEVELS.reduce(
  (sum, lvl) => sum + lvl.lessons.length,
  0
);

interface ScenarioPack {
  id: string;
  titleTh: string;
  titleEn: string;
  signIds: string[];
}

const SCENARIO_PACKS: ScenarioPack[] = [
  {
    id: 'sc-greet',
    titleTh: 'ทักทายเพื่อนร่วมชั้น',
    titleEn: 'Greeting a classmate',
    signIds: ['hello', 'nice-to-meet', 'thank-you'],
  },
  {
    id: 'sc-polite',
    titleTh: 'ขอความช่วยเหลืออย่างสุภาพ',
    titleEn: 'Asking for help politely',
    signIds: ['sorry', 'help', 'thank-you'],
  },
];

export interface LessonCompletionOutcome {
  firstTime: boolean;
  unlockedNow: string[];
  worldCompletedLevel: number | null;
  unlockedBackdropId: string | null;
}

export interface ChestClaimOutcome {
  claimed: boolean;
  bonusGems: number;
  unlockedNow: string[];
}

interface DuoLearnViewProps {
  signSystem: SignSystem;
  uiLanguage: UiLanguage;
  onChangeSignSystem: (next: SignSystem) => void;
  completedLessons: string[];
  claimedChests: number[];
  hearts: number;
  dailyGoalMinutes: 2 | 5 | 10;
  todayStudySeconds: number;
  defaultSlowVideo: boolean;
  reducedMotion: boolean;
  companion: CompanionState;
  initialLevelOverride?: number;
  expandedLevel?: number;
  onExpandedLevelChange?: (lvl: number) => void;
  triggerReviewNonce?: number;
  onLoseHeart: () => void;
  onCompleteLesson: (lessonId: string, xp: number, gems: number) => LessonCompletionOutcome;
  onClaimChest: (level: number, gems: number) => ChestClaimOutcome;
  onToggleSaveSign: (system: SignSystem, signId: string) => void;
  onRecordQuizOutcome: (opts: { system: SignSystem; signId: string; correct: boolean }) => {
    blossomAdded: boolean;
    blossomKey?: string | null;
    unlockedNow: string[];
  };
  onSaveResume: (system: SignSystem, lessonId: string, signId: string, stepIdx: number) => void;
  onClearResume: (system: SignSystem) => void;
  onGoToPractice: (ctx: PracticeLaunchContext) => void;
  onOpenSavedDictionary: () => void;
  onOpenPond?: () => void;
  onOpenWardrobe?: (initialSlot?: WardrobeSlot) => void;
  onImmersiveChange?: (immersive: boolean) => void;
  pendingLessonReturn?: (LessonReturnContext & { nonce: number }) | null;
  onConsumeLessonReturn?: () => void;
}

type ActiveSession =
  | { kind: 'lesson'; node: SubLessonNode; levelNum: number; attemptSeed: string }
  | { kind: 'review'; signIds: string[]; attemptSeed: string }
  | { kind: 'scenario'; pack: ScenarioPack; attemptSeed: string };

export const DuoLearnView: React.FC<DuoLearnViewProps> = ({
  signSystem,
  uiLanguage,
  onChangeSignSystem,
  completedLessons,
  claimedChests,
  hearts,
  dailyGoalMinutes,
  todayStudySeconds,
  defaultSlowVideo,
  reducedMotion,
  companion,
  initialLevelOverride,
  expandedLevel: controlledExpandedLevel,
  onExpandedLevelChange,
  triggerReviewNonce = 0,
  onLoseHeart,
  onCompleteLesson,
  onClaimChest,
  onToggleSaveSign,
  onRecordQuizOutcome,
  onSaveResume,
  onClearResume,
  onGoToPractice,
  onOpenSavedDictionary,
  onOpenPond,
  onOpenWardrobe,
  onImmersiveChange,
  pendingLessonReturn = null,
  onConsumeLessonReturn,
}) => {
  const copy = getUiCopy(uiLanguage);

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    SIGN_ENTRIES.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  const validSignIds = useMemo(() => new Set(SIGN_ENTRIES.map((s) => s.id)), []);

  const dueReviews = useMemo(
    () => selectDueReviews(companion, signSystem, validSignIds),
    [companion, signSystem, validSignIds]
  );

  const savedInSystem = useMemo(
    () => companion.saved.filter((k) => k.startsWith(`${signSystem}:`)),
    [companion.saved, signSystem]
  );

  // Determine current target level & lesson
  const latestTarget = useMemo(() => {
    for (const lvl of CURRICULUM_LEVELS) {
      for (const lesson of lvl.lessons) {
        if (!completedLessons.includes(lesson.id)) {
          return { level: lvl, lesson };
        }
      }
    }
    const lastLvl = CURRICULUM_LEVELS[CURRICULUM_LEVELS.length - 1];
    return { level: lastLvl, lesson: lastLvl.lessons[lastLvl.lessons.length - 1] };
  }, [completedLessons]);

  const resumeCheckpoint = companion.resume[signSystem];
  const resumeLessonNode = useMemo(() => {
    if (!resumeCheckpoint) return null;
    for (const lvl of CURRICULUM_LEVELS) {
      const found = lvl.lessons.find((l) => l.id === resumeCheckpoint.lessonId);
      if (found) return { level: lvl, lesson: found, stepIdx: resumeCheckpoint.stepIdx };
    }
    return null;
  }, [resumeCheckpoint]);

  const heroLevel = resumeLessonNode?.level ?? latestTarget.level;
  const heroLesson = resumeLessonNode?.lesson ?? latestTarget.lesson;

  const [uncontrolledExpandedLevel, setUncontrolledExpandedLevel] = useState<number>(
    initialLevelOverride ?? heroLevel.level
  );
  const expandedLevel = controlledExpandedLevel ?? uncontrolledExpandedLevel;
  const setExpandedLevel = (lvl: number) => {
    setUncontrolledExpandedLevel(lvl);
    onExpandedLevelChange?.(lvl);
  };
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [selectedInspectorLessonId, setSelectedInspectorLessonId] = useState<string>(
    heroLesson.id
  );

  // Session state
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [slowMode, setSlowMode] = useState<boolean>(defaultSlowVideo);
  const [replayToken, setReplayToken] = useState(0);
  const [showGuidance, setShowGuidance] = useState(false);
  const [quizVideoFailed, setQuizVideoFailed] = useState(false);
  const sessionBody = useRef<HTMLDivElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const [quizChoice, setQuizChoice] = useState<string | null>(null);
  const [quizStatus, setQuizStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [deferredRetryIds, setDeferredRetryIds] = useState<string[]>([]);
  const [inRetryRound, setInRetryRound] = useState(false);
  const [retryQueueIdx, setRetryQueueIdx] = useState(0);
  const [finished, setFinished] = useState(false);
  const [sessionBlossomSign, setSessionBlossomSign] = useState<string | null>(null);
  const [sessionCompletedFirstTime, setSessionCompletedFirstTime] = useState(false);
  const [sessionUnlockedIds, setSessionUnlockedIds] = useState<string[]>([]);
  const [sessionWorldBackdropId, setSessionWorldBackdropId] = useState<string | null>(null);
  const [sessionWorldCompletedLvl, setSessionWorldCompletedLvl] = useState<number | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [celebrationSkipped, setCelebrationSkipped] = useState(false);
  const [chestCelebration, setChestCelebration] = useState<{
    level: number;
    gems: number;
    unlockedIds: string[];
  } | null>(null);
  const [recentCompletedNode, setRecentCompletedNode] = useState<{
    level: number;
    index: number;
  } | null>(null);
  const [pendingMapHop, setPendingMapHop] = useState<{
    level: number;
    fromNodeId: string;
    toKind: 'node' | 'chest' | 'world-done';
    toNodeId?: string;
    nonce: number;
  } | null>(null);
  const [activeHopTarget, setActiveHopTarget] = useState<string | null>(null);

  const sessionFinishedRef = useRef(false);
  const hopNonceRef = useRef(0);
  const levelMapRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const nodeBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const chestBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const hopSpriteRef = useRef<HTMLDivElement | null>(null);
  const hopShadowRef = useRef<HTMLDivElement | null>(null);
  const chestTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (chestTimerRef.current !== null) {
        window.clearTimeout(chestTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (sessionBody.current) sessionBody.current.scrollTop = 0;
  }, [stepIdx, retryQueueIdx, inRetryRound, finished]);

  useEffect(() => {
    if (quizStatus !== 'idle' && typeof feedback.current?.scrollIntoView === 'function') {
      feedback.current.scrollIntoView({ block: 'nearest' });
    }
  }, [quizStatus]);

  const returnFocusRef = useRef<HTMLElement | null>(null);
  const sessionDialogRef = useRef<HTMLDivElement | null>(null);
  const sessionCloseRef = useRef<HTMLButtonElement | null>(null);
  const levelRefs = useRef<Record<number, HTMLElement | null>>({});

  useEffect(() => {
    if (initialLevelOverride) {
      setExpandedLevel(initialLevelOverride);
    }
  }, [initialLevelOverride]);

  const lessonTitleFor = (node: SubLessonNode) =>
    uiLanguage === 'en' ? LESSON_TITLES_EN[node.id] ?? node.title : node.title;

  const levelTitleFor = (lvl: CurriculumLevel) =>
    uiLanguage === 'en' ? LEVEL_TITLES_EN[lvl.level] ?? lvl.title : lvl.title;

  const biomeNameFor = (levelNum: number) =>
    uiLanguage === 'en'
      ? WORLD_BIOMES_EN[levelNum] ?? ''
      : WORLD_BIOMES_TH[levelNum] ?? '';

  const startLesson = (
    node: SubLessonNode,
    levelNum: number,
    initialStep = 0,
    triggerEl?: HTMLElement | null
  ) => {
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    setExpandedLevel(levelNum);
    setSelectedInspectorLessonId(node.id);
    setSession({
      kind: 'lesson',
      node,
      levelNum,
      attemptSeed: `${node.id}:${completedLessons.length}:${Date.now()}`,
    });
    setStepIdx(Math.min(initialStep, Math.max(0, node.signIds.length - 1)));
    setSlowMode(defaultSlowVideo);
    setReplayToken(0);
    setShowGuidance(false);
    setQuizChoice(null);
    setQuizStatus('idle');
    setDeferredRetryIds([]);
    setInRetryRound(false);
    setRetryQueueIdx(0);
    setFinished(false);
    sessionFinishedRef.current = false;
    setSessionBlossomSign(null);
    setSessionCompletedFirstTime(false);
    setSessionUnlockedIds([]);
    setSessionWorldBackdropId(null);
    setSessionWorldCompletedLvl(null);
    setCelebrationSkipped(false);
    setSpeechNotice(null);

    const firstSignId = node.signIds[Math.min(initialStep, node.signIds.length - 1)] ?? node.signIds[0];
    if (firstSignId) {
      onSaveResume(signSystem, node.id, firstSignId, initialStep);
    }
  };

  const startDueReviewSession = (triggerEl?: HTMLElement | null) => {
    if (dueReviews.length === 0) return;
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    setSession({
      kind: 'review',
      signIds: dueReviews.map((d) => d.signId),
      attemptSeed: `review:${Date.now()}`,
    });
    setStepIdx(0);
    setSlowMode(defaultSlowVideo);
    setReplayToken(0);
    setShowGuidance(false);
    setQuizChoice(null);
    setQuizStatus('idle');
    setDeferredRetryIds([]);
    setInRetryRound(false);
    setRetryQueueIdx(0);
    setFinished(false);
    sessionFinishedRef.current = false;
    setSessionBlossomSign(null);
    setSessionCompletedFirstTime(false);
    setSessionUnlockedIds([]);
    setSessionWorldBackdropId(null);
    setSessionWorldCompletedLvl(null);
    setCelebrationSkipped(false);
    setSpeechNotice(null);
  };

  const startScenarioSession = (pack: ScenarioPack, triggerEl?: HTMLElement | null) => {
    playTap();
    returnFocusRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    setSession({
      kind: 'scenario',
      pack,
      attemptSeed: `${pack.id}:${Date.now()}`,
    });
    setStepIdx(0);
    setSlowMode(defaultSlowVideo);
    setReplayToken(0);
    setShowGuidance(false);
    setQuizChoice(null);
    setQuizStatus('idle');
    setDeferredRetryIds([]);
    setInRetryRound(false);
    setRetryQueueIdx(0);
    setFinished(false);
    sessionFinishedRef.current = false;
    setSessionBlossomSign(null);
    setSessionCompletedFirstTime(false);
    setSessionUnlockedIds([]);
    setSessionWorldBackdropId(null);
    setSessionWorldCompletedLvl(null);
    setCelebrationSkipped(false);
    setSpeechNotice(null);
  };

  useEffect(() => {
    if (triggerReviewNonce > 0 && dueReviews.length > 0) {
      startDueReviewSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerReviewNonce]);

  const lastHandledLessonReturnNonceRef = useRef<number>(0);
  useEffect(() => {
    if (
      !pendingLessonReturn ||
      pendingLessonReturn.nonce <= 0 ||
      lastHandledLessonReturnNonceRef.current === pendingLessonReturn.nonce
    ) {
      return;
    }
    lastHandledLessonReturnNonceRef.current = pendingLessonReturn.nonce;

    if (pendingLessonReturn.kind === 'lesson' && pendingLessonReturn.lessonId) {
      for (const lvl of CURRICULUM_LEVELS) {
        const node = lvl.lessons.find((l) => l.id === pendingLessonReturn.lessonId);
        if (node) {
          startLesson(node, pendingLessonReturn.levelNum ?? lvl.level, pendingLessonReturn.stepIdx);
          setSlowMode(pendingLessonReturn.slowMode);
          break;
        }
      }
    } else if (pendingLessonReturn.kind === 'scenario' && pendingLessonReturn.scenarioId) {
      const pack = SCENARIO_PACKS.find((p) => p.id === pendingLessonReturn.scenarioId);
      if (pack) {
        startScenarioSession(pack);
        setStepIdx(Math.min(pendingLessonReturn.stepIdx, Math.max(0, pack.signIds.length - 1)));
        setSlowMode(pendingLessonReturn.slowMode);
      }
    }

    onConsumeLessonReturn?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLessonReturn]);

  const closeSession = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onImmersiveChange?.(false);
    setSession(null);
    const prev = returnFocusRef.current;
    if (prev && typeof prev.focus === 'function') {
      window.requestAnimationFrame(() => prev.focus());
    }
  };

  useEffect(() => {
    return () => {
      onImmersiveChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus close button + Escape + Tab trap during active session
  useEffect(() => {
    onImmersiveChange?.(Boolean(session));
    if (!session) return;
    const tid = window.setTimeout(() => sessionCloseRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSession();
        return;
      }
      if (e.key === 'Tab' && sessionDialogRef.current) {
        const focusables = Array.from(
          sessionDialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(tid);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session !== null]);

  // Derived active session data
  const activeSigns = useMemo(() => {
    if (!session) return [];
    const ids =
      session.kind === 'lesson'
        ? session.node.signIds
        : session.kind === 'review'
          ? session.signIds
          : session.pack.signIds;
    return ids.map((id) => signMap.get(id)).filter((s): s is SignEntry => Boolean(s));
  }, [session, signMap]);

  const isReviewSession = session?.kind === 'review';
  const isScenarioSession = session?.kind === 'scenario';
  const isReceptiveLesson = session?.kind === 'lesson' && session.node.mode === 'receptive';

  const lessonQuizTargets = useMemo(() => {
    if (!session || activeSigns.length === 0) return [];
    if (isReviewSession) return activeSigns;
    if (isScenarioSession) return [];
    return selectQuizTargets(activeSigns, session.node.mode, session.attemptSeed);
  }, [session, activeSigns, isReviewSession, isScenarioSession]);

  const isQuizStep = useMemo(() => {
    if (!session || isScenarioSession) return false;
    if (isReviewSession || isReceptiveLesson) return true;
    return stepIdx >= activeSigns.length;
  }, [session, isScenarioSession, isReviewSession, isReceptiveLesson, stepIdx, activeSigns.length]);

  const activeObserveSign = !isQuizStep ? activeSigns[stepIdx] : undefined;

  const activeQuizTarget: SignEntry | undefined = useMemo(() => {
    if (!isQuizStep) return undefined;
    if (inRetryRound) {
      const retryId = deferredRetryIds[retryQueueIdx];
      return retryId ? signMap.get(retryId) : undefined;
    }
    if (isReviewSession || isReceptiveLesson) {
      return lessonQuizTargets[stepIdx];
    }
    return lessonQuizTargets[0];
  }, [
    isQuizStep,
    inRetryRound,
    deferredRetryIds,
    retryQueueIdx,
    signMap,
    isReviewSession,
    isReceptiveLesson,
    lessonQuizTargets,
    stepIdx,
  ]);

  const quizRound = useMemo(() => {
    if (!activeQuizTarget || !session) return null;
    const sameTopicPool = SIGN_ENTRIES;
    return buildQuizRound({
      target: activeQuizTarget,
      pool: sameTopicPool,
      system: signSystem,
      seed: `${session.attemptSeed}:${stepIdx}:${inRetryRound ? `retry-${retryQueueIdx}` : 'main'}`,
      optionCount: 4,
    });
  }, [activeQuizTarget, session, signSystem, stepIdx, inRetryRound, retryQueueIdx]);

  const speakWord = (sign: SignEntry) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice(copy.common.speechUnavailable);
      return;
    }
    setSpeechNotice(null);
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(getSignPrimaryLabel(sign, signSystem));
    u.lang = signSystem === 'thsl' ? 'th-TH' : 'en-US';
    u.onerror = () => setSpeechNotice(copy.common.speechUnavailable);
    window.speechSynthesis.speak(u);
  };

  const handleCheckQuiz = () => {
    if (!quizRound || !quizChoice) return;
    const target = quizRound.target;
    if (quizChoice === target.id) {
      playCorrect();
      setQuizStatus('correct');
      const outcome = onRecordQuizOutcome({
        system: signSystem,
        signId: target.id,
        correct: true,
      });
      if (outcome.blossomAdded) {
        setSessionBlossomSign(getSignPrimaryLabel(target, signSystem));
      }
      if (outcome.unlockedNow && outcome.unlockedNow.length > 0) {
        setSessionUnlockedIds((prev) =>
          Array.from(new Set([...prev, ...outcome.unlockedNow]))
        );
      }
    } else {
      playWrong();
      setQuizStatus('wrong');
      onLoseHeart();
      onRecordQuizOutcome({
        system: signSystem,
        signId: target.id,
        correct: false,
      });
      // Queue deferred retry after other items when multiple quiz items remain
      if ((isReviewSession || isReceptiveLesson) && lessonQuizTargets.length > 1) {
        setDeferredRetryIds((prev) =>
          prev.includes(target.id) ? prev : [...prev, target.id]
        );
      }
    }
  };

  const finishActiveSession = () => {
    if (sessionFinishedRef.current) return;
    sessionFinishedRef.current = true;
    playWin();
    if (session?.kind === 'lesson') {
      const outcome = onCompleteLesson(session.node.id, session.node.xp, session.node.gems);
      setSessionCompletedFirstTime(outcome.firstTime);
      setSessionUnlockedIds((prev) =>
        Array.from(new Set([...prev, ...outcome.unlockedNow]))
      );
      setSessionWorldBackdropId(outcome.unlockedBackdropId);
      setSessionWorldCompletedLvl(outcome.worldCompletedLevel);
      onClearResume(signSystem);

      const lvl = CURRICULUM_LEVELS.find((l) => l.level === session.levelNum);
      if (lvl) {
        const idx = lvl.lessons.findIndex((n) => n.id === session.node.id);
        if (idx >= 0) {
          setRecentCompletedNode({ level: lvl.level, index: idx });
          const nextNode = lvl.lessons[idx + 1];
          setPendingMapHop({
            level: lvl.level,
            fromNodeId: session.node.id,
            toKind: nextNode ? 'node' : 'chest',
            toNodeId: nextNode?.id,
            nonce: ++hopNonceRef.current,
          });
        }
      }
    }
    setFinished(true);
  };

  // Run Kero's measured layout-coordinate arc hop on returning to the expanded map.
  // Cancels cleanly on user scroll, resize unmount, or reduced motion.
  useEffect(() => {
    if (!pendingMapHop || session !== null || viewMode !== 'map') return;
    if (expandedLevel !== pendingMapHop.level) return;

    const mapEl = levelMapRefs.current[pendingMapHop.level];
    const fromEl = nodeBtnRefs.current[pendingMapHop.fromNodeId];
    const toEl =
      pendingMapHop.toKind === 'node' && pendingMapHop.toNodeId
        ? nodeBtnRefs.current[pendingMapHop.toNodeId]
        : chestBtnRefs.current[pendingMapHop.level];

    if (!mapEl || !fromEl || !toEl) {
      setPendingMapHop(null);
      return;
    }

    const targetKey =
      pendingMapHop.toKind === 'node' && pendingMapHop.toNodeId
        ? `node:${pendingMapHop.toNodeId}`
        : `chest:${pendingMapHop.level}`;

    if (reducedMotion) {
      setActiveHopTarget(targetKey);
      const t = window.setTimeout(() => setActiveHopTarget(null), 900);
      setPendingMapHop(null);
      return () => window.clearTimeout(t);
    }

    const measure = () => {
      const mRect = mapEl.getBoundingClientRect();
      const fRect = fromEl.getBoundingClientRect();
      const tRect = toEl.getBoundingClientRect();
      return {
        fx: fRect.left - mRect.left + fRect.width / 2,
        fy: fRect.top - mRect.top + fRect.height / 2,
        tx: tRect.left - mRect.left + tRect.width / 2,
        ty: tRect.top - mRect.top + tRect.height / 2,
      };
    };

    let coords = measure();
    let rafId = 0;
    let settled = false;
    const startTs = performance.now();
    const duration = 920;
    const scrollParent = document.getElementById('ks-main-content');

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      scrollParent?.removeEventListener('scroll', onUserScroll);
    };

    const finish = (showPulse: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (showPulse) {
        setActiveHopTarget(targetKey);
        window.setTimeout(() => setActiveHopTarget((c) => (c === targetKey ? null : c)), 800);
      }
      setPendingMapHop(null);
    };

    const onResize = () => {
      coords = measure();
    };
    const onUserScroll = () => finish(false);

    window.addEventListener('resize', onResize);
    scrollParent?.addEventListener('scroll', onUserScroll, { passive: true });

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTs) / duration);
      const sprite = hopSpriteRef.current;
      const shadow = hopShadowRef.current;
      if (!sprite || !shadow) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      let x = coords.fx;
      let y = coords.fy;
      let sx = 1;
      let sy = 1;
      let shadowScale = 1;
      let shadowOpacity = 0.28;

      if (p < 0.18) {
        // Planted crouch squash
        const k = p / 0.18;
        sx = 1 + 0.12 * Math.sin(k * Math.PI * 0.5);
        sy = 1 - 0.14 * Math.sin(k * Math.PI * 0.5);
        y = coords.fy + 4 * k;
      } else if (p < 0.8) {
        // Quadratic Bezier arc hop
        const t = (p - 0.18) / 0.62;
        const midX = (coords.fx + coords.tx) / 2;
        const midY = Math.min(coords.fy, coords.ty) - 52;
        const u = 1 - t;
        x = u * u * coords.fx + 2 * u * t * midX + t * t * coords.tx;
        y = u * u * coords.fy + 2 * u * t * midY + t * t * coords.ty;
        const heightFactor = Math.sin(t * Math.PI);
        sx = 0.94;
        sy = 1.07;
        shadowScale = 1 - heightFactor * 0.42;
        shadowOpacity = 0.26 - heightFactor * 0.14;
      } else {
        // Soft landing settle
        const t = (p - 0.8) / 0.2;
        const bounce = Math.sin(t * Math.PI);
        x = coords.tx;
        y = coords.ty + bounce * 3;
        sx = 1 + bounce * 0.12;
        sy = 1 - bounce * 0.12;
        shadowScale = 1 + bounce * 0.12;
      }

      sprite.style.transform = `translate3d(${Math.round(x - 24)}px, ${Math.round(y - 38)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      shadow.style.transform = `translate3d(${Math.round(x - 20)}px, ${Math.round(coords.fy + (coords.ty - coords.fy) * Math.min(1, Math.max(0, (p - 0.18) / 0.62)) + 16)}px, 0) scale(${shadowScale.toFixed(3)}, 1)`;
      shadow.style.opacity = shadowOpacity.toFixed(2);

      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        finish(true);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return cleanup;
  }, [pendingMapHop, session, viewMode, expandedLevel, reducedMotion]);

  const handleAdvanceAfterQuiz = () => {
    if (!session) return;
    playTap();
    setQuizChoice(null);
    setQuizStatus('idle');

    if (inRetryRound) {
      if (retryQueueIdx < deferredRetryIds.length - 1) {
        setRetryQueueIdx((i) => i + 1);
      } else {
        finishActiveSession();
      }
      return;
    }

    if ((isReviewSession || isReceptiveLesson) && stepIdx < lessonQuizTargets.length - 1) {
      setStepIdx((i) => i + 1);
      return;
    }

    if (deferredRetryIds.length > 0) {
      setInRetryRound(true);
      setRetryQueueIdx(0);
      return;
    }

    finishActiveSession();
  };

  // Current inspector lesson data
  const inspectorData = useMemo(() => {
    for (const lvl of CURRICULUM_LEVELS) {
      const found = lvl.lessons.find((l) => l.id === selectedInspectorLessonId);
      if (found) return { level: lvl, lesson: found };
    }
    return { level: heroLevel, lesson: heroLesson };
  }, [selectedInspectorLessonId, heroLevel, heroLesson]);

  const doneMinutes = Math.floor(todayStudySeconds / 60);
  const goalRatio = Math.min(100, Math.round((todayStudySeconds / (dailyGoalMinutes * 60)) * 100));

  // Build flat lesson list with previous-lesson lock check
  const allLessonsFlat = useMemo(() => {
    const rows: {
      level: CurriculumLevel;
      lesson: SubLessonNode;
      prevLesson: SubLessonNode | null;
      completed: boolean;
      recommendedNext: boolean;
    }[] = [];
    let prev: SubLessonNode | null = null;
    for (const lvl of CURRICULUM_LEVELS) {
      for (const lesson of lvl.lessons) {
        rows.push({
          level: lvl,
          lesson,
          prevLesson: prev,
          completed: completedLessons.includes(lesson.id),
          recommendedNext: lesson.id === latestTarget.lesson.id,
        });
        prev = lesson;
      }
    }
    return rows;
  }, [completedLessons, latestTarget.lesson.id]);

  // Active Immersive Session Screen
  if (session) {
    const totalStepsCount = isScenarioSession
      ? activeSigns.length
      : isReviewSession || isReceptiveLesson
        ? lessonQuizTargets.length + (inRetryRound ? deferredRetryIds.length : 0)
        : activeSigns.length + 1;
    const completedSteps = finished
      ? totalStepsCount
      : inRetryRound
        ? lessonQuizTargets.length + retryQueueIdx + 1
        : stepIdx + 1;
    const progressPct = Math.min(100, Math.round((completedSteps / Math.max(1, totalStepsCount)) * 100));

    const activeSubjectSign = activeObserveSign ?? activeQuizTarget ?? activeSigns[0];
    const activeSaved = activeSubjectSign
      ? companion.saved.includes(makeSignKey(signSystem, activeSubjectSign.id))
      : false;

    return (
      <div
        ref={sessionDialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={
          session.kind === 'lesson'
            ? lessonTitleFor(session.node)
            : session.kind === 'review'
              ? copy.learn.reviewDue(session.signIds.length)
              : uiLanguage === 'en'
                ? session.pack.titleEn
                : session.pack.titleTh
        }
        className="fixed inset-0 z-50 ks-shell-height flex flex-col bg-ks-canvas text-ks-ink"
      >
        <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] md600:px-6">
          {/* Session Top Bar */}
          <div className="flex shrink-0 items-center gap-3">
            <button
              ref={sessionCloseRef}
              type="button"
              onClick={closeSession}
              aria-label={copy.common.close}
              className="ks-focus-ring flex h-12 w-12 shrink-0 items-center justify-center rounded-control border-2 border-ks-border bg-ks-surface text-ks-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={uiLanguage === 'en' ? 'Lesson progress' : 'ความคืบหน้าบทเรียน'}
              className="h-3 flex-1 overflow-hidden rounded-full bg-ks-border"
            >
              <div
                className="h-full rounded-full bg-ks-primary-depth transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {!isScenarioSession && (
              <div
                className="flex min-h-[44px] items-center gap-1.5 rounded-control border border-ks-border bg-ks-surface px-3 text-sm font-bold text-ks-correction-ink tabular-nums"
                aria-label={uiLanguage === 'en' ? `${hearts} hearts remaining` : `หัวใจคงเหลือ ${hearts}`}
              >
                <Heart className="h-4 w-4 fill-ks-correction text-ks-correction-ink" aria-hidden="true" />
                <span>{hearts}</span>
              </div>
            )}
          </div>

          {/* Session Body */}
          <div ref={sessionBody} className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
            {finished ? (
              <div className="flex flex-col items-center rounded-panel border-2 border-ks-border bg-ks-surface p-6 text-center ks-step-enter">
                {/* Earned Celebration Vignette: pad compresses, Kero hops, shadow contracts, unlocked badge appears */}
                {sessionCompletedFirstTime && !celebrationSkipped && !reducedMotion && session.kind === 'lesson' ? (
                  <div className="relative flex w-full max-w-xs flex-col items-center">
                    <svg viewBox="0 0 240 124" className="h-auto w-56" aria-hidden="true">
                      <ellipse cx="120" cy="96" rx="92" ry="20" fill="#BCE7ED" fillOpacity="0.8" />
                      <ellipse
                        cx="120"
                        cy="94"
                        rx="64"
                        ry="15"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        className="ks-pond-tap-ripple"
                      />
                      <g className="ks-celebration-pad">
                        <ellipse cx="120" cy="93" rx="60" ry="14" fill="#7AC143" stroke="#558E29" strokeWidth="2.5" />
                        <path d="M120 93 L168 83 L156 102 Z" fill="#BCE7ED" />
                      </g>
                      <ellipse cx="120" cy="92" rx="28" ry="5.5" fill="#2C3424" fillOpacity="0.18" className="ks-kero-shadow-pond ks-kero-anim-shadow-idle" />
                    </svg>
                    <div className="-mt-28 mb-2">
                      <FrogSticker
                        name={sessionBlossomSign ? 'heart-beam' : 'hero'}
                        size={104}
                        preferStatic={false}
                        reducedMotion={false}
                        className="ks-hop-reward"
                      />
                    </div>
                    {sessionUnlockedIds.length > 0 && (
                      <div className="ks-celebration-pin inline-flex items-center gap-1.5 rounded-full border-2 border-ks-reward-depth bg-ks-reward px-3.5 py-1 text-xs font-bold text-ks-reward-ink shadow-sm">
                        <span>
                          {uiLanguage === 'en' ? 'Unlocked:' : 'ปลดล็อกใหม่:'}{' '}
                          {sessionUnlockedIds
                            .map((id) => {
                              const def = WARDROBE_ITEMS.find((i) => i.id === id);
                              return def ? (uiLanguage === 'en' ? def.nameEn : def.nameTh) : id;
                            })
                            .join(', ')}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setCelebrationSkipped(true)}
                      className="ks-focus-ring mt-2 min-h-[36px] rounded-control px-3 text-xs font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
                    >
                      {uiLanguage === 'en' ? 'Skip animation' : 'ข้ามแอนิเมชัน'}
                    </button>
                  </div>
                ) : (
                  <FrogSticker
                    name={sessionBlossomSign ? 'heart-beam' : 'hero'}
                    size={120}
                    preferStatic={false}
                    reducedMotion={reducedMotion}
                    className={reducedMotion ? undefined : 'ks-hop-reward'}
                  />
                )}

                <h1 className="mt-3 text-2xl font-bold text-ks-ink">
                  {session.kind === 'review'
                    ? uiLanguage === 'en'
                      ? 'Review complete'
                      : 'ทบทวนคำศัพท์เสร็จแล้ว'
                    : session.kind === 'scenario'
                      ? uiLanguage === 'en'
                        ? 'Scenario practice complete'
                        : 'ฝึกตามสถานการณ์เรียบร้อย'
                      : uiLanguage === 'en'
                        ? 'Lesson complete'
                        : 'จบบทเรียนแล้ว'}
                </h1>

                {sessionBlossomSign && (
                  <div className="mt-3 flex items-center gap-2.5 rounded-control border-2 border-ks-primary-depth bg-ks-primary-soft px-4 py-2.5 text-sm font-bold text-ks-ink">
                    <svg viewBox="0 0 40 34" className="h-8 w-9 shrink-0" aria-hidden="true">
                      <ellipse cx="20" cy="27" rx="15" ry="5" fill="#6E9938" />
                      <ellipse cx="11" cy="19" rx="4.5" ry="7" transform="rotate(-38 11 21)" fill="#F5A7AC" stroke="#D67D84" strokeWidth="1" className={reducedMotion ? undefined : 'ks-petal-outer-l'} />
                      <ellipse cx="29" cy="19" rx="4.5" ry="7" transform="rotate(38 29 21)" fill="#F5A7AC" stroke="#D67D84" strokeWidth="1" className={reducedMotion ? undefined : 'ks-petal-outer-r'} />
                      <ellipse cx="20" cy="16" rx="5.2" ry="8.5" fill="#FCE8E7" stroke="#D67D84" strokeWidth="1.2" className={reducedMotion ? undefined : 'ks-petal-center'} />
                      <circle cx="20" cy="20" r="2.8" fill="#FFE394" className={reducedMotion ? undefined : 'ks-blossom-core-pop'} />
                    </svg>
                    <span>
                      {uiLanguage === 'en'
                        ? `A lotus blossom opened for "${sessionBlossomSign}" at Kero's pond.`
                        : `ดอกบัวคำว่า "${sessionBlossomSign}" บานที่สระของเคโระแล้ว`}
                    </span>
                  </div>
                )}

                {/* Unlocked items summary (persistent actual unlocks for lessons and reviews) */}
                {sessionUnlockedIds.length > 0 &&
                  (session.kind !== 'lesson' ||
                    !sessionCompletedFirstTime ||
                    celebrationSkipped ||
                    reducedMotion) && (
                    <div className="mt-3 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-4 py-2 text-sm font-bold text-ks-reward-ink">
                      {uiLanguage === 'en' ? 'Unlocked:' : 'ปลดล็อกใหม่:'}{' '}
                      {sessionUnlockedIds
                        .map((id) => {
                          const def = WARDROBE_ITEMS.find((i) => i.id === id);
                          return def ? (uiLanguage === 'en' ? def.nameEn : def.nameTh) : id;
                        })
                        .join(', ')}
                    </div>
                  )}

                {/* World Completed Backdrop Reveal Card */}
                {sessionWorldBackdropId && (() => {
                  const bd = WARDROBE_ITEMS.find((i) => i.id === sessionWorldBackdropId);
                  if (!bd) return null;
                  return (
                    <div className="mt-4 w-full max-w-sm overflow-hidden rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft text-left">
                      {bd.worldMapImage && (
                        <img
                          src={bd.worldMapImage}
                          alt={uiLanguage === 'en' ? bd.nameEn : bd.nameTh}
                          width={384}
                          height={96}
                          className="h-24 w-full object-cover"
                        />
                      )}
                      <div className="space-y-2 p-3.5">
                        <div className="text-xs font-bold text-ks-reward-ink">
                          {uiLanguage === 'en'
                            ? `World LV ${sessionWorldCompletedLvl} complete!`
                            : `ผ่านทุกบทใน LV ${sessionWorldCompletedLvl} แล้ว`}
                        </div>
                        <div className="text-base font-bold text-ks-ink">
                          {uiLanguage === 'en' ? bd.nameEn : bd.nameTh}
                        </div>
                        {onOpenWardrobe && (
                          <ActionButton
                            variant="reward"
                            fullWidth
                            onClick={() => {
                              closeSession();
                              onOpenWardrobe('background');
                            }}
                          >
                            {uiLanguage === 'en' ? 'Open wardrobe backdrop' : 'เปิดตู้เสื้อผ้าเปลี่ยนฉาก'}
                          </ActionButton>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {session.kind === 'lesson' && (
                  <div className="mt-4 grid w-full max-w-sm grid-cols-2 gap-3">
                    <div className="rounded-panel border border-ks-border bg-ks-reward-soft p-3 text-base font-bold text-ks-reward-ink tabular-nums">
                      {sessionCompletedFirstTime ? `+${session.node.xp} XP` : uiLanguage === 'en' ? 'Reviewed' : 'ทบทวนซ้ำ'}
                    </div>
                    <div className="rounded-panel border border-ks-border bg-ks-correction-soft p-3 text-base font-bold text-ks-correction-ink tabular-nums">
                      {sessionCompletedFirstTime
                        ? `+${session.node.gems} ${copy.common.gemsUnit}`
                        : `+0 ${copy.common.gemsUnit}`}
                    </div>
                  </div>
                )}

                {session.kind === 'lesson' && (() => {
                  const lvl = CURRICULUM_LEVELS.find((l) => l.level === session.levelNum);
                  const idx = lvl ? lvl.lessons.findIndex((n) => n.id === session.node.id) : -1;
                  const nextNode = lvl && idx >= 0 ? lvl.lessons[idx + 1] : undefined;
                  if (!nextNode) return null;
                  return (
                    <p className="mt-3 text-sm font-bold text-ks-ink-secondary">
                      {uiLanguage === 'en'
                        ? `Next lesson: ${lessonTitleFor(nextNode)}`
                        : `บทถัดไป: ${lessonTitleFor(nextNode)}`}
                    </p>
                  );
                })()}

                <div className="mt-6 flex w-full max-w-sm flex-col gap-2.5">
                  {sessionBlossomSign && onOpenPond && (
                    <ActionButton
                      variant="reward"
                      fullWidth
                      onClick={() => {
                        closeSession();
                        onOpenPond();
                      }}
                    >
                      <Flower2 className="h-4 w-4" aria-hidden="true" />
                      <span>{uiLanguage === 'en' ? "See blossom at Kero's pond" : 'ไปดูดอกบัวที่สระเคโระ'}</span>
                    </ActionButton>
                  )}

                  {activeSigns[0] && (
                    <ActionButton
                      variant="secondary"
                      fullWidth
                      onClick={() => {
                        const id = activeSigns[0].id;
                        closeSession();
                        onGoToPractice({
                          system: signSystem,
                          signId: id,
                          source: 'lesson',
                          speed: slowMode ? 0.5 : 1,
                          returnTarget: 'learn',
                        });
                      }}
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>{copy.learn.practiceInMirror}</span>
                    </ActionButton>
                  )}

                  <ActionButton variant="primary" fullWidth onClick={closeSession}>
                    {uiLanguage === 'en' ? 'Back to map' : 'กลับไปหน้าบทเรียน'}
                  </ActionButton>
                </div>
              </div>
            ) : isQuizStep && quizRound ? (
              <div
                key={`quiz-${stepIdx}-${inRetryRound ? `r-${retryQueueIdx}` : 'm'}`}
                className="ks-step-enter space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-ks-ink-secondary">
                      {inRetryRound
                        ? uiLanguage === 'en'
                          ? 'Retry missed sign'
                          : 'ลองทวนคำที่พลาดอีกครั้ง'
                        : isReviewSession
                          ? uiLanguage === 'en'
                            ? 'Due review'
                            : 'ทบทวนตามกำหนด'
                          : uiLanguage === 'en'
                            ? 'Recognition check'
                            : 'แบบทดสอบสังเกตท่า'}
                    </span>
                    <h1 className="text-xl font-bold text-ks-ink">
                      {uiLanguage === 'en'
                        ? 'Which meaning matches this sign?'
                        : 'ท่านี้ตรงกับความหมายใด'}
                    </h1>
                  </div>

                  <button
                    type="button"
                    aria-pressed={activeSaved}
                    onClick={() => {
                      playTap();
                      onToggleSaveSign(signSystem, quizRound.target.id);
                    }}
                    className={`ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-sm font-bold ${
                      activeSaved
                        ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                        : 'border-ks-border bg-white text-ks-ink-secondary'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${activeSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                    <span>{activeSaved ? copy.dictionary.savedWord : copy.dictionary.saveWord}</span>
                  </button>
                </div>

                <SignStage
                  sign={quizRound.target}
                  system={signSystem}
                  uiLanguage={uiLanguage}
                  speed={slowMode ? 0.5 : 1}
                  onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                  reducedMotion={reducedMotion}
                  autoPlay={!reducedMotion}
                  hideSpoiler
                  onVideoError={setQuizVideoFailed}
                  replayToken={replayToken}
                />

                {quizRound.mode === 'self-review' ? (
                  <div className="space-y-3 rounded-panel border-2 border-ks-border bg-ks-reward-soft p-4">
                    <h2 className="text-base font-bold text-ks-reward-ink">{copy.learn.selfReviewTitle}</h2>
                    <p className="text-sm text-ks-reward-ink">{copy.learn.selfReviewDesc}</p>
                    <div className="text-lg font-bold text-ks-ink">
                      {getSignPrimaryLabel(quizRound.target, signSystem)}
                    </div>
                    <ActionButton variant="primary" fullWidth onClick={handleAdvanceAfterQuiz}>
                      {copy.learn.nextStep}
                    </ActionButton>
                  </div>
                ) : (
                  <ChoiceGroup
                    options={quizRound.options}
                    system={signSystem}
                    uiLanguage={uiLanguage}
                    selectedId={quizChoice}
                    status={quizStatus}
                    onSelect={(id) => {
                      playTap();
                      setQuizChoice(id);
                      if (quizStatus === 'wrong') setQuizStatus('idle');
                    }}
                    onSubmit={handleCheckQuiz}
                    submitLabel={copy.learn.checkAnswer}
                  />
                )}

                <div ref={feedback} aria-live="polite">
                  {quizStatus === 'wrong' && (
                    <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-correction-depth bg-ks-correction-soft p-4 text-ks-correction-ink">
                      <p className="text-base font-bold">
                        {uiLanguage === 'en'
                          ? 'Not quite — check the handshape and movement clue below.'
                          : 'ยังไม่ตรง ลองสังเกตรูปมือและการเคลื่อนไหวอีกครั้ง'}
                      </p>
                      <p className="text-sm font-medium">
                        {quizRound.clueLines[0]?.value} · {quizRound.clueLines[2]?.value}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <ActionButton
                          variant="correction"
                          fullWidth
                          onClick={() => {
                            if (quizRound.media.hasVideo && !quizVideoFailed) {
                              setSlowMode(true);
                              setReplayToken((n) => n + 1);
                            }
                            if (sessionBody.current) sessionBody.current.scrollTop = 0;
                            setQuizChoice(null);
                            setQuizStatus('idle');
                          }}
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>{quizRound.media.hasVideo && !quizVideoFailed
                            ? copy.learn.watchSlowAgain
                            : uiLanguage === 'en' ? 'Review clues' : 'ดูคำใบ้อีกครั้ง'}</span>
                        </ActionButton>
                      </div>
                    </div>
                  )}

                  {quizStatus === 'correct' && (
                    <div className="ks-retry-reveal space-y-3 rounded-panel border-2 border-ks-primary-depth bg-ks-primary-soft p-4 text-ks-ink">
                      <div className="flex items-center gap-2 text-base font-bold">
                        <CheckCircle2 className="h-5 w-5 text-ks-primary-depth" aria-hidden="true" />
                        <span>
                          {uiLanguage === 'en'
                            ? `Correct — ${getSignPrimaryLabel(quizRound.target, signSystem)}`
                            : `ถูกต้อง — ${getSignPrimaryLabel(quizRound.target, signSystem)}`}
                        </span>
                      </div>
                      {sessionBlossomSign && (
                        <p className="text-sm font-bold text-ks-ink-secondary">
                          {uiLanguage === 'en'
                            ? 'Blossom unlocked at Kero’s pond!'
                            : 'ปลดล็อกดอกบัวใหม่ที่สระเคโระแล้ว'}
                        </p>
                      )}
                      <ActionButton variant="primary" fullWidth onClick={handleAdvanceAfterQuiz}>
                        {!inRetryRound &&
                        (isReviewSession || isReceptiveLesson) &&
                        stepIdx < lessonQuizTargets.length - 1
                          ? copy.learn.nextStep
                          : deferredRetryIds.length > 0 && !inRetryRound
                            ? uiLanguage === 'en'
                              ? 'Review missed item'
                              : 'ทวนคำที่พลาด'
                            : inRetryRound && retryQueueIdx < deferredRetryIds.length - 1
                              ? copy.learn.nextStep
                              : copy.learn.finishLesson}
                      </ActionButton>
                    </div>
                  )}
                </div>
              </div>
            ) : activeObserveSign ? (
              <div
                key={`obs-${stepIdx}-${activeObserveSign.id}`}
                className="ks-step-enter space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-ks-ink-secondary">
                      {isScenarioSession
                        ? `${uiLanguage === 'en' ? session.pack.titleEn : session.pack.titleTh} · ${stepIdx + 1}/${activeSigns.length}`
                        : session.kind === 'lesson'
                          ? `${lessonTitleFor(session.node)} · ${stepIdx + 1}/${activeSigns.length}`
                          : ''}
                    </span>
                    <h1 className="text-2xl font-bold text-ks-ink">
                      {getSignPrimaryLabel(activeObserveSign, signSystem)}
                    </h1>
                    <p className="text-sm font-medium text-ks-ink-secondary">
                      {getSignSecondaryLabel(activeObserveSign, signSystem)} · {activeObserveSign.phoneticTh}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakWord(activeObserveSign)}
                      aria-label={copy.common.speak}
                      className="ks-focus-ring flex h-12 w-12 items-center justify-center rounded-control border-2 border-ks-border bg-ks-correction-soft text-ks-correction-ink"
                    >
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeSaved}
                      onClick={() => {
                        playTap();
                        onToggleSaveSign(signSystem, activeObserveSign.id);
                      }}
                      className={`ks-focus-ring inline-flex min-h-[48px] items-center gap-1.5 rounded-control border-2 px-3 text-sm font-bold ${
                        activeSaved
                          ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                          : 'border-ks-border bg-white text-ks-ink-secondary'
                      }`}
                    >
                      <Bookmark className={`h-4 w-4 ${activeSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                      <span>{activeSaved ? copy.dictionary.savedWord : copy.dictionary.saveWord}</span>
                    </button>
                  </div>
                </div>

                {speechNotice && (
                  <div className="rounded-control border border-ks-border bg-ks-reward-soft px-3 py-2 text-xs font-bold text-ks-reward-ink">
                    {speechNotice}
                  </div>
                )}

                {isScenarioSession && (
                  <div className="rounded-control border border-ks-border bg-ks-surface-subtle px-3 py-2 text-xs font-semibold text-ks-ink-secondary">
                    {copy.learn.scenarioTurnNote}
                  </div>
                )}

                <SignStage
                  sign={activeObserveSign}
                  system={signSystem}
                  uiLanguage={uiLanguage}
                  speed={slowMode ? 0.5 : 1}
                  onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                  reducedMotion={reducedMotion}
                  autoPlay={!reducedMotion}
                  replayToken={replayToken}
                />

                {(() => {
                  const params = resolveSignMedia(activeObserveSign, signSystem).params;
                  const tipText =
                    params.memoryTip || (signSystem === 'isl' ? copy.systems.islReviewNote : '');
                  return (
                    <div className="space-y-2.5">
                      {tipText && (
                        <div className="rounded-control border border-ks-border bg-ks-reward-soft p-3.5 text-sm font-semibold text-ks-reward-ink">
                          {tipText}
                        </div>
                      )}

                      <button
                        type="button"
                        aria-expanded={showGuidance}
                        onClick={() => setShowGuidance((v) => !v)}
                        className="ks-focus-ring flex min-h-[44px] w-full items-center justify-between rounded-control border border-ks-border bg-ks-surface-subtle px-3.5 py-2 text-sm font-bold text-ks-ink"
                      >
                        <span>{showGuidance ? copy.learn.hideGuide : copy.learn.showGuide}</span>
                        {showGuidance ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>

                      {showGuidance && (
                        <dl className="space-y-1.5 rounded-control border border-ks-border bg-white p-3.5 text-sm text-ks-ink">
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
                          {params.differenceNote && (
                            <div className="pt-1 text-xs font-semibold text-ks-ink-secondary">
                              {params.differenceNote}
                            </div>
                          )}
                        </dl>
                      )}
                    </div>
                  );
                })()}

                <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                  <ActionButton
                    variant="secondary"
                    className="sm:flex-1"
                    onClick={() => {
                      const signId = activeObserveSign.id;
                      if (session.kind === 'lesson') {
                        onSaveResume(signSystem, session.node.id, signId, stepIdx);
                      }
                      closeSession();
                      onGoToPractice({
                        system: signSystem,
                        signId,
                        source: 'lesson',
                        speed: slowMode ? 0.5 : 1,
                        returnTarget: 'learn',
                        lessonReturn:
                          session.kind === 'lesson'
                            ? {
                                kind: 'lesson',
                                lessonId: session.node.id,
                                levelNum: session.levelNum,
                                signId,
                                stepIdx,
                                slowMode,
                              }
                            : session.kind === 'scenario'
                              ? {
                                  kind: 'scenario',
                                  scenarioId: session.pack.id,
                                  signId,
                                  stepIdx,
                                  slowMode,
                                }
                              : undefined,
                      });
                    }}
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.learn.practiceInMirror}</span>
                  </ActionButton>

                  <ActionButton
                    variant="primary"
                    className="sm:flex-1"
                    onClick={() => {
                      playTap();
                      setShowGuidance(false);
                      if (isScenarioSession && stepIdx >= activeSigns.length - 1) {
                        finishActiveSession();
                        return;
                      }
                      const nextIdx = stepIdx + 1;
                      setStepIdx(nextIdx);
                      if (session.kind === 'lesson' && nextIdx < activeSigns.length) {
                        onSaveResume(
                          signSystem,
                          session.node.id,
                          activeSigns[nextIdx].id,
                          nextIdx
                        );
                      }
                    }}
                  >
                    {isScenarioSession && stepIdx >= activeSigns.length - 1
                      ? copy.learn.finishLesson
                      : stepIdx >= activeSigns.length - 1
                        ? uiLanguage === 'en'
                          ? 'Go to quiz'
                          : 'ไปทำแบบทดสอบ'
                        : copy.learn.nextStep}
                  </ActionButton>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // Main Learn Workspace
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md600:px-6 wide840:px-8">
      {/* Top Track & Daily Goal Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border-2 border-ks-border bg-ks-surface px-4 py-3">
        <div
          role="group"
          aria-label={copy.systems.switchGroupLabel}
          className="inline-flex rounded-control border-2 border-ks-border bg-ks-surface-subtle p-1"
        >
          <button
            type="button"
            aria-pressed={signSystem === 'thsl'}
            onClick={() => {
              playTap();
              onChangeSignSystem('thsl');
            }}
            className={`ks-focus-ring min-h-[44px] rounded-[8px] px-3 text-sm font-bold transition-colors ${
              signSystem === 'thsl'
                ? 'bg-ks-primary text-ks-primary-ink'
                : 'text-ks-ink-secondary hover:bg-white/60'
            }`}
          >
            {copy.systems.thslShort}
          </button>
          <button
            type="button"
            aria-pressed={signSystem === 'isl'}
            onClick={() => {
              playTap();
              onChangeSignSystem('isl');
            }}
            className={`ks-focus-ring min-h-[44px] rounded-[8px] px-3 text-sm font-bold transition-colors ${
              signSystem === 'isl'
                ? 'bg-ks-primary text-ks-primary-ink'
                : 'text-ks-ink-secondary hover:bg-white/60'
            }`}
          >
            {copy.systems.islShort}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-sm font-bold text-ks-ink tabular-nums">
              {copy.learn.goalLabel(doneMinutes, dailyGoalMinutes)}
            </div>
            <div className="mt-1 h-2 w-28 overflow-hidden rounded-full bg-ks-border">
              <div
                className="h-full rounded-full bg-ks-primary-depth"
                style={{ width: `${goalRatio}%` }}
              />
            </div>
          </div>
          <div className="hidden items-center gap-1 rounded-control border border-ks-border bg-ks-correction-soft px-2.5 py-1.5 text-sm font-bold text-ks-correction-ink tabular-nums sm:flex">
            <Heart className="h-4 w-4 fill-ks-correction text-ks-correction-ink" aria-hidden="true" />
            <span>{hearts}</span>
          </div>
        </div>
      </div>

      {signSystem === 'isl' && (
        <p className="text-sm text-ks-ink-secondary">{copy.systems.islReviewNote}</p>
      )}

      {/* Hero Pond Card: matches Section 03 wireframe */}
      <section
        aria-label={uiLanguage === 'en' ? 'Current learning stop' : 'บทเรียนปัจจุบัน'}
        className="rounded-panel border-2 border-ks-border bg-ks-surface p-4 md600:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-ks-ink-secondary">
              {biomeNameFor(heroLevel.level)} · {uiLanguage === 'en' ? `Unit ${heroLevel.level}` : `บทที่ ${heroLevel.level}`}
            </p>
            <h1 className="text-2xl font-bold leading-[2.125rem] text-ks-ink">
              {lessonTitleFor(heroLesson)}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              setViewMode((v) => (v === 'map' ? 'list' : 'map'));
            }}
            className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-border bg-ks-surface-subtle px-3 py-1.5 text-sm font-bold text-ks-ink hover:bg-ks-border"
          >
            {viewMode === 'map' ? (
              <>
                <List className="h-4 w-4" aria-hidden="true" />
                <span>{copy.learn.viewAllLessons}</span>
              </>
            ) : (
              <>
                <MapIcon className="h-4 w-4" aria-hidden="true" />
                <span>{copy.learn.viewMapMode}</span>
              </>
            )}
          </button>
        </div>

        {/* Kero beside compact lily-pad nodes */}
        <div className="mt-3 flex flex-wrap items-center gap-2 py-1">
          <FrogSticker
            name="peace"
            size={52}
            reducedMotion={reducedMotion}
            className="hidden shrink-0 min-[370px]:block"
            decorative
          />
          <div className="flex max-w-md flex-1 items-center justify-between gap-1" role="group" aria-label={uiLanguage === 'en' ? 'Unit lessons' : 'ด่านในบทนี้'}>
            {heroLevel.lessons.map((node, idx) => {
              const isDone = completedLessons.includes(node.id);
              const isCurrent = node.id === heroLesson.id;
              return (
                <React.Fragment key={node.id}>
                  <button
                    type="button"
                    onClick={(e) => startLesson(node, heroLevel.level, 0, e.currentTarget)}
                    title={`${node.code} · ${lessonTitleFor(node)}`}
                    aria-label={`${node.code} ${lessonTitleFor(node)}${isDone ? (uiLanguage === 'en' ? ' (Done)' : ' (ผ่านแล้ว)') : ''}`}
                    className={`ks-focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors md600:h-12 md600:w-12 ${
                      isDone
                        ? 'border-ks-reward-depth bg-ks-reward text-ks-reward-ink'
                        : isCurrent
                          ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink ring-4 ring-ks-primary-soft'
                          : 'border-ks-border bg-ks-surface-subtle text-ks-ink-secondary'
                    }`}
                  >
                    {isDone ? <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" /> : node.code}
                  </button>
                  {idx < heroLevel.lessons.length - 1 && (
                    <span className="h-0.5 min-w-[6px] flex-1 bg-ks-border-strong" aria-hidden="true" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {resumeLessonNode && (
          <p className="mt-2 text-xs font-bold text-ks-ink-secondary">
            {uiLanguage === 'en'
              ? `Saved place: ${lessonTitleFor(resumeLessonNode.lesson)}`
              : `ค้างไว้ที่: ${lessonTitleFor(resumeLessonNode.lesson)}`}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <ActionButton
            variant="primary"
            size="lg"
            className="sm:flex-1"
            onClick={(e) =>
              startLesson(
                heroLesson,
                heroLevel.level,
                resumeLessonNode?.stepIdx ?? 0,
                e.currentTarget
              )
            }
          >
            <span className="min-[370px]:hidden">
              {completedLessons.length > 0 || resumeLessonNode
                ? (uiLanguage === 'en' ? 'Continue' : 'เรียนต่อ')
                : (uiLanguage === 'en' ? 'Start lesson' : 'เริ่มเรียน')}
            </span>
            <span className="hidden min-[370px]:inline">
              {completedLessons.length > 0 || resumeLessonNode
                ? copy.learn.continueLesson(lessonTitleFor(heroLesson))
                : copy.learn.startLesson(lessonTitleFor(heroLesson))}
            </span>
          </ActionButton>

          {dueReviews.length > 0 ? (
            <ActionButton
              variant="reward"
              onClick={(e) => startDueReviewSession(e.currentTarget)}
            >
              <span>{copy.learn.reviewDue(dueReviews.length)}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
          ) : savedInSystem.length > 0 ? (
            <ActionButton variant="secondary" onClick={onOpenSavedDictionary}>
              <span>{copy.learn.savedQuickLink}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
          ) : null}
        </div>
      </section>

      {/* Main Split on Tablet (>=840px): Left Map/List + Right Sticky Inspector */}
      <div className="flex flex-col gap-6 wide840:flex-row wide840:items-start">
        <div className="min-w-0 flex-1 space-y-5">
          {viewMode === 'list' ? (
            <section
              aria-label={copy.learn.viewAllLessons}
              className="space-y-2.5 rounded-panel border-2 border-ks-border bg-ks-surface p-4"
            >
              <h2 className="text-lg font-bold text-ks-ink">{copy.learn.viewAllLessons}</h2>
              <div className="divide-y divide-ks-border">
                {allLessonsFlat.map(({ level, lesson, prevLesson, completed, recommendedNext }) => {
                  const prevDone = !prevLesson || completedLessons.includes(prevLesson.id);
                  return (
                    <div
                      key={lesson.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-ks-surface-subtle px-2 py-0.5 text-xs font-bold text-ks-ink-secondary">
                            LV {level.level} · {lesson.code}
                          </span>
                          {completed && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-ks-primary-soft px-2 py-0.5 text-xs font-bold text-ks-ink">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              {uiLanguage === 'en' ? 'Done' : 'ผ่านแล้ว'}
                            </span>
                          )}
                          {!prevDone && !completed && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ks-ink-muted">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              {copy.learn.lockedReason(lessonTitleFor(prevLesson!))}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-base font-bold text-ks-ink">
                          {lessonTitleFor(lesson)}
                        </div>
                      </div>

                      <ActionButton
                        variant={recommendedNext ? 'primary' : 'secondary'}
                        onClick={(e) => startLesson(lesson, level.level, 0, e.currentTarget)}
                      >
                        {completed
                          ? uiLanguage === 'en'
                            ? 'Practice'
                            : 'ฝึกซ้ำ'
                          : uiLanguage === 'en'
                            ? 'Open'
                            : 'เรียน'}
                      </ActionButton>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            <div className="space-y-4">
              {CURRICULUM_LEVELS.map((lvl) => {
                const doneCount = lvl.lessons.filter((l) =>
                  completedLessons.includes(l.id)
                ).length;
                const totalCount = lvl.lessons.length;
                const isOpen = expandedLevel === lvl.level;
                const allDone = doneCount === totalCount;
                const chestClaimed = claimedChests.includes(lvl.level);

                return (
                  <section
                    key={lvl.level}
                    ref={(el) => {
                      levelRefs.current[lvl.level] = el;
                    }}
                    className="overflow-hidden rounded-panel border-2 border-ks-border bg-ks-surface"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => {
                        playTap();
                        setExpandedLevel(isOpen ? 0 : lvl.level);
                      }}
                      className={`ks-focus-ring flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${lvl.bannerStyle}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-xs font-bold tabular-nums">
                            LV {lvl.level} · {biomeNameFor(lvl.level)}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#2C3424] tabular-nums">
                            {doneCount}/{totalCount}
                          </span>
                        </div>
                        <h2 className="mt-1 text-lg font-bold">{levelTitleFor(lvl)}</h2>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        ref={(el) => {
                          levelMapRefs.current[lvl.level] = el;
                        }}
                        className="relative overflow-hidden px-4 py-5 md600:py-7"
                        style={{
                          backgroundImage: `url(${lvl.mapImage})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }}
                      >
                        <WorldSceneOverlay
                          level={lvl.level}
                          completedNodeIndices={lvl.lessons
                            .map((n, i) => (completedLessons.includes(n.id) ? i : -1))
                            .filter((i) => i >= 0)}
                          recentCompletedIndex={
                            recentCompletedNode?.level === lvl.level
                              ? recentCompletedNode.index
                              : null
                          }
                          totalNodes={lvl.lessons.length}
                          reducedMotion={reducedMotion}
                          paused={Boolean(session) || viewMode !== 'map'}
                        />

                        {/* Kero arc-hop actor moving across real layout coordinates after completion */}
                        {pendingMapHop && pendingMapHop.level === lvl.level && !reducedMotion && (
                          <>
                            <div
                              ref={hopShadowRef}
                              aria-hidden="true"
                              className="pointer-events-none absolute top-0 left-0 z-20 h-3 w-10 rounded-full bg-[#2C3424]"
                              style={{ opacity: 0.2 }}
                            />
                            <div
                              ref={hopSpriteRef}
                              aria-hidden="true"
                              data-kero-map-hop="true"
                              className="pointer-events-none absolute top-0 left-0 z-30"
                            >
                              <FrogSticker name="hero" size={48} preferStatic decorative />
                            </div>
                          </>
                        )}

                        <div className="relative z-10 flex flex-col items-center gap-4 md600:gap-5">
                          {lvl.lessons.map((node) => {
                            const isDone = completedLessons.includes(node.id);
                            const isSelected = selectedInspectorLessonId === node.id;
                            const isHopDest = activeHopTarget === `node:${node.id}`;
                            return (
                              <div
                                key={node.id}
                                className={`relative flex flex-col items-center ${node.offsetClass}`}
                              >
                                {isHopDest && !reducedMotion && (
                                  <span
                                    aria-hidden="true"
                                    className="ks-node-pulse pointer-events-none absolute -inset-1 h-[72px] w-[72px] rounded-full border-4 border-ks-reward md600:h-[88px] md600:w-[88px]"
                                  />
                                )}
                                <button
                                  ref={(el) => {
                                    nodeBtnRefs.current[node.id] = el;
                                  }}
                                  type="button"
                                  onClick={(e) => {
                                    setSelectedInspectorLessonId(node.id);
                                    startLesson(node, lvl.level, 0, e.currentTarget);
                                  }}
                                  className={`ks-focus-ring flex h-16 w-16 items-center justify-center rounded-full border-2 border-white shadow-md transition-transform active:translate-y-0.5 md600:h-20 md600:w-20 ${
                                    isDone
                                      ? 'border-b-[5px] border-b-[#B68B1E] bg-[#FFE394] text-[#4A3406]'
                                      : `${lvl.nodeStyle} ${isSelected ? 'ring-4 ring-white/85' : ''}`
                                  }`}
                                  aria-label={lessonTitleFor(node)}
                                >
                                  {isDone ? (
                                    <Check className="h-7 w-7 stroke-[3]" aria-hidden="true" />
                                  ) : (
                                    <FrogSticker
                                      name={node.sticker}
                                      size={46}
                                      preferStatic={!isSelected}
                                      reducedMotion={reducedMotion}
                                      decorative
                                    />
                                  )}
                                </button>
                                <span className="mt-1.5 rounded-full border border-ks-border bg-ks-surface px-3 py-0.5 text-center text-xs font-bold text-ks-ink shadow-sm">
                                  {lessonTitleFor(node)}
                                </span>
                              </div>
                            );
                          })}

                          {/* End-of-Level Chest with hinged SVG lid & glow */}
                          <div className="relative flex flex-col items-center gap-2 pt-2 text-center">
                            <div className="relative flex h-14 w-16 items-center justify-center" aria-hidden="true">
                              {chestCelebration?.level === lvl.level && !reducedMotion && (
                                <span className="ks-chest-glow absolute inset-0 rounded-full bg-ks-reward" />
                              )}
                              <svg viewBox="0 0 64 52" className="relative h-14 w-16 overflow-visible">
                                {/* Chest Base */}
                                <rect x="8" y="22" width="48" height="24" rx="4" fill={chestClaimed ? '#C9B182' : '#D8A348'} stroke="#6B4712" strokeWidth="2.5" />
                                <rect x="27" y="22" width="10" height="24" fill="#FFE394" stroke="#6B4712" strokeWidth="1.5" />
                                <circle cx="32" cy="31" r="4" fill="#4A3406" />
                                {/* Hinged Lid */}
                                <g
                                  className={
                                    chestCelebration?.level === lvl.level && !reducedMotion
                                      ? 'ks-chest-lid-open'
                                      : undefined
                                  }
                                  style={
                                    chestClaimed && chestCelebration?.level !== lvl.level
                                      ? { transform: 'rotate(-42deg)', transformBox: 'fill-box', transformOrigin: 'left bottom' }
                                      : undefined
                                  }
                                >
                                  <path
                                    d="M8 22 C8 10 56 10 56 22 Z"
                                    fill={chestClaimed ? '#DAC394' : '#E8B85C'}
                                    stroke="#6B4712"
                                    strokeWidth="2.5"
                                  />
                                  <rect x="27" y="13" width="10" height="9" fill="#FFE394" stroke="#6B4712" strokeWidth="1.5" />
                                </g>
                              </svg>
                            </div>

                            <button
                              ref={(el) => {
                                chestBtnRefs.current[lvl.level] = el;
                              }}
                              type="button"
                              disabled={!allDone || chestClaimed}
                              onClick={() => {
                                const res = onClaimChest(lvl.level, lvl.chestGems);
                                if (res.claimed) {
                                  playWin();
                                  setChestCelebration({
                                    level: lvl.level,
                                    gems: res.bonusGems,
                                    unlockedIds: res.unlockedNow,
                                  });
                                  if (chestTimerRef.current !== null) {
                                    window.clearTimeout(chestTimerRef.current);
                                  }
                                  chestTimerRef.current = window.setTimeout(() => {
                                    chestTimerRef.current = null;
                                  }, 1200);
                                }
                              }}
                              className={`ks-focus-ring min-h-[48px] rounded-control border-2 px-4 py-2 text-sm font-bold shadow-sm tabular-nums ${
                                activeHopTarget === `chest:${lvl.level}` ? 'ring-4 ring-ks-reward' : ''
                              } ${
                                chestClaimed
                                  ? 'border-ks-border bg-ks-surface text-ks-ink-secondary'
                                  : allDone
                                    ? 'duo-btn-yellow'
                                    : 'border-ks-border bg-ks-surface text-ks-ink-muted'
                              }`}
                            >
                              {chestClaimed
                                ? uiLanguage === 'en'
                                  ? 'Chest opened'
                                  : 'เปิดหีบสมบัติแล้ว'
                                : allDone
                                  ? uiLanguage === 'en'
                                    ? `Open chest (+${lvl.chestGems} gems)`
                                    : `เปิดหีบรับ +${lvl.chestGems} อัญมณี`
                                  : uiLanguage === 'en'
                                    ? `Complete LV ${lvl.level} to unlock (+${lvl.chestGems})`
                                    : `จบ LV ${lvl.level} เพื่อเปิดหีบ (+${lvl.chestGems})`}
                            </button>

                            {chestCelebration?.level === lvl.level && (
                              <div
                                role="status"
                                aria-live="polite"
                                className="ks-retry-reveal mt-1 flex flex-wrap items-center justify-center gap-2 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-3.5 py-2 text-xs font-bold text-ks-reward-ink shadow"
                              >
                                <span className="tabular-nums">
                                  {uiLanguage === 'en'
                                    ? `Credited +${chestCelebration.gems} gems`
                                    : `ได้รับ +${chestCelebration.gems} อัญมณีแล้ว`}
                                </span>
                                {chestCelebration.unlockedIds.length > 0 && (
                                  <span>
                                    ·{' '}
                                    {chestCelebration.unlockedIds
                                      .map((id) => {
                                        const def = WARDROBE_ITEMS.find((i) => i.id === id);
                                        return def ? (uiLanguage === 'en' ? def.nameEn : def.nameTh) : id;
                                      })
                                      .join(', ')}
                                  </span>
                                )}
                                {onOpenWardrobe && chestCelebration.unlockedIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenWardrobe('pin')}
                                    className="ks-focus-ring rounded-md border border-ks-reward-depth bg-ks-reward px-2 py-1 text-xs font-bold text-ks-reward-ink"
                                  >
                                    {uiLanguage === 'en' ? 'Open wardrobe' : 'เปิดตู้เสื้อผ้า'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {/* Scenario Packs (separate sign turns, no concatenated gloss claims) */}
          <section
            aria-label={copy.learn.scenariosTitle}
            className="rounded-panel border-2 border-ks-border bg-ks-surface p-4"
          >
            <h2 className="text-base font-bold text-ks-ink">{copy.learn.scenariosTitle}</h2>
            <p className="mt-0.5 text-xs font-medium text-ks-ink-secondary">
              {copy.learn.scenariosDesc}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SCENARIO_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={(e) => startScenarioSession(pack, e.currentTarget)}
                  className="ks-focus-ring flex min-h-[56px] items-center justify-between gap-2 rounded-control border-2 border-ks-border bg-ks-surface-subtle px-3.5 py-2.5 text-left hover:bg-ks-primary-soft"
                >
                  <div>
                    <div className="text-sm font-bold text-ks-ink">
                      {uiLanguage === 'en' ? pack.titleEn : pack.titleTh}
                    </div>
                    <div className="text-xs font-semibold text-ks-ink-secondary tabular-nums">
                      {pack.signIds.length} {uiLanguage === 'en' ? 'turns' : 'ท่าต่อเนื่อง'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ks-ink-secondary" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Wide Tablet Lesson Inspector Panel (>=840px) */}
        <aside
          aria-label={uiLanguage === 'en' ? 'Lesson inspector' : 'รายละเอียดบทเรียน'}
          className="hidden shrink-0 space-y-4 wide840:sticky wide840:top-4 wide840:block wide840:w-[320px]"
        >
          <div className="rounded-panel border-2 border-ks-border bg-ks-surface p-4">
            <span className="text-xs font-bold text-ks-ink-secondary">
              LV {inspectorData.level.level} · {biomeNameFor(inspectorData.level.level)}
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-ks-ink">
              {lessonTitleFor(inspectorData.lesson)}
            </h2>

            <ul className="mt-3 space-y-2">
              {inspectorData.lesson.signIds.map((id) => {
                const entry = signMap.get(id);
                if (!entry) return null;
                const media = resolveSignMedia(entry, signSystem);
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-2 rounded-control border border-ks-border bg-ks-surface-subtle px-3 py-2 text-sm"
                  >
                    <span className="font-bold text-ks-ink">
                      {getSignPrimaryLabel(entry, signSystem)}
                    </span>
                    <span className="text-xs font-semibold text-ks-ink-secondary">
                      {media.hasVideo
                        ? uiLanguage === 'en'
                          ? 'Clip'
                          : 'มีคลิป'
                        : uiLanguage === 'en'
                          ? 'Guide'
                          : 'คำอธิบาย'}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4">
              <ActionButton
                variant="primary"
                fullWidth
                onClick={(e) =>
                  startLesson(inspectorData.lesson, inspectorData.level.level, 0, e.currentTarget)
                }
              >
                {copy.learn.startLesson(lessonTitleFor(inspectorData.lesson))}
              </ActionButton>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
