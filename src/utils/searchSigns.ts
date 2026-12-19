import { SignCategory, SignEntry, SignSystem } from '../types/sign';
import { getVideoCountForSystem, resolveSignMedia } from './signMedia';

export type DictionaryScope = 'all' | 'saved' | 'recent';

export type DictionaryEmptyReason =
  | null
  | 'unavailable-media'
  | 'no-saved'
  | 'no-recent'
  | 'hidden-by-video-filter'
  | 'hidden-by-category-filter'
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
  itemsBeforeVideoFilter: SignEntry[];
  hiddenByVideoItems: SignEntry[];
  exactHiddenByVideoMatch: SignEntry | null;
  matchesInScopeWithoutCategoryCount: number;
  scopeTotalCount: number;
  videoCountInScopeAndCategory: number;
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

export function isExactSignMatch(
  entry: SignEntry,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return false;
  const candidates = new Set<string>([
    normalizeSearchText(entry.wordTh),
    normalizeSearchText(entry.wordEn),
    normalizeSearchText(entry.phoneticTh),
  ]);
  for (const part of entry.wordTh.split('/')) {
    const n = normalizeSearchText(part);
    if (n) candidates.add(n);
  }
  for (const part of entry.wordEn.split('/')) {
    const n = normalizeSearchText(part);
    if (n) candidates.add(n);
  }
  return candidates.has(normalizedQuery);
}

function matchesQuery(entry: SignEntry, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    normalizeSearchText(entry.wordTh),
    normalizeSearchText(entry.wordEn),
    normalizeSearchText(entry.phoneticTh),
  ];
  return haystack.some((h) => h.includes(normalizedQuery));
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

  // 1. Scope filtering (never silently broaden saved or recent)
  let scopeEntries = entries.filter((entry) => {
    const scopedKey = makeSignKey(opts.system, entry.id);
    if (opts.scope === 'saved') return savedSet.has(scopedKey);
    if (opts.scope === 'recent') return recentSet.has(scopedKey);
    return true;
  });

  if (opts.scope === 'recent') {
    scopeEntries = [...scopeEntries].sort((a, b) => {
      const ra = recentRank.get(makeSignKey(opts.system, a.id)) ?? Number.MAX_SAFE_INTEGER;
      const rb = recentRank.get(makeSignKey(opts.system, b.id)) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }

  const scopeTotalCount = scopeEntries.length;

  // 2. Scope + query count before category filter (for cross-category recovery)
  const matchesInScopeWithoutCategoryCount = scopeEntries.filter((entry) =>
    matchesQuery(entry, q)
  ).length;

  // 3. Category filter within scope
  const scopeCatEntries =
    opts.category === 'all'
      ? scopeEntries
      : scopeEntries.filter((entry) => entry.category === opts.category);

  let videoCountInScopeAndCategory = 0;
  for (const entry of scopeCatEntries) {
    if (resolveSignMedia(entry, opts.system).hasVideo) {
      videoCountInScopeAndCategory += 1;
    }
  }

  // 4. Query matches BEFORE video filtering
  const itemsBeforeVideoFilter = scopeCatEntries.filter((entry) =>
    matchesQuery(entry, q)
  );

  // 5. Partition by videoOnly
  const items: SignEntry[] = [];
  const hiddenByVideoItems: SignEntry[] = [];
  for (const entry of itemsBeforeVideoFilter) {
    if (opts.videoOnly && !resolveSignMedia(entry, opts.system).hasVideo) {
      hiddenByVideoItems.push(entry);
    } else {
      items.push(entry);
    }
  }

  // 6. Exact match hidden by video filter (prioritized for one-action recovery)
  const exactHiddenByVideoMatch = q
    ? hiddenByVideoItems.find((e) => isExactSignMatch(e, q)) ?? null
    : null;

  // 7. Unambiguous empty reason
  let emptyReason: DictionaryEmptyReason = null;
  if (items.length === 0) {
    if (opts.videoOnly && !hasAnyVideoInSystem) {
      emptyReason = 'unavailable-media';
    } else if (opts.scope === 'saved' && scopeTotalCount === 0) {
      emptyReason = 'no-saved';
    } else if (opts.scope === 'recent' && scopeTotalCount === 0) {
      emptyReason = 'no-recent';
    } else if (opts.videoOnly && hiddenByVideoItems.length > 0) {
      emptyReason = 'hidden-by-video-filter';
    } else if (opts.category !== 'all' && matchesInScopeWithoutCategoryCount > 0) {
      emptyReason = 'hidden-by-category-filter';
    } else {
      emptyReason = 'no-matches';
    }
  }

  return {
    items,
    itemsBeforeVideoFilter,
    hiddenByVideoItems,
    exactHiddenByVideoMatch,
    matchesInScopeWithoutCategoryCount,
    scopeTotalCount,
    videoCountInScopeAndCategory,
    hasAnyVideoInSystem,
    videoCountInSystem,
    emptyReason,
  };
}
