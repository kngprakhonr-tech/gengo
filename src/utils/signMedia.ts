import {
  AllowedMediaUse,
  ContentTrustLevel,
  EditorialDecision,
  MediaRightsStatus,
  ReviewerRole,
  RuntimeMediaState,
  SignEntry,
  SignParameters,
  SignProvenance,
  SignSystem,
  TargetSignLanguage,
  UiLanguage,
} from '../types/sign';
import { parseLocalDayKey } from './calendar';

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
  provenance: SignProvenance;
  trustLevel: ContentTrustLevel;
  observationNote: string;
}

const UNREVIEWED_CLAIM_RE =
  /สากล|ทั่วโลก|เหมือนกันทั้ง|\b(?:ISL|ASL|International Sign|universal|worldwide)\b/i;

const EXAGGERATED_MEMORY_RE =
  /จำได้ทันที|จำไม่มีวันลืม|เข้าใจทันที|เข้าใจได้ทันที|ใครเห็นก็เข้าใจ|ใช้ได้แทบทั่วโลก|ใช้ได้จริงทุกที่|ทั้งไทยและสากล/i;

/**
 * Extracts a numeric entry identifier from a TH-SL source page URL if present.
 */
export function extractSourceEntryId(sourcePageUrl?: string): string | null {
  if (!sourcePageUrl) return null;
  const match = sourcePageUrl.match(/th-sl\.com\/(\d+)/i);
  if (match) return `TH-SL #${match[1]}`;
  return null;
}

function parseExplicitTargetLanguage(
  raw: unknown
): Exclude<TargetSignLanguage, 'unclassified-draft'> | null {
  if (raw === 'thsl' || raw === 'asl' || raw === 'isl') {
    return raw;
  }
  return null;
}

function normalizeDisplayTargetLanguage(
  raw: unknown,
  system: SignSystem
): TargetSignLanguage {
  if (raw === 'thsl' || raw === 'asl' || raw === 'isl' || raw === 'unclassified-draft') {
    return raw;
  }
  // Treat any non-empty invalid value (e.g. 'xxx') as unclassified instead of inventing a track language.
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return 'unclassified-draft';
  }
  return system === 'thsl' ? 'thsl' : 'unclassified-draft';
}

function normalizeEditorialDecision(raw: EditorialDecision | undefined): EditorialDecision {
  if (raw === 'approved' || raw === 'pending' || raw === 'needs-revision' || raw === 'rejected') {
    return raw;
  }
  // Never infer approval from media presence or playback.
  return 'pending';
}

function normalizeReviewerRole(raw: ReviewerRole | undefined): ReviewerRole {
  if (
    raw === 'deaf-educator' ||
    raw === 'deaf-native-signer' ||
    raw === 'certified-interpreter' ||
    raw === 'linguistic-reviewer' ||
    raw === 'unassigned'
  ) {
    return raw;
  }
  return 'unassigned';
}

function normalizeRightsStatus(
  raw: MediaRightsStatus | undefined,
  hasVideo: boolean
): MediaRightsStatus {
  if (
    raw === 'cleared' ||
    raw === 'external-link-only' ||
    raw === 'pending' ||
    raw === 'restricted' ||
    raw === 'no-media'
  ) {
    return raw;
  }
  return hasVideo ? 'external-link-only' : 'no-media';
}

function normalizeAllowedUse(
  raw: AllowedMediaUse[] | undefined,
  hasVideo: boolean,
  rights: MediaRightsStatus
): AllowedMediaUse[] {
  if (rights === 'restricted') return ['none'];
  // Never infer 'instructional-assessment' from generic cleared rights; preserve explicit arrays as-is (including []).
  if (Array.isArray(raw)) {
    const valid = new Set<AllowedMediaUse>([
      'instructional-assessment',
      'reference-preview',
      'external-link-only',
      'none',
    ]);
    return Array.from(new Set(raw.filter((u): u is AllowedMediaUse => valid.has(u))));
  }
  if (hasVideo) {
    return ['external-link-only', 'reference-preview'];
  }
  return ['reference-preview'];
}

export function isTrackLanguageCompatible(
  system: SignSystem,
  targetLanguage: TargetSignLanguage
): boolean {
  if (system === 'thsl') return targetLanguage === 'thsl';
  return targetLanguage === 'isl' || targetLanguage === 'asl';
}

export function hasQualifiedReviewer(role: ReviewerRole): boolean {
  return (
    role === 'deaf-educator' ||
    role === 'deaf-native-signer' ||
    role === 'certified-interpreter' ||
    role === 'linguistic-reviewer'
  );
}

export function isValidReviewDate(dateStr: string | null): boolean {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  return parseLocalDayKey(dateStr) !== null;
}

export function resolveSignProvenance(
  sign: SignEntry,
  system: SignSystem
): SignProvenance {
  const raw = sign[system];
  const rawVideo = typeof raw.videoUrl === 'string' ? raw.videoUrl.trim() : '';
  const hasVideo = rawVideo.length > 0;
  const rawSource = typeof raw.sourcePageUrl === 'string' ? raw.sourcePageUrl.trim() : '';
  const sourcePageUrl = rawSource.length > 0 ? rawSource : null;
  const sourceEntryId = extractSourceEntryId(sourcePageUrl ?? undefined);
  const meta = raw.provenance ?? {};

  const declaredTargetLanguage = parseExplicitTargetLanguage(meta.targetLanguage);
  const targetLanguage = normalizeDisplayTargetLanguage(meta.targetLanguage, system);
  const reviewDecision = normalizeEditorialDecision(meta.reviewDecision);
  const reviewerRole = normalizeReviewerRole(meta.reviewerRole);
  const mediaRightsStatus = normalizeRightsStatus(meta.mediaRightsStatus, hasVideo);
  const allowedUse = normalizeAllowedUse(
    meta.allowedUse,
    hasVideo,
    mediaRightsStatus
  );

  const sourceName =
    typeof meta.sourceName === 'string' && meta.sourceName.trim()
      ? meta.sourceName.trim()
      : sourceEntryId
        ? 'TH-SL (th-sl.com)'
        : system === 'thsl'
          ? 'KeroSign draft notes'
          : 'Unclassified draft notes';

  return {
    targetLanguage,
    declaredTargetLanguage,
    variant: typeof meta.variant === 'string' && meta.variant.trim() ? meta.variant.trim() : null,
    sourceName,
    sourceUrl:
      typeof meta.sourceUrl === 'string' && meta.sourceUrl.trim()
        ? meta.sourceUrl.trim()
        : sourcePageUrl,
    sourceEntryId: meta.sourceEntryId ?? sourceEntryId,
    attribution:
      typeof meta.attribution === 'string' && meta.attribution.trim()
        ? meta.attribution.trim()
        : sourceEntryId
          ? 'External reference link (th-sl.com) — clearance pending'
          : null,
    reviewerRole,
    reviewDecision,
    reviewDate:
      typeof meta.reviewDate === 'string' && meta.reviewDate.trim()
        ? meta.reviewDate.trim()
        : null,
    reviewNotes:
      typeof meta.reviewNotes === 'string' && meta.reviewNotes.trim()
        ? meta.reviewNotes.trim()
        : null,
    mediaRightsStatus,
    allowedUse,
    cueTimings: Array.isArray(meta.cueTimings) ? meta.cueTimings : [],
    ...(meta.syntheticFixture ? { syntheticFixture: true } : {}),
  };
}

export function getContentTrustLevel(info: {
  system?: SignSystem;
  hasVideo: boolean;
  provenance: SignProvenance;
}): ContentTrustLevel {
  const { system, hasVideo, provenance } = info;
  if (
    provenance.mediaRightsStatus === 'restricted' ||
    provenance.allowedUse.includes('none') ||
    provenance.allowedUse.length === 0
  ) {
    return 'restricted';
  }
  if (!hasVideo) {
    return 'text-only-pending';
  }
  const declared = provenance.declaredTargetLanguage ?? null;
  const trackMatches =
    declared !== null &&
    (system ? isTrackLanguageCompatible(system, declared) : true);
  if (
    provenance.reviewDecision === 'approved' &&
    provenance.mediaRightsStatus === 'cleared' &&
    provenance.allowedUse.includes('instructional-assessment') &&
    hasQualifiedReviewer(provenance.reviewerRole) &&
    isValidReviewDate(provenance.reviewDate) &&
    trackMatches
  ) {
    return 'reviewed-video';
  }
  return 'external-link-pending';
}

export function isEligibleForScoredAssessment(
  resolved: ResolvedSignMedia,
  runtimeState: RuntimeMediaState = 'ready'
): boolean {
  if (
    runtimeState === 'failed' ||
    runtimeState === 'offline' ||
    runtimeState === 'unavailable'
  ) {
    return false;
  }
  return resolved.trustLevel === 'reviewed-video' && resolved.hasVideo;
}

export function isEligibleForPreview(resolved: ResolvedSignMedia): boolean {
  if (resolved.trustLevel === 'restricted' || resolved.trustLevel === 'unavailable') {
    return false;
  }
  return true;
}

export interface CounterpartComparisonEligibility {
  allowed: boolean;
  reason:
    | 'ok'
    | 'primary-unreviewed'
    | 'counterpart-unreviewed'
    | 'missing-counterpart-language';
}

/**
 * Only allows side-by-side / stacked counterpart comparison when BOTH tracks are
 * independently reviewed, cleared with video, and assigned a verified target language.
 */
export function canCompareCounterparts(sign: SignEntry): CounterpartComparisonEligibility {
  const primary = resolveSignMedia(sign, 'thsl');
  const counterpart = resolveSignMedia(sign, 'isl');

  if (
    !counterpart.provenance.declaredTargetLanguage ||
    !primary.provenance.declaredTargetLanguage
  ) {
    return { allowed: false, reason: 'missing-counterpart-language' };
  }
  if (!isEligibleForScoredAssessment(primary, 'ready')) {
    return { allowed: false, reason: 'primary-unreviewed' };
  }
  if (!isEligibleForScoredAssessment(counterpart, 'ready')) {
    return { allowed: false, reason: 'counterpart-unreviewed' };
  }
  return { allowed: true, reason: 'ok' };
}

export function getTargetLanguageLabel(
  resolved: ResolvedSignMedia,
  uiLanguage: UiLanguage
): string {
  const lang = resolved.provenance.targetLanguage;
  if (lang === 'thsl') {
    return uiLanguage === 'en' ? 'Thai Sign Language (ThSL)' : 'ภาษามือไทย (ThSL)';
  }
  if (lang === 'asl') {
    return uiLanguage === 'en' ? 'American Sign Language (ASL)' : 'ภาษามืออเมริกัน (ASL)';
  }
  if (lang === 'isl') {
    return uiLanguage === 'en' ? 'International Sign (IS)' : 'ภาษามือสากล (IS)';
  }
  return uiLanguage === 'en'
    ? 'Unclassified draft notes (pending review)'
    : 'บันทึกร่างยังไม่จำแนกภาษา (รอตรวจทาน)';
}

export function getContentTrustBadgeText(
  resolved: ResolvedSignMedia,
  uiLanguage: UiLanguage
): string {
  if (resolved.trustLevel === 'reviewed-video') {
    const src = resolved.provenance.syntheticFixture
      ? uiLanguage === 'en'
        ? 'Synthetic QA'
        : 'ข้อมูลจำลองทดสอบ'
      : resolved.provenance.sourceName;
    const datePart = resolved.provenance.reviewDate ? ` · ${resolved.provenance.reviewDate}` : '';
    return uiLanguage === 'en'
      ? `Reviewed · ${src}${datePart}`
      : `ผ่านการตรวจทานแล้ว · ${src}${datePart}`;
  }
  if (resolved.trustLevel === 'external-link-pending') {
    return uiLanguage === 'en'
      ? 'External clip · Pending review'
      : 'ลิงก์คลิปภายนอก · รอตรวจทาน';
  }
  if (resolved.trustLevel === 'restricted') {
    return uiLanguage === 'en' ? 'Restricted · Unavailable' : 'จำกัดสิทธิ์ · ดูประกอบไม่ได้';
  }
  return uiLanguage === 'en'
    ? 'Text guide · No clip · Pending review'
    : 'คำอธิบายท่า · ยังไม่มีคลิป · รอตรวจทาน';
}

function sanitizeSteps(steps: string[], isApproved: boolean): string[] {
  if (isApproved) return steps;
  return steps.filter((step) => !UNREVIEWED_CLAIM_RE.test(step));
}

/**
 * Resolves sign parameters, media, and provenance strictly for the requested sign system.
 * Never falls back to another system's video URL when the requested track lacks media.
 */
export function resolveSignMedia(sign: SignEntry, system: SignSystem): ResolvedSignMedia {
  const raw = sign[system];
  const provenance = resolveSignProvenance(sign, system);
  const isApproved = provenance.reviewDecision === 'approved';
  const rawVideo = typeof raw.videoUrl === 'string' ? raw.videoUrl.trim() : '';
  const videoUrl = rawVideo.length > 0 ? rawVideo : undefined;
  const rawSource = typeof raw.sourcePageUrl === 'string' ? raw.sourcePageUrl.trim() : '';
  const sourcePageUrl = rawSource.length > 0 ? rawSource : undefined;
  const hasVideo = Boolean(videoUrl);

  const trustLevel = getContentTrustLevel({ system, hasVideo, provenance });
  const isRestricted = trustLevel === 'restricted';
  const safeVideoUrl = isRestricted ? undefined : videoUrl;
  const safeSourcePageUrl = isRestricted ? undefined : sourcePageUrl;
  const safeHasVideo = isRestricted ? false : hasVideo;

  const sanitizedTip = isRestricted
    ? ''
    : isApproved
      ? raw.memoryTip
      : UNREVIEWED_CLAIM_RE.test(raw.memoryTip) || EXAGGERATED_MEMORY_RE.test(raw.memoryTip)
        ? ''
        : raw.memoryTip;

  const params: SignParameters = {
    ...raw,
    videoUrl: safeVideoUrl,
    sourcePageUrl: safeSourcePageUrl,
    differenceNote: isRestricted ? undefined : isApproved ? raw.differenceNote : undefined,
    memoryTip: sanitizedTip,
    orientation:
      !isApproved && UNREVIEWED_CLAIM_RE.test(raw.orientation)
        ? 'รอตรวจทาน / Pending review'
        : raw.orientation,
    steps: isRestricted ? [] : sanitizeSteps(raw.steps, isApproved),
    provenance,
  };

  let reviewStatus: MediaReviewStatus;
  if (system === 'thsl') {
    reviewStatus = safeHasVideo ? 'thsl-linked' : 'thsl-text-only';
  } else {
    reviewStatus = safeHasVideo ? 'isl-linked' : 'isl-unverified-text';
  }

  const observationNote = isRestricted
    ? ''
    : isApproved
      ? raw.memoryTip
      : sanitizedTip ||
        `สังเกตรูปมือ: ${raw.handshape} · การเคลื่อนไหว: ${raw.movement}`;

  return {
    system,
    params,
    videoUrl: safeVideoUrl,
    sourcePageUrl: safeSourcePageUrl,
    sourceEntryId: isRestricted ? null : provenance.sourceEntryId ?? extractSourceEntryId(safeSourcePageUrl),
    hasVideo: safeHasVideo,
    reviewStatus,
    provenance,
    trustLevel,
    observationNote,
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
