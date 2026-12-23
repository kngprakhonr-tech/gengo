import { FrogStickerName } from '../components/FrogSticker';
import { SignEntry, SignSystem } from '../types/sign';
import { resolveSignMedia } from '../utils/signMedia';

export const LEVEL_TITLES_EN: Record<number, string> = {
  1: 'Foundations',
  2: 'Daily Vocabulary',
  3: 'Start Conversation',
  4: 'Sentences & Expression',
  5: 'Real-World Practice',
  6: 'Receptive Practice & Review',
};

export const WORLD_BIOMES_TH: Record<number, string> = {
  1: 'ทุ่งหญ้า',
  2: 'ทะเลทราย',
  3: 'มหาสมุทร',
  4: 'ทุ่งหิมะ',
  5: 'ค่ำคืนดวงดาว',
  6: 'อาทิตย์อัสดง',
};

export const WORLD_BIOMES_EN: Record<number, string> = {
  1: 'Meadow',
  2: 'Desert',
  3: 'Ocean',
  4: 'Snowfield',
  5: 'Starry Night',
  6: 'Sunset',
};

export const LESSON_TITLES_EN: Record<string, string> = {
  '1.1': 'First Greetings & Basics',
  '1.2': 'Thanks & Apologies',
  '1.3': 'Greetings, Thanks, Sorry & Name',
  '1.4': 'Basics Review',
  '2.1': 'Family & People',
  '2.2': 'Food & Drinks',
  '2.3': 'Places & Travel',
  '2.4': 'School & Daily Life',
  '3.1': 'Self Introduction',
  '3.2': 'Food & Help Questions',
  '3.3': 'App Dialogue (1)',
  '3.4': 'App Dialogue (2)',
  '4.1': 'Food & Drinks in Context',
  '4.2': 'Asking for Help & Confirming',
  '4.3': 'Facial Expressions',
  '4.4': 'Needs & Encouragement',
  '5.1': 'Shopping',
  '5.2': 'Getting Around',
  '5.3': 'Storytelling',
  '5.4': 'Open Conversation',
  '6.1': 'Read & Translate Signs',
  '6.2': 'Final Review',
};

export interface SubLessonNode {
  id: string;
  code: string;
  title: string;
  sticker: FrogStickerName;
  signIds: string[];
  /** Text-only or pending reference items kept reachable alongside this lesson without scoring. */
  previewOnlySignIds?: string[];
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

export interface ScenarioPack {
  id: string;
  titleTh: string;
  titleEn: string;
  signIds: string[];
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
        title: 'ขอบคุณ & ขอโทษ',
        sticker: 'laptop',
        signIds: ['thank-you', 'sorry'],
        previewOnlySignIds: ['one-to-five', 'today'],
        xp: 30,
        gems: 10,
        offsetClass: 'min-[380px]:-translate-x-[20px]',
      },
      {
        id: '1.3',
        code: '3/4',
        title: 'ทักทาย ขอบคุณ ขอโทษ & ถามชื่อ',
        sticker: 'heart-beam',
        signIds: ['hello', 'thank-you', 'sorry', 'name'],
        xp: 40,
        gems: 15,
        offsetClass: 'min-[380px]:translate-x-[20px]',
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
        offsetClass: 'min-[380px]:-translate-x-[20px]',
      },
      {
        id: '2.3',
        code: '2.3',
        title: 'สถานที่ & เดินทาง',
        sticker: 'car',
        signIds: ['go-travel', 'help'],
        xp: 45,
        gems: 15,
        offsetClass: 'min-[380px]:translate-x-[20px]',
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
    title: 'เริ่มบทสนทนา',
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
        title: 'ถามเรื่องกินและขอความช่วยเหลือ',
        sticker: 'blep',
        signIds: ['eat', 'help'],
        xp: 45,
        gems: 15,
        offsetClass: 'min-[380px]:-translate-x-[20px]',
      },
      {
        id: '3.3',
        code: '3.3',
        title: 'โต้ตอบแอป (1)',
        sticker: 'angel',
        signIds: ['hello', 'happy'],
        xp: 50,
        gems: 20,
        offsetClass: 'min-[380px]:translate-x-[20px]',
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
    title: 'รูปประโยคและสีหน้า',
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
        title: 'ทบทวนอาหารและเครื่องดื่มในประโยค',
        sticker: 'laptop',
        signIds: ['eat', 'water'],
        xp: 50,
        gems: 20,
        offsetClass: 'translate-x-0',
      },
      {
        id: '4.2',
        code: '4.2',
        title: 'ขอความช่วยเหลือและยืนยันความเข้าใจ',
        sticker: 'blep',
        signIds: ['help', 'understand'],
        xp: 50,
        gems: 20,
        offsetClass: 'min-[380px]:-translate-x-[20px]',
      },
      {
        id: '4.3',
        code: '4.3',
        title: 'สีหน้า & อารมณ์',
        sticker: 'sorry',
        signIds: ['happy', 'sorry', 'love'],
        xp: 55,
        gems: 20,
        offsetClass: 'min-[380px]:translate-x-[20px]',
      },
      {
        id: '4.4',
        code: '4.4',
        title: 'บอกความต้องการและให้กำลังใจ',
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
        offsetClass: 'min-[380px]:-translate-x-[20px]',
      },
      {
        id: '5.3',
        code: '5.3',
        title: 'เล่าเรื่อง',
        sticker: 'guitar',
        signIds: ['family', 'happy', 'love'],
        xp: 60,
        gems: 25,
        offsetClass: 'min-[380px]:translate-x-[20px]',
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
    title: 'ฝึกอ่านท่าและทบทวน',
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
        title: 'ทบทวนรวม',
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

export const SCENARIO_PACKS: ScenarioPack[] = [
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

export function findLessonById(
  lessonId: string
): { level: CurriculumLevel; lesson: SubLessonNode } | null {
  for (const level of CURRICULUM_LEVELS) {
    const lesson = level.lessons.find((l) => l.id === lessonId);
    if (lesson) return { level, lesson };
  }
  return null;
}

export function findNextLesson(
  lessonId: string
): { level: CurriculumLevel; lesson: SubLessonNode } | null {
  let seen = false;
  for (const level of CURRICULUM_LEVELS) {
    for (const lesson of level.lessons) {
      if (seen) return { level, lesson };
      if (lesson.id === lessonId) seen = true;
    }
  }
  return null;
}

export interface LessonTrustSummary {
  total: number;
  withClipCount: number;
  reviewedCount: number;
  pendingCount: number;
  textOnlyCount: number;
  allTextOnly: boolean;
  allPending: boolean;
}

export function summarizeLessonContentTrust(
  node: SubLessonNode,
  signMap: Map<string, SignEntry>,
  system: SignSystem
): LessonTrustSummary {
  let total = 0;
  let withClipCount = 0;
  let reviewedCount = 0;
  let pendingCount = 0;
  let textOnlyCount = 0;

  const seen = new Set<string>();
  for (const id of node.signIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = signMap.get(id);
    if (!entry) continue;
    total += 1;
    const media = resolveSignMedia(entry, system);
    if (media.hasVideo) withClipCount += 1;
    else textOnlyCount += 1;
    if (media.trustLevel === 'reviewed-video') reviewedCount += 1;
    else pendingCount += 1;
  }

  return {
    total,
    withClipCount,
    reviewedCount,
    pendingCount,
    textOnlyCount,
    allTextOnly: total > 0 && withClipCount === 0,
    allPending: total > 0 && reviewedCount === 0,
  };
}

export function findDemonstratedAlternativeLesson(
  excludeLessonId: string,
  signMap: Map<string, SignEntry>,
  system: SignSystem
): { level: CurriculumLevel; lesson: SubLessonNode } | null {
  for (const level of CURRICULUM_LEVELS) {
    for (const lesson of level.lessons) {
      if (lesson.id === excludeLessonId) continue;
      const summary = summarizeLessonContentTrust(lesson, signMap, system);
      if (summary.total > 0 && summary.withClipCount === summary.total) {
        return { level, lesson };
      }
    }
  }
  return null;
}
