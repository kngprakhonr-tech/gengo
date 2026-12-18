import { SignEntry, SignSystem } from '../types/sign';
import {
  getSignPrimaryLabel,
  ResolvedSignMedia,
  resolveSignMedia,
} from './signMedia';

export interface QuizClueLine {
  labelTh: string;
  labelEn: string;
  value: string;
}

export interface QuizRound {
  target: SignEntry;
  system: SignSystem;
  media: ResolvedSignMedia;
  options: SignEntry[];
  mode: 'multiple-choice' | 'self-review';
  clueLines: QuizClueLine[];
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function maskAnswerWords(text: string, target: SignEntry): string {
  let result = text;
  const tokens = [
    ...target.wordTh.split('/').map((s) => s.trim()),
    ...target.wordEn.split('/').map((s) => s.trim()),
  ].filter((tok) => tok.length >= 2);

  for (const tok of tokens) {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(escaped, 'gi'), '[…]');
  }
  return result;
}

export function buildSpoilerSafeClues(
  target: SignEntry,
  system: SignSystem
): QuizClueLine[] {
  const params = resolveSignMedia(target, system).params;
  return [
    {
      labelTh: 'รูปมือ',
      labelEn: 'Handshape',
      value: maskAnswerWords(params.handshape, target),
    },
    {
      labelTh: 'ตำแหน่ง',
      labelEn: 'Location',
      value: maskAnswerWords(params.location, target),
    },
    {
      labelTh: 'การเคลื่อนไหว',
      labelEn: 'Movement',
      value: maskAnswerWords(params.movement, target),
    },
    {
      labelTh: 'สีหน้า',
      labelEn: 'Expression',
      value: maskAnswerWords(params.expression, target),
    },
  ];
}

/**
 * Selects quiz targets for a lesson attempt.
 * Receptive lessons evaluate every sign; standard lessons vary the prompt reproducibly by seed.
 */
export function selectQuizTargets(
  lessonSigns: SignEntry[],
  mode: 'learn' | 'dialogue' | 'receptive' | undefined,
  seed: string
): SignEntry[] {
  if (lessonSigns.length === 0) return [];
  if (mode === 'receptive') return lessonSigns;
  const rng = mulberry32(hashSeed(`target:${seed}`));
  const idx = Math.floor(rng() * lessonSigns.length);
  return [lessonSigns[idx]];
}

/**
 * Builds a reproducible quiz round without replacement, preferring same-category distractors
 * and excluding duplicate answer labels. Falls back to unscored self-review when < 2 unique
 * options remain.
 */
export function buildQuizRound(opts: {
  target: SignEntry;
  pool: SignEntry[];
  system: SignSystem;
  seed: string;
  optionCount?: number;
}): QuizRound {
  const { target, pool, system, seed, optionCount = 4 } = opts;
  const media = resolveSignMedia(target, system);
  const clueLines = buildSpoilerSafeClues(target, system);
  const targetLabel = getSignPrimaryLabel(target, system).toLowerCase();

  const seenLabels = new Set<string>([targetLabel]);
  const sameCategory: SignEntry[] = [];
  const otherCategory: SignEntry[] = [];

  for (const entry of pool) {
    if (entry.id === target.id) continue;
    const label = getSignPrimaryLabel(entry, system).toLowerCase();
    if (!label || seenLabels.has(label)) continue;
    if (entry.category === target.category) {
      sameCategory.push(entry);
    } else {
      otherCategory.push(entry);
    }
  }

  const rng = mulberry32(hashSeed(`${system}:${target.id}:${seed}`));
  const orderedCandidates = [
    ...shuffleWithRng(sameCategory, rng),
    ...shuffleWithRng(otherCategory, rng),
  ];

  const distractors: SignEntry[] = [];
  for (const candidate of orderedCandidates) {
    if (distractors.length >= optionCount - 1) break;
    const label = getSignPrimaryLabel(candidate, system).toLowerCase();
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    distractors.push(candidate);
  }

  if (distractors.length === 0) {
    return {
      target,
      system,
      media,
      options: [target],
      mode: 'self-review',
      clueLines,
    };
  }

  const options = shuffleWithRng([target, ...distractors], rng);
  return {
    target,
    system,
    media,
    options,
    mode: 'multiple-choice',
    clueLines,
  };
}
