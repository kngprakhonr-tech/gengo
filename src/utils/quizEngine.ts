import { SignEntry, SignSystem } from '../types/sign';
import {
  isEligibleForScoredAssessment,
  getSignPrimaryLabel,
  ResolvedSignMedia,
  resolveSignMedia,
} from './signMedia';

export type DeferralReason =
  | 'pending-review'
  | 'missing-media'
  | 'media-failed'
  | 'insufficient-choices'
  | 'catalog-removed'
  | 'user-deferred'
  | 'retry-cap-reached';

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
  scoredEligible: boolean;
  ineligibilityReason: DeferralReason | null;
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

export function shuffleWithSeed<T>(items: readonly T[], seed: string): T[] {
  const rng = mulberry32(hashSeed(seed));
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const ENGLISH_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'you',
  'are',
  'not',
  'with',
  'from',
  'that',
  'this',
  'into',
  'your',
  'have',
]);

function maskAnswerWords(text: string, target: SignEntry): string {
  let result = text;
  const rawTokens: string[] = [
    ...target.wordTh.split(/[–/]/).map((s) => s.trim()),
    ...target.wordEn.split(/[–/]/).map((s) => s.trim()),
  ];

  for (const enPhrase of target.wordEn.split(/[–/]/)) {
    for (const word of enPhrase.split(/[^A-Za-z0-9]+/)) {
      const w = word.trim();
      if (w.length >= 4 && !ENGLISH_STOPWORDS.has(w.toLowerCase())) {
        rawTokens.push(w);
      }
    }
  }

  if (target.phoneticTh) {
    const cleanPhonetic = target.phoneticTh.trim();
    rawTokens.push(cleanPhonetic);
    rawTokens.push(cleanPhonetic.replace(/-/g, ''));
    for (const part of cleanPhonetic.split('-')) {
      const p = part.trim();
      if (p.length >= 2) rawTokens.push(p);
    }
  }

  // Sort longest-first so full phrases are masked before substrings
  const uniqueTokens = Array.from(
    new Set(rawTokens.filter((tok) => tok.length >= 2))
  ).sort((a, b) => b.length - a.length);

  for (const tok of uniqueTokens) {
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
 * Selects ALL distinct quiz targets for a lesson attempt in deterministic order.
 * Receptive lessons keep curriculum order; standard/dialogue lessons shuffle reproducibly
 * by seed so order varies across attempts without ever dropping a sign.
 */
export function selectQuizTargets(
  lessonSigns: SignEntry[],
  mode: 'learn' | 'dialogue' | 'receptive' | undefined,
  seed: string
): SignEntry[] {
  if (lessonSigns.length === 0) return [];
  const seen = new Set<string>();
  const distinct: SignEntry[] = [];
  for (const entry of lessonSigns) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    distinct.push(entry);
  }
  if (mode === 'receptive') return distinct;
  return shuffleWithSeed(distinct, `targets:${seed}`);
}

export interface PartitionedTargets {
  eligibleTargets: SignEntry[];
  deferredItems: { sign: SignEntry; reason: DeferralReason }[];
}

/**
 * Splits a lesson's distinct signs into scored-eligible quiz targets vs explicitly
 * deferred items based on content trust, media availability, and choice availability.
 */
export function partitionLessonTargets(opts: {
  signs: SignEntry[];
  catalog: SignEntry[];
  system: SignSystem;
  mode: 'learn' | 'dialogue' | 'receptive' | undefined;
  seed: string;
  optionCount?: number;
}): PartitionedTargets {
  const { signs, catalog, system, mode, seed, optionCount = 4 } = opts;
  const ordered = selectQuizTargets(signs, mode, seed);
  const eligibleTargets: SignEntry[] = [];
  const deferredItems: { sign: SignEntry; reason: DeferralReason }[] = [];

  for (const sign of ordered) {
    const media = resolveSignMedia(sign, system);
    if (!media.hasVideo) {
      deferredItems.push({ sign, reason: 'missing-media' });
      continue;
    }
    if (!isEligibleForScoredAssessment(media, 'ready')) {
      deferredItems.push({ sign, reason: 'pending-review' });
      continue;
    }
    const round = buildQuizRound({
      target: sign,
      pool: catalog,
      system,
      seed: `${seed}:${sign.id}:check`,
      optionCount,
    });
    if (round.mode !== 'multiple-choice' || round.options.length < 2) {
      deferredItems.push({ sign, reason: 'insufficient-choices' });
      continue;
    }
    eligibleTargets.push(sign);
  }

  return { eligibleTargets, deferredItems };
}

/**
 * Builds a reproducible quiz round without replacement, preferring same-category distractors
 * and excluding duplicate answer labels. Falls back to unscored self-review when < 2 unique
 * options remain, and reports eligibility accurately via scoredEligible/ineligibilityReason.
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

  let ineligibilityReason: DeferralReason | null = null;
  if (!media.hasVideo) {
    ineligibilityReason = 'missing-media';
  } else if (!isEligibleForScoredAssessment(media, 'ready')) {
    ineligibilityReason = 'pending-review';
  }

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
      scoredEligible: false,
      ineligibilityReason: ineligibilityReason ?? 'insufficient-choices',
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
    scoredEligible: ineligibilityReason === null,
    ineligibilityReason,
    clueLines,
  };
}
