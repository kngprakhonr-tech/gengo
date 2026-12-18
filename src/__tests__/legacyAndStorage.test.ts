import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PROGRESS,
  isBackendAuthConfigured,
  loadProgress,
  loadUser,
  loginOrRegister,
  PROGRESS_KEY,
  saveLocalProfile,
  saveProgress,
} from '../services/api';

describe('legacyAndStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves legacy progress payloads and claimed quest IDs safely', async () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        signSystem: 'thsl',
        hasSwitchedSystem: true,
        completedLessons: ['1.1', '1.2'],
        claimedChests: [],
        claimedQuests: ['q-lv1', 'q-dual'],
        xp: 120,
        gems: 95,
        hearts: 4,
        streak: 3,
      })
    );

    const loaded = loadProgress();
    expect(loaded.completedLessons).toEqual(['1.1', '1.2']);
    expect(loaded.claimedQuests).toEqual(['q-lv1', 'q-dual']);
    expect(loaded.xp).toBe(120);
    expect(loaded.gems).toBe(95);

    await saveProgress(loaded);
    const savedRaw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') as Record<string, unknown>;
    expect(Object.keys(savedRaw).sort()).toEqual(Object.keys(DEFAULT_PROGRESS).sort());
  });

  it('falls back safely on corrupted progress storage', () => {
    localStorage.setItem(PROGRESS_KEY, 'not-json');
    const loaded = loadProgress();
    expect(loaded).toEqual(DEFAULT_PROGRESS);
  });

  it('refuses fake credential login when backend auth is unconfigured and supports local profile without email', async () => {
    expect(isBackendAuthConfigured()).toBe(false);
    await expect(
      loginOrRegister({
        mode: 'login',
        email: 'user@example.com',
        password: 'secret',
      })
    ).rejects.toThrow();

    const saved = saveLocalProfile({ name: 'มินท์', avatar: 'hero' });
    expect(saved.ok).toBe(true);
    expect(saved.user.isGuest).toBe(true);
    expect(saved.user.email).toBe('');
    expect(loadUser().name).toBe('มินท์');
  });
});
