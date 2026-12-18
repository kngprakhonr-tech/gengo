import { expect, it } from 'vitest';
import { SIGN_ENTRIES } from '../data/signData';
import { prepareLetters } from '../utils/prepareLetters';
import { resolveSignMedia } from '../utils/signMedia';

it('keeps Thai marks with their base and flags unsupported input', () => {
  const letters = prepareLetters(' มินท์ ');
  expect(letters.map(x => x.ch)).toEqual(['มิ', 'น', 'ท์']);
  expect(letters.every(x => x.supported)).toBe(true);
  expect(prepareLetters('K9🐸').map(x => x.supported)).toEqual([true, true, false]);
  expect(prepareLetters('   ')).toEqual([]);
});

it('keeps draft cross-language claims out of the tips and comparisons', () => {
  for (const entry of SIGN_ENTRIES) {
    for (const system of ['thsl', 'isl'] as const) {
      const { params, videoUrl, sourcePageUrl } = resolveSignMedia(entry, system);
      expect(params.differenceNote).toBeUndefined();
      expect(params.memoryTip + params.orientation).not.toMatch(/ASL|ISL|สากล/i);
      if (videoUrl) expect(sourcePageUrl).toMatch(/^https:\/\/www\.th-sl\.com\/\d+/);
    }
  }
});
