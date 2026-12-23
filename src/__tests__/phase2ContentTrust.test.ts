import { describe, expect, it } from 'vitest';
import {
  CURRICULUM_LEVELS,
  findLessonById,
  SCENARIO_PACKS,
} from '../data/curriculum';
import { SIGN_ENTRIES } from '../data/signData';
import {
  createApprovedSyntheticCatalog,
  createMixedSyntheticCatalog,
  resolveLocalQaFixtureFromUrl,
} from '../data/syntheticFixtures';
import {
  createDefaultCompanionState,
} from '../state/companionStore';
import {
  createDefaultLearningState,
  learningStorageKey,
  loadLearningSnapshot,
  migrateLegacyToLearningState,
  saveLearningState,
} from '../state/learningStore';
import { DEFAULT_PROGRESS, PROGRESS_KEY } from '../services/api';
import {
  analyzeLetterBreakdown,
  MAX_LETTER_BREAKDOWN_GROUPS,
} from '../utils/prepareLetters';
import {
  canCompareCounterparts,
  isEligibleForScoredAssessment,
  resolveSignMedia,
  resolveSignProvenance,
} from '../utils/signMedia';

describe('Phase 2.1 — curriculum audit, content trust, letter breakdown, and safe migration', () => {
  it('audits real SIGN_ENTRIES honestly: 60 unique signs, 12 ThSL clip links, 0 ISL videos, 0 reviewed/eligible', () => {
    expect(SIGN_ENTRIES).toHaveLength(60);
    const ids = new Set<string>();
    let thslClips = 0;
    let islClips = 0;
    let eligibleCount = 0;
    let comparableCount = 0;

    for (const entry of SIGN_ENTRIES) {
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);

      const thsl = resolveSignMedia(entry, 'thsl');
      const isl = resolveSignMedia(entry, 'isl');

      if (thsl.hasVideo) {
        thslClips += 1;
        expect(thsl.provenance.reviewDecision).toBe('pending');
        expect(thsl.provenance.mediaRightsStatus).toBe('external-link-only');
        expect(thsl.trustLevel).toBe('external-link-pending');
      } else {
        expect(thsl.trustLevel).toBe('text-only-pending');
      }

      if (isl.hasVideo) islClips += 1;
      expect(isl.provenance.targetLanguage).toBe('unclassified-draft');
      expect(isl.provenance.reviewDecision).toBe('pending');

      if (isEligibleForScoredAssessment(thsl, 'ready')) eligibleCount += 1;
      if (isEligibleForScoredAssessment(isl, 'ready')) eligibleCount += 1;
      if (canCompareCounterparts(entry).allowed) comparableCount += 1;
    }

    expect(thslClips).toBe(12);
    expect(islClips).toBe(0);
    expect(eligibleCount).toBe(0);
    expect(comparableCount).toBe(0);

    // Every lesson and scenario reference resolves cleanly to an existing sign ID
    for (const lvl of CURRICULUM_LEVELS) {
      for (const lesson of lvl.lessons) {
        for (const id of lesson.signIds) {
          expect(ids.has(id)).toBe(true);
        }
        for (const id of lesson.previewOnlySignIds ?? []) {
          expect(ids.has(id)).toBe(true);
        }
      }
    }
    for (const pack of SCENARIO_PACKS) {
      for (const id of pack.signIds) {
        expect(ids.has(id)).toBe(true);
      }
    }
  });

  it('defaults unknown provenance to pending and never infers approval from video presence or playback', () => {
    const sample = SIGN_ENTRIES.find((s) => s.id === 'hello')!;
    const prov = resolveSignProvenance(sample, 'thsl');
    expect(prov.reviewDecision).toBe('pending');
    expect(prov.reviewerRole).toBe('unassigned');
    expect(prov.reviewDate).toBeNull();

    const media = resolveSignMedia(sample, 'thsl');
    expect(media.hasVideo).toBe(true);
    expect(isEligibleForScoredAssessment(media, 'ready')).toBe(false);
    expect(isEligibleForScoredAssessment(media, 'failed')).toBe(false);
    expect(isEligibleForScoredAssessment(media, 'offline')).toBe(false);
  });

  it('keeps synthetic fixtures isolated from real SIGN_ENTRIES and restricts URL fixture override to loopback hosts', () => {
    const realHelloBefore = JSON.stringify(SIGN_ENTRIES.find((s) => s.id === 'hello'));
    const approved = createApprovedSyntheticCatalog();
    const mixed = createMixedSyntheticCatalog();

    // Real catalog must stay untouched byte-for-byte
    expect(JSON.stringify(SIGN_ENTRIES.find((s) => s.id === 'hello'))).toBe(realHelloBefore);
    expect(isEligibleForScoredAssessment(resolveSignMedia(SIGN_ENTRIES[0], 'thsl'), 'ready')).toBe(false);

    // Approved synthetic enables only the 12 clip-backed ThSL entries + synthetic ASL counterpart on hello
    const approvedHello = approved.find((s) => s.id === 'hello')!;
    const approvedTextOnly = approved.find((s) => s.id === 'one-to-five')!;
    expect(isEligibleForScoredAssessment(resolveSignMedia(approvedHello, 'thsl'), 'ready')).toBe(true);
    expect(canCompareCounterparts(approvedHello).allowed).toBe(true);
    expect(isEligibleForScoredAssessment(resolveSignMedia(approvedTextOnly, 'thsl'), 'ready')).toBe(false);

    // Mixed synthetic approves hello, thank-you, eat; keeps good-job pending
    const mixedHello = mixed.find((s) => s.id === 'hello')!;
    const mixedGood = mixed.find((s) => s.id === 'good-job')!;
    expect(isEligibleForScoredAssessment(resolveSignMedia(mixedHello, 'thsl'), 'ready')).toBe(true);
    expect(isEligibleForScoredAssessment(resolveSignMedia(mixedGood, 'thsl'), 'ready')).toBe(false);

    // Non-loopback hostnames must never honor ?fixture=
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { hostname: 'kerosign.example.com', search: '?fixture=approved-synthetic' },
    });
    expect(resolveLocalQaFixtureFromUrl()).toBeNull();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: origLocation,
    });
  });

  it('strips unsupported universal/cross-language and exaggerated memory claims from unreviewed entries', () => {
    const claimRe = /สากล|ทั่วโลก|เหมือนกันทั้ง|\b(?:ISL|ASL|International Sign|universal|worldwide)\b/i;
    for (const entry of SIGN_ENTRIES) {
      const thsl = resolveSignMedia(entry, 'thsl');
      expect(thsl.params.differenceNote).toBeUndefined();
      expect(thsl.params.memoryTip).not.toMatch(claimRe);
      for (const step of thsl.params.steps) {
        expect(step).not.toMatch(claimRe);
      }
      if (entry.thsl.orientation.match(claimRe)) {
        expect(thsl.params.orientation).toBe('รอตรวจทาน / Pending review');
      }
    }
  });

  it('preserves Thai combining marks, flags orphaned marks and emoji, deduplicates unsupported chars, and enforces the 24-group cap', () => {
    const mint = analyzeLetterBreakdown('มินท์');
    expect(mint.items.map((i) => i.ch)).toEqual(['มิ', 'น', 'ท์']);
    expect(mint.unsupportedChars).toEqual([]);
    expect(mint.truncated).toBe(false);

    const chair = analyzeLetterBreakdown('เก้าอี้ Kero 🐸🐸 \u0E49');
    expect(chair.items.map((i) => i.ch)).toContain('ก้');
    expect(chair.items.map((i) => i.ch)).toContain('อี้');
    expect(chair.unsupportedChars).toEqual(['🐸', '\u0E49']);

    const water = analyzeLetterBreakdown('น้ำ');
    expect(water.items.map((i) => i.ch)).toEqual(['น้', 'ำ']);

    const longInput = 'ก'.repeat(30);
    const capped = analyzeLetterBreakdown(longInput);
    expect(MAX_LETTER_BREAKDOWN_GROUPS).toBe(24);
    expect(capped.items).toHaveLength(24);
    expect(capped.totalGroups).toBe(30);
    expect(capped.truncated).toBe(true);
  });

  it('provides clip-backed lessons 1.1 and 1.2 while keeping one-to-five and today reachable as preview-only items', () => {
    const l1 = findLessonById('1.1')!;
    const l2 = findLessonById('1.2')!;
    expect(l1.lesson.signIds).toEqual(['hello', 'good-job']);
    expect(l2.lesson.signIds).toEqual(['thank-you', 'sorry']);
    expect(l2.lesson.title).toBe('ขอบคุณ & ขอโทษ');
    expect(l2.lesson.previewOnlySignIds).toEqual(['one-to-five', 'today']);

    for (const id of [...l1.lesson.signIds, ...l2.lesson.signIds]) {
      const entry = SIGN_ENTRIES.find((s) => s.id === id)!;
      expect(Boolean(entry.thsl.videoUrl?.trim())).toBe(true);
    }
  });

  it('migrates legacy v1 data idempotently without cross-track leakage, fabricated mastery, or touching v1 rollback keys', () => {
    localStorage.clear();
    const legacyProgress = {
      ...DEFAULT_PROGRESS,
      completedLessons: ['1.1', '1.2'],
      claimedChests: [1],
      xp: 180,
      gems: 95,
      hearts: 3,
      streak: 4,
    };
    const legacyCompanion = createDefaultCompanionState();
    legacyCompanion.firstTryCompleted = true;

    localStorage.setItem(PROGRESS_KEY, JSON.stringify(legacyProgress));

    const first = migrateLegacyToLearningState({
      legacyProgress,
      legacyCompanion,
      today: '2026-12-22',
    });
    expect(first.version).toBe(1);
    expect(first.migratedFromLegacy).toBe(true);
    expect(first.legacyCompletedLessons).toEqual(['1.1', '1.2']);
    expect(Object.keys(first.trackLessons.thsl ?? {})).toEqual(['1.1', '1.2']);
    expect(first.trackLessons.thsl?.['1.1'].kind).toBe('legacy-activity');
    // Must NEVER leak into the pending draft track (`isl`)
    expect(first.trackLessons.isl).toBeUndefined();
    expect(first.trackChests.thsl).toEqual([1]);
    expect(first.trackChests.isl).toBeUndefined();
    // Onboarding sign is strictly `guided-onboarding`, never independent mastery
    expect(first.signRecords['thsl:hello'].status).toBe('guided-onboarding');
    expect(first.signRecords['thsl:hello'].independentCount).toBe(0);
    // Other signs must NOT have fabricated mastery
    expect(first.signRecords['thsl:good-job']).toBeUndefined();

    // Idempotent second call returns exact same reference
    const second = migrateLegacyToLearningState({
      legacyProgress,
      legacyCompanion,
      existingLearning: first,
      today: '2026-12-22',
    });
    expect(second).toBe(first);

    // Save + rollback: deleting kerosign_learning_v1:guest leaves legacy v1 key intact
    expect(saveLearningState('guest', first).ok).toBe(true);
    expect(loadLearningSnapshot('guest').status).toBe('ok');
    localStorage.removeItem(learningStorageKey('guest'));
    expect(loadLearningSnapshot('guest').status).toBe('missing');
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY)!).xp).toBe(180);

    // Malformed and future-schema records are protected without crashing
    localStorage.setItem(learningStorageKey('guest'), '{broken-json');
    expect(loadLearningSnapshot('guest').status).toBe('malformed');
    const futurePayload = JSON.stringify({ ...createDefaultLearningState(), version: 99 });
    localStorage.setItem(learningStorageKey('guest'), futurePayload);
    expect(loadLearningSnapshot('guest').status).toBe('future-schema');
    expect(localStorage.getItem(learningStorageKey('guest'))).toBe(futurePayload);
  });
});
