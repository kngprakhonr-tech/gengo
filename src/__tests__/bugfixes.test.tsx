import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { DuoDictionaryView, DictionaryFilterState } from '../components/DuoDictionaryView';
import { DuoOnboarding } from '../components/DuoOnboarding';
import { FrogSticker } from '../components/FrogSticker';
import { SignStage } from '../components/SignStage';
import { SIGN_ENTRIES } from '../data/signData';
import { createApprovedSyntheticCatalog } from '../data/syntheticFixtures';
import { companionStorageKey, createDefaultCompanionState, saveCompanionState } from '../state/companionStore';
import { toLocalDayKey } from '../utils/calendar';
import { prepareLetters } from '../utils/prepareLetters';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('post-phase6 bugfixes', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('keeps spaces supported while grouping Thai marks and flagging emojis in prepareLetters', () => {
    const res = prepareLetters('มินท์ K9 🐸');
    expect(res.map((r) => r.ch)).toEqual(['มิ', 'น', 'ท์', ' ', 'K', '9', ' ', '🐸']);
    expect(res.slice(0, 7).every((r) => r.supported)).toBe(true);
    expect(res[7].supported).toBe(false);
  });

  it('does not show islReviewNote under ThSL signs in Dictionary, but shows it under the Draft/isl tab', async () => {
    const filterState: DictionaryFilterState = {
      query: '',
      category: 'all',
      scope: 'all',
      videoOnly: false,
      selectedId: 'good-job',
    };

    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({
        width: 900,
        height: 800,
        top: 0,
        left: 0,
        right: 900,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

    await act(async () => {
      root.render(
        <DuoDictionaryView
          signSystem="thsl"
          uiLanguage="th"
          reducedMotion
          defaultSlowVideo={false}
          savedKeys={[]}
          recentKeys={[]}
          filterState={filterState}
          onChangeFilterState={() => {}}
          onToggleSaveSign={() => {}}
          onPracticeInCamera={() => {}}
        />
      );
    });

    expect(container.textContent).not.toContain('International Sign');

    const draftToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="pending-draft-toggle"]'
    );
    expect(draftToggle).not.toBeNull();
    expect(draftToggle!.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      draftToggle!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(draftToggle!.getAttribute('aria-pressed')).toBe('true');
    expect(container.textContent).toContain('International Sign');
    rectSpy.mockRestore();
  });

  it('hides the compare systems button on narrow screens where split view is unavailable', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 375,
      height: 800,
      top: 0,
      left: 0,
      right: 375,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    await act(async () => {
      root.render(
        <DuoDictionaryView
          signSystem="thsl"
          uiLanguage="th"
          reducedMotion
          defaultSlowVideo={false}
          savedKeys={[]}
          recentKeys={[]}
          filterState={{
            query: '',
            category: 'all',
            scope: 'all',
            videoOnly: false,
            selectedId: 'hello',
          }}
          onChangeFilterState={() => {}}
          onToggleSaveSign={() => {}}
          onPracticeInCamera={() => {}}
        />
      );
    });

    expect(document.body.textContent).not.toContain('เทียบระบบภาษามือ');
  });

  it('switches onboarding wrong-answer retry CTA to clue review and clears choice when video fails', async () => {
    await act(async () => {
      root.render(
        <DuoOnboarding
          uiLanguage="th"
          reducedMotion
          onComplete={() => {}}
          onSkip={() => {}}
        />
      );
    });

    const tryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ลองฝึกคำแรก')
    );
    expect(tryBtn).toBeDefined();
    await act(async () => {
      tryBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const quizBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ลองทายคำนี้ดู')
    );
    expect(quizBtn).toBeDefined();
    await act(async () => {
      quizBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    await act(async () => {
      video!.dispatchEvent(new Event('error'));
    });

    const wrongRadio = container.querySelector<HTMLInputElement>(
      'input[type="radio"]:not([value="hello"])'
    );
    expect(wrongRadio).not.toBeNull();
    await act(async () => {
      wrongRadio!.click();
    });

    const checkBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ตรวจคำตอบ')
    );
    expect(checkBtn).toBeDefined();
    await act(async () => {
      checkBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ดูคำใบ้อีกครั้ง')
    );
    expect(retryBtn).toBeDefined();
    expect(container.textContent).not.toContain('ดูอีกครั้งแบบช้า');

    await act(async () => {
      retryBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(0);
  });

  it('displays the blossom unlock banner synchronously after completing a due review quiz for approved fixtures while keeping real unreviewed entries gated', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const yesterday = toLocalDayKey(new Date(Date.now() - 86400000));
    const seeded = createDefaultCompanionState();
    seeded.review['thsl:hello'] = {
      stage: 0,
      dueDay: yesterday,
      missed: true,
    };
    saveCompanionState('guest', seeded);

    // 1) Real unreviewed SIGN_ENTRIES must stay strictly gated (no scored choices, 0 blossoms)
    await act(async () => {
      root.render(<App />);
    });
    const gatedReviewBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ทบทวน 1 คำ')
    );
    expect(gatedReviewBtn).toBeDefined();
    await act(async () => {
      gatedReviewBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(
      container.querySelector('input[type="radio"][value="hello"]')
    ).toBeNull();
    expect(container.textContent).toContain('ลิงก์คลิปภายนอก · รอตรวจทาน');
    expect(container.textContent).not.toContain('ดอกบัวบานที่สระเคโระแล้ว');

    // 2) Approved synthetic fixture awards blossom synchronously upon honest settlement
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    localStorage.clear();
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    saveCompanionState('guest', seeded);

    await act(async () => {
      root.render(<App signEntries={createApprovedSyntheticCatalog()} />);
    });

    const reviewBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ทบทวน 1 คำ')
    );
    expect(reviewBtn).toBeDefined();

    await act(async () => {
      reviewBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const correctRadio = container.querySelector<HTMLInputElement>(
      'input[type="radio"][value="hello"]'
    );
    expect(correctRadio).not.toBeNull();
    const quizVideo = container.querySelector('video')!;
    expect(quizVideo).not.toBeNull();
    await act(async () => {
      Object.defineProperty(quizVideo, 'readyState', { configurable: true, get: () => 2 });
      Object.defineProperty(quizVideo, 'videoWidth', { configurable: true, get: () => 320 });
      quizVideo.dispatchEvent(new Event('loadeddata'));
    });
    await act(async () => {
      correctRadio!.click();
    });

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ตรวจคำตอบ')
    );
    expect(submitBtn).toBeDefined();
    await act(async () => {
      submitBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const finishBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('จบบทเรียน') || b.textContent?.includes('ดูสรุป')
    );
    expect(finishBtn).toBeDefined();
    await act(async () => {
      finishBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('ดอกบัวบานที่สระเคโระแล้ว');
    expect(localStorage.getItem(companionStorageKey('guest'))).toContain('thsl:hello');
  });

  it('defaults FrogSticker to the animated 24-frame GIF when reducedMotion is false', async () => {
    await act(async () => {
      root.render(<FrogSticker name="peace" size={48} />);
    });
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('src')).toBe('/frogs/peace.gif');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('renders static WebP frog artwork (not SVG) when reducedMotion or preferStatic is true', async () => {
    await act(async () => {
      root.render(<FrogSticker name="peace" size={48} reducedMotion />);
    });
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('src')).toBe('/frogs/static/peace.webp');
    expect(container.querySelector('svg')).toBeNull();

    await act(async () => {
      root.render(<FrogSticker name="hero" size={48} preferStatic />);
    });
    const img2 = container.querySelector('img');
    expect(img2).not.toBeNull();
    expect(img2!.getAttribute('src')).toBe('/frogs/static/hero.webp');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('hides loading overlay once SignStage video fires playing or canplay even across re-renders', async () => {
    const hello = SIGN_ENTRIES.find((s) => s.id === 'hello')!;
    const cb1 = () => {};
    const cb2 = () => {};

    await act(async () => {
      root.render(<SignStage sign={hello} system="thsl" uiLanguage="th" speed={1} onVideoError={cb1} />);
    });
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(container.textContent).toContain('กำลังโหลดคลิป…');

    await act(async () => {
      video!.dispatchEvent(new Event('playing'));
    });
    // Without a real decodable video frame (readyState=0, videoWidth=0), loading overlay MUST stay visible
    expect(container.textContent).toContain('กำลังโหลดคลิป…');

    await act(async () => {
      Object.defineProperty(video!, 'readyState', { configurable: true, get: () => 2 });
      Object.defineProperty(video!, 'videoWidth', { configurable: true, get: () => 320 });
      video!.dispatchEvent(new Event('loadeddata'));
    });
    expect(container.textContent).not.toContain('กำลังโหลดคลิป…');

    // Re-render with a new inline onVideoError callback; loading must NOT reappear
    await act(async () => {
      root.render(<SignStage sign={hello} system="thsl" uiLanguage="th" speed={1} onVideoError={cb2} />);
    });
    expect(container.textContent).not.toContain('กำลังโหลดคลิป…');
  });

  it('stops SignStage video genuinely at end without looping, shows ended badge, and preserves speed on replay', async () => {
    const hello = SIGN_ENTRIES.find((s) => s.id === 'hello')!;
    await act(async () => {
      root.render(<SignStage sign={hello} system="thsl" uiLanguage="th" speed={0.5} />);
    });
    const video = container.querySelector('video')!;
    expect(video.hasAttribute('loop')).toBe(false);

    const playSpy = vi.spyOn(video, 'play').mockResolvedValue(undefined);
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => 2 });
    Object.defineProperty(video, 'videoWidth', { configurable: true, get: () => 320 });
    await act(async () => {
      video.dispatchEvent(new Event('loadeddata'));
    });
    Object.defineProperty(video, 'ended', { value: true, configurable: true });
    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    video.currentTime = 4.2;

    await act(async () => {
      video.dispatchEvent(new Event('ended'));
    });
    expect(container.textContent).toContain('จบคลิปแล้ว');
    const playBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'เล่น'
    );
    expect(playBtn).toBeDefined();

    await act(async () => {
      playBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(video.currentTime).toBe(0);
    expect(video.playbackRate).toBe(0.5);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('จบคลิปแล้ว');
  });
});
