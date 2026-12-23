import { SIGN_ENTRIES } from './signData';
import { SignEntry, SignProvenance } from '../types/sign';

export type QaFixtureMode = 'approved-synthetic' | 'mixed-synthetic';

function buildSyntheticApprovedProvenance(
  baseSourceUrl?: string,
  baseEntryId?: string | null
): Partial<SignProvenance> {
  return {
    targetLanguage: 'thsl',
    variant: 'Standard Bangkok (synthetic fixture)',
    sourceName: 'Synthetic QA Fixture',
    sourceUrl: baseSourceUrl ?? 'https://example.invalid/synthetic-qa',
    sourceEntryId: baseEntryId ?? 'SYN-QA',
    attribution: 'Synthetic test fixture — not real Deaf educator approval',
    reviewerRole: 'deaf-educator',
    reviewDecision: 'approved',
    reviewDate: '2026-12-01',
    reviewNotes: 'Approved strictly inside isolated automated QA fixture.',
    mediaRightsStatus: 'cleared',
    allowedUse: ['instructional-assessment', 'reference-preview'],
    cueTimings: [],
    syntheticFixture: true,
  };
}

/**
 * Clones SIGN_ENTRIES in memory and attaches synthetic approval metadata ONLY to
 * the 12 clip-backed ThSL entries (never mutating real SIGN_ENTRIES).
 * Also attaches a synthetic ASL counterpart fixture on `hello` to test reviewed-counterpart
 * comparison without fabricating real-world claims.
 */
export function createApprovedSyntheticCatalog(
  base: readonly SignEntry[] = SIGN_ENTRIES
): SignEntry[] {
  return base.map((entry) => {
    const hasThslClip = Boolean(entry.thsl.videoUrl?.trim());
    const nextThsl = hasThslClip
      ? {
          ...entry.thsl,
          provenance: buildSyntheticApprovedProvenance(
            entry.thsl.sourcePageUrl,
            entry.thsl.sourcePageUrl?.match(/th-sl\.com\/(\d+)/i)?.[1]
              ? `TH-SL #${entry.thsl.sourcePageUrl.match(/th-sl\.com\/(\d+)/i)![1]}`
              : 'SYN-THSL'
          ),
        }
      : { ...entry.thsl };

    const nextIsl =
      entry.id === 'hello'
        ? {
            ...entry.isl,
            videoUrl: entry.thsl.videoUrl,
            sourcePageUrl: 'https://example.invalid/synthetic-asl-hello',
            provenance: {
              ...buildSyntheticApprovedProvenance(
                'https://example.invalid/synthetic-asl-hello',
                'SYN-ASL-HELLO'
              ),
              targetLanguage: 'asl' as const,
              variant: 'Synthetic QA counterpart fixture',
            },
          }
        : { ...entry.isl };

    return {
      ...entry,
      thsl: nextThsl,
      isl: nextIsl,
    };
  });
}

/**
 * Mixed fixture: only hello, thank-you, and eat are synthetically approved;
 * good-job, sorry, water, and all other entries remain pending.
 */
export function createMixedSyntheticCatalog(
  base: readonly SignEntry[] = SIGN_ENTRIES
): SignEntry[] {
  const approvedIds = new Set(['hello', 'thank-you', 'eat']);
  return base.map((entry) => {
    if (!approvedIds.has(entry.id) || !entry.thsl.videoUrl?.trim()) {
      return { ...entry, thsl: { ...entry.thsl }, isl: { ...entry.isl } };
    }
    return {
      ...entry,
      thsl: {
        ...entry.thsl,
        provenance: buildSyntheticApprovedProvenance(
          entry.thsl.sourcePageUrl,
          entry.thsl.sourcePageUrl?.match(/th-sl\.com\/(\d+)/i)?.[1]
            ? `TH-SL #${entry.thsl.sourcePageUrl.match(/th-sl\.com\/(\d+)/i)![1]}`
            : 'SYN-MIXED'
        ),
      },
      isl: { ...entry.isl },
    };
  });
}

export function isLoopbackHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function resolveLocalQaFixtureFromUrl(): QaFixtureMode | null {
  if (!isLoopbackHost()) return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('fixture');
    if (val === 'approved-synthetic' || val === 'mixed-synthetic') {
      return val;
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveLocalQaSeedFromUrl(): string | undefined {
  if (!isLoopbackHost()) return undefined;
  try {
    const params = new URLSearchParams(window.location.search);
    const seed = params.get('seed')?.trim();
    return seed ? seed : undefined;
  } catch {
    return undefined;
  }
}

export function resolveCatalogForFixtureMode(
  mode: QaFixtureMode | null | undefined,
  explicit?: SignEntry[]
): SignEntry[] {
  if (explicit) return explicit;
  if (mode === 'approved-synthetic') return createApprovedSyntheticCatalog();
  if (mode === 'mixed-synthetic') return createMixedSyntheticCatalog();
  return SIGN_ENTRIES;
}
