import { describe, expect, it } from 'vitest';
import { createApprovedSyntheticCatalog, createMixedSyntheticCatalog } from '../data/syntheticFixtures';
import { createDefaultCompanionState } from '../state/companionStore';
import { createDefaultLearningState, settleCompletedSession } from '../state/learningStore';
import {
  advanceAfterQuiz,
  advanceObservation,
  createLearningSession,
  deferCurrentTarget,
  getActiveQuizTargetId,
  handleQuizMediaError,
  handleQuizMediaRecovered,
  markUnsure,
  queueCurrentForRetry,
  resumeLearningSession,
  retryCurrentQuestion,
  revealAnswerHint,
  selectQuizOption,
  serializeAttemptCheckpoint,
  setQuizMediaState,
  submitQuizAnswer,
} from '../utils/learningSession';
import { buildQuizRound } from '../utils/quizEngine';
import { addLocalDays } from '../utils/calendar';

function markMediaReady(state: ReturnType<typeof createLearningSession>) {
  const targetId = getActiveQuizTargetId(state);
  if (!targetId) return state;
  return setQuizMediaState(state, { targetId, system: state.system, status: 'ready' });
}

describe('Phase 2.2 — deterministic learning and quiz engine', () => {
  const approvedCatalog = createApprovedSyntheticCatalog();

  it('critical Hello + Good scenario: 3 misses then correct yields assisted for 1 sign only, 2nd sign independent, 0 duplicate rewards', () => {
    let session = createLearningSession({
      attemptSeed: 'critical-hello-good',
      kind: 'lesson',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello', 'good-job'],
      lessonId: '1.1',
      levelNum: 1,
    });

    expect(session.eligibleTargetIds).toHaveLength(2);
    expect([...session.eligibleTargetIds].sort()).toEqual(['good-job', 'hello']);

    // Observe both signs (records exposure only)
    session = advanceObservation(session);
    session = advanceObservation(session);
    expect(session.phase).toBe('quiz');

    const firstTargetId = getActiveQuizTargetId(session)!;
    const wrongOptionId = firstTargetId === 'hello' ? 'sorry' : 'thank-you';
    session = markMediaReady(session);

    // Miss 3 times on the first sign
    for (let i = 0; i < 3; i += 1) {
      session = selectQuizOption(session, wrongOptionId);
      session = submitQuizAnswer(session, firstTargetId);
      expect(session.roundStatus).toBe('wrong');
      session = retryCurrentQuestion(session);
      expect(session.roundStatus).toBe('idle');
    }

    // 4th attempt is correct -> still assisted!
    session = selectQuizOption(session, firstTargetId);
    session = submitQuizAnswer(session, firstTargetId);
    expect(session.roundStatus).toBe('correct');
    expect(session.assistedIds).toEqual([firstTargetId]);
    expect(session.firstOutcomes[firstTargetId]).toBe('wrong');
    expect(session.wrongCountBySign[firstTargetId]).toBe(3);

    // Double-tap submit/advance must stay idempotent
    expect(submitQuizAnswer(session, firstTargetId)).toBe(session);
    session = advanceAfterQuiz(session);

    // 2nd sign answered correctly on first try -> independent!
    const secondTargetId = getActiveQuizTargetId(session)!;
    expect(secondTargetId).not.toBe(firstTargetId);
    session = markMediaReady(session);
    session = selectQuizOption(session, secondTargetId);
    session = submitQuizAnswer(session, secondTargetId);
    session = advanceAfterQuiz(session);

    expect(session.phase).toBe('finished');
    const firstReceipt = session.receipt.find((r) => r.signId === firstTargetId)!;
    const secondReceipt = session.receipt.find((r) => r.signId === secondTargetId)!;
    expect(firstReceipt.outcome).toBe('assisted');
    expect(firstReceipt.wrongAttempts).toBe(3);
    expect(secondReceipt.outcome).toBe('independent');
    expect(secondReceipt.wrongAttempts).toBe(0);

    // Settlement on Day 0: 0 blossoms on initial lesson; both assisted & new correct schedule +1 day (stage 0), with missed flag distinguishing them
    const baseLearning = createDefaultLearningState();
    const baseCompanion = createDefaultCompanionState();
    const settled = settleCompletedSession({
      learning: baseLearning,
      companion: baseCompanion,
      session,
      today: '2026-12-22',
    });

    expect(settled.alreadySettled).toBe(false);
    expect(settled.blossomsAdded).toHaveLength(0);
    expect(settled.nextLearning.signRecords[`thsl:${firstTargetId}`].status).toBe('assisted');
    expect(settled.nextLearning.signRecords[`thsl:${secondTargetId}`].status).toBe('independent');
    expect(settled.nextCompanion.review[`thsl:${firstTargetId}`].dueDay).toBe('2026-12-23');
    expect(settled.nextCompanion.review[`thsl:${firstTargetId}`].missed).toBe(true);
    expect(settled.nextCompanion.review[`thsl:${secondTargetId}`].dueDay).toBe('2026-12-23');
    expect(settled.nextCompanion.review[`thsl:${secondTargetId}`].missed).toBe(false);

    // Repeated settlement with same attemptId produces zero duplicate rewards or record changes
    const repeatSettle = settleCompletedSession({
      learning: settled.nextLearning,
      companion: settled.nextCompanion,
      session,
      today: '2026-12-22',
    });
    expect(repeatSettle.alreadySettled).toBe(true);
    expect(repeatSettle.shouldAwardLessonActivity).toBe(false);
    expect(repeatSettle.blossomsAdded).toHaveLength(0);
    expect(repeatSettle.nextCompanion).toBe(settled.nextCompanion);
    expect(repeatSettle.nextLearning).toBe(settled.nextLearning);
  });

  it('tracks unsure and answer-revealing hints as assisted while leaving playback/replay unpenalized', () => {
    let session = createLearningSession({
      attemptSeed: 'unsure-hint',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello', 'good-job'],
    });
    const t1 = getActiveQuizTargetId(session)!;
    session = markMediaReady(session);
    session = markUnsure(session, t1);
    expect(session.firstOutcomes[t1]).toBe('unsure');
    expect(session.assistedIds).toContain(t1);
    session = revealAnswerHint(session, t1);
    expect(session.hintUsedBySign[t1]).toBe(true);
    session = retryCurrentQuestion(session);
    session = selectQuizOption(session, t1);
    session = submitQuizAnswer(session, t1);
    session = advanceAfterQuiz(session);

    const t2 = getActiveQuizTargetId(session)!;
    // Ordinary retry without miss/hint/unsure keeps independence intact
    session = markMediaReady(session);
    session = retryCurrentQuestion(session);
    session = selectQuizOption(session, t2);
    session = submitQuizAnswer(session, t2);
    session = advanceAfterQuiz(session);

    expect(session.receipt.find((r) => r.signId === t1)?.outcome).toBe('assisted');
    expect(session.receipt.find((r) => r.signId === t2)?.outcome).toBe('independent');
  });

  it('pauses scored choices on media failure and supports clean deferral or recovery', () => {
    let session = createLearningSession({
      attemptSeed: 'media-fail',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello'],
    });
    session = selectQuizOption(session, 'hello');
    session = handleQuizMediaError(session);
    expect(session.roundStatus).toBe('media-failed');
    expect(session.selectedOptionId).toBeNull();
    expect(submitQuizAnswer(session, 'hello')).toBe(session);

    // Recovering media restores idle state
    const recovered = handleQuizMediaRecovered(session);
    expect(recovered.roundStatus).toBe('idle');

    // Or deferring produces honest deferred outcome with reason
    const deferred = deferCurrentTarget(session, 'media-failed');
    expect(deferred.phase).toBe('finished');
    expect(deferred.receipt[0].outcome).toBe('deferred');
    expect(deferred.receipt[0].deferredReason).toBe('media-failed');
  });

  it('deduplicates retry queue entries and caps retry loops cleanly', () => {
    let session = createLearningSession({
      attemptSeed: 'retry-cap',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello', 'good-job'],
      maxRetryLoops: 1,
    });
    const t1 = getActiveQuizTargetId(session)!;
    const wrong = t1 === 'hello' ? 'sorry' : 'thank-you';

    session = markMediaReady(session);
    session = selectQuizOption(session, wrong);
    session = submitQuizAnswer(session, t1);
    session = queueCurrentForRetry(session);
    expect(session.retryQueue).toEqual([t1]);

    const t2 = getActiveQuizTargetId(session)!;
    session = markMediaReady(session);
    session = selectQuizOption(session, t2);
    session = submitQuizAnswer(session, t2);
    session = advanceAfterQuiz(session);

    // Now in retry phase for t1 — cap reached when unresolved or deferred
    expect(session.phase).toBe('retry');
    expect(getActiveQuizTargetId(session)).toBe(t1);
    session = deferCurrentTarget(session, 'retry-cap-reached');
    expect(session.phase).toBe('finished');
    expect(session.receipt.find((r) => r.signId === t1)?.deferredReason).toBe('retry-cap-reached');
  });

  it('resumes unresolved checkpoint across reload, rejects system switch, and handles changed/retired catalogs safely', () => {
    let session = createLearningSession({
      attemptSeed: 'resume-test',
      kind: 'lesson',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello', 'good-job'],
      lessonId: '1.1',
    });
    session = advanceObservation(session);
    session = advanceObservation(session);
    const t1 = getActiveQuizTargetId(session)!;
    const wrong = t1 === 'hello' ? 'sorry' : 'thank-you';
    session = markMediaReady(session);
    session = selectQuizOption(session, wrong);
    session = submitQuizAnswer(session, t1);

    const checkpoint = serializeAttemptCheckpoint(session, '2026-12-22T10:00:00Z');
    // Different system must NEVER resume stale checkpoint
    expect(resumeLearningSession(checkpoint, { catalog: approvedCatalog, system: 'isl' })).toBeNull();

    // Same system restores exact unresolved item and assistance state
    const resumed = resumeLearningSession(checkpoint, { catalog: approvedCatalog, system: 'thsl' })!;
    expect(resumed).not.toBeNull();
    expect(getActiveQuizTargetId(resumed)).toBe(t1);
    expect(resumed.assistedIds).toEqual([t1]);
    expect(resumed.wrongCountBySign[t1]).toBe(1);
    expect(resumed.firstOutcomes[t1]).toBe('wrong');

    // Catalog reverting good-job to pending marks it deferred instead of scoring
    const mixed = createMixedSyntheticCatalog();
    const downgraded = resumeLearningSession(checkpoint, { catalog: mixed, system: 'thsl' })!;
    expect(downgraded.deferredReasons['good-job']).toBe('pending-review');
    expect(downgraded.eligibleTargetIds).toEqual(['hello']);
  });

  it('advances delayed reviews 3 -> 7 -> 14 days with at most 1 blossom, handles overdue & repeated days, and keeps scenarios practice-only', () => {
    let companion = createDefaultCompanionState();
    let learning = createDefaultLearningState();

    // Day 0: initial lesson assisted miss schedules +1 day (stage 0, missed: true), 0 blossoms
    const day0 = '2026-12-22';
    let s0 = createLearningSession({
      attemptSeed: 'day0',
      kind: 'lesson',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello'],
      lessonId: '1.1',
    });
    s0 = advanceObservation(s0);
    s0 = markMediaReady(s0);
    s0 = selectQuizOption(s0, 'sorry');
    s0 = submitQuizAnswer(s0, 'hello');
    s0 = retryCurrentQuestion(s0);
    s0 = selectQuizOption(s0, 'hello');
    s0 = submitQuizAnswer(s0, 'hello');
    s0 = advanceAfterQuiz(s0);
    let settled = settleCompletedSession({ learning, companion, session: s0, today: day0 });
    learning = settled.nextLearning;
    companion = settled.nextCompanion;
    expect(companion.review['thsl:hello'].dueDay).toBe(addLocalDays(day0, 1));
    expect(companion.review['thsl:hello'].missed).toBe(true);
    expect(companion.blossoms).toHaveLength(0);

    // Same-day repeat must NOT issue a blossom or jump stage
    let sameDay = createLearningSession({
      attemptSeed: 'day0-repeat',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello'],
    });
    sameDay = markMediaReady(sameDay);
    sameDay = selectQuizOption(sameDay, 'hello');
    sameDay = submitQuizAnswer(sameDay, 'hello');
    sameDay = advanceAfterQuiz(sameDay);
    settled = settleCompletedSession({ learning, companion, session: sameDay, today: day0 });
    expect(settled.blossomsAdded).toHaveLength(0);
    expect(settled.nextCompanion.blossoms).toHaveLength(0);

    // Overdue check (day + 10) counts as delayed recall, awards at most 1 blossom, moves to +3 days (stage 0 -> 1)
    const overdueDay = addLocalDays(day0, 10);
    let sDue = createLearningSession({
      attemptSeed: 'overdue',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello'],
      dueReviewIds: ['hello'],
    });
    sDue = markMediaReady(sDue);
    sDue = selectQuizOption(sDue, 'hello');
    sDue = submitQuizAnswer(sDue, 'hello');
    sDue = advanceAfterQuiz(sDue);
    settled = settleCompletedSession({ learning, companion, session: sDue, today: overdueDay });
    expect(settled.blossomsAdded).toHaveLength(1);
    expect(settled.nextLearning.signRecords['thsl:hello'].status).toBe('delayed-recalled');
    expect(settled.nextCompanion.review['thsl:hello'].dueDay).toBe(addLocalDays(overdueDay, 3));

    // Subsequent due checks advance +7 then +14 days without issuing duplicate blossoms
    const dayStage2 = addLocalDays(overdueDay, 3);
    let sStage2 = createLearningSession({
      attemptSeed: 'stage2',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello'],
      dueReviewIds: ['hello'],
    });
    sStage2 = markMediaReady(sStage2);
    sStage2 = selectQuizOption(sStage2, 'hello');
    sStage2 = submitQuizAnswer(sStage2, 'hello');
    sStage2 = advanceAfterQuiz(sStage2);
    settled = settleCompletedSession({
      learning: settled.nextLearning,
      companion: settled.nextCompanion,
      session: sStage2,
      today: dayStage2,
    });
    expect(settled.blossomsAdded).toHaveLength(0);
    expect(settled.nextCompanion.review['thsl:hello'].dueDay).toBe(addLocalDays(dayStage2, 7));

    const dayStage3 = addLocalDays(dayStage2, 7);
    let sStage3 = createLearningSession({
      attemptSeed: 'stage3',
      kind: 'review',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello'],
      dueReviewIds: ['hello'],
    });
    sStage3 = markMediaReady(sStage3);
    sStage3 = selectQuizOption(sStage3, 'hello');
    sStage3 = submitQuizAnswer(sStage3, 'hello');
    sStage3 = advanceAfterQuiz(sStage3);
    settled = settleCompletedSession({
      learning: settled.nextLearning,
      companion: settled.nextCompanion,
      session: sStage3,
      today: dayStage3,
    });
    expect(settled.blossomsAdded).toHaveLength(0);
    expect(settled.nextCompanion.review['thsl:hello'].dueDay).toBe(addLocalDays(dayStage3, 14));

    // Scenario pack stays strictly practice-only observed
    let sc = createLearningSession({
      attemptSeed: 'sc-1',
      kind: 'scenario',
      system: 'thsl',
      catalog: approvedCatalog,
      signIds: ['hello', 'thank-you'],
      scenarioId: 'sc-greet',
    });
    sc = advanceObservation(sc);
    sc = advanceObservation(sc);
    expect(sc.phase).toBe('finished');
    expect(sc.receipt.every((r) => r.outcome === 'observed')).toBe(true);
    const scSettled = settleCompletedSession({
      learning: settled.nextLearning,
      companion: settled.nextCompanion,
      session: sc,
      today: overdueDay,
    });
    expect(scSettled.blossomsAdded).toHaveLength(0);
    expect(scSettled.shouldAwardLessonActivity).toBe(false);
  });

  it('masks English words and en-dash Thai segments inside spoiler-safe clues', () => {
    const good = approvedCatalog.find((s) => s.id === 'good-job')!;
    const round = buildQuizRound({
      target: good,
      pool: approvedCatalog,
      system: 'thsl',
      seed: 'mask-good',
    });
    const combined = round.clueLines.map((c) => c.value).join(' ').toLowerCase();
    expect(combined).not.toContain('good');
    expect(combined).not.toContain('เยี่ยม');
  });
});
