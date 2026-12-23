import React, { StrictMode, act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { DuoCameraView } from '../components/DuoCameraView';
import { DuoDictionaryView, DictionaryFilterState } from '../components/DuoDictionaryView';
import { KeroPond } from '../components/KeroPond';
import { ViewErrorBoundary } from '../components/ViewErrorBoundary';
import { SIGN_ENTRIES } from '../data/signData';
import { createApprovedSyntheticCatalog } from '../data/syntheticFixtures';
import {
  DEFAULT_PROGRESS,
  loadProgressSnapshot,
  loadUserSnapshot,
  PROGRESS_KEY,
  USER_KEY,
} from '../services/api';
import {
  companionStorageKey,
  createDefaultCompanionState,
  loadCompanionSnapshot,
  saveCompanionState,
} from '../state/companionStore';
import { filterSigns, makeSignKey } from '../utils/searchSigns';
import { classifyWriteError, safeReadRaw, safeWriteRaw } from '../utils/storageSafety';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Phase 1 stability, large text, dictionary lookup, and contextual navigation', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.fontSize = '';
    delete document.documentElement.dataset.largeText;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('1.1 Storage failures & localized error boundary', () => {
    it('classifies missing, ok, denied, malformed, and future-schema snapshots purely without notifications', () => {
      expect(loadProgressSnapshot().status).toBe('missing');
      expect(loadUserSnapshot().status).toBe('missing');
      expect(loadCompanionSnapshot('guest').status).toBe('missing');

      localStorage.setItem(PROGRESS_KEY, '{bad-json');
      const malformed = loadProgressSnapshot();
      expect(malformed.status).toBe('malformed');
      expect(malformed.rawFingerprint).toBe('{bad-json');

      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...DEFAULT_PROGRESS, version: 99 }));
      const future = loadProgressSnapshot();
      expect(future.status).toBe('future-schema');

      localStorage.setItem(USER_KEY, JSON.stringify({ id: 'u1', name: 'Test', schemaVersion: 3 }));
      expect(loadUserSnapshot().status).toBe('future-schema');

      localStorage.setItem(companionStorageKey('guest'), JSON.stringify({ version: 4 }));
      expect(loadCompanionSnapshot('guest').status).toBe('future-schema');

      const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
      expect(loadProgressSnapshot().status).toBe('denied');
      expect(safeReadRaw(PROGRESS_KEY).status).toBe('denied');
      getSpy.mockRestore();

      expect(classifyWriteError(new DOMException('full', 'QuotaExceededError'))).toBe('quota');
      expect(classifyWriteError(new DOMException('denied', 'SecurityError'))).toBe('denied');
    });

    it('renders StrictMode App cleanly when getItem throws SecurityError and supports skip + all 4 tabs', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
      const setSpy = vi.spyOn(Storage.prototype, 'setItem');

      await act(async () => {
        root.render(
          <StrictMode>
            <App />
          </StrictMode>
        );
      });

      expect(container.querySelector('[data-storage-warning="denied"]')).not.toBeNull();
      const skipBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('ข้ามไปเลือกบทเรียน')
      );
      expect(skipBtn).toBeDefined();

      await act(async () => {
        skipBtn!.click();
      });

      // Learn tab is usable without crashing
      expect(container.textContent).toContain('ทักทาย & ท่าพื้นฐาน');
      // Never attempted to overwrite denied storage
      expect(setSpy).not.toHaveBeenCalled();

      // Switch across Dictionary, Practice, Profile safely
      for (const tabLabel of ['ค้นคำ', 'ฝึก', 'ฉัน', 'เรียน']) {
        const navBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find((b) =>
          b.textContent?.includes(tabLabel)
        );
        expect(navBtn).toBeDefined();
        await act(async () => {
          navBtn!.click();
        });
      }
      expect(container.querySelector('[data-storage-warning="denied"]')).not.toBeNull();
    });

    it('survives window.localStorage getter throwing SecurityError', async () => {
      const origDesc = Object.getOwnPropertyDescriptor(window, 'localStorage');
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('storage disabled', 'SecurityError');
        },
      });
      try {
        await act(async () => {
          root.render(<App />);
        });
        expect(container.querySelector('[data-storage-warning="denied"]')).not.toBeNull();
        const skipBtn = Array.from(container.querySelectorAll('button')).find((b) =>
          b.textContent?.includes('ข้ามไปเลือกบทเรียน')
        );
        await act(async () => {
          skipBtn!.click();
        });
        expect(container.textContent).toContain('ทักทาย & ท่าพื้นฐาน');
      } finally {
        if (origDesc) Object.defineProperty(window, 'localStorage', origDesc);
      }
    });

    it('shows quota warning when setItem throws QuotaExceededError', async () => {
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      });

      await act(async () => {
        root.render(<App />);
      });

      const dictTab = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find((b) =>
        b.textContent?.includes('ค้นคำ')
      )!;
      await act(async () => {
        dictTab.click();
      });

      // Trigger a save mutation on companion
      const res = safeWriteRaw('test_key', 'val');
      expect(res.status).toBe('quota');

      const learnTab = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find((b) =>
        b.textContent?.includes('เรียน')
      )!;
      await act(async () => {
        learnTab.click();
      });
      const systemBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="open-draft-shelf-btn"]'
      )!;
      expect(systemBtn).not.toBeNull();
      await act(async () => {
        systemBtn.click();
      });

      await act(async () => {
        await Promise.resolve();
      });

      expect(container.querySelector('[data-storage-warning="quota"]')).not.toBeNull();
    });

    it('preserves corrupt settings/progress/companion and future-schema records byte-for-byte', async () => {
      const corruptSettings = '{broken-settings';
      const futureProgress = JSON.stringify({ ...DEFAULT_PROGRESS, version: 99, xp: 777 });
      const corruptCompanion = '{broken-companion';
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      localStorage.setItem('kerosign_settings_v1', corruptSettings);
      localStorage.setItem(PROGRESS_KEY, futureProgress);
      localStorage.setItem(companionStorageKey('guest'), corruptCompanion);

      await act(async () => {
        root.render(<App />);
      });

      // Mutate progress (switch to draft shelf) and verify corrupt/future records stay intact
      const draftBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="open-draft-shelf-btn"]'
      )!;
      expect(draftBtn).not.toBeNull();
      await act(async () => {
        draftBtn.click();
        await Promise.resolve();
      });

      // Corrupt and future-schema records must remain untouched byte-for-byte!
      expect(localStorage.getItem('kerosign_settings_v1')).toBe(corruptSettings);
      expect(localStorage.getItem(PROGRESS_KEY)).toBe(futureProgress);
      expect(localStorage.getItem(companionStorageKey('guest'))).toBe(corruptCompanion);
      expect(container.querySelector('[data-storage-warning]')).not.toBeNull();
    });

    it('does not repeat localStorage.getItem calls on 5-second study timer ticks', async () => {
      vi.useFakeTimers();
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      const getSpy = vi.spyOn(Storage.prototype, 'getItem');

      await act(async () => {
        root.render(<App />);
      });
      const readsAfterBoot = getSpy.mock.calls.length;

      await act(async () => {
        vi.advanceTimersByTime(15_000);
      });
      expect(getSpy.mock.calls.length).toBe(readsAfterBoot);
    });

    it('surfaces conflict prompt on recovery retry when saved and temporary progress diverge', async () => {
      let blockReads = true;
      const mockStore: Record<string, string> = {
        kerosign_onboarding_done_v1: '1',
        [PROGRESS_KEY]: JSON.stringify({
          ...DEFAULT_PROGRESS,
          xp: 250,
          completedLessons: ['1.1'],
        }),
      };
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key: string) => {
        if (blockReads) throw new DOMException('blocked', 'SecurityError');
        return Object.prototype.hasOwnProperty.call(mockStore, key)
          ? mockStore[key]
          : null;
      });

      await act(async () => {
        root.render(<App />);
      });

      const skipBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('ข้ามไปเลือกบทเรียน')
      )!;
      await act(async () => {
        skipBtn.click();
      });

      // Dirty in-memory progress by switching to draft shelf
      const draftBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="open-draft-shelf-btn"]'
      )!;
      expect(draftBtn).not.toBeNull();
      await act(async () => {
        draftBtn.click();
        await Promise.resolve();
      });

      // Restore storage access with conflicting saved record
      blockReads = false;
      const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('ลองอีกครั้ง')
      )!;
      expect(retryBtn).toBeDefined();

      await act(async () => {
        retryBtn.click();
      });

      expect(container.querySelector('[data-storage-warning="conflict"]')).not.toBeNull();
      expect(container.textContent).toContain('ใช้ข้อมูลที่บันทึกไว้');
      expect(container.textContent).toContain('เก็บข้อมูลรอบนี้');
    });

    it('isolates per-user companion records on rapid profile changes', () => {
      const alice = createDefaultCompanionState();
      alice.saved.push('thsl:father');
      saveCompanionState('alice', alice);

      const bob = createDefaultCompanionState();
      bob.saved.push('thsl:water');
      saveCompanionState('bob', bob);

      expect(loadCompanionSnapshot('alice').value.saved).toEqual(['thsl:father']);
      expect(loadCompanionSnapshot('bob').value.saved).toEqual(['thsl:water']);
      expect(loadCompanionSnapshot('guest').value.saved).toEqual([]);
    });

    it('catches view errors in ViewErrorBoundary with details, retry, and safe navigation without clearing storage', async () => {
      localStorage.setItem('keep_me', 'yes');
      let shouldThrow = true;
      const Boom: React.FC = () => {
        if (shouldThrow) throw new Error('Simulated view crash');
        return <div>Recovered view</div>;
      };
      const onNav = vi.fn();
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await act(async () => {
        root.render(
          <ViewErrorBoundary uiLanguage="th" resetKey="tab-a" onNavigateSafe={onNav}>
            <Boom />
          </ViewErrorBoundary>
        );
      });

      expect(container.textContent).toContain('หน้านี้เกิดข้อผิดพลาดชั่วคราว');
      expect(container.textContent).toContain('Simulated view crash');
      expect(localStorage.getItem('keep_me')).toBe('yes');

      const dictNavBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('พจนานุกรม')
      )!;
      await act(async () => {
        dictNavBtn.click();
      });
      expect(onNav).toHaveBeenCalledWith('dictionary');

      shouldThrow = false;
      await act(async () => {
        root.render(
          <ViewErrorBoundary uiLanguage="th" resetKey="tab-b" onNavigateSafe={onNav}>
            <Boom />
          </ViewErrorBoundary>
        );
      });
      expect(container.textContent).toContain('Recovered view');
      errSpy.mockRestore();
    });
  });

  describe('1.2 Search input & proportional A+ text preference', () => {
    it('renders single clear action with type=text role=searchbox and preserves Thai combining marks', async () => {
      const Wrapper: React.FC = () => {
        const [state, setState] = React.useState<DictionaryFilterState>({
          query: 'เก้าอี้ Kero',
          category: 'all',
          scope: 'all',
          videoOnly: false,
          selectedId: null,
        });
        return (
          <DuoDictionaryView
            signSystem="thsl"
            uiLanguage="th"
            reducedMotion
            defaultSlowVideo={false}
            savedKeys={[]}
            recentKeys={[]}
            filterState={state}
            onChangeFilterState={setState}
            onToggleSaveSign={() => {}}
            onPracticeInCamera={() => {}}
          />
        );
      };

      await act(async () => {
        root.render(<Wrapper />);
      });

      const input = container.querySelector<HTMLInputElement>('#ks-dict-search')!;
      expect(input.type).toBe('text');
      expect(input.getAttribute('role')).toBe('searchbox');
      expect(input.value).toBe('เก้าอี้ Kero');

      const clearBtn = container.querySelector<HTMLButtonElement>(
        'button[aria-label="ล้างคำค้นหา"]'
      )!;
      expect(clearBtn).not.toBeNull();
      expect(
        input.parentElement?.querySelectorAll('button')
      ).toHaveLength(1);

      await act(async () => {
        clearBtn.click();
      });
      expect(input.value).toBe('');
      expect(document.activeElement).toBe(input);
    });

    it('uses data-large-text instead of overwriting documentElement.style.fontSize', async () => {
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      localStorage.setItem(
        'kerosign_settings_v1',
        JSON.stringify({
          uiLanguage: 'th',
          dailyGoalMinutes: 5,
          defaultSlowVideo: false,
          largeText: true,
          reducedMotionOverride: false,
          compactCompanion: false,
          dailyReminder: true,
        })
      );

      await act(async () => {
        root.render(<App />);
      });

      expect(document.documentElement.dataset.largeText).toBe('true');
      expect(document.documentElement.style.fontSize).toBe('');
    });
  });

  describe('1.3 Hidden dictionary matches & empty state differentiation', () => {
    it('detects exact hidden matches for พ่อ, Father, whitespace, phonetics, saved text entries, and category filters', () => {
      const fatherClipOn = filterSigns(SIGN_ENTRIES, {
        query: '  พ่อ  ',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'all',
        savedKeys: [],
        recentKeys: [],
      });
      expect(fatherClipOn.items).toHaveLength(0);
      expect(fatherClipOn.emptyReason).toBe('hidden-by-video-filter');
      expect(fatherClipOn.exactHiddenByVideoMatch?.id).toBe('father');

      const fatherEn = filterSigns(SIGN_ENTRIES, {
        query: 'Father',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'all',
        savedKeys: [],
        recentKeys: [],
      });
      expect(fatherEn.exactHiddenByVideoMatch?.id).toBe('father');

      const phonetic = filterSigns(SIGN_ENTRIES, {
        query: 'ขอบ-คุณ',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'all',
        savedKeys: [],
        recentKeys: [],
      });
      expect(phonetic.items.some((s) => s.id === 'thank-you')).toBe(true);

      const savedTextOnly = filterSigns(SIGN_ENTRIES, {
        query: '',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'saved',
        savedKeys: [makeSignKey('thsl', 'father')],
        recentKeys: [],
      });
      expect(savedTextOnly.emptyReason).toBe('hidden-by-video-filter');
      expect(savedTextOnly.hiddenByVideoItems.map((i) => i.id)).toEqual(['father']);

      const wrongCategory = filterSigns(SIGN_ENTRIES, {
        query: 'พ่อ',
        category: 'greetings',
        system: 'thsl',
        videoOnly: false,
        scope: 'all',
        savedKeys: [],
        recentKeys: [],
      });
      expect(wrongCategory.emptyReason).toBe('hidden-by-category-filter');
      expect(wrongCategory.matchesInScopeWithoutCategoryCount).toBe(1);

      const emptySavedWithVideoOn = filterSigns(SIGN_ENTRIES, {
        query: '',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'saved',
        savedKeys: [],
        recentKeys: [],
      });
      expect(emptySavedWithVideoOn.emptyReason).toBe('no-saved');

      const emptyRecentWithVideoOn = filterSigns(SIGN_ENTRIES, {
        query: '',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'recent',
        savedKeys: [],
        recentKeys: [],
      });
      expect(emptyRecentWithVideoOn.emptyReason).toBe('no-recent');

      const trueZero = filterSigns(SIGN_ENTRIES, {
        query: 'ไม่มีคำนี้แน่นอน999',
        category: 'all',
        system: 'thsl',
        videoOnly: true,
        scope: 'all',
        savedKeys: [],
        recentKeys: [],
      });
      expect(trueZero.emptyReason).toBe('no-matches');
    });

    it('recovers พ่อ in one action while retaining the query and clears stale selection on filter change', async () => {
      const Wrapper: React.FC = () => {
        const [state, setState] = React.useState<DictionaryFilterState>({
          query: 'พ่อ',
          category: 'all',
          scope: 'all',
          videoOnly: true,
          selectedId: 'hello',
        });
        return (
          <div>
            <span data-testid="selected-id">{state.selectedId ?? 'none'}</span>
            <DuoDictionaryView
              signSystem="thsl"
              uiLanguage="th"
              reducedMotion
              defaultSlowVideo={false}
              savedKeys={[]}
              recentKeys={[]}
              filterState={state}
              onChangeFilterState={setState}
              onToggleSaveSign={() => {}}
              onPracticeInCamera={() => {}}
            />
          </div>
        );
      };

      await act(async () => {
        root.render(<Wrapper />);
      });

      // Stale selectedId "hello" is cleared when filter hides it
      expect(container.querySelector('[data-testid="selected-id"]')?.textContent).toBe('none');
      expect(container.textContent).toContain('พบคำว่า พ่อ ในรายการที่ยังไม่มีคลิป');
      expect(container.textContent).toContain('ยังไม่มีคลิป · คำอธิบายท่า');

      const relaxBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('แสดงรายการที่ยังไม่มีคลิปด้วย')
      )!;
      await act(async () => {
        relaxBtn.click();
      });

      const input = container.querySelector<HTMLInputElement>('#ks-dict-search')!;
      expect(input.value).toBe('พ่อ');
      expect(container.textContent).toContain('พ่อ');
    });
  });

  describe('1.4 Contextual practice launch and lesson step return', () => {
    it('launches Practice with the selected lesson sign and returns to the same step', async () => {
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      const getUserMediaMock = vi.fn();
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: getUserMediaMock },
      });

      await act(async () => {
        root.render(<App />);
      });

      const startBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent?.includes('เริ่มเรียน')
      )!;
      await act(async () => {
        startBtn.click();
      });

      // Advance from step 1 (สวัสดี) to step 2 (เยี่ยมมาก)
      const nextBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent?.trim() === 'ไปต่อ'
      )!;
      await act(async () => {
        nextBtn.click();
      });
      expect(container.textContent).toContain('เยี่ยมมาก');

      // Launch mirror practice from step 2
      const mirrorBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent?.includes('ฝึกในกระจก')
      )!;
      await act(async () => {
        mirrorBtn.click();
        await Promise.resolve();
      });

      // Wait for lazy DuoCameraView resolution
      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      expect(getUserMediaMock).not.toHaveBeenCalled();
      expect(container.querySelector('main h1')?.textContent).toContain('เยี่ยมมาก');

      // Return back to Learn should restore Lesson 1 step 2 (เยี่ยมมาก)
      const backBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('main header button')).find((b) =>
        b.textContent?.includes('เรียน')
      )!;
      await act(async () => {
        backBtn.click();
      });

      expect(container.querySelector('[role="dialog"]')?.textContent).toContain('เยี่ยมมาก');
    });

    it('focuses the stage header and resets scrollTop to 0 under StrictMode double-effect', async () => {
      const mainEl = document.createElement('main');
      mainEl.id = 'ks-main-content';
      mainEl.scrollTop = 420;
      document.body.appendChild(mainEl);
      mainEl.appendChild(container);

      const rafQueue: FrameRequestCallback[] = [];
      let nextRafId = 1;
      const rafMap = new Map<number, FrameRequestCallback>();
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = nextRafId++;
        rafMap.set(id, cb);
        rafQueue.push(cb);
        return id;
      });
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
        rafMap.delete(id);
      });

      const flushRafWave = () => {
        const entries = Array.from(rafMap.entries());
        rafMap.clear();
        for (const [, cb] of entries) {
          cb(performance.now());
        }
      };

      try {
        await act(async () => {
          root.render(
            <StrictMode>
              <DuoCameraView
                isActiveTab
                practiceContext={{
                  system: 'thsl',
                  signId: 'hello',
                  source: 'lesson',
                  speed: 1,
                  returnTarget: 'learn',
                  launchNonce: 7,
                }}
                uiLanguage="th"
                reducedMotion
                tokens={[]}
                customWords={[]}
                onAddToken={() => {}}
                onAddCustomPhrase={() => {}}
                onUndoPhrase={() => {}}
                onClearPhrase={() => {}}
                onSelectSign={() => {}}
                onSpeedChange={() => {}}
                onToggleSignSystem={() => {}}
                onOpenInDictionary={() => {}}
                onReturnBack={() => {}}
                onLogSelfPractice={() => {}}
              />
            </StrictMode>
          );
        });

        await act(async () => {
          flushRafWave();
          flushRafWave();
        });

        expect(mainEl.scrollTop).toBe(0);
        expect(document.activeElement?.tagName).toBe('HEADER');
        expect(rafQueue.length).toBeGreaterThanOrEqual(2);
      } finally {
        document.body.appendChild(container);
        mainEl.remove();
      }
    });
  });

  describe('Mobile app frame containment', () => {
    it('renders #ks-app-frame capped at 430px and portals BottomSheet inside #ks-portal-root', async () => {
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      await act(async () => {
        root.render(<App />);
      });

      const frame = container.querySelector('#ks-app-frame');
      const shell = container.querySelector<HTMLElement & { inert: boolean }>('#ks-app-shell');
      const portalRoot = container.querySelector('#ks-portal-root');

      expect(frame).not.toBeNull();
      expect(frame?.className).toContain('max-w-[430px]');
      expect(shell).not.toBeNull();
      expect(portalRoot).not.toBeNull();
      expect(frame?.contains(shell!)).toBe(true);
      expect(frame?.contains(portalRoot!)).toBe(true);

      // Navigate to Dictionary and open a word detail BottomSheet
      const dictNavBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find(
        (b) => b.textContent?.includes('ค้นคำ')
      )!;
      await act(async () => {
        dictNavBtn.click();
      });

      const helloBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(
        (b) => b.textContent?.includes('สวัสดี')
      )!;
      await act(async () => {
        helloBtn.click();
      });

      const dialog = portalRoot?.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(frame?.contains(dialog!)).toBe(true);
      expect(shell?.contains(dialog!)).toBe(false);
      expect(shell?.inert).toBe(true);
    });
  });

  describe('Phase 1 corrective regression tests (review-a33b0ee)', () => {
    const seedTwoProfiles = () => {
      const store: Record<string, string> = {
        kerosign_onboarding_done_v1: '1',
        [USER_KEY]: JSON.stringify({
          id: 'demo2',
          name: 'Profile B',
          email: '',
          avatar: 'peace',
          isGuest: false,
        }),
        [companionStorageKey('guest')]: JSON.stringify({
          version: 1,
          saved: ['thsl:hello'],
        }),
        [companionStorageKey('demo2')]: JSON.stringify({
          version: 1,
          saved: ['thsl:thank-you'],
        }),
      };
      return store;
    };

    const installSelectiveStorageMock = (
      store: Record<string, string>,
      shouldBlockRead: (key: string) => boolean,
      shouldBlockWrite: () => boolean = () => false
    ) => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key: string) => {
        if (shouldBlockRead(key)) {
          throw new DOMException('blocked', 'SecurityError');
        }
        return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key: string, val: string) => {
        if (shouldBlockWrite()) {
          throw new DOMException('blocked', 'SecurityError');
        }
        store[key] = val;
      });
    };

    const clickNavTab = async (label: string) => {
      const btn = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find(
        (b) => b.textContent?.trim() === label
      );
      expect(btn).toBeDefined();
      await act(async () => {
        btn!.click();
      });
    };

    const clickButtonContaining = async (text: string, scope: ParentNode = document) => {
      const btn = Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent?.includes(text)
      );
      expect(btn).toBeDefined();
      await act(async () => {
        btn!.click();
      });
    };

    it('recovers Profile B from blocked user-only read with ONLY ขอบคุณ, persists น้ำ to demo2, keeps guest unchanged, and survives reload', async () => {
      const store = seedTwoProfiles();
      let blockUser = true;
      installSelectiveStorageMock(store, (k) => blockUser && k === USER_KEY);

      await act(async () => {
        root.render(<App />);
      });

      // While user identity is blocked, warning is visible and guest's สวัสดี must NOT leak
      expect(container.querySelector('[data-storage-warning]')).not.toBeNull();
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('บันทึกไว้', container);
      expect(container.textContent).not.toContain('สวัสดี\n');
      expect(container.querySelector('main')?.textContent).not.toContain('สวัสดี');

      // Unblock user key and click Retry (first button in warning banner)
      blockUser = false;
      const retryBtn = container.querySelector<HTMLButtonElement>('[data-storage-warning] button')!;
      await act(async () => {
        retryBtn.click();
      });

      // Profile B must display ONLY ขอบคุณ after recovery
      expect(container.querySelector('[data-storage-warning]')).toBeNull();
      const mainAfterRecover = container.querySelector('main')?.textContent ?? '';
      expect(mainAfterRecover).toContain('ขอบคุณ');
      expect(mainAfterRecover).not.toContain('สวัสดี');

      await clickNavTab('ฉัน');
      expect(container.querySelector('main h1')?.textContent).toBe('Profile B');

      // Save น้ำ in Dictionary — must persist directly to demo2 while guest stays untouched
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('ทั้งหมด (60)', container);
      const searchInput = container.querySelector<HTMLInputElement>('#ks-dict-search')!;
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value'
        )?.set;
        setter?.call(searchInput, 'น้ำ');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await clickButtonContaining('น้ำ', container.querySelector('main')!);
      await clickButtonContaining('บันทึกคำนี้', document.querySelector('[role="dialog"]')!);
      await act(async () => {
        await Promise.resolve();
      });

      expect(JSON.parse(store[companionStorageKey('demo2')]).saved).toEqual([
        'thsl:water',
        'thsl:thank-you',
      ]);
      expect(JSON.parse(store[companionStorageKey('guest')]).saved).toEqual(['thsl:hello']);

      // Simulate full reload by unmounting and remounting fresh App
      await act(async () => {
        root.unmount();
      });
      root = createRoot(container);
      await act(async () => {
        root.render(<App />);
      });
      await clickNavTab('ฉัน');
      expect(container.querySelector('main h1')?.textContent).toBe('Profile B');
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('บันทึกไว้', container);
      const reloadedText = container.querySelector('main')?.textContent ?? '';
      expect(reloadedText).toContain('น้ำ');
      expect(reloadedText).toContain('ขอบคุณ');
    });

    it('recovers Profile B and ขอบคุณ cleanly when all reads are denied then unblocked', async () => {
      const store = seedTwoProfiles();
      let blockAll = true;
      installSelectiveStorageMock(store, () => blockAll);

      await act(async () => {
        root.render(<App />);
      });
      expect(container.querySelector('[data-storage-warning="denied"]')).not.toBeNull();

      blockAll = false;
      const retryBtn = container.querySelector<HTMLButtonElement>('[data-storage-warning] button')!;
      await act(async () => {
        retryBtn.click();
      });

      expect(container.querySelector('[data-storage-warning]')).toBeNull();
      await clickNavTab('ฉัน');
      expect(container.querySelector('main h1')?.textContent).toBe('Profile B');
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('บันทึกไว้', container);
      const mainText = container.querySelector('main')?.textContent ?? '';
      expect(mainText).toContain('ขอบคุณ');
      expect(mainText).not.toContain('สวัสดี');
    });

    it('keeps temporary warning and protects both companion records when user recovers but companion:demo2 stays denied', async () => {
      const store = seedTwoProfiles();
      let blockUser = true;
      const blockDemo2Companion = true;
      installSelectiveStorageMock(
        store,
        (k) =>
          (blockUser && k === USER_KEY) ||
          (blockDemo2Companion && k === companionStorageKey('demo2'))
      );

      await act(async () => {
        root.render(<App />);
      });

      blockUser = false;
      const retryBtn = container.querySelector<HTMLButtonElement>('[data-storage-warning] button')!;
      await act(async () => {
        retryBtn.click();
      });

      // Profile B recovered, warning remains visible (temporary status), guest's สวัสดี not leaked
      await clickNavTab('ฉัน');
      expect(container.querySelector('main h1')?.textContent).toBe('Profile B');
      expect(container.querySelector('[data-storage-warning]')).not.toBeNull();

      await clickNavTab('ค้นคำ');
      await clickButtonContaining('บันทึกไว้', container);
      expect(container.querySelector('main')?.textContent).not.toContain('สวัสดี');

      // Saving น้ำ in memory must NOT overwrite either companion record on disk
      await clickButtonContaining('ทั้งหมด (60)', container);
      await clickButtonContaining('สวัสดี', container.querySelector('main')!);
      await clickButtonContaining('บันทึกคำนี้', document.querySelector('[role="dialog"]')!);
      expect(JSON.parse(store[companionStorageKey('demo2')]).saved).toEqual(['thsl:thank-you']);
      expect(JSON.parse(store[companionStorageKey('guest')]).saved).toEqual(['thsl:hello']);
    });

    it('handles rapid consecutive retry clicks without owner mismatch or duplicate writes', async () => {
      const store = seedTwoProfiles();
      let blockUser = true;
      installSelectiveStorageMock(store, (k) => blockUser && k === USER_KEY);
      const setSpy = vi.spyOn(Storage.prototype, 'setItem');

      await act(async () => {
        root.render(<App />);
      });

      blockUser = false;
      const retryBtn = container.querySelector<HTMLButtonElement>('[data-storage-warning] button')!;
      await act(async () => {
        retryBtn.click();
        retryBtn.click();
        retryBtn.click();
      });

      expect(container.querySelector('[data-storage-warning]')).toBeNull();
      expect(setSpy).not.toHaveBeenCalled();
      await clickNavTab('ฉัน');
      expect(container.querySelector('main h1')?.textContent).toBe('Profile B');
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('บันทึกไว้', container);
      expect(container.querySelector('main')?.textContent).toContain('ขอบคุณ');
      expect(container.querySelector('main')?.textContent).not.toContain('สวัสดี');
    });

    it('surfaces conflict for dirty guest edits and handles load-saved, keep-session, and stay-memory safely', async () => {
      const makeDirtyGuestScenario = async () => {
        const store = seedTwoProfiles();
        let blockUser = true;
        installSelectiveStorageMock(store, (k) => blockUser && k === USER_KEY);

        await act(async () => {
          root.unmount();
        });
        root = createRoot(container);
        await act(async () => {
          root.render(<App />);
        });

        // Create a dirty temporary companion edit while user identity is unknown (provisional guest)
        await clickNavTab('ค้นคำ');
        await clickButtonContaining('สวัสดี', container.querySelector('main')!);
        await clickButtonContaining('บันทึกคำนี้', document.querySelector('[role="dialog"]')!);
        await act(async () => {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        });

        // Now unblock user key and retry -> must surface conflict, never assign guest edit to demo2
        blockUser = false;
        const retryBtn = container.querySelector<HTMLButtonElement>('[data-storage-warning] button')!;
        await act(async () => {
          retryBtn.click();
        });
        expect(container.querySelector('[data-storage-warning="conflict"]')).not.toBeNull();
        expect(JSON.parse(store[companionStorageKey('demo2')]).saved).toEqual(['thsl:thank-you']);
        return store;
      };

      // Case A: load-saved switches cleanly to demo2 with ONLY ขอบคุณ
      const storeA = await makeDirtyGuestScenario();
      await clickButtonContaining('ใช้ข้อมูลที่บันทึกไว้', container);
      expect(container.querySelector('[data-storage-warning]')).toBeNull();
      await clickNavTab('ฉัน');
      expect(container.querySelector('main h1')?.textContent).toBe('Profile B');
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('บันทึกไว้', container);
      expect(container.querySelector('main')?.textContent).toContain('ขอบคุณ');
      expect(container.querySelector('main')?.textContent).not.toContain('สวัสดี');
      expect(JSON.parse(storeA[companionStorageKey('guest')]).saved).toEqual(['thsl:hello']);

      // Case B: keep-session keeps guest edits under guest — demo2 remains strictly untouched
      vi.restoreAllMocks();
      const storeB = await makeDirtyGuestScenario();
      await clickButtonContaining('เก็บข้อมูลรอบนี้', container);
      expect(JSON.parse(storeB[companionStorageKey('demo2')]).saved).toEqual(['thsl:thank-you']);

      // Case C: stay-memory keeps temporary warning and leaves both records untouched
      vi.restoreAllMocks();
      const storeC = await makeDirtyGuestScenario();
      await clickButtonContaining('ใช้ชั่วคราวต่อ', container);
      expect(container.querySelector('[data-storage-warning="denied"]')).not.toBeNull();
      expect(JSON.parse(storeC[companionStorageKey('demo2')]).saved).toEqual(['thsl:thank-you']);
      expect(JSON.parse(storeC[companionStorageKey('guest')]).saved).toEqual(['thsl:hello']);
    });

    it('renders keyboard-scrollable flex-col storage banner with Retry first and working collapse toggle', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });

      await act(async () => {
        root.render(<App />);
      });

      const banner = container.querySelector<HTMLElement>('[data-storage-warning]')!;
      expect(banner).not.toBeNull();
      expect(banner.getAttribute('role')).toBe('region');
      expect(banner.tabIndex).toBe(0);
      expect(banner.className).toContain('flex-col');
      expect(banner.className).toContain('ks-storage-banner');

      const buttons = Array.from(banner.querySelectorAll('button'));
      expect(buttons[0].textContent).toContain('ลองอีกครั้ง');

      const toggleBtn = buttons.find((b) => b.hasAttribute('aria-expanded'))!;
      expect(toggleBtn).toBeDefined();
      expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

      await act(async () => {
        toggleBtn.click();
      });
      expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
      expect(banner.textContent).toContain('เก็บชั่วคราว');
      expect(banner.querySelector('button')?.textContent).toContain('ลองอีกครั้ง');
    });

    it('restores focus to the previously selected dictionary word button after returning from Practice (with and without query)', async () => {
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      const rafQueue: FrameRequestCallback[] = [];
      let nextId = 1;
      const rafMap = new Map<number, FrameRequestCallback>();
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = nextId++;
        rafMap.set(id, cb);
        rafQueue.push(cb);
        return id;
      });
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
        rafMap.delete(id);
      });
      const flushRafs = async () => {
        for (let i = 0; i < 4; i++) {
          const batch = Array.from(rafMap.entries());
          if (batch.length === 0) break;
          rafMap.clear();
          await act(async () => {
            for (const [, cb] of batch) cb(performance.now());
          });
        }
      };

      await act(async () => {
        root.render(<App />);
      });
      await clickNavTab('ค้นคำ');

      // Subtest 1: with query 'ขอบคุณ'
      const searchInput = container.querySelector<HTMLInputElement>('#ks-dict-search')!;
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value'
        )?.set;
        setter?.call(searchInput, 'ขอบคุณ');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await clickButtonContaining('ขอบคุณ', container.querySelector('main')!);
      await clickButtonContaining('ฝึกท่านี้ในกระจก', document.querySelector('[role="dialog"]')!);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });
      await flushRafs();

      await clickButtonContaining('ค้นคำ', container.querySelector('main header')!);
      await flushRafs();

      const activeWithQuery = document.activeElement as HTMLElement | null;
      expect(activeWithQuery?.tagName).toBe('BUTTON');
      expect(activeWithQuery?.textContent).toContain('ขอบคุณ');
      expect(container.querySelector<HTMLInputElement>('#ks-dict-search')?.value).toBe('ขอบคุณ');

      // Subtest 2: without query ''
      const clearBtn = container.querySelector<HTMLButtonElement>(
        'button[aria-label="ล้างคำค้นหา"]'
      )!;
      await act(async () => {
        clearBtn.click();
      });
      await clickButtonContaining('ขอบคุณ', container.querySelector('main')!);
      await clickButtonContaining('ฝึกท่านี้ในกระจก', document.querySelector('[role="dialog"]')!);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });
      await flushRafs();

      await clickButtonContaining('ค้นคำ', container.querySelector('main header')!);
      await flushRafs();

      const activeNoQuery = document.activeElement as HTMLElement | null;
      expect(activeNoQuery?.tagName).toBe('BUTTON');
      expect(activeNoQuery?.textContent).toContain('ขอบคุณ');
      expect(container.querySelector<HTMLInputElement>('#ks-dict-search')?.value).toBe('');
    });

    it('blocks unreviewed peer comparison and provides stacked compare inside 430px frame only for reviewed counterparts', async () => {
      // 1) Default real unreviewed SIGN_ENTRIES blocks peer comparison while keeping draft note reachable
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      await act(async () => {
        root.render(<App />);
      });
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('สวัสดี', container.querySelector('main')!);

      const realDialog = document.querySelector('[role="dialog"]')!;
      expect(realDialog.textContent).not.toContain('เทียบระบบภาษามือ');
      expect(realDialog.textContent).toContain('การเทียบแบบคู่ขนานเปิดเฉพาะเมื่อทั้งสองระบบผ่านการตรวจทาน');
      const draftToggle = realDialog.querySelector<HTMLButtonElement>(
        '[data-testid="pending-draft-toggle"]'
      );
      expect(draftToggle).not.toBeNull();
      await act(async () => {
        draftToggle!.click();
      });
      expect(draftToggle!.getAttribute('aria-pressed')).toBe('true');

      // 2) Approved synthetic counterpart enables stacked vertical comparison inside 430px frame
      await act(async () => {
        root.unmount();
      });
      root = createRoot(container);
      localStorage.clear();
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      await act(async () => {
        root.render(<App signEntries={createApprovedSyntheticCatalog()} />);
      });
      await clickNavTab('ค้นคำ');
      await clickButtonContaining('สวัสดี', container.querySelector('main')!);

      const dialog = document.querySelector('[role="dialog"]')!;
      const compareBtn = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent?.includes('เทียบระบบภาษามือ')
      )!;
      expect(compareBtn).toBeDefined();
      expect(compareBtn.getAttribute('aria-pressed')).toBe('false');

      await act(async () => {
        compareBtn.click();
      });
      expect(compareBtn.getAttribute('aria-pressed')).toBe('true');
      expect(dialog.textContent).toContain('ภาษามือไทย (ThSL)');
      expect(dialog.textContent).toContain('ASL');

      // Clicking the draft note toggle exits compare cleanly
      const syntheticDraftToggle = dialog.querySelector<HTMLButtonElement>(
        '[data-testid="pending-draft-toggle"]'
      )!;
      await act(async () => {
        syntheticDraftToggle.click();
      });
      expect(compareBtn.getAttribute('aria-pressed')).toBe('false');
    });
  });

  describe('KeroPond large-text header & wardrobe focus regression', () => {
    it('renders zero and multi-digit totals in Thai and English without truncation and uses a bounded wrap basis', async () => {
      const zeroCompanion = createDefaultCompanionState();
      const multiCompanion = createDefaultCompanionState();
      multiCompanion.blossoms = Array.from({ length: 24 }, (_, idx) => ({
        key: `thsl:blossom-${idx + 1}`,
        system: 'thsl' as const,
        signId: `blossom-${idx + 1}`,
        bloomedDay: '2026-12-22',
      }));
      multiCompanion.saved = Array.from({ length: 128 }, (_, idx) => `thsl:seed-${idx + 1}`);

      const cases = [
        {
          lang: 'th' as const,
          companion: zeroCompanion,
          heading: 'สระบัวของเคโระ',
          counts: 'ดอกบัวที่บานแล้ว 0 ดอก · เมล็ดคำที่บันทึก 0 คำ',
        },
        {
          lang: 'th' as const,
          companion: multiCompanion,
          heading: 'สระบัวของเคโระ',
          counts: 'ดอกบัวที่บานแล้ว 24 ดอก · เมล็ดคำที่บันทึก 128 คำ',
        },
        {
          lang: 'en' as const,
          companion: zeroCompanion,
          heading: "Kero's Pond",
          counts: '0 blossom(s) · 0 saved seed(s)',
        },
        {
          lang: 'en' as const,
          companion: multiCompanion,
          heading: "Kero's Pond",
          counts: '24 blossom(s) · 128 saved seed(s)',
        },
      ];

      for (const c of cases) {
        await act(async () => {
          root.render(
            <KeroPond
              companion={c.companion}
              uiLanguage={c.lang}
              reducedMotion
              onFeedKero={() => {}}
              onWaterPond={() => {}}
              onOpenSign={() => {}}
              onRemoveSavedSign={() => {}}
              onOpenWardrobe={() => {}}
            />
          );
        });

        const heading = container.querySelector('h2')!;
        const counts = heading.parentElement?.querySelector('p')!;
        const textBlock = heading.parentElement!;

        expect(heading.textContent).toBe(c.heading);
        expect(counts.textContent).toBe(c.counts);
        expect(heading.className).not.toContain('truncate');
        expect(counts.className).not.toContain('truncate');
        expect(textBlock.className).toContain('min-w-[min(100%,11rem)]');
        expect(textBlock.className).toContain('basis-[min(100%,11rem)]');
        expect(textBlock.className).toContain('max-w-full');
        expect(textBlock.className).not.toContain('flex-1');
        expect(textBlock.className).not.toContain('min-w-0');
      }
    });

    it('opens KeroWardrobe inside #ks-portal-root/#ks-app-frame and restores focus to the wardrobe button on Escape', async () => {
      localStorage.setItem('kerosign_onboarding_done_v1', '1');
      let nextRafId = 1;
      const rafMap = new Map<number, FrameRequestCallback>();
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = nextRafId++;
        rafMap.set(id, cb);
        return id;
      });
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
        rafMap.delete(id);
      });
      const flushRafs = async () => {
        for (let i = 0; i < 4; i++) {
          const batch = Array.from(rafMap.entries());
          if (batch.length === 0) break;
          rafMap.clear();
          await act(async () => {
            for (const [, cb] of batch) cb(performance.now());
          });
        }
      };

      await act(async () => {
        root.render(<App />);
      });

      const profileTab = Array.from(
        container.querySelectorAll<HTMLButtonElement>('nav button')
      ).find((b) => b.textContent?.trim() === 'ฉัน')!;
      await act(async () => {
        profileTab.click();
        await Promise.resolve();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });

      const wardrobeBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent?.includes('ตู้เสื้อผ้าเคโระ')
      )!;
      expect(wardrobeBtn).toBeDefined();

      await act(async () => {
        wardrobeBtn.focus();
        wardrobeBtn.click();
        await Promise.resolve();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 120));
      });
      await flushRafs();

      const frame = container.querySelector('#ks-app-frame')!;
      const portalRoot = container.querySelector('#ks-portal-root')!;
      const dialog = portalRoot.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(frame.contains(dialog!)).toBe(true);

      await act(async () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      });
      await flushRafs();

      expect(container.querySelector('[role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(wardrobeBtn);
    });
  });
});
