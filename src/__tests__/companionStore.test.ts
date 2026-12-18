import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearOwnedStorage,
  companionStorageKey,
  createDefaultCompanionState,
  loadCompanionState,
  OWNED_STORAGE_KEYS,
  recordQuizOutcome,
  sanitizeCompanionState,
  saveCompanionState,
  selectDueReviews,
  syncLessonAndWorldUnlocks,
} from '../state/companionStore';

describe('companionStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('handles corrupted localStorage safely without crashing', () => {
    localStorage.setItem(companionStorageKey('guest'), '{broken-json');
    const loaded = loadCompanionState('guest');
    expect(loaded.storageError).toBe(true);
    expect(loaded.state.version).toBe(1);
    expect(loaded.state.unlocked).toContain('hat-lily');
  });

  it('isolates companion state per user account ID', () => {
    const alice = createDefaultCompanionState();
    alice.saved.push('thsl:hello');
    alice.blossoms.push({ key: 'thsl:hello', system: 'thsl', signId: 'hello', bloomedDay: '2026-12-18' });
    saveCompanionState('alice', alice);

    const bobLoaded = loadCompanionState('bob');
    expect(bobLoaded.state.saved).toEqual([]);
    expect(bobLoaded.state.blossoms).toEqual([]);

    const aliceLoaded = loadCompanionState('alice');
    expect(aliceLoaded.state.saved).toEqual(['thsl:hello']);
    expect(aliceLoaded.state.blossoms).toHaveLength(1);
  });

  it('schedules miss for tomorrow, blocks immediate retry from advancing due date, and advances 3/7/14 on due reviews', () => {
    let state = createDefaultCompanionState();
    // Day 0: miss
    const missRes = recordQuizOutcome(state, {
      system: 'thsl',
      signId: 'hello',
      correct: false,
      today: '2026-12-18',
    });
    state = missRes.nextState;
    expect(state.review['thsl:hello']).toMatchObject({
      stage: 0,
      dueDay: '2026-12-19',
      missed: true,
    });
    expect(missRes.blossomAdded).toBeNull();

    // Same day immediate retry cannot advance dueDay or earn blossom
    const retryRes = recordQuizOutcome(state, {
      system: 'thsl',
      signId: 'hello',
      correct: true,
      today: '2026-12-18',
    });
    state = retryRes.nextState;
    expect(state.review['thsl:hello'].dueDay).toBe('2026-12-19');
    expect(state.review['thsl:hello'].stage).toBe(0);
    expect(retryRes.blossomAdded).toBeNull();

    // Day 1 (due): review succeeds -> +3 days, stage 1, opens unique blossom
    const due1 = recordQuizOutcome(state, {
      system: 'thsl',
      signId: 'hello',
      correct: true,
      today: '2026-12-19',
    });
    state = due1.nextState;
    expect(state.review['thsl:hello']).toMatchObject({
      stage: 1,
      dueDay: '2026-12-22',
      missed: false,
    });
    expect(due1.blossomAdded?.signId).toBe('hello');
    expect(state.blossoms).toHaveLength(1);
    expect(state.unlocked).toContain('hat-lotus');

    // Repeated submission on same day does not advance or duplicate blossom
    const dupDue = recordQuizOutcome(state, {
      system: 'thsl',
      signId: 'hello',
      correct: true,
      today: '2026-12-19',
    });
    state = dupDue.nextState;
    expect(state.blossoms).toHaveLength(1);
    expect(state.review['thsl:hello'].dueDay).toBe('2026-12-22');

    // Next due review -> +7 days, then +14 days cap
    state = recordQuizOutcome(state, { system: 'thsl', signId: 'hello', correct: true, today: '2026-12-22' }).nextState;
    expect(state.review['thsl:hello']).toMatchObject({ stage: 2, dueDay: '2026-12-29' });
    state = recordQuizOutcome(state, { system: 'thsl', signId: 'hello', correct: true, today: '2026-12-29' }).nextState;
    expect(state.review['thsl:hello']).toMatchObject({ stage: 3, dueDay: '2027-01-12' });
  });

  it('unlocks pink scarf once when 3 distinct missed signs bloom', () => {
    let state = createDefaultCompanionState();
    for (const id of ['hello', 'thank-you', 'sorry']) {
      state = recordQuizOutcome(state, { system: 'thsl', signId: id, correct: false, today: '2026-12-18' }).nextState;
      state = recordQuizOutcome(state, { system: 'thsl', signId: id, correct: true, today: '2026-12-19' }).nextState;
    }
    expect(state.blossoms).toHaveLength(3);
    expect(state.unlocked).toContain('pink-scarf');
  });

  it('skips retired IDs and orders due reviews by oldest dueDay then stable key (max 5)', () => {
    const state = sanitizeCompanionState({
      review: {
        'thsl:retired-sign': { stage: 0, dueDay: '2026-12-01', missed: true },
        'thsl:water': { stage: 0, dueDay: '2026-12-15', missed: true },
        'thsl:eat': { stage: 0, dueDay: '2026-12-15', missed: true },
        'thsl:hello': { stage: 0, dueDay: '2026-12-14', missed: true },
        'thsl:future': { stage: 1, dueDay: '2026-12-25', missed: false },
        'isl:hello': { stage: 0, dueDay: '2026-12-10', missed: true },
      },
    });
    const validIds = new Set(['hello', 'eat', 'water', 'future']);
    const due = selectDueReviews(state, 'thsl', validIds, '2026-12-18', 5);
    expect(due.map((d) => d.signId)).toEqual(['hello', 'eat', 'water']);
  });

  it('grants lesson/world unlocks idempotently and clears only selected owned storage keys', () => {
    let state = createDefaultCompanionState();
    const first = syncLessonAndWorldUnlocks(state, {
      completedLessons: ['1.1', '1.2', '1.3', '1.4'],
      claimedChests: [1],
      levelLessons: [{ level: 1, lessonIds: ['1.1', '1.2', '1.3', '1.4'] }],
    });
    expect(first.unlockedNow).toContain('leaf-pin');
    expect(first.unlockedNow).toContain('star-pin');
    expect(first.unlockedNow).toContain('bg-meadow');

    const second = syncLessonAndWorldUnlocks(first.nextState, {
      completedLessons: ['1.1', '1.2', '1.3', '1.4'],
      claimedChests: [1],
      levelLessons: [{ level: 1, lessonIds: ['1.1', '1.2', '1.3', '1.4'] }],
    });
    expect(second.unlockedNow).toEqual([]);

    localStorage.setItem('unrelated_app_key', 'keep-me');
    localStorage.setItem(OWNED_STORAGE_KEYS.progress, '{}');
    localStorage.setItem(OWNED_STORAGE_KEYS.settings, '{}');
    localStorage.setItem(companionStorageKey('guest'), '{}');

    clearOwnedStorage({ progress: true, companion: true, settings: false }, 'guest');
    expect(localStorage.getItem('unrelated_app_key')).toBe('keep-me');
    expect(localStorage.getItem(OWNED_STORAGE_KEYS.progress)).toBeNull();
    expect(localStorage.getItem(companionStorageKey('guest'))).toBeNull();
    expect(localStorage.getItem(OWNED_STORAGE_KEYS.settings)).toBe('{}');
  });
});
