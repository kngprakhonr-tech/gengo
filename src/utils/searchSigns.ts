import { SignCategory, SignEntry, SignSystem } from '../types/sign';
import { getVideoCountForSystem, resolveSignMedia } from './signMedia';

export type DictionaryScope = 'all' | 'saved' | 'recent';

export type DictionaryEmptyReason =
  | null
  | 'unavailable-media'
  | 'no-saved'
  | 'no-recent'
  | 'no-matches';

export interface DictionaryFilterInput {
  query: string;
  category: SignCategory | 'all';
  system: SignSystem;
  videoOnly: boolean;
  scope: DictionaryScope;
  savedKeys: string[];
  recentKeys: string[];
}

export interface DictionaryFilterResult {
  items: SignEntry[];
  hasAnyVideoInSystem: boolean;
  videoCountInSystem: number;
  emptyReason: DictionaryEmptyReason;
}

export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('th');
}

export function makeSignKey(system: SignSystem, signId: string): string {
  return `${system}:${signId}`;
}

export function filterSigns(
  entries: SignEntry[],
  opts: DictionaryFilterInput
): DictionaryFilterResult {
  const videoCountInSystem = getVideoCountForSystem(entries, opts.system);
  const hasAnyVideoInSystem = videoCountInSystem > 0;

  const q = normalizeSearchText(opts.query);
  const savedSet = new Set(opts.savedKeys);
  const recentSet = new Set(opts.recentKeys);
  const recentRank = new Map<string, number>();
  opts.recentKeys.forEach((k, idx) => recentRank.set(k, idx));

  let items = entries.filter((entry) => {
    if (opts.category !== 'all' && entry.category !== opts.category) {
      return false;
    }

    const scopedKey = makeSignKey(opts.system, entry.id);
    if (opts.scope === 'saved' && !savedSet.has(scopedKey)) {
      return false;
    }
    if (opts.scope === 'recent' && !recentSet.has(scopedKey)) {
      return false;
    }

    if (opts.videoOnly) {
      const media = resolveSignMedia(entry, opts.system);
      if (!media.hasVideo) return false;
    }

    if (q) {
      const haystack = [
        normalizeSearchText(entry.wordTh),
        normalizeSearchText(entry.wordEn),
        normalizeSearchText(entry.phoneticTh),
      ];
      if (!haystack.some((h) => h.includes(q))) {
        return false;
      }
    }

    return true;
  });

  if (opts.scope === 'recent') {
    items = [...items].sort((a, b) => {
      const ra = recentRank.get(makeSignKey(opts.system, a.id)) ?? Number.MAX_SAFE_INTEGER;
      const rb = recentRank.get(makeSignKey(opts.system, b.id)) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }

  let emptyReason: DictionaryEmptyReason = null;
  if (items.length === 0) {
    if (opts.videoOnly && !hasAnyVideoInSystem) {
      emptyReason = 'unavailable-media';
    } else if (opts.scope === 'saved' && !q && opts.category === 'all' && !opts.videoOnly) {
      emptyReason = 'no-saved';
    } else if (opts.scope === 'recent' && !q && opts.category === 'all' && !opts.videoOnly) {
      emptyReason = 'no-recent';
    } else {
      emptyReason = 'no-matches';
    }
  }

  return {
    items,
    hasAnyVideoInSystem,
    videoCountInSystem,
    emptyReason,
  };
}
