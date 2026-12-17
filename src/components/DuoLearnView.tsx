import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Play,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { SignEntry, SignSystem } from '../types/sign';
import { playCorrect, playTap, playWin, playWrong } from '../utils/soundFx';
import { FrogSticker, FrogStickerName } from './FrogSticker';

const LEVEL_TITLES_EN: Record<number, string> = {
  1: 'Foundations',
  2: 'Daily Vocabulary',
  3: 'Start Conversation',
  4: 'Grammar & Expression',
  5: 'Real-World Practice',
  6: 'Receptive & Assessment',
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
    bannerStyle: 'bg-[#4DAE51] border-b-4 border-[#36893A] text-white',
    nodeStyle: 'bg-[#7ED348] border-b-[6px] border-b-[#55A328]',
    pathColor: 'rgba(255,255,255,0.88)',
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
        offsetClass: '-translate-x-10',
      },
      {
        id: '1.3',
        code: '3/4',
        title: 'ทักทาย ขอบคุณ ขอโทษ',
        sticker: 'heart-beam',
        signIds: ['hello', 'thank-you', 'sorry', 'name'],
        xp: 40,
        gems: 15,
        offsetClass: 'translate-x-10',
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
    bannerStyle: 'bg-[#E5A95C] border-b-4 border-[#C28436] text-[#4A2B05]',
    nodeStyle: 'bg-[#F4B956] border-b-[6px] border-b-[#CA8B28]',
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
        offsetClass: '-translate-x-10',
      },
      {
        id: '2.3',
        code: '2.3',
        title: 'สถานที่ & เดินทาง',
        sticker: 'car',
        signIds: ['go-travel', 'help'],
        xp: 45,
        gems: 15,
        offsetClass: 'translate-x-10',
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
    bannerStyle: 'bg-[#0E94A8] border-b-4 border-[#086E7D] text-white',
    nodeStyle: 'bg-[#22B8CF] border-b-[6px] border-b-[#0B8599]',
    pathColor: 'rgba(218,248,255,0.85)',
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
        offsetClass: '-translate-x-10',
      },
      {
        id: '3.3',
        code: '3.3',
        title: 'โต้ตอบแอป (1)',
        sticker: 'angel',
        signIds: ['hello', 'happy'],
        xp: 50,
        gems: 20,
        offsetClass: 'translate-x-10',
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
    bannerStyle: 'bg-[#6BC5E0] border-b-4 border-[#439EB9] text-[#0D3B4D]',
    nodeStyle: 'bg-[#5CC1E3] border-b-[6px] border-b-[#3293B5]',
    pathColor: 'rgba(92,193,227,0.65)',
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
        offsetClass: '-translate-x-10',
      },
      {
        id: '4.3',
        code: '4.3',
        title: 'สีหน้า & อารมณ์',
        sticker: 'sorry',
        signIds: ['happy', 'sorry', 'love'],
        xp: 55,
        gems: 20,
        offsetClass: 'translate-x-10',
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
    nodeStyle: 'bg-[#3B82F6] border-b-[6px] border-b-[#1D4ED8]',
    pathColor: 'rgba(255,255,255,0.78)',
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
        offsetClass: '-translate-x-10',
      },
      {
        id: '5.3',
        code: '5.3',
        title: 'เล่าเรื่อง',
        sticker: 'guitar',
        signIds: ['family', 'happy', 'love'],
        xp: 60,
        gems: 25,
        offsetClass: 'translate-x-10',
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
    bannerStyle: 'bg-gradient-to-r from-[#A58AE8] to-[#F3969A] border-b-4 border-[#8A6BC9] text-white',
    nodeStyle: 'bg-[#F48FA0] border-b-[6px] border-b-[#D46276]',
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
        offsetClass: '-translate-x-8',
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
        offsetClass: 'translate-x-8',
        mode: 'receptive',
      },
    ],
  },
];

export const TOTAL_LESSONS_COUNT = CURRICULUM_LEVELS.reduce(
  (sum, lvl) => sum + lvl.lessons.length,
  0
);

interface DuoLearnViewProps {
  signSystem: SignSystem;
  completedLessons: string[];
  claimedChests: number[];
  hearts: number;
  isSimulator?: boolean;
  initialLevelOverride?: number;
  onLoseHeart: () => void;
  onCompleteLesson: (lessonId: string, xp: number, gems: number) => void;
  onClaimChest: (level: number, gems: number) => void;
  onGoToCamera: (signId: string) => void;
}

export const DuoLearnView: React.FC<DuoLearnViewProps> = ({
  signSystem,
  completedLessons,
  claimedChests,
  hearts,
  isSimulator = false,
  initialLevelOverride,
  onLoseHeart,
  onCompleteLesson,
  onClaimChest,
  onGoToCamera,
}) => {
  // Find the user's latest (first uncompleted) level & lesson
  const latestTarget = useMemo(() => {
    for (const lvl of CURRICULUM_LEVELS) {
      for (const lesson of lvl.lessons) {
        if (!completedLessons.includes(lesson.id)) {
          return { level: lvl.level, lessonId: lesson.id };
        }
      }
    }
    const lastLvl = CURRICULUM_LEVELS[CURRICULUM_LEVELS.length - 1];
    const lastLesson = lastLvl.lessons[lastLvl.lessons.length - 1];
    return { level: lastLvl.level, lessonId: lastLesson.id };
  }, [completedLessons]);

  const [expandedLevel, setExpandedLevel] = useState<number>(latestTarget.level);
  const [activeLesson, setActiveLesson] = useState<SubLessonNode | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [slowMode, setSlowMode] = useState(false);
  const [quizChoice, setQuizChoice] = useState<string | null>(null);
  const [quizStatus, setQuizStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [finished, setFinished] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const latestNodeRef = useRef<HTMLDivElement | null>(null);
  const levelSectionRefs = useRef<Record<number, HTMLElement | null>>({});

  const handleToggleLevel = (levelNum: number) => {
    playTap();
    const next = expandedLevel === levelNum ? 0 : levelNum;
    setExpandedLevel(next);
    if (next !== 0) {
      window.setTimeout(() => {
        levelSectionRefs.current[next]?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    }
  };

  // Auto-expand & smoothly scroll to the user's latest lesson when they have progress
  useEffect(() => {
    setExpandedLevel(initialLevelOverride ?? latestTarget.level);
    if (completedLessons.length === 0) return;
    const tid = window.setTimeout(() => {
      latestNodeRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 140);
    return () => window.clearTimeout(tid);
  }, [initialLevelOverride, latestTarget.level, latestTarget.lessonId, completedLessons.length]);

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    SIGN_ENTRIES.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  const activeSigns = useMemo(() => {
    if (!activeLesson) return [];
    return activeLesson.signIds
      .map((id) => signMap.get(id))
      .filter((s): s is SignEntry => Boolean(s));
  }, [activeLesson, signMap]);

  const isReceptiveMode = activeLesson?.mode === 'receptive';
  const isQuizStep =
    activeLesson !== null && (isReceptiveMode || stepIdx === activeSigns.length);
  const currentSign = activeSigns[stepIdx];
  const quizTarget = isReceptiveMode ? activeSigns[stepIdx] ?? activeSigns[0] : activeSigns[0];

  const quizOptions = useMemo(() => {
    if (!quizTarget) return [];
    const others = SIGN_ENTRIES.filter((s) => s.id !== quizTarget.id).slice(0, 3);
    return [quizTarget, ...others].sort((a, b) => a.id.localeCompare(b.id));
  }, [quizTarget]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = slowMode ? 0.5 : 1.0;
    }
  }, [slowMode, stepIdx, activeLesson, signSystem]);

  const startLesson = (node: SubLessonNode) => {
    playTap();
    setActiveLesson(node);
    setStepIdx(0);
    setSlowMode(false);
    setQuizChoice(null);
    setQuizStatus('idle');
    setFinished(false);
  };

  const speakSign = (sign: SignEntry) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(
      signSystem === 'thsl' ? sign.wordTh.split(' / ')[0] : sign.wordEn.split(' / ')[0]
    );
    u.lang = signSystem === 'thsl' ? 'th-TH' : 'en-US';
    window.speechSynthesis.speak(u);
  };

  const handleCheckQuiz = () => {
    if (!quizChoice || !quizTarget) return;
    if (quizChoice === quizTarget.id) {
      playCorrect();
      setQuizStatus('correct');
    } else {
      playWrong();
      setQuizStatus('wrong');
      onLoseHeart();
    }
  };

  const handleNextAfterQuiz = () => {
    if (!activeLesson) return;
    if (isReceptiveMode && stepIdx < activeSigns.length - 1) {
      playTap();
      setStepIdx((i) => i + 1);
      setQuizChoice(null);
      setQuizStatus('idle');
      return;
    }
    playWin();
    onCompleteLesson(activeLesson.id, activeLesson.xp, activeLesson.gems);
    setFinished(true);
  };

  return (
    <div className="flex flex-col pb-0">
      {CURRICULUM_LEVELS.map((lvl) => {
        const doneCount = lvl.lessons.filter((l) =>
          completedLessons.includes(l.id)
        ).length;
        const totalCount = lvl.lessons.length;
        const isOpen = expandedLevel === lvl.level;

        return (
          <section
            key={lvl.level}
            ref={(el) => {
              levelSectionRefs.current[lvl.level] = el;
            }}
            className="w-full scroll-mt-[56px]"
          >
            {/* Full-Bleed Edge-to-Edge Level Banner (LV 1 – LV 6) */}
            <button
              type="button"
              onClick={() => handleToggleLevel(lvl.level)}
              className={`flex w-full items-center justify-between gap-2 px-5 py-4 text-left transition active:brightness-95 ${lvl.bannerStyle} ${
                !isOpen && lvl.level === CURRICULUM_LEVELS[CURRICULUM_LEVELS.length - 1].level
                  ? 'pb-24'
                  : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-black/15 px-2.5 py-0.5 text-[11px] font-black">
                    LV {lvl.level}
                  </span>
                  {signSystem === 'isl' && (
                    <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-black tracking-wide">
                      🌐 ISL
                    </span>
                  )}
                  <span className="rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-black text-[#2C3424]">
                    {doneCount}/{totalCount}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-base font-black">
                  {signSystem === 'thsl'
                    ? lvl.title
                    : LEVEL_TITLES_EN[lvl.level] ?? lvl.title}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <FrogSticker name={lvl.bannerSticker} size={46} />
                {isOpen ? (
                  <ChevronUp className="h-5 w-5 opacity-80" />
                ) : (
                  <ChevronDown className="h-5 w-5 opacity-80" />
                )}
              </div>
            </button>

            {/* Full-Bleed Edge-to-Edge Adventure Biome Map World */}
            {isOpen && (
              <div
                className={`relative w-full overflow-hidden px-3 pt-7 ${
                  lvl.level === CURRICULUM_LEVELS[CURRICULUM_LEVELS.length - 1].level
                    ? 'pb-28'
                    : 'pb-7'
                }`}
                style={{
                  backgroundImage: `url(${lvl.mapImage})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {/* Decorative Sidekick Frog Stickers beside the path */}
                <div className="pointer-events-none absolute top-14 left-3 z-10 drop-shadow-md">
                  <FrogSticker
                    name={lvl.sideStickerLeft}
                    size={58}
                    className="animate-frog-bounce"
                  />
                </div>
                <div className="pointer-events-none absolute right-3 bottom-24 z-10 drop-shadow-md">
                  <FrogSticker
                    name={lvl.sideStickerRight}
                    size={58}
                    className="animate-frog-bounce"
                  />
                </div>

                {/* Winding S-Curve Sub-Lessons with Theme-Matched Connecting Path */}
                <div className="relative z-10 flex flex-col items-center gap-6">
                  <svg
                    viewBox={`0 0 220 ${(lvl.lessons.length + 1) * 134}`}
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute top-0 left-1/2 h-full w-[220px] -translate-x-1/2"
                    fill="none"
                    aria-hidden="true"
                  >
                    {lvl.lessons.map((node, idx) => {
                      const getX = (offset: string) => {
                        if (offset.includes('-translate-x-10')) return 70;
                        if (offset.includes('-translate-x-8')) return 78;
                        if (offset.includes('translate-x-10')) return 150;
                        if (offset.includes('translate-x-8')) return 142;
                        return 110;
                      };
                      const nextOffset = lvl.lessons[idx + 1]?.offsetClass ?? 'translate-x-0';
                      const x1 = getX(node.offsetClass);
                      const y1 = idx * 134 + 54;
                      const x2 = getX(nextOffset);
                      const y2 = (idx + 1) * 134 + 54;
                      const midY = (y1 + y2) / 2;
                      const segmentDone = completedLessons.includes(node.id);

                      return (
                        <path
                          key={node.id}
                          d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                          stroke={segmentDone ? '#FACC15' : lvl.pathColor}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={segmentDone ? undefined : '10 10'}
                        />
                      );
                    })}
                  </svg>

                  {lvl.lessons.map((node) => {
                    const isDone = completedLessons.includes(node.id);
                    const isLatest = node.id === latestTarget.lessonId;
                    return (
                      <div
                        key={node.id}
                        ref={isLatest ? latestNodeRef : undefined}
                        className={`relative z-10 flex flex-col items-center ${node.offsetClass}`}
                      >
                        {isLatest && !isDone && (
                          <div className="mb-2 animate-bounce rounded-full border-2 border-[#E4ECD8] bg-white px-3 py-0.5 text-xs font-black text-[#4F781E] shadow-md">
                            {signSystem === 'thsl'
                              ? completedLessons.length > 0
                                ? 'เล่นต่อเลย!'
                                : 'เริ่มเลย!'
                              : completedLessons.length > 0
                                ? 'Continue!'
                                : 'Start!'}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => startLesson(node)}
                          title={
                            signSystem === 'thsl'
                              ? node.title
                              : LESSON_TITLES_EN[node.id] ?? node.title
                          }
                          className={`flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/85 p-2.5 shadow-lg transition active:translate-y-1 ${
                            isDone
                              ? 'bg-[#FACC15] border-b-[6px] border-b-[#CA8A04]'
                              : `${lvl.nodeStyle} ${isLatest ? 'ring-[6px] ring-white/80' : ''}`
                          }`}
                        >
                          {isDone ? (
                            <Check className="h-9 w-9 stroke-[3.5] text-[#78350F]" />
                          ) : (
                            <FrogSticker name={node.sticker} size={50} alt={node.title} />
                          )}
                        </button>

                        <span className="mt-1.5 max-w-[190px] rounded-full bg-white/95 px-3 py-0.5 text-center text-xs font-black text-[#2C3424] shadow-sm">
                          {signSystem === 'thsl'
                            ? node.title
                            : LESSON_TITLES_EN[node.id] ?? node.title}
                        </span>
                      </div>
                    );
                  })}

                  {/* End-of-Level Golden Treasure Chest (matches Image 2!) */}
                  {(() => {
                    const allDone = doneCount === totalCount;
                    const chestClaimed = claimedChests.includes(lvl.level);
                    return (
                      <div className="relative z-10 flex flex-col items-center pt-1">
                        <button
                          type="button"
                          disabled={!allDone || chestClaimed}
                          onClick={() => {
                            playWin();
                            onClaimChest(lvl.level, lvl.chestGems);
                          }}
                          className={`flex h-16 w-20 items-center justify-center rounded-2xl border-2 border-white/90 text-3xl shadow-lg transition ${
                            chestClaimed
                              ? 'bg-[#E5ECD9] opacity-80'
                              : allDone
                                ? 'duo-btn-yellow animate-bounce'
                                : 'bg-[#FDE8A6]/85 opacity-85'
                          }`}
                          title={
                            chestClaimed
                              ? 'รับหีบสมบัติแล้ว'
                              : allDone
                                ? `เปิดหีบรับ 💎 +${lvl.chestGems}`
                                : 'ผ่านทุกด่านใน LV นี้เพื่อเปิดหีบ'
                          }
                        >
                          {chestClaimed ? '✅' : '🎁'}
                        </button>
                        <span className="mt-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-black text-[#78350F] shadow-sm">
                          {chestClaimed ? 'เปิดแล้ว' : `💎 +${lvl.chestGems}`}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </section>
        );
      })}

      {/* FULLSCREEN LESSON / RECEPTIVE PRACTICE MODAL */}
      {activeLesson && (
        <div
          className={`${
            isSimulator ? 'absolute inset-0' : 'fixed inset-0 h-[100dvh]'
          } z-50 flex flex-col bg-[#FFFDF8]`}
        >
          <div className="mx-auto flex h-full w-full max-w-2xl flex-col">
            <div className="flex items-center gap-3 px-4 pt-2 pb-1.5">
              <button
                type="button"
                onClick={() => setActiveLesson(null)}
                className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F2F6EC] text-[#5B674E]"
                aria-label="ปิด"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[#E8EFE0]">
                <div
                  className="h-full rounded-full bg-[#95C459] transition-all duration-300"
                  style={{
                    width: `${
                      finished
                        ? 100
                        : Math.round(
                            ((stepIdx + 1) /
                              (isReceptiveMode ? activeSigns.length : activeSigns.length + 1)) *
                              100
                          )
                    }%`,
                  }}
                />
              </div>

              <div className="flex items-center gap-1 font-extrabold text-[#E06B74]">
                <Heart className="h-5 w-5 fill-[#F5A7AC] text-[#E06B74]" />
                <span className="text-sm">{hearts}</span>
              </div>
            </div>

            <div className="no-scrollbar flex flex-1 flex-col justify-between overflow-y-auto px-5 py-2">
              {finished ? (
                <div className="my-auto flex flex-col items-center text-center">
                  <FrogSticker name="hero" size={135} className="animate-frog-bounce" />
                  <h3 className="mt-4 text-2xl font-black text-[#6E9938]">
                    ผ่านแล้ว 🎉
                  </h3>
                  <p className="mt-1 text-xs font-bold text-[#6E7C60]">
                    {activeLesson.title}
                  </p>

                  <div className="mt-5 grid w-full grid-cols-2 gap-3">
                    <div className="rounded-3xl bg-[#FFF8DC] p-4 text-xl font-black text-[#7A5608]">
                      ⚡ +{activeLesson.xp}
                    </div>
                    <div className="rounded-3xl bg-[#FCE8E7] p-4 text-xl font-black text-[#7D2830]">
                      💎 +{activeLesson.gems}
                    </div>
                  </div>

                  <div className="mt-6 flex w-full flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const firstId = activeSigns[0]?.id ?? 'hello';
                        setActiveLesson(null);
                        onGoToCamera(firstId);
                      }}
                      className="duo-btn-pink flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-black"
                    >
                      <Camera className="h-5 w-5" />
                      <span>โต้ตอบผ่านกล้อง AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveLesson(null)}
                      className="duo-btn-green w-full rounded-2xl py-3.5 text-base font-black"
                    >
                      ต่อไป
                    </button>
                  </div>
                </div>
              ) : isQuizStep && quizTarget ? (
                <div className="flex flex-1 flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-black text-[#2C3424]">
                        {isReceptiveMode ? '👀 ดูท่าแล้วแปลเป็นไทย' : '⚡ ท่านี้คือคำไหน?'}
                      </h3>
                      {quizTarget.thsl.videoUrl && (
                        <button
                          type="button"
                          onClick={() => setSlowMode((s) => !s)}
                          className={`rounded-xl px-2.5 py-1 text-xs font-black ${
                            slowMode
                              ? 'bg-[#FDE8A6] text-[#6B4C08]'
                              : 'bg-[#F0F5E8] text-[#566349]'
                          }`}
                        >
                          🐢 {slowMode ? '0.5x' : '1x'}
                        </button>
                      )}
                    </div>

                    {/* ALWAYS show visual prompt (Real Sign Video or Animated Gesture Card — no text hint spoiler) */}
                    {quizTarget.thsl.videoUrl ? (
                      <div className="mt-2.5 flex justify-center">
                        <div className="aspect-square w-full max-w-[230px] overflow-hidden rounded-3xl border-2 border-[#DCE6CE] bg-[#8E938F] shadow-sm">
                          <video
                            ref={videoRef}
                            key={quizTarget.thsl.videoUrl}
                            src={quizTarget.thsl.videoUrl}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="h-full w-full object-cover object-top"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="duo-card mt-2.5 flex flex-col items-center rounded-3xl bg-[#FFFDF7] p-4 text-center">
                        <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-[#EEF6E3]">
                          <FrogSticker
                            name={quizTarget.sticker}
                            size={76}
                            className="animate-frog-bounce"
                          />
                        </div>
                        <p className="mt-2.5 text-xs font-extrabold text-[#4E5E3E]">
                          ✋{' '}
                          {signSystem === 'thsl'
                            ? quizTarget.thsl.handshape
                            : quizTarget.isl.handshape}
                        </p>
                      </div>
                    )}

                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      {quizOptions.map((opt) => {
                        const selected = quizChoice === opt.id;
                        const isWrongSelected = selected && quizStatus === 'wrong';
                        const isCorrectSelected = selected && quizStatus === 'correct';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playTap();
                              setQuizChoice(opt.id);
                              setQuizStatus('idle');
                            }}
                            className={`flex min-h-[68px] items-center justify-center rounded-2xl border-2 px-3 py-4 text-center transition active:scale-95 ${
                              isWrongSelected
                                ? 'border-[#E0525E] bg-[#FCE8E7] text-[#9E2430]'
                                : isCorrectSelected
                                  ? 'border-[#659E2F] bg-[#E8F6D5] text-[#355A12]'
                                  : selected
                                    ? 'border-[#95C459] bg-[#F1F9E4] text-[#2C3424]'
                                    : 'border-[#E4ECD8] bg-white text-[#2C3424]'
                            }`}
                          >
                            <span className="text-base font-black">
                              {isWrongSelected ? '✕ ' : isCorrectSelected ? '✓ ' : ''}
                              {signSystem === 'thsl'
                                ? opt.wordTh.split(' / ')[0]
                                : opt.wordEn.split(' / ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    {quizStatus === 'correct' ? (
                      <div className="rounded-3xl bg-[#ECF7DC] p-4">
                        <div className="flex items-center gap-2 text-base font-black text-[#4F781E]">
                          <Star className="h-5 w-5 fill-[#95C459] text-[#6E9938]" />
                          ถูกต้อง!
                        </div>
                        <button
                          type="button"
                          onClick={handleNextAfterQuiz}
                          className="duo-btn-green mt-3 w-full rounded-2xl py-3.5 text-base font-black"
                        >
                          {isReceptiveMode && stepIdx < activeSigns.length - 1
                            ? 'ข้อถัดไป →'
                            : 'รับรางวัล'}
                        </button>
                      </div>
                    ) : quizStatus === 'wrong' ? (
                      <div className="rounded-3xl bg-[#FCE8E7] p-4">
                        <div className="text-sm font-black text-[#9E3B44]">ลองใหม่อีกที 🐸</div>
                        <button
                          type="button"
                          onClick={() => setQuizStatus('idle')}
                          className="duo-btn-pink mt-2.5 w-full rounded-2xl py-3 text-sm font-black"
                        >
                          ลองใหม่
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!quizChoice}
                        onClick={handleCheckQuiz}
                        className="duo-btn-green w-full rounded-2xl py-3.5 text-base font-black disabled:opacity-40"
                      >
                        ตรวจ
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                currentSign && (
                  <div className="flex flex-1 flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-[#F2F6EC] px-3 py-1 text-xs font-black text-[#566349]">
                          {activeLesson.code} • {activeLesson.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSlowMode((s) => !s)}
                            className={`rounded-2xl px-2.5 py-1.5 text-xs font-black ${
                              slowMode
                                ? 'bg-[#FDE8A6] text-[#6B4C08]'
                                : 'bg-[#F0F5E8] text-[#566349]'
                            }`}
                          >
                            🐢 {slowMode ? '0.5x' : '1x'}
                          </button>
                          <button
                            type="button"
                            onClick={() => speakSign(currentSign)}
                            className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#FCE8E7] text-[#8F2E37]"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mx-auto mt-3 aspect-square w-full max-w-[270px] overflow-hidden rounded-3xl border-2 border-[#E4ECD8] bg-[#8E938F]">
                        {signSystem === 'thsl' && currentSign.thsl.videoUrl ? (
                          <video
                            ref={videoRef}
                            key={currentSign.thsl.videoUrl}
                            src={currentSign.thsl.videoUrl}
                            controls
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4FAE8] to-[#FCE8E7]">
                            <FrogSticker
                              name={currentSign.sticker}
                              size={88}
                              className="animate-frog-bounce"
                            />
                            <Play className="mt-2 h-5 w-5 text-[#95C459]" />
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-center gap-2">
                        <FrogSticker name={currentSign.sticker} size={36} />
                        <h3 className="text-2xl font-black text-[#2C3424]">
                          {signSystem === 'thsl' ? currentSign.wordTh : currentSign.wordEn}
                        </h3>
                      </div>

                      <div className="mt-3 rounded-2xl bg-[#FFF8DC] px-4 py-3 text-center text-xs font-extrabold text-[#6B4C08]">
                        💡{' '}
                        {signSystem === 'thsl'
                          ? currentSign.thsl.memoryTip
                          : currentSign.isl.memoryTip}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      {activeLesson.mode === 'dialogue' && (
                        <button
                          type="button"
                          onClick={() => {
                            const id = currentSign.id;
                            setActiveLesson(null);
                            onGoToCamera(id);
                          }}
                          className="duo-btn-pink flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black"
                        >
                          <Camera className="h-4 w-4" />
                          <span>ลองโต้ตอบผ่านกล้อง</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setStepIdx((i) => i + 1)}
                        className="duo-btn-green w-full rounded-2xl py-3.5 text-base font-black"
                      >
                        {stepIdx === activeSigns.length - 1 ? 'ควิซ ⚡' : 'ต่อไป →'}
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
