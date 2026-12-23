import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { SignStage } from '../components/SignStage';
import { SIGN_ENTRIES } from '../data/signData';
import { createApprovedSyntheticCatalog } from '../data/syntheticFixtures';
import { DEFAULT_PROGRESS, PROGRESS_KEY } from '../services/api';
import {
  companionStorageKey,
  createDefaultCompanionState,
  loadCompanionSnapshot,
  saveCompanionState,
} from '../state/companionStore';
import {
  createDefaultLearningState,
  createResetLearningState,
  learningStorageKey,
  loadLearningSnapshot,
  migrateLegacyToLearningState,
  saveLearningState,
  settleCompletedSession,
} from '../state/learningStore';
import {
  advanceAfterQuiz,
  advanceObservation,
  createLearningSession,
  deferCurrentTarget,
  getActiveObserveSignId,
  getActiveQuizTargetId,
  getNextStepAfterCorrect,
  queueCurrentForRetry,
  resumeLearningSession,
  selectQuizOption,
  serializeAttemptCheckpoint,
  setQuizMediaState,
  submitQuizAnswer,
} from '../utils/learningSession';
import {
  canCompareCounterparts,
  isEligibleForScoredAssessment,
  resolveSignMedia,
} from '../utils/signMedia';
import { setStorageNamespaceOverride } from '../utils/storageSafety';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function clickBtn(text: string, root: ParentNode = document) {
  const btn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent?.includes(text)
  );
  if (!btn) throw new Error(`Button containing "${text}" not found`);
  await act(async () => {
    btn.click();
  });
  return btn;
}

async function waitForText(text: string, root: ParentNode = document, tries = 25) {
  for (let i = 0; i < tries; i += 1) {
    if (root.textContent?.includes(text)) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
}

function makeFullEligibleMeta(targetLanguage: 'thsl' | 'asl' | 'isl') {
  return {
    targetLanguage,
    reviewDecision: 'approved' as const,
    mediaRightsStatus: 'cleared' as const,
    reviewerRole: 'deaf-educator' as const,
    reviewDate: '2026-12-11',
    allowedUse: ['instructional-assessment' as const, 'reference-preview' as const],
    syntheticFixture: true,
  };
}

describe('Phase 2 Codex Round 2 Regressions (review-20261223-0940)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    setStorageNamespaceOverride(null);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    setStorageNamespaceOverride(null);
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  // ── R1: Reload before entering retry phase ──────────────────────────────────
  it('R1: enters retry phase cleanly after reloading before tapping retry (both target orders, single receipt, no duplicate B)', () => {
    const approved = createApprovedSyntheticCatalog();

    for (const seed of ['r1-order-1', 'r1-order-2', 'qa-pw-1']) {
      let s = createLearningSession({
        attemptSeed: seed,
        kind: 'lesson',
        system: 'thsl',
        catalog: approved,
        signIds: ['hello', 'good-job'],
        lessonId: '1.1',
        levelNum: 1,
      });
      s = advanceObservation(s);
      s = advanceObservation(s);
      const a = s.eligibleTargetIds[0];
      const b = s.eligibleTargetIds[1];
      const wrongA = a === 'hello' ? 'sorry' : 'thank-you';

      // Wrong A -> queue -> correct B (stay on feedback before tapping retry)
      s = setQuizMediaState(s, { targetId: a, system: 'thsl', status: 'ready' });
      s = selectQuizOption(s, wrongA);
      s = submitQuizAnswer(s, a);
      s = queueCurrentForRetry(s);
      s = setQuizMediaState(s, { targetId: b, system: 'thsl', status: 'ready' });
      s = selectQuizOption(s, b);
      s = submitQuizAnswer(s, b);
      expect(s.phase).toBe('quiz');
      expect(s.retryQueue).toEqual([a]);
      expect(s.resolvedIds).toEqual([b]);
      expect(getNextStepAfterCorrect(s)).toBe('enter-retry');

      // Reload / close+reopen BEFORE tapping ทวนคำที่เก็บไว้
      const cp = serializeAttemptCheckpoint(s);
      const resumed = resumeLearningSession(cp, { catalog: approved, system: 'thsl' })!;
      expect(resumed).not.toBeNull();
      expect(resumed.phase).toBe('retry');
      expect(getActiveQuizTargetId(resumed)).toBe(a);
      expect(resumed.retryQueue).toEqual([a]);
      expect(resumed.roundMediaStatus).toBe('loading');

      // Answer A correctly -> MUST finish immediately (no duplicate B!)
      let r = setQuizMediaState(resumed, { targetId: a, system: 'thsl', status: 'ready' });
      r = selectQuizOption(r, a);
      r = submitQuizAnswer(r, a);
      expect(r.roundStatus).toBe('correct');
      expect(getNextStepAfterCorrect(r)).toBe('finish');
      // Duplicate submit guard still blocks re-submitting already-resolved targets
      expect(submitQuizAnswer(r, a)).toBe(r);
      expect(submitQuizAnswer(r, b)).toBe(r);

      const finished = advanceAfterQuiz(r);
      expect(finished.phase).toBe('finished');
      expect(advanceAfterQuiz(finished)).toBe(finished);
      expect(finished.receipt.find((x) => x.signId === a)?.outcome).toBe('assisted');
      expect(finished.receipt.find((x) => x.signId === b)?.outcome).toBe('independent');

      const settled = settleCompletedSession({
        learning: createDefaultLearningState(),
        companion: createDefaultCompanionState(),
        session: finished,
        today: '2026-12-23',
      });
      expect(settled.alreadySettled).toBe(false);
      expect(settled.shouldAwardLessonActivity).toBe(true);
      const repeat = settleCompletedSession({
        learning: settled.nextLearning,
        companion: settled.nextCompanion,
        session: finished,
        today: '2026-12-23',
      });
      expect(repeat.alreadySettled).toBe(true);
    }

    // Mixed deferral + catalog change mid-attempt before retry
    let m = createLearningSession({
      attemptSeed: 'r1-defer-mid',
      kind: 'lesson',
      system: 'thsl',
      catalog: approved,
      signIds: ['hello', 'good-job'],
      lessonId: '1.1',
    });
    m = advanceObservation(m);
    m = advanceObservation(m);
    const [m1, m2] = m.eligibleTargetIds;
    m = setQuizMediaState(m, { targetId: m1, system: 'thsl', status: 'ready' });
    m = selectQuizOption(m, 'sorry');
    m = submitQuizAnswer(m, m1);
    m = queueCurrentForRetry(m);
    m = deferCurrentTarget(m, 'user-deferred');
    // Both normal slots handled -> must enter retry on m1
    expect(m.phase).toBe('retry');
    expect(getActiveQuizTargetId(m)).toBe(m1);
    expect(m.deferredReasons[m2]).toBe('user-deferred');
  });

  // ── R2: Durable per-owner reset boundary ───────────────────────────────────
  it('R2: suppresses legacy reimport after progress-only reset across two reloads and unrelated scenario writes, while allowing untouched legacy migration and fresh onboarding', async () => {
    // Pure helper contract: legacyImportSuppressed blocks ALL legacy imports
    const resetBase = createResetLearningState('2026-12-23T03:00:00Z');
    const legacyComp = createDefaultCompanionState();
    legacyComp.firstTryCompleted = true;
    const afterAttempt = migrateLegacyToLearningState({
      legacyProgress: { ...DEFAULT_PROGRESS, completedLessons: ['1.1'], xp: 30 },
      legacyCompanion: legacyComp,
      existingLearning: resetBase,
    });
    expect(afterAttempt.signRecords['thsl:hello']).toBeUndefined();
    expect(afterAttempt.onboardingGuidedSignIds).toEqual([]);
    expect(afterAttempt.legacyCompletedLessons).toEqual([]);
    expect(afterAttempt.legacyImportSuppressed).toBe(true);

    // Full App flow mirroring scoped.py
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    saveCompanionState('guest', legacyComp);
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...DEFAULT_PROGRESS, completedLessons: ['1.1'], xp: 30 })
    );
    // Secondary profile untouched
    const otherLearn = createDefaultLearningState();
    otherLearn.signRecords['thsl:love'] = {
      key: 'thsl:love',
      system: 'thsl',
      signId: 'love',
      status: 'observed',
      exposureCount: 1,
      independentCount: 0,
      assistedCount: 0,
      delayedRecallCount: 0,
    };
    saveLearningState('demo2', otherLearn);

    await act(async () => {
      root.render(<App />);
    });
    // Trigger one normal write (matching scoped.py) so initial untouched legacy migration persists to disk cleanly
    await clickBtn('ขอความช่วยเหลืออย่างสุภาพ', container);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(loadLearningSnapshot('guest').value.signRecords['thsl:hello']?.legacyUnverified).toBe(true);

    // Open Settings -> reset ONLY progress (keep companion.firstTryCompleted = true!)
    await clickBtn('ฉัน', container.querySelector('nav')!);
    await waitForText('ตั้งค่า', container);
    await clickBtn('ตั้งค่า', container);
    await waitForText('เลือกล้างข้อมูลบนเครื่อง', container);
    await clickBtn('เลือกล้างข้อมูลบนเครื่อง', container);
    const resetDialog = Array.from(document.querySelectorAll('[role="dialog"]')).pop()!;
    const checks = Array.from(resetDialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await act(async () => {
      checks[0].click();
    });
    // Verify cancel leaves data intact first
    await clickBtn('ยกเลิก', resetDialog);
    expect(loadLearningSnapshot('guest').value.signRecords['thsl:hello']).toBeDefined();

    // Now actually confirm progress-only reset (uncheck companion/settings/onboarding explicitly)
    await clickBtn('เลือกล้างข้อมูลบนเครื่อง', container);
    const resetDialog2 = Array.from(document.querySelectorAll('[role="dialog"]')).pop()!;
    const checks2 = Array.from(resetDialog2.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    for (let i = 0; i < checks2.length; i += 1) {
      const want = i === 0;
      if (checks2[i].checked !== want) {
        await act(async () => {
          checks2[i].click();
        });
      }
    }
    expect(checks2.map((c) => c.checked)).toEqual([true, false, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDialog2);
    expect(loadCompanionSnapshot('guest').value.firstTryCompleted).toBe(true);
    expect(loadLearningSnapshot('guest').value.legacyImportSuppressed).toBe(true);
    expect(loadLearningSnapshot('guest').value.signRecords['thsl:hello']).toBeUndefined();
    expect(loadLearningSnapshot('demo2').value.signRecords['thsl:love']).toBeDefined();

    // Reload 1 -> open unrelated sc-polite -> close without advancing -> reload 2 -> resume & persist
    for (let reloadIdx = 0; reloadIdx < 2; reloadIdx += 1) {
      await act(async () => {
        root.unmount();
      });
      root = createRoot(container);
      await act(async () => {
        root.render(<App />);
      });
      if (reloadIdx === 0) {
        await clickBtn('ขอความช่วยเหลืออย่างสุภาพ', container);
        await act(async () => {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        });
      } else {
        await clickBtn('ทำแบบฝึกหัดที่ค้างไว้ต่อ', container);
      }
      const snap = loadLearningSnapshot('guest').value;
      expect(snap.legacyImportSuppressed).toBe(true);
      expect(snap.onboardingGuidedSignIds).toEqual([]);
      expect(snap.signRecords['thsl:hello']).toBeUndefined();
    }
    expect(localStorage.getItem(companionStorageKey('guest'))).toContain('"firstTryCompleted":true');

    // Fresh onboarding first-try CAN still write a genuine non-legacy thsl:hello record
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    localStorage.removeItem('kerosign_onboarding_done_v1');
    await act(async () => {
      root.render(<App />);
    });
    await clickBtn('ลองฝึกคำแรก', container);
    await clickBtn('ลองทายคำนี้ดู', container);
    const radio = container.querySelector<HTMLInputElement>('input[type="radio"][value="hello"]')!;
    await act(async () => {
      radio.click();
    });
    await clickBtn('ตรวจคำตอบ', container);
    const afterFreshOnboarding = loadLearningSnapshot('guest').value;
    expect(afterFreshOnboarding.signRecords['thsl:hello']?.status).toBe('guided-onboarding');
    expect(afterFreshOnboarding.signRecords['thsl:hello']?.legacyUnverified).toBeUndefined();
    expect(afterFreshOnboarding.legacyImportSuppressed).toBe(true);
  });

  // ── R3: Explicit valid targetLanguage required for scoring & comparison ────
  it('R3: blocks missing, blank, invalid, unclassified, and mismatched targetLanguage on both tracks while preserving positive controls and legacy previews', async () => {
    const base = SIGN_ENTRIES.find((s) => s.id === 'hello')!;
    const thslClip = base.thsl.videoUrl!;
    const thslControl = makeFullEligibleMeta('thsl');
    const islControl = makeFullEligibleMeta('asl');

    const withMeta = (system: 'thsl' | 'isl', meta: Record<string, unknown>) =>
      resolveSignMedia(
        {
          ...base,
          [system]: {
            ...base[system],
            videoUrl: thslClip,
            provenance: meta,
          },
        },
        system
      );

    // Positive controls pass on both tracks
    expect(isEligibleForScoredAssessment(withMeta('thsl', thslControl), 'ready')).toBe(true);
    expect(isEligibleForScoredAssessment(withMeta('isl', islControl), 'ready')).toBe(true);
    expect(isEligibleForScoredAssessment(withMeta('isl', makeFullEligibleMeta('isl')), 'ready')).toBe(true);
    expect(
      canCompareCounterparts({
        ...base,
        thsl: { ...base.thsl, videoUrl: thslClip, provenance: thslControl },
        isl: { ...base.isl, videoUrl: thslClip, provenance: islControl },
      }).allowed
    ).toBe(true);

    // Missing / blank / invalid / unclassified / mismatched targetLanguage MUST fail closed on BOTH tracks
    for (const [sys, ctrl] of [['thsl', thslControl], ['isl', islControl]] as const) {
      const badValues: unknown[] = [
        undefined,
        '',
        '   ',
        'xxx',
        'unclassified-draft',
        sys === 'thsl' ? 'asl' : 'thsl',
      ];
      for (const badLang of badValues) {
        const res = withMeta(sys, { ...ctrl, targetLanguage: badLang });
        expect(isEligibleForScoredAssessment(res, 'ready')).toBe(false);
        expect(res.trustLevel).not.toBe('reviewed-video');
        expect(
          canCompareCounterparts({
            ...base,
            thsl: { ...base.thsl, videoUrl: thslClip, provenance: sys === 'thsl' ? { ...ctrl, targetLanguage: badLang as never } : thslControl },
            isl: { ...base.isl, videoUrl: thslClip, provenance: sys === 'isl' ? { ...ctrl, targetLanguage: badLang as never } : islControl },
          }).allowed
        ).toBe(false);
      }

      // Every other required field omitted independently MUST fail closed
      for (const field of ['reviewDecision', 'mediaRightsStatus', 'allowedUse', 'reviewerRole', 'reviewDate'] as const) {
        const res = withMeta(sys, { ...ctrl, [field]: undefined });
        expect(isEligibleForScoredAssessment(res, 'ready')).toBe(false);
      }
      expect(isEligibleForScoredAssessment(withMeta(sys, { ...ctrl, reviewDate: '2026-02-29' }), 'ready')).toBe(false);
      expect(isEligibleForScoredAssessment(withMeta(sys, { ...ctrl, allowedUse: [] }), 'ready')).toBe(false);
      expect(isEligibleForScoredAssessment(withMeta(sys, { ...ctrl, mediaRightsStatus: 'restricted' }), 'ready')).toBe(false);
    }

    // Legacy real ThSL entries remain 0/60 eligible, 0/60 comparable, while keeping preview metadata readable
    expect(SIGN_ENTRIES.filter((s) => isEligibleForScoredAssessment(resolveSignMedia(s, 'thsl'), 'ready'))).toHaveLength(0);
    expect(SIGN_ENTRIES.filter((s) => canCompareCounterparts(s).allowed)).toHaveLength(0);
    expect(resolveSignMedia(base, 'thsl').hasVideo).toBe(true);

    // Restricted media renders zero <video>/<a>
    const restricted = { ...base, thsl: { ...base.thsl, provenance: { mediaRightsStatus: 'restricted' as const } } };
    await act(async () => {
      root.render(<SignStage sign={restricted} system="thsl" uiLanguage="th" speed={1} />);
    });
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });

  // ── R4: Removed observation signs on resume ────────────────────────────────
  it('R4: reconciles removed observation IDs (first, middle, last, all missing) without blank dialog, phantom exposure, empty rewards, or endless resume', () => {
    const cases: { name: string; signIds: string[]; observeIdx: number; observedIds: string[]; expectedPhase: string; expectedNextId: string | null }[] = [
      { name: 'first missing', signIds: ['gone-1', 'hello'], observeIdx: 0, observedIds: [], expectedPhase: 'observe', expectedNextId: 'hello' },
      { name: 'middle missing', signIds: ['hello', 'gone-2', 'good-job'], observeIdx: 1, observedIds: ['hello'], expectedPhase: 'observe', expectedNextId: 'good-job' },
      { name: 'last missing (edge2)', signIds: ['hello', 'old-removed-id'], observeIdx: 1, observedIds: ['hello'], expectedPhase: 'finished', expectedNextId: null },
      { name: 'all missing', signIds: ['gone-1', 'gone-2'], observeIdx: 0, observedIds: [], expectedPhase: 'finished', expectedNextId: null },
    ];

    for (const tc of cases) {
      const cp = {
        attemptId: `lesson:thsl:1.1:${tc.name}`,
        attemptSeed: tc.name,
        kind: 'lesson' as const,
        system: 'thsl' as const,
        lessonId: '1.1',
        levelNum: 1,
        signIds: tc.signIds,
        eligibleTargetIds: [],
        deferredReasons: Object.fromEntries(tc.signIds.map((id) => [id, 'pending-review' as const])),
        phase: 'observe' as const,
        observeIdx: tc.observeIdx,
        quizIdx: 0,
        retryQueue: [],
        retryIdx: 0,
        answeredTargetId: null,
        retryLoopsCompleted: 0,
        maxRetryLoops: 2,
        observedIds: tc.observedIds,
        firstOutcomes: {},
        assistedIds: [],
        resolvedIds: [],
        wrongCountBySign: {},
        hintUsedBySign: {},
        dueTargetIds: [],
        updatedAt: '2026-12-23T00:00:00.000Z',
      };

      const resumed = resumeLearningSession(cp, { catalog: SIGN_ENTRIES, system: 'thsl' })!;
      expect(resumed).not.toBeNull();
      expect(resumed.phase).toBe(tc.expectedPhase);
      if (tc.expectedNextId) {
        expect(getActiveObserveSignId(resumed)).toBe(tc.expectedNextId);
      }
      // Every missing ID is marked catalog-removed and NEVER added to observedIds
      for (const id of tc.signIds) {
        if (!SIGN_ENTRIES.some((s) => s.id === id)) {
          expect(resumed.deferredReasons[id]).toBe('catalog-removed');
          expect(resumed.observedIds).not.toContain(id);
        }
      }

      if (resumed.phase === 'finished') {
        const settled = settleCompletedSession({
          learning: createDefaultLearningState(),
          companion: createDefaultCompanionState(),
          session: resumed,
          today: '2026-12-23',
        });
        expect(settled.nextLearning.activeAttempt.thsl).toBeUndefined();
        if (tc.name === 'all missing') {
          expect(settled.shouldAwardLessonActivity).toBe(false);
          expect(Object.keys(settled.nextLearning.signRecords)).toHaveLength(0);
        } else {
          expect(settled.nextLearning.signRecords['thsl:old-removed-id']).toBeUndefined();
          expect(settled.nextLearning.signRecords['thsl:hello']?.exposureCount).toBe(1);
        }
      }
    }
  });
});
