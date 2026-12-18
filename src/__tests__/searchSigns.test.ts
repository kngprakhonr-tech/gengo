import { describe, expect, it } from 'vitest';
import { SIGN_ENTRIES } from '../data/signData';
import { filterSigns, makeSignKey, normalizeSearchText } from '../utils/searchSigns';

describe('searchSigns', () => {
  it('normalizes Unicode NFC and collapses extra spaces while preserving Thai marks', () => {
    const nfd = 'คำว่า'.normalize('NFD');
    const nfc = normalizeSearchText(`  ${nfd}   `);
    expect(nfc).toBe('คำว่า'.normalize('NFC'));

    const res = filterSigns(SIGN_ENTRIES, {
      query: '  น้ำ  ',
      category: 'all',
      system: 'thsl',
      videoOnly: false,
      scope: 'all',
      savedKeys: [],
      recentKeys: [],
    });
    expect(res.items.some((s) => s.id === 'water')).toBe(true);
  });

  it('distinguishes unavailable media from zero search matches', () => {
    const islVideo = filterSigns(SIGN_ENTRIES, {
      query: '',
      category: 'all',
      system: 'isl',
      videoOnly: true,
      scope: 'all',
      savedKeys: [],
      recentKeys: [],
    });
    expect(islVideo.items).toHaveLength(0);
    expect(islVideo.hasAnyVideoInSystem).toBe(false);
    expect(islVideo.emptyReason).toBe('unavailable-media');

    const noMatches = filterSigns(SIGN_ENTRIES, {
      query: 'คำที่ไม่มีอยู่จริงxyz',
      category: 'all',
      system: 'thsl',
      videoOnly: false,
      scope: 'all',
      savedKeys: [],
      recentKeys: [],
    });
    expect(noMatches.items).toHaveLength(0);
    expect(noMatches.emptyReason).toBe('no-matches');
  });

  it('supports saved and recent scopes cleanly', () => {
    const saved = filterSigns(SIGN_ENTRIES, {
      query: '',
      category: 'all',
      system: 'thsl',
      videoOnly: false,
      scope: 'saved',
      savedKeys: [makeSignKey('thsl', 'thank-you')],
      recentKeys: [],
    });
    expect(saved.items.map((i) => i.id)).toEqual(['thank-you']);

    const recent = filterSigns(SIGN_ENTRIES, {
      query: '',
      category: 'all',
      system: 'thsl',
      videoOnly: false,
      scope: 'recent',
      savedKeys: [],
      recentKeys: [makeSignKey('thsl', 'water'), makeSignKey('thsl', 'hello')],
    });
    expect(recent.items.map((i) => i.id)).toEqual(['water', 'hello']);
  });
});
