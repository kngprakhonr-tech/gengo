import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { SignStage } from '../components/SignStage';
import { SIGN_ENTRIES } from '../data/signData';
import { createApprovedSyntheticCatalog } from '../data/syntheticFixtures';
import { DEFAULT_PROGRESS, PROGRESS_KEY } from '../services/api';
import {
  clearOwnedStorage,
  companionStorageKey,
  createDefaultCompanionState,
  loadCompanionSnapshot,
  saveCompanionState,
} from '../state/companionStore';
import {
  createDefaultLearningState,
  learningStorageKey,
  loadLearningSnapshot,
  saveLearningState,
} from '../state/learningStore';
import {
  advanceAfterQuiz,
  advanceObservation,
  createLearningSession,
  deferCurrentTarget,
  getActiveQuizTargetId,
  queueCurrentForRetry,
  resumeLearningSession,
  selectQuizOption,
  serializeAttemptCheckpoint,
  setQuizMediaState,
  submitQuizAnswer,
  getNextStepAfterCorrect,
} from '../utils/learningSession';
import {
  isEligibleForPreview,
  isEligibleForScoredAssessment,
  resolveSignMedia,
} from '../utils/signMedia';
import {
  getActiveStorageNamespace,
  resolveScopedStorageKey,
  safeReadRaw,
  safeWriteRaw,
  setStorageNamespaceOverride,
} from '../utils/storageSafety';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function markVideoReady(root: ParentNode, width = 320, readyState = 2) {
  const video = root.querySelector('video');
  if (!video) return null;
  Object.defineProperty(video, 'readyState', { configurable: true, get: () => readyState });
  Object.defineProperty(video, 'videoWidth', { configurable: true, get: () => width });
  video.dispatchEvent(new Event('loadeddata'));
  return video;
}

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

async function waitForText(text: string, root: ParentNode = document, tries = 20) {
  for (let i = 0; i < tries; i += 1) {
    if (root.textContent?.includes(text)) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
}

describe('Phase 2 Codex Review Regressions (review-20261222-2258)', () => {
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

  // ── P0-1: Scoped Reset ─────────────────────────────────────────────────────
  it('P0-1: companion-only reset preserves kerosign_learning_v1 and active attempt; progress-only clears learning without recreating it on reload', async () => {
    const learning = createDefaultLearningState();
    learning.signRecords['thsl:hello'] = {
      key: 'thsl:hello',
      system: 'thsl',
      signId: 'hello',
      status: 'independent',
      exposureCount: 1,
      independentCount: 1,
      assistedCount: 0,
      delayedRecallCount: 0,
      lastPracticedDay: '2026-12-22',
      lastOutcome: 'independent',
    };
    learning.activeAttempt.thsl = serializeAttemptCheckpoint(
      advanceObservation(
        createLearningSession({
          attemptSeed: 'reset-cp',
          kind: 'lesson',
          system: 'thsl',
          catalog: SIGN_ENTRIES,
          signIds: ['hello', 'good-job'],
          lessonId: '1.1',
        })
      )
    );
    saveLearningState('guest', learning);
    saveLearningState('demo2', { ...learning, legacyCompletedLessons: ['2.1'] });
    const companion = createDefaultCompanionState();
    companion.saved.push('thsl:father');
    companion.firstTryCompleted = true;
    saveCompanionState('guest', companion);
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...DEFAULT_PROGRESS, xp: 120, completedLessons: ['1.1'] }));

    // 1) Companion-only reset MUST NOT delete learning key or other user's keys
    const removedComp = clearOwnedStorage({ companion: true }, 'guest');
    expect(removedComp).toContain(companionStorageKey('guest'));
    expect(removedComp).not.toContain(learningStorageKey('guest'));
    expect(loadLearningSnapshot('guest').status).toBe('ok');
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observeIdx).toBe(1);
    expect(loadLearningSnapshot('demo2').status).toBe('ok');
    expect(localStorage.getItem(PROGRESS_KEY)).not.toBeNull();

    // 2) Progress-only reset clears progress & learning while keeping companion.firstTryCompleted intact
    saveCompanionState('guest', companion);
    const removedProg = clearOwnedStorage({ progress: true }, 'guest');
    expect(removedProg).toContain(PROGRESS_KEY);
    expect(removedProg).toContain(learningStorageKey('guest'));
    expect(loadCompanionSnapshot('guest').value.firstTryCompleted).toBe(true);

    // 3) Reloading after progress-only reset MUST NOT silently recreate signRecords['thsl:hello'] from companion.firstTryCompleted
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    await act(async () => {
      root.render(<App />);
    });
    expect(loadLearningSnapshot('guest').status).toBe('missing');
    await clickBtn('ฉัน', container.querySelector('nav')!);
    await waitForText('ผลการประเมินภาษามือไทย (ThSL)', container);
    // Should still have 0 assessed and no recreated guided-onboarding record
    expect(container.textContent).toContain('0/22');
    expect(loadLearningSnapshot('guest').value.signRecords['thsl:hello']).toBeUndefined();
  });

  // ── P0-2: Media Readiness Gate ─────────────────────────────────────────────
  it('P0-2: blocks scored quiz submissions while media is loading/stalled/error/offline/timeout and ignores stale events', async () => {
    const approved = createApprovedSyntheticCatalog();
    let s = createLearningSession({
      attemptSeed: 'media-gate',
      kind: 'review',
      system: 'thsl',
      catalog: approved,
      signIds: ['hello', 'good-job'],
    });
    const firstId = getActiveQuizTargetId(s)!;
    const secondId = s.eligibleTargetIds[1];
    expect(s.roundMediaStatus).toBe('loading');

    // Attempt to submit while loading — MUST be rejected cleanly
    s = selectQuizOption(s, firstId);
    expect(submitQuizAnswer(s, firstId)).toBe(s);
    expect(s.resolvedIds).toHaveLength(0);

    // Stale ready event for wrong target or system MUST be ignored
    expect(setQuizMediaState(s, { targetId: secondId, system: 'thsl', status: 'ready' })).toBe(s);
    expect(setQuizMediaState(s, { targetId: firstId, system: 'isl', status: 'ready' })).toBe(s);

    // Error / offline / timeout all block submission; retry-from-failed resets roundStatus cleanly to idle/loading
    for (const st of ['error', 'offline', 'timeout'] as const) {
      const blocked = setQuizMediaState(s, { targetId: firstId, system: 'thsl', status: st });
      expect(submitQuizAnswer(blocked, firstId)).toBe(blocked);
      const retrying = setQuizMediaState(blocked, { targetId: firstId, system: 'thsl', status: 'loading' });
      expect(retrying.roundStatus).toBe('idle');
      expect(retrying.roundMediaStatus).toBe('loading');
    }

    // Valid ready event unlocks scoring for current sign only
    s = setQuizMediaState(s, { targetId: firstId, system: 'thsl', status: 'ready' });
    s = selectQuizOption(s, firstId);
    s = submitQuizAnswer(s, firstId);
    expect(s.roundStatus).toBe('correct');

    // Advancing resets roundMediaStatus back to 'loading' for the next sign
    s = advanceAfterQuiz(s);
    expect(getActiveQuizTargetId(s)).toBe(secondId);
    expect(s.roundMediaStatus).toBe('loading');
    s = selectQuizOption(s, secondId);
    expect(submitQuizAnswer(s, secondId)).toBe(s);

    // UI test: choices & submit are disabled while readyState=0, then unlock on loadeddata with videoWidth>0
    localStorage.clear();
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    await act(async () => {
      root.render(<App signEntries={approved} qaSeedOverride="gate-ui" />);
    });
    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    const dialog = document.querySelector('[role="dialog"]')!;
    await clickBtn('ไปต่อ', dialog);
    await clickBtn('ไปทำแบบทดสอบ', dialog);

    const submitBtn = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('ตรวจคำตอบ')
    )!;
    const radio = dialog.querySelector<HTMLInputElement>('input[type="radio"]')!;
    expect(radio.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);
    expect(dialog.querySelector('[data-media-loading-gate="true"]')).not.toBeNull();

    // Unscored skip escape is reachable while loading
    expect(dialog.textContent).toContain('พักไว้ก่อน');

    // Once real frame arrives, controls unlock
    await act(async () => {
      markVideoReady(dialog, 320, 2);
    });
    expect(radio.disabled).toBe(false);
  });

  // ── P0-3: Retry Queue State Machine ────────────────────────────────────────
  it('P0-3: keeps answered target ID visible during retry feedback (1-item & 2-item queues) and consumes queue exactly once on advance', () => {
    const approved = createApprovedSyntheticCatalog();

    // 1 queued item case (no blank screen!)
    let one = createLearningSession({
      attemptSeed: 'retry-one',
      kind: 'lesson',
      system: 'thsl',
      catalog: approved,
      signIds: ['hello', 'good-job'],
      lessonId: '1.1',
    });
    one = advanceObservation(one);
    one = advanceObservation(one);
    const q1 = one.eligibleTargetIds[0];
    const q2 = one.eligibleTargetIds[1];
    one = setQuizMediaState(one, { targetId: q1, system: 'thsl', status: 'ready' });
    one = selectQuizOption(one, q1 === 'hello' ? 'sorry' : 'thank-you');
    one = submitQuizAnswer(one, q1);
    one = queueCurrentForRetry(one);

    one = setQuizMediaState(one, { targetId: q2, system: 'thsl', status: 'ready' });
    one = selectQuizOption(one, q2);
    one = submitQuizAnswer(one, q2);
    one = advanceAfterQuiz(one);

    expect(one.phase).toBe('retry');
    expect(one.retryQueue).toEqual([q1]);
    one = setQuizMediaState(one, { targetId: q1, system: 'thsl', status: 'ready' });
    one = selectQuizOption(one, q1);
    one = submitQuizAnswer(one, q1);
    expect(one.roundStatus).toBe('correct');
    expect(getActiveQuizTargetId(one)).toBe(q1); // NOT null / blank!
    expect(getNextStepAfterCorrect(one)).toBe('finish');
    expect(one.retryQueue).toEqual([q1]); // consumed only on advance

    const oneFinished = advanceAfterQuiz(one);
    expect(oneFinished.phase).toBe('finished');
    expect(oneFinished.receipt.find((r) => r.signId === q1)?.outcome).toBe('assisted');
    expect(oneFinished.receipt.find((r) => r.signId === q2)?.outcome).toBe('independent');

    // 2 queued items case (must NOT display second word name during first word's feedback!)
    let two = createLearningSession({
      attemptSeed: 'retry-two',
      kind: 'lesson',
      system: 'thsl',
      catalog: approved,
      signIds: ['hello', 'good-job'],
      lessonId: '1.1',
    });
    two = advanceObservation(two);
    two = advanceObservation(two);
    const t1 = two.eligibleTargetIds[0];
    const t2 = two.eligibleTargetIds[1];
    two = setQuizMediaState(two, { targetId: t1, system: 'thsl', status: 'ready' });
    two = selectQuizOption(two, 'sorry');
    two = submitQuizAnswer(two, t1);
    two = queueCurrentForRetry(two);
    two = setQuizMediaState(two, { targetId: t2, system: 'thsl', status: 'ready' });
    two = selectQuizOption(two, 'thank-you');
    two = submitQuizAnswer(two, t2);
    two = queueCurrentForRetry(two);

    expect(two.phase).toBe('retry');
    expect(two.retryQueue).toEqual([t1, t2]);
    two = setQuizMediaState(two, { targetId: t1, system: 'thsl', status: 'ready' });
    two = selectQuizOption(two, t1);
    two = submitQuizAnswer(two, t1);
    expect(getActiveQuizTargetId(two)).toBe(t1); // MUST stay on t1, NOT jump to t2!
    expect(getNextStepAfterCorrect(two)).toBe('next-retry');

    // Reloading while correct feedback is shown resumes cleanly on t2 without re-showing t1
    const cpMid = serializeAttemptCheckpoint(two);
    const resumedMid = resumeLearningSession(cpMid, { catalog: approved, system: 'thsl' })!;
    expect(resumedMid.phase).toBe('retry');
    expect(getActiveQuizTargetId(resumedMid)).toBe(t2);
    expect(resumedMid.retryQueue).toEqual([t2]);

    // Normal advance also consumes t1 once and lands on t2 with loading gate reset
    two = advanceAfterQuiz(two);
    expect(getActiveQuizTargetId(two)).toBe(t2);
    expect(two.retryQueue).toEqual([t2]);
    expect(two.roundMediaStatus).toBe('loading');
    expect(deferCurrentTarget(two, 'user-deferred').phase).toBe('finished');
  });

  // ── P1-1: Mirror Round-Trip Preserves Attempt & observedIds ────────────────
  it('P1-1: restores identical attemptId and observedIds after returning from mirror practice', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    await act(async () => {
      root.render(<App />);
    });

    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    const dialog = document.querySelector('[role="dialog"]')!;
    const attemptBefore = loadLearningSnapshot('guest').value.activeAttempt.thsl!.attemptId;
    await clickBtn('ไปต่อ', dialog);
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl!.observedIds).toEqual(['hello']);

    // Go to Mirror Practice and return
    await clickBtn('ฝึกในกระจก', dialog);
    await waitForText('ฝึกท่าทาง', container);
    await clickBtn('เรียน', container.querySelector('main header')!);
    await waitForText('เยี่ยมมาก', container);

    const cpAfter = loadLearningSnapshot('guest').value.activeAttempt.thsl!;
    expect(cpAfter.attemptId).toBe(attemptBefore);
    expect(cpAfter.observedIds).toEqual(['hello']);
    expect(cpAfter.observeIdx).toBe(1);

    await clickBtn('ดูสรุปผลการดู', document.querySelector('[role="dialog"]')!);
    const records = loadLearningSnapshot('guest').value.signRecords;
    expect(records['thsl:hello'].exposureCount).toBe(1);
    expect(records['thsl:good-job'].exposureCount).toBe(1);
  });

  // ── P1-2: Fail-Closed Provenance & Restricted Media Boundary ───────────────
  it('P1-2: fails closed on incomplete provenance, empty allowedUse, mismatched language, and strips restricted media URLs from SignStage', async () => {
    const base = SIGN_ENTRIES.find((s) => s.id === 'hello')!;

    // Generic approved + cleared without allowedUse/reviewerRole/reviewDate MUST fail closed
    const incomplete = resolveSignMedia(
      { ...base, thsl: { ...base.thsl, provenance: { reviewDecision: 'approved', mediaRightsStatus: 'cleared' } } },
      'thsl'
    );
    expect(incomplete.provenance.allowedUse).not.toContain('instructional-assessment');
    expect(incomplete.trustLevel).toBe('external-link-pending');
    expect(isEligibleForScoredAssessment(incomplete, 'ready')).toBe(false);

    // Explicit empty allowedUse MUST fail closed
    const emptyUse = resolveSignMedia(
      {
        ...base,
        thsl: {
          ...base.thsl,
          provenance: {
            reviewDecision: 'approved',
            mediaRightsStatus: 'cleared',
            reviewerRole: 'deaf-educator',
            reviewDate: '2026-12-01',
            allowedUse: [],
          },
        },
      },
      'thsl'
    );
    expect(emptyUse.trustLevel).toBe('restricted');
    expect(isEligibleForScoredAssessment(emptyUse, 'ready')).toBe(false);
    expect(isEligibleForPreview(emptyUse)).toBe(false);

    // Mismatched targetLanguage ('asl' on 'thsl' track) MUST fail closed
    const wrongLang = resolveSignMedia(
      {
        ...base,
        thsl: {
          ...base.thsl,
          provenance: {
            targetLanguage: 'asl',
            reviewDecision: 'approved',
            mediaRightsStatus: 'cleared',
            reviewerRole: 'deaf-educator',
            reviewDate: '2026-12-01',
            allowedUse: ['instructional-assessment'],
          },
        },
      },
      'thsl'
    );
    expect(isEligibleForScoredAssessment(wrongLang, 'ready')).toBe(false);

    // Complete valid evidence MUST pass
    const complete = resolveSignMedia(
      {
        ...base,
        thsl: {
          ...base.thsl,
          provenance: {
            targetLanguage: 'thsl',
            reviewDecision: 'approved',
            mediaRightsStatus: 'cleared',
            reviewerRole: 'deaf-educator',
            reviewDate: '2026-12-01',
            allowedUse: ['instructional-assessment', 'reference-preview'],
          },
        },
      },
      'thsl'
    );
    expect(complete.trustLevel).toBe('reviewed-video');
    expect(isEligibleForScoredAssessment(complete, 'ready')).toBe(true);

    // Restricted media strips URL and renders zero <video>/<a> tags in SignStage
    const restrictedSign = {
      ...base,
      thsl: {
        ...base.thsl,
        provenance: { mediaRightsStatus: 'restricted' as const },
      },
    };
    const restrictedMedia = resolveSignMedia(restrictedSign, 'thsl');
    expect(restrictedMedia.hasVideo).toBe(false);
    expect(restrictedMedia.videoUrl).toBeUndefined();
    expect(restrictedMedia.sourcePageUrl).toBeUndefined();
    expect(restrictedMedia.params.videoUrl).toBeUndefined();
    expect(restrictedMedia.params.sourcePageUrl).toBeUndefined();
    expect(restrictedMedia.params.steps).toEqual([]);
    expect(restrictedMedia.reviewStatus).toBe('thsl-text-only');

    await act(async () => {
      root.render(<SignStage sign={restrictedSign} system="thsl" uiLanguage="th" speed={1} />);
    });
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });

  // ── P1-3: Isolated Local QA Fixture Storage Namespace ──────────────────────
  it('P1-3: isolates QA fixture storage under a dedicated namespace without touching ordinary localStorage keys', () => {
    // Ordinary write
    safeWriteRaw(PROGRESS_KEY, JSON.stringify({ ...DEFAULT_PROGRESS, xp: 120 }));
    safeWriteRaw('kerosign_onboarding_done_v1', '1');

    // Switch into QA fixture namespace
    setStorageNamespaceOverride('qa:approved-synthetic:');
    expect(getActiveStorageNamespace()).toBe('qa:approved-synthetic:');
    expect(resolveScopedStorageKey(PROGRESS_KEY)).toBe(`qa:approved-synthetic:${PROGRESS_KEY}`);
    // Onboarding read falls back read-only so QA scripts work seamlessly
    expect(safeReadRaw('kerosign_onboarding_done_v1').raw).toBe('1');
    // Progress is strictly isolated (missing inside QA mode)
    expect(safeReadRaw(PROGRESS_KEY).status).toBe('missing');
    safeWriteRaw(PROGRESS_KEY, JSON.stringify({ ...DEFAULT_PROGRESS, xp: 999 }));
    expect(JSON.parse(safeReadRaw(PROGRESS_KEY).raw!).xp).toBe(999);

    // Switch back to ordinary mode: ordinary record is 100% untouched!
    setStorageNamespaceOverride(null);
    expect(JSON.parse(safeReadRaw(PROGRESS_KEY).raw!).xp).toBe(120);
    expect(localStorage.getItem(`qa:approved-synthetic:${PROGRESS_KEY}`)).toContain('999');
  });
});
