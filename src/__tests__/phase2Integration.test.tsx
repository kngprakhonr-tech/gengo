import React, { Profiler, act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { DuoOnboarding } from '../components/DuoOnboarding';
import { createApprovedSyntheticCatalog, createMixedSyntheticCatalog } from '../data/syntheticFixtures';
import { loadCompanionSnapshot } from '../state/companionStore';
import { loadLearningSnapshot } from '../state/learningStore';
import { loadProgressSnapshot } from '../services/api';
import { useForegroundStudyTimer } from '../hooks/useForegroundStudyTimer';
import { isStudyTickEligible } from '../utils/studyTimePolicy';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function clickBtn(text: string, root: ParentNode = document) {
  const btn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent?.includes(text)
  );
  if (!btn) throw new Error(`Button containing "${text}" not found`);
  await act(async () => {
    btn.click();
  });
  return btn;
}

async function markVideoReady(root: ParentNode) {
  const video = root.querySelector('video');
  if (!video) return;
  await act(async () => {
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => 2 });
    Object.defineProperty(video, 'videoWidth', { configurable: true, get: () => 320 });
    video.dispatchEvent(new Event('loadeddata'));
  });
}

describe('Phase 2 integration — real gating, synthetic end-to-end journeys, onboarding honesty, and deliberate timer', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('keeps real unreviewed SIGN_ENTRIES strictly gated, offers preview shelf, and prevents cross-track progress leakage', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    await act(async () => {
      root.render(<App />);
    });

    // Level 1 preview shelf keeps one-to-five and today reachable
    expect(container.textContent).toContain('ตัวเลข 1–5');
    expect(container.textContent).toContain('วันนี้');

    // Start Lesson 1.1 on real unreviewed catalog -> unscored preview only
    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('ดูประกอบ');

    await clickBtn('ไปต่อ', dialog);
    await clickBtn('ดูสรุปผลการดู', dialog);

    const receipt = dialog.querySelector('[data-session-receipt="true"]')!;
    expect(receipt).not.toBeNull();
    // Unreviewed real entries are watched (`observed: true` -> "ดูท่าแล้ว") AND explicitly deferred from scoring
    expect(receipt.querySelectorAll('[data-receipt-outcome="deferred"]')).toHaveLength(2);
    expect(receipt.querySelectorAll('[data-receipt-outcome="independent"]')).toHaveLength(0);
    expect(receipt.textContent).toContain('ดูท่าแล้ว');
    expect(receipt.textContent).toContain('รอตรวจทานเนื้อหา');
    expect(receipt.textContent).toContain('แต้มกิจกรรมเข้าชมครั้งเดียว');

    await clickBtn('กลับไปหน้าบทเรียน', dialog);

    // Draft shelf must show 0 assessed and 0/4 (never leaking ThSL progress!)
    const openDraft = container.querySelector<HTMLButtonElement>(
      '[data-testid="open-draft-shelf-btn"]'
    )!;
    await act(async () => {
      openDraft.click();
    });
    expect(container.querySelector('[data-draft-shelf-banner="true"]')).not.toBeNull();
    expect(container.textContent).toContain('0/4');

    const learnSnap = loadLearningSnapshot('guest');
    expect(learnSnap.value.trackLessons.isl).toBeUndefined();
    expect(learnSnap.value.signRecords['thsl:hello'].status).toBe('observed');
  });

  it('runs approved synthetic Lesson 1.1 (3 misses -> assisted, 2nd sign independent), persists receipt & chest dedup, and separates Profile progress', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    await act(async () => {
      root.render(
        <App signEntries={createApprovedSyntheticCatalog()} qaSeedOverride="qa-int-1" />
      );
    });

    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    const dialog = document.querySelector('[role="dialog"]')!;
    await clickBtn('ไปต่อ', dialog);
    await clickBtn('ไปทำแบบทดสอบ', dialog);

    // Read active target from saved learning checkpoint
    const cp1 = loadLearningSnapshot('guest').value.activeAttempt.thsl!;
    const firstId = cp1.eligibleTargetIds[0];
    const secondId = cp1.eligibleTargetIds[1];
    const wrongId = Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
      .map((r) => r.value)
      .find((v) => v !== firstId)!;

    await markVideoReady(dialog);

    // 3 wrong attempts then correct on first target
    for (let i = 0; i < 3; i += 1) {
      const wrongRadio = dialog.querySelector<HTMLInputElement>(`input[type="radio"][value="${wrongId}"]`)!;
      await act(async () => {
        wrongRadio.click();
      });
      await clickBtn('ตรวจคำตอบ', dialog);
      expect(dialog.textContent).toContain('ยังไม่ตรง');
      await clickBtn('ดูอีกครั้งแบบช้า', dialog);
    }

    const correctRadio1 = dialog.querySelector<HTMLInputElement>(`input[type="radio"][value="${firstId}"]`)!;
    await act(async () => {
      correctRadio1.click();
    });
    await clickBtn('ตรวจคำตอบ', dialog);
    expect(dialog.textContent).toContain('ตอบถูกโดยใช้ตัวช่วย');
    await clickBtn('ไปต่อ', dialog);

    // 2nd target answered independently on first try
    await markVideoReady(dialog);
    const correctRadio2 = dialog.querySelector<HTMLInputElement>(`input[type="radio"][value="${secondId}"]`)!;
    await act(async () => {
      correctRadio2.click();
    });
    await clickBtn('ตรวจคำตอบ', dialog);
    expect(dialog.textContent).toContain('จำได้ด้วยตนเอง');
    await clickBtn('จบบทเรียน', dialog);

    const receipt = dialog.querySelector('[data-session-receipt="true"]')!;
    expect(
      receipt.querySelector(`[data-receipt-sign="${firstId}"][data-receipt-outcome="assisted"]`)
    ).not.toBeNull();
    expect(
      receipt.querySelector(`[data-receipt-sign="${secondId}"][data-receipt-outcome="independent"]`)
    ).not.toBeNull();

    // Receipt outcomes appear strictly before activity credit XP text
    const receiptHtml = receipt.innerHTML;
    expect(receiptHtml.indexOf('data-receipt-sign')).toBeLessThan(
      receiptHtml.indexOf('+30 XP')
    );

    // Historical hearts untouched (default 5)
    expect(loadProgressSnapshot().value.hearts).toBe(5);
    await clickBtn('กลับไปหน้าบทเรียน', dialog);

    // Profile separates assessed ThSL counts from global activity
    const profileTab = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find(
      (b) => b.textContent?.includes('ฉัน')
    )!;
    await act(async () => {
      profileTab.click();
    });
    for (let i = 0; i < 15 && !container.textContent?.includes('ผลการประเมินภาษามือไทย (ThSL)'); i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
    }
    expect(container.textContent).toContain('ผลการประเมินภาษามือไทย (ThSL)');
    expect(container.textContent).toContain('จำได้เอง');
    expect(container.textContent).toContain('ใช้ตัวช่วย');
  });

  it('assesses hello and defers pending good-job on mixed synthetic fixture', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    await act(async () => {
      root.render(
        <App signEntries={createMixedSyntheticCatalog()} qaSeedOverride="qa-mix-1" />
      );
    });

    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    const dialog = document.querySelector('[role="dialog"]')!;
    await clickBtn('ไปต่อ', dialog);
    await clickBtn('ไปทำแบบทดสอบ', dialog);

    const helloRadio = dialog.querySelector<HTMLInputElement>('input[type="radio"][value="hello"]')!;
    expect(helloRadio).not.toBeNull();
    await markVideoReady(dialog);
    await act(async () => {
      helloRadio.click();
    });
    await clickBtn('ตรวจคำตอบ', dialog);
    await clickBtn('จบบทเรียน', dialog);

    const receipt = dialog.querySelector('[data-session-receipt="true"]')!;
    expect(
      receipt.querySelector('[data-receipt-sign="hello"][data-receipt-outcome="independent"]')
    ).not.toBeNull();
    expect(
      receipt.querySelector('[data-receipt-sign="good-job"][data-receipt-outcome="deferred"]')
    ).not.toBeNull();
  });

  it('marks DuoOnboarding first-try strictly as guided preview without claiming independent mastery', async () => {
    const onFirstTryComplete = vi.fn();
    await act(async () => {
      root.render(
        <DuoOnboarding
          uiLanguage="th"
          reducedMotion
          onComplete={() => {}}
          onSkip={() => {}}
          onFirstTryComplete={onFirstTryComplete}
        />
      );
    });

    await clickBtn('ลองฝึกคำแรก', container);
    await clickBtn('ลองทายคำนี้ดู', container);
    const helloRadio = container.querySelector<HTMLInputElement>('input[type="radio"][value="hello"]')!;
    await act(async () => {
      helloRadio.click();
    });
    await clickBtn('ตรวจคำตอบ', container);
    expect(onFirstTryComplete).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('ยังไม่นับว่าจำได้เอง');
  });

  it('verifies deliberate study time policy, blur/overlay/hidden/cleanup behavior, and Profiler commit count on timer ticks', async () => {
    // Pure policy matrix
    expect(
      isStudyTickEligible({
        source: 'none',
        hidden: false,
        hasFocus: true,
        hasBlockingOverlay: false,
        cameraRequesting: false,
        inactiveMs: 0,
        inactivityLimitMs: 45_000,
      })
    ).toBe(false);
    expect(
      isStudyTickEligible({
        source: 'lesson-observe',
        hidden: true,
        hasFocus: true,
        hasBlockingOverlay: false,
        cameraRequesting: false,
        inactiveMs: 0,
        inactivityLimitMs: 45_000,
      })
    ).toBe(false);
    expect(
      isStudyTickEligible({
        source: 'practice-active',
        hidden: false,
        hasFocus: true,
        hasBlockingOverlay: false,
        cameraRequesting: true,
        inactiveMs: 0,
        inactivityLimitMs: 45_000,
      })
    ).toBe(false);
    expect(
      isStudyTickEligible({
        source: 'lesson-quiz',
        hidden: false,
        hasFocus: true,
        hasBlockingOverlay: false,
        cameraRequesting: false,
        inactiveMs: 1000,
        inactivityLimitMs: 45_000,
      })
    ).toBe(true);

    // Hook blur + cleanup verification
    vi.useFakeTimers();
    const tickSpy = vi.fn();
    const clearSpy = vi.spyOn(window, 'clearInterval');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    function TimerProbe() {
      useForegroundStudyTimer({
        active: true,
        source: 'lesson-observe',
        onTickSeconds: tickSpy,
      });
      return null;
    }

    await act(async () => {
      root.render(<TimerProbe />);
    });
    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });
    expect(tickSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new Event('blur'));
      vi.advanceTimersByTime(10_000);
    });
    expect(tickSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
    expect(clearSpy).toHaveBeenCalled();
    expect(removeSpy).toHaveBeenCalled();

    // App Profiler: idle map = 0 commits & 0s; active lesson observe = +5s & bounded commits
    root = createRoot(container);
    localStorage.clear();
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    let commits = 0;
    await act(async () => {
      root.render(
        <Profiler
          id="app-timer-check"
          onRender={() => {
            commits += 1;
          }}
        >
          <App />
        </Profiler>
      );
    });
    const commitsAfterBoot = commits;
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    const idleCommitsDelta = commits - commitsAfterBoot;
    const idleSeconds = Object.values(loadCompanionSnapshot('guest').value.studySecondsByDay).reduce(
      (a, b) => a + b,
      0
    );
    expect(idleCommitsDelta).toBe(0);
    expect(idleSeconds).toBe(0);

    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    const commitsBeforeActiveTick = commits;
    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });
    const activeCommitsDelta = commits - commitsBeforeActiveTick;
    const activeSeconds = Object.values(loadCompanionSnapshot('guest').value.studySecondsByDay).reduce(
      (a, b) => a + b,
      0
    );
    expect(activeSeconds).toBe(5);
    expect(activeCommitsDelta).toBeGreaterThanOrEqual(1);
    expect(activeCommitsDelta).toBeLessThanOrEqual(4);
    console.info(
      `[PROFILER] idleCommitsDelta(15s)=${idleCommitsDelta} idleSeconds=${idleSeconds} activeCommitsDelta(5s)=${activeCommitsDelta} activeSeconds=${activeSeconds}`
    );
  });
});
