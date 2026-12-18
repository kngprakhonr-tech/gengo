import { describe, expect, it } from 'vitest';
import { SIGN_ENTRIES } from '../data/signData';
import { SignEntry } from '../types/sign';
import {
  extractSourceEntryId,
  getSignPrimaryLabel,
  getVideoCountForSystem,
  resolveSignMedia,
} from '../utils/signMedia';

describe('signMedia', () => {
  it('resolves distinct video URLs for thsl and never falls back to thsl video for isl', () => {
    const hello = SIGN_ENTRIES.find((s) => s.id === 'hello');
    expect(hello).toBeDefined();

    const thsl = resolveSignMedia(hello!, 'thsl');
    const isl = resolveSignMedia(hello!, 'isl');

    expect(thsl.hasVideo).toBe(true);
    expect(thsl.videoUrl).toContain('th-sl.com');
    expect(thsl.sourceEntryId).toBe('TH-SL #919');
    expect(thsl.reviewStatus).toBe('thsl-linked');

    expect(isl.hasVideo).toBe(false);
    expect(isl.videoUrl).toBeUndefined();
    expect(isl.reviewStatus).toBe('isl-unverified-text');
  });

  it('keeps distinct URLs when both tracks provide different videoUrl values', () => {
    const base = SIGN_ENTRIES[0];
    const dual: SignEntry = {
      ...base,
      thsl: { ...base.thsl, videoUrl: 'https://example.org/thsl-a.mp4' },
      isl: { ...base.isl, videoUrl: 'https://example.org/isl-b.mp4' },
    };

    const rTh = resolveSignMedia(dual, 'thsl');
    const rIsl = resolveSignMedia(dual, 'isl');

    expect(rTh.videoUrl).toBe('https://example.org/thsl-a.mp4');
    expect(rIsl.videoUrl).toBe('https://example.org/isl-b.mp4');
    expect(rTh.videoUrl).not.toBe(rIsl.videoUrl);
  });

  it('counts actual available video clips per system', () => {
    expect(getVideoCountForSystem(SIGN_ENTRIES, 'thsl')).toBe(12);
    expect(getVideoCountForSystem(SIGN_ENTRIES, 'isl')).toBe(0);
  });

  it('parses source entry ID and primary display labels cleanly', () => {
    expect(extractSourceEntryId('https://www.th-sl.com/80307/')).toBe('TH-SL #80307');
    expect(extractSourceEntryId(undefined)).toBeNull();
    const eat = SIGN_ENTRIES.find((s) => s.id === 'eat')!;
    expect(getSignPrimaryLabel(eat, 'thsl')).toBe('กิน');
    expect(getSignPrimaryLabel(eat, 'isl')).toBe('Eat');
  });
});
