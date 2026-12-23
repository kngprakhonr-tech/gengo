import { describe, expect, it } from 'vitest';
import { SIGN_ENTRIES } from '../data/signData';
import { SignEntry } from '../types/sign';
import { buildQuizRound, selectQuizTargets } from '../utils/quizEngine';

describe('quizEngine', () => {
  it('samples distractors without replacement, excludes duplicate labels, and freezes choice order per seed', () => {
    const target = SIGN_ENTRIES.find((s) => s.id === 'hello')!;
    const roundA = buildQuizRound({
      target,
      pool: SIGN_ENTRIES,
      system: 'thsl',
      seed: 'lesson-1.1-attempt-1',
    });
    const roundB = buildQuizRound({
      target,
      pool: SIGN_ENTRIES,
      system: 'thsl',
      seed: 'lesson-1.1-attempt-1',
    });

    expect(roundA.mode).toBe('multiple-choice');
    expect(roundA.options.length).toBe(4);
    expect(roundA.options.map((o) => o.id)).toEqual(roundB.options.map((o) => o.id));

    const ids = new Set(roundA.options.map((o) => o.id));
    expect(ids.size).toBe(4);
    expect(ids.has('hello')).toBe(true);

    const labels = new Set(roundA.options.map((o) => o.wordTh.split(' / ')[0].trim()));
    expect(labels.size).toBe(4);
  });

  it('prefers same-category distractors when available', () => {
    const target = SIGN_ENTRIES.find((s) => s.id === 'hello')!; // greetings
    const round = buildQuizRound({
      target,
      pool: SIGN_ENTRIES,
      system: 'thsl',
      seed: 'cat-check',
    });
    const sameCategoryCount = round.options.filter((o) => o.category === 'greetings').length;
    expect(sameCategoryCount).toBe(4);
  });

  it('falls back to unscored self-review when fewer than 2 unique options remain', () => {
    const target = SIGN_ENTRIES[0];
    const dup: SignEntry = { ...SIGN_ENTRIES[1], wordTh: target.wordTh };
    const round = buildQuizRound({
      target,
      pool: [target, dup],
      system: 'thsl',
      seed: 'tiny-pool',
    });
    expect(round.mode).toBe('self-review');
    expect(round.options).toHaveLength(1);
  });

  it('includes all distinct targets in seeded order rather than locking on a single item', () => {
    const slice = SIGN_ENTRIES.slice(0, 4);
    const expectedIds = slice.map((s) => s.id).sort();
    const firstChoices = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      const targets = selectQuizTargets(slice, 'learn', `attempt-${i}`);
      expect(targets).toHaveLength(slice.length);
      expect(targets.map((s) => s.id).sort()).toEqual(expectedIds);
      firstChoices.add(targets[0].id);
    }
    expect(firstChoices.size).toBeGreaterThan(1);
  });

  it('masks target words inside spoiler-safe text clues', () => {
    const target = SIGN_ENTRIES.find((s) => s.id === 'love')!;
    const round = buildQuizRound({
      target,
      pool: SIGN_ENTRIES,
      system: 'isl',
      seed: 'mask-check',
    });
    expect(round.media.hasVideo).toBe(false);
    const combined = round.clueLines.map((c) => c.value).join(' ');
    expect(combined.toLowerCase()).not.toContain('love');
  });
});
