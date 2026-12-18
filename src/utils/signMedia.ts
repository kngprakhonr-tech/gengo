import { SignEntry, SignParameters, SignSystem } from '../types/sign';

export type MediaReviewStatus =
  | 'thsl-linked'
  | 'thsl-text-only'
  | 'isl-linked'
  | 'isl-unverified-text';

export interface ResolvedSignMedia {
  system: SignSystem;
  params: SignParameters;
  videoUrl: string | undefined;
  sourcePageUrl: string | undefined;
  sourceEntryId: string | null;
  hasVideo: boolean;
  reviewStatus: MediaReviewStatus;
}

/**
 * Extracts a numeric entry identifier from a TH-SL source page URL if present.
 */
export function extractSourceEntryId(sourcePageUrl?: string): string | null {
  if (!sourcePageUrl) return null;
  const match = sourcePageUrl.match(/th-sl\.com\/(\d+)/i);
  if (match) return `TH-SL #${match[1]}`;
  return null;
}

/**
 * Resolves sign parameters and media strictly for the requested sign system.
 * Never falls back to another system's video URL when the requested track lacks media.
 */
export function resolveSignMedia(sign: SignEntry, system: SignSystem): ResolvedSignMedia {
  const raw = sign[system];
  // Keep draft comparisons in the source for reviewers, outside learner guidance.
  const unreviewed = /สากล|\b(?:ISL|ASL|International Sign|universal)\b/i;
  const params: SignParameters = {
    ...raw,
    differenceNote: undefined,
    memoryTip: unreviewed.test(raw.memoryTip) ? '' : raw.memoryTip,
    orientation: unreviewed.test(raw.orientation) ? 'รอตรวจทาน / Pending review' : raw.orientation,
  };
  const rawVideo = typeof params.videoUrl === 'string' ? params.videoUrl.trim() : '';
  const videoUrl = rawVideo.length > 0 ? rawVideo : undefined;
  const rawSource = typeof params.sourcePageUrl === 'string' ? params.sourcePageUrl.trim() : '';
  const sourcePageUrl = rawSource.length > 0 ? rawSource : undefined;
  const hasVideo = Boolean(videoUrl);

  let reviewStatus: MediaReviewStatus;
  if (system === 'thsl') {
    reviewStatus = hasVideo ? 'thsl-linked' : 'thsl-text-only';
  } else {
    reviewStatus = hasVideo ? 'isl-linked' : 'isl-unverified-text';
  }

  return {
    system,
    params,
    videoUrl,
    sourcePageUrl,
    sourceEntryId: extractSourceEntryId(sourcePageUrl),
    hasVideo,
    reviewStatus,
  };
}

export function getSignPrimaryLabel(sign: SignEntry, system: SignSystem): string {
  const raw = system === 'isl' ? sign.wordEn : sign.wordTh;
  return raw.split(' / ')[0].trim();
}

export function getSignSecondaryLabel(sign: SignEntry, system: SignSystem): string {
  const raw = system === 'isl' ? sign.wordTh : sign.wordEn;
  return raw.split(' / ')[0].trim();
}

export function getVideoCountForSystem(entries: SignEntry[], system: SignSystem): number {
  let count = 0;
  for (const entry of entries) {
    if (resolveSignMedia(entry, system).hasVideo) {
      count += 1;
    }
  }
  return count;
}
