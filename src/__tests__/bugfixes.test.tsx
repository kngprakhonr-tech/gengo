import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { DuoDictionaryView, DictionaryFilterState } from '../components/DuoDictionaryView';
import { DuoOnboarding } from '../components/DuoOnboarding';
import { FrogSticker } from '../components/FrogSticker';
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

    const draftTab = Array.from(container.querySelectorAll('button[role="tab"]')).find((btn) =>
      btn.textContent?.includes('รอตรวจ')
    );
    expect(draftTab).toBeDefined();

    await act(async () => {
      draftTab!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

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

  it('displays the blossom unlock banner synchronously after completing a due review quiz in App', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const yesterday = toLocalDayKey(new Date(Date.now() - 86400000));
    const seeded = createDefaultCompanionState();
    seeded.review['thsl:hello'] = {
      stage: 0,
      dueDay: yesterday,
      missed: true,
    };
    saveCompanionState('guest', seeded);

    await act(async () => {
      root.render(<App />);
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

    expect(container.textContent).toContain('ปลดล็อกดอกบัวใหม่ที่สระเคโระแล้ว');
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
});
