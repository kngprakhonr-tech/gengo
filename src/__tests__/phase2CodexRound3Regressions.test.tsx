import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { SessionReceipt } from '../components/SessionReceipt';
import { SIGN_ENTRIES } from '../data/signData';
import { DEFAULT_PROGRESS, PROGRESS_KEY, USER_KEY } from '../services/api';
import {
  clearCompanionResume,
  companionStorageKey,
  createDefaultCompanionState,
  loadCompanionSnapshot,
  OWNED_STORAGE_KEYS,
  saveCompanionState,
} from '../state/companionStore';
import {
  createDefaultLearningState,
  createResetLearningState,
  learningStorageKey,
  loadLearningSnapshot,
  saveLearningState,
} from '../state/learningStore';
import { setStorageNamespaceOverride } from '../utils/storageSafety';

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

async function clickAria(partialLabel: string, root: ParentNode = document) {
  const btn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    (b.getAttribute('aria-label') ?? '').includes(partialLabel)
  );
  if (!btn) throw new Error(`Button with aria-label containing "${partialLabel}" not found`);
  await act(async () => {
    btn.click();
  });
  return btn;
}

async function waitForText(text: string, root: ParentNode = document, tries = 30) {
  for (let i = 0; i < tries; i += 1) {
    if (root.textContent?.includes(text)) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
}

async function waitForDialog(tries = 30): Promise<Element> {
  for (let i = 0; i < tries; i += 1) {
    const dialogs = document.querySelectorAll('[role="dialog"]');
    if (dialogs.length > 0) return dialogs[dialogs.length - 1];
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
  throw new Error('Dialog did not appear');
}

async function openResetDialog(container: HTMLElement): Promise<Element> {
  await clickBtn('ฉัน', container.querySelector('nav')!);
  await waitForText('ตั้งค่า', container);
  await clickBtn('ตั้งค่า', container);
  await waitForText('เลือกล้างข้อมูลบนเครื่อง', document);
  await clickBtn('เลือกล้างข้อมูลบนเครื่อง', document);
  const dialog = await waitForDialog();
  const checks = dialog.querySelectorAll('input[type="checkbox"]');
  expect(checks.length).toBe(4);
  return dialog;
}

async function setResetCheckboxes(dialog: Element, wanted: [boolean, boolean, boolean, boolean]) {
  const checks = Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  for (let i = 0; i < 4; i += 1) {
    if (checks[i].checked !== wanted[i]) {
      await act(async () => {
        checks[i].click();
      });
    }
  }
  expect(checks.map((c) => c.checked)).toEqual(wanted);
}

function seedRichGuestCompanion() {
  const comp = createDefaultCompanionState();
  comp.saved = ['thsl:father'];
  comp.recent = ['thsl:hello'];
  comp.unlocked = ['bg-pond', 'hat-lily', 'leaf-scarf', 'hat-lotus'];
  comp.equipped = {
    headwear: 'hat-lotus',
    scarf: null,
    pin: null,
    background: 'bg-pond',
  };
  comp.blossoms = [
    {
      key: 'thsl:hello',
      system: 'thsl',
      signId: 'hello',
      bloomedDay: '2026-12-20',
    },
  ];
  comp.review = {
    'thsl:hello': {
      stage: 1,
      dueDay: '2026-12-25',
      missed: false,
      lastPracticedDay: '2026-12-20',
    },
  };
  comp.studySecondsByDay = { '2026-12-23': 45 };
  comp.observedStudyDays = ['2026-12-23'];
  comp.bestVerifiedStreak = 2;
  comp.rewardEvents = ['ev:1'];
  comp.snackCount = 2;
  comp.waterCount = 3;
  comp.firstTryCompleted = true;
  saveCompanionState('guest', comp);
  return comp;
}

describe('Phase 2 Codex Round 3 Regressions (review-20261223-1020 • R5 + R4 polish)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    setStorageNamespaceOverride(null);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    setStorageNamespaceOverride(null);
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  async function mountApp() {
    await act(async () => {
      root.render(<App />);
    });
  }

  async function remountApp() {
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await mountApp();
  }

  it('clearCompanionResume returns identical ref when empty and clears all track resume keys while preserving other fields', () => {
    const empty = createDefaultCompanionState();
    expect(clearCompanionResume(empty)).toBe(empty);

    const rich = seedRichGuestCompanion();
    rich.resume = {
      thsl: { lessonId: '1.2', signId: 'sorry', stepIdx: 1 },
      isl: { lessonId: '1.1', signId: 'hello', stepIdx: 0 },
    };
    const cleared = clearCompanionResume(rich);
    expect(cleared).not.toBe(rich);
    expect(cleared.resume).toEqual({});
    expect(cleared.saved).toEqual(rich.saved);
    expect(cleared.recent).toEqual(rich.recent);
    expect(cleared.review).toEqual(rich.review);
    expect(cleared.studySecondsByDay).toEqual(rich.studySecondsByDay);
    expect(cleared.observedStudyDays).toEqual(rich.observedStudyDays);
    expect(cleared.bestVerifiedStreak).toBe(rich.bestVerifiedStreak);
    expect(cleared.unlocked).toEqual(rich.unlocked);
    expect(cleared.equipped).toEqual(rich.equipped);
    expect(cleared.blossoms).toEqual(rich.blossoms);
    expect(cleared.rewardEvents).toEqual(rich.rewardEvents);
    expect(cleared.snackCount).toBe(rich.snackCount);
    expect(cleared.waterCount).toBe(rich.waterCount);
    expect(cleared.firstTryCompleted).toBe(true);
  });

  it('R5: progress-only reset from Lesson 1.1 step 2 clears both activeAttempt and companion.resume while preserving all other companion data', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const seeded = seedRichGuestCompanion();

    await mountApp();
    // Open Lesson 1.1 and advance to step 2
    await clickBtn('ทักทาย & ท่าพื้นฐาน', container);
    let dlg = await waitForDialog();
    expect(dlg.textContent).toContain('1/2');
    await clickBtn('ไปต่อ', dlg);
    expect(dlg.textContent).toContain('2/2');
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(loadCompanionSnapshot('guest').value.resume.thsl).toEqual({
      lessonId: '1.1',
      signId: 'good-job',
      stepIdx: 1,
    });

    // Open Settings -> reset ONLY progress
    const resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, false, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);

    // Check immediately (no reload)
    await clickBtn('เรียน', container.querySelector('nav')!);
    await waitForText('เริ่มเรียน', container);
    const immediateComp = loadCompanionSnapshot('guest').value;
    const immediateLearn = loadLearningSnapshot('guest').value;
    expect(immediateComp.resume).toEqual({});
    expect(immediateComp.saved).toEqual(seeded.saved);
    expect(immediateComp.unlocked).toEqual(seeded.unlocked);
    expect(immediateComp.equipped).toEqual(seeded.equipped);
    expect(immediateComp.blossoms).toEqual(seeded.blossoms);
    expect(immediateComp.review).toEqual(seeded.review);
    expect(immediateComp.firstTryCompleted).toBe(true);
    expect(immediateComp.snackCount).toBe(2);
    expect(immediateComp.waterCount).toBe(3);
    expect(immediateComp.studySecondsByDay).toEqual(seeded.studySecondsByDay);
    expect(immediateLearn.legacyImportSuppressed).toBe(true);
    expect(immediateLearn.activeAttempt).toEqual({});
    expect(immediateLearn.signRecords).toEqual({});
    expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
    expect(container.textContent).not.toContain('เรียนต่อ ·');
    expect(container.textContent).toContain('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน');

    // Check across TWO reloads
    for (let r = 0; r < 2; r += 1) {
      await remountApp();
      expect(loadCompanionSnapshot('guest').value.resume).toEqual({});
      expect(loadLearningSnapshot('guest').value.legacyImportSuppressed).toBe(true);
      expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
      expect(container.textContent).not.toContain('เรียนต่อ ·');
      expect(container.textContent).toContain('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน');
    }

    // Clicking primary CTA starts 1.1 fresh at 1/2 (สวัสดี), NOT 2/2 (เยี่ยมมาก)
    await clickBtn('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน', container);
    dlg = await waitForDialog();
    expect(dlg.textContent).toContain('ทักทาย & ท่าพื้นฐาน · 1/2');
    expect(dlg.textContent).toContain('สวัสดี');
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observeIdx).toBe(0);
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observedIds).toEqual([]);
  });

  it('R5: progress-only reset from Lesson 1.2 step 2 prevents one-tap completion, opens fresh 1/2, and preserves legitimate post-reset resume and single settlement', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    seedRichGuestCompanion();

    await mountApp();
    // Open Lesson 1.2 and advance to step 2
    await clickAria('ขอบคุณ & ขอโทษ', container);
    let dlg = await waitForDialog();
    expect(dlg.textContent).toContain('1/2');
    await clickBtn('ไปต่อ', dlg);
    expect(dlg.textContent).toContain('2/2');
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(loadCompanionSnapshot('guest').value.resume.thsl).toEqual({
      lessonId: '1.2',
      signId: 'sorry',
      stepIdx: 1,
    });

    // Reset ONLY progress
    const resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, false, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);

    // Immediately verify no stale Lesson 1.2 CTA
    await clickBtn('เรียน', container.querySelector('nav')!);
    expect(loadCompanionSnapshot('guest').value.resume).toEqual({});
    expect(container.textContent).not.toContain('เรียนต่อ · ขอบคุณ & ขอโทษ');
    expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
    expect(container.textContent).toContain('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน');

    // Verify across TWO reloads
    for (let r = 0; r < 2; r += 1) {
      await remountApp();
      expect(loadCompanionSnapshot('guest').value.resume).toEqual({});
      expect(container.textContent).not.toContain('เรียนต่อ · ขอบคุณ & ขอโทษ');
      expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
      expect(container.textContent).toContain('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน');
    }

    // Explicitly opening Lesson 1.2 MUST start at 1/2 (ขอบคุณ) with NO one-tap finish
    await clickAria('ขอบคุณ & ขอโทษ', container);
    dlg = await waitForDialog();
    expect(dlg.textContent).toContain('ขอบคุณ & ขอโทษ · 1/2');
    expect(dlg.textContent).toContain('ขอบคุณ');
    expect(dlg.textContent).not.toContain('ดูสรุปผลการดู');
    expect(dlg.textContent).toContain('ไปต่อ');
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observeIdx).toBe(0);
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observedIds).toEqual([]);

    // Post-reset legitimate resume: advance to 2/2 -> close -> reload -> resume at 2/2 with observedIds
    await clickBtn('ไปต่อ', dlg);
    expect(dlg.textContent).toContain('ขอบคุณ & ขอโทษ · 2/2');
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await remountApp();
    expect(container.textContent).toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
    await clickBtn('ทำแบบฝึกหัดที่ค้างไว้ต่อ', container);
    dlg = await waitForDialog();
    expect(dlg.textContent).toContain('ขอบคุณ & ขอโทษ · 2/2');
    expect(dlg.textContent).toContain('ขอโทษ');
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observedIds).toEqual([
      'thank-you',
    ]);

    // Finish once -> both thank-you and sorry recorded with exposureCount 1, resume pointers cleared, single reward
    await clickBtn('ดูสรุปผลการดู', dlg);
    await waitForText('ดูบทเรียนประกอบแล้ว', dlg);
    const afterSettle = loadLearningSnapshot('guest').value;
    expect(afterSettle.signRecords['thsl:thank-you']?.exposureCount).toBe(1);
    expect(afterSettle.signRecords['thsl:sorry']?.exposureCount).toBe(1);
    expect(afterSettle.activeAttempt.thsl).toBeUndefined();
    expect(loadCompanionSnapshot('guest').value.resume.thsl).toBeUndefined();

    // Reload -> no resume loop and progress stays settled once
    await remountApp();
    expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
    const prog = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    expect(prog.xp).toBe(DEFAULT_PROGRESS.xp + 30);
    expect(prog.gems).toBe(DEFAULT_PROGRESS.gems + 10);
  });

  it('R5 scope matrix: cancel, settings-only, companion-only, progress+companion, legacy profile without reset, and other owner isolation', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    // Seed secondary owner `demo2`
    const demo2Comp = createDefaultCompanionState();
    demo2Comp.saved = ['thsl:love'];
    demo2Comp.resume = { thsl: { lessonId: '1.2', signId: 'sorry', stepIdx: 1 } };
    saveCompanionState('demo2', demo2Comp);
    const demo2CompRaw = localStorage.getItem(companionStorageKey('demo2'));
    const demo2Learn = createDefaultLearningState();
    demo2Learn.signRecords['thsl:love'] = {
      key: 'thsl:love',
      system: 'thsl',
      signId: 'love',
      status: 'observed',
      exposureCount: 1,
      independentCount: 0,
      assistedCount: 0,
      delayedRecallCount: 0,
    };
    saveLearningState('demo2', demo2Learn);
    const demo2LearnRaw = localStorage.getItem(learningStorageKey('demo2'));

    await mountApp();
    await clickAria('ขอบคุณ & ขอโทษ', container);
    let dlg = await waitForDialog();
    await clickBtn('ไปต่อ', dlg);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    // 1) Cancellation keeps both activeAttempt and companion.resume
    let resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, false, false, false]);
    await clickBtn('ยกเลิก', resetDlg);
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observeIdx).toBe(1);
    expect(loadCompanionSnapshot('guest').value.resume.thsl?.stepIdx).toBe(1);

    // 2) Settings-only reset keeps both activeAttempt and companion.resume
    resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [false, false, true, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observeIdx).toBe(1);
    expect(loadCompanionSnapshot('guest').value.resume.thsl?.stepIdx).toBe(1);
    expect(localStorage.getItem(OWNED_STORAGE_KEYS.settings)).toBeNull();

    // 3) Companion-only reset clears companion.resume but preserves learning.activeAttempt & UI resume
    resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [false, true, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);
    expect(loadCompanionSnapshot('guest').value.resume).toEqual({});
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observeIdx).toBe(1);
    expect(loadLearningSnapshot('guest').value.activeAttempt.thsl?.observedIds).toEqual([
      'thank-you',
    ]);
    await clickBtn('เรียน', container.querySelector('nav')!);
    expect(container.textContent).toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
    await clickBtn('ทำแบบฝึกหัดที่ค้างไว้ต่อ', container);
    dlg = await waitForDialog();
    expect(dlg.textContent).toContain('ขอบคุณ & ขอโทษ · 2/2');
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    // 4) Progress + Companion reset clears both and leaves demo2 untouched byte-for-byte
    resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, true, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);
    expect(localStorage.getItem(companionStorageKey('guest'))).toBeNull();
    expect(loadLearningSnapshot('guest').value.legacyImportSuppressed).toBe(true);
    expect(loadLearningSnapshot('guest').value.activeAttempt).toEqual({});
    expect(localStorage.getItem(companionStorageKey('demo2'))).toBe(demo2CompRaw);
    expect(localStorage.getItem(learningStorageKey('demo2'))).toBe(demo2LearnRaw);
    await clickBtn('เรียน', container.querySelector('nav')!);
    expect(container.textContent).toContain('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน');
  });

  it('R5: preserves ordinary legacy profile resume when no reset occurred', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const legacyComp = createDefaultCompanionState();
    legacyComp.resume = { thsl: { lessonId: '1.2', signId: 'sorry', stepIdx: 1 } };
    saveCompanionState('guest', legacyComp);
    localStorage.removeItem(learningStorageKey('guest'));

    await mountApp();
    expect(loadLearningSnapshot('guest').value.legacyImportSuppressed).toBe(false);
    expect(container.textContent).toContain('เรียนต่อ · ขอบคุณ & ขอโทษ');
    expect(loadCompanionSnapshot('guest').value.resume.thsl).toEqual({
      lessonId: '1.2',
      signId: 'sorry',
      stepIdx: 1,
    });
  });

  it('R5: never overwrites future-schema companion or future-schema user records on progress-only reset, and keeps defense-in-depth when disk still holds stale resume', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const futureCompanionRaw = '{"version":99,"future":true}';
    localStorage.setItem(companionStorageKey('guest'), futureCompanionRaw);

    await mountApp();
    expect(container.querySelector('[data-storage-warning]')).not.toBeNull();
    await clickAria('ขอบคุณ & ขอโทษ', container);
    const dlg = await waitForDialog();
    await clickBtn('ไปต่อ', dlg);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    const resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, false, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);

    expect(localStorage.getItem(companionStorageKey('guest'))).toBe(futureCompanionRaw);
    expect(container.querySelector('[data-storage-warning]')).not.toBeNull();
    await clickBtn('เรียน', container.querySelector('nav')!);
    expect(container.textContent).not.toContain('เรียนต่อ · ขอบคุณ & ขอโทษ');
    expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');

    // Future-schema user record protects both user and per-owner keys byte-for-byte
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    localStorage.clear();
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const futureUserRaw = '{"id":"u-future","schemaVersion":99}';
    const existingCompRaw = JSON.stringify({
      ...createDefaultCompanionState(),
      resume: { thsl: { lessonId: '1.2', signId: 'sorry', stepIdx: 1 } },
    });
    const existingLearnRaw = JSON.stringify(createDefaultLearningState());
    localStorage.setItem(USER_KEY, futureUserRaw);
    localStorage.setItem(companionStorageKey('guest'), existingCompRaw);
    localStorage.setItem(learningStorageKey('guest'), existingLearnRaw);

    await mountApp();
    expect(container.querySelector('[data-storage-warning]')).not.toBeNull();
    const resetDlg2 = await openResetDialog(container);
    await setResetCheckboxes(resetDlg2, [true, false, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg2);
    expect(localStorage.getItem(USER_KEY)).toBe(futureUserRaw);
    expect(localStorage.getItem(companionStorageKey('guest'))).toBe(existingCompRaw);
    expect(localStorage.getItem(learningStorageKey('guest'))).toBe(existingLearnRaw);
    expect(container.querySelector('[data-storage-warning]')).not.toBeNull();

    // Defense-in-depth: even if companion on disk STILL holds a stale resume while learning has legacyImportSuppressed: true
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    localStorage.clear();
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const staleComp = createDefaultCompanionState();
    staleComp.resume = { thsl: { lessonId: '1.2', signId: 'sorry', stepIdx: 1 } };
    saveCompanionState('guest', staleComp);
    saveLearningState('guest', createResetLearningState('2026-12-23T04:00:00Z'));

    await mountApp();
    expect(container.textContent).not.toContain('เรียนต่อ · ขอบคุณ & ขอโทษ');
    expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');
    expect(container.textContent).toContain('เริ่มเรียน · ทักทาย & ท่าพื้นฐาน');
  });

  it('R5: handles QuotaExceededError during progress-only reset and recovers cleanly via keep-session conflict resolution without losing saved signs', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    seedRichGuestCompanion();

    await mountApp();
    await clickAria('ขอบคุณ & ขอโทษ', container);
    const dlg = await waitForDialog();
    await clickBtn('ไปต่อ', dlg);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    const resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, false, false, false]);

    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    });

    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);
    expect(container.querySelector('[data-storage-warning="quota"]')).not.toBeNull();
    await clickBtn('เรียน', container.querySelector('nav')!);
    expect(container.textContent).not.toContain('เรียนต่อ · ขอบคุณ & ขอโทษ');
    expect(container.textContent).not.toContain('ทำแบบฝึกหัดที่ค้างไว้ต่อ');

    // Restore storage write access and resolve conflict keeping session
    setSpy.mockRestore();
    await clickBtn('ลองอีกครั้ง', container);
    if (container.querySelector('[data-storage-warning="conflict"]')) {
      await clickBtn('เก็บข้อมูลรอบนี้', container);
    }

    const compAfter = loadCompanionSnapshot('guest').value;
    const learnAfter = loadLearningSnapshot('guest').value;
    expect(compAfter.resume).toEqual({});
    expect(compAfter.saved).toEqual(['thsl:father']);
    expect(learnAfter.legacyImportSuppressed).toBe(true);
    expect(container.querySelector('[data-storage-warning]')).toBeNull();
  });

  it('R2 + fresh onboarding compatibility after R5 reset', async () => {
    localStorage.setItem('kerosign_onboarding_done_v1', '1');
    const comp = createDefaultCompanionState();
    comp.firstTryCompleted = true;
    saveCompanionState('guest', comp);
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...DEFAULT_PROGRESS, completedLessons: ['1.1'], xp: 30 })
    );

    await mountApp();
    // Initial migration write
    await clickBtn('ขอความช่วยเหลืออย่างสุภาพ', container);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(loadLearningSnapshot('guest').value.signRecords['thsl:hello']?.legacyUnverified).toBe(
      true
    );

    const resetDlg = await openResetDialog(container);
    await setResetCheckboxes(resetDlg, [true, false, false, false]);
    await clickBtn('ยืนยันล้างข้อมูลที่เลือก', resetDlg);

    // Reload -> open unrelated scenario -> Escape -> reload -> hello stays suppressed
    await remountApp();
    await clickBtn('ขอความช่วยเหลืออย่างสุภาพ', container);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await remountApp();
    expect(loadLearningSnapshot('guest').value.legacyImportSuppressed).toBe(true);
    expect(loadLearningSnapshot('guest').value.signRecords['thsl:hello']).toBeUndefined();
    expect(loadCompanionSnapshot('guest').value.firstTryCompleted).toBe(true);

    // Fresh onboarding first-try still writes a non-legacy guided record
    localStorage.removeItem('kerosign_onboarding_done_v1');
    await remountApp();
    await clickBtn('ลองฝึกคำแรก', container);
    await clickBtn('ลองทายคำนี้ดู', container);
    const radio = container.querySelector<HTMLInputElement>('input[type="radio"][value="hello"]')!;
    await act(async () => {
      radio.click();
    });
    await clickBtn('ตรวจคำตอบ', container);
    const afterFresh = loadLearningSnapshot('guest').value;
    expect(afterFresh.signRecords['thsl:hello']?.status).toBe('guided-onboarding');
    expect(afterFresh.signRecords['thsl:hello']?.legacyUnverified).toBeUndefined();
  });

  it('R4 optional polish: SessionReceipt hides raw internal removed IDs behind localized label while keeping data-receipt-sign', async () => {
    const signMap = new Map(SIGN_ENTRIES.map((s) => [s.id, s]));
    const receipt = [
      {
        signId: 'hello',
        outcome: 'observed' as const,
        observed: true,
        eligibleForScoring: false,
        deferredReason: 'pending-review' as const,
        firstOutcome: null,
        wrongAttempts: 0,
        hintUsed: false,
        wasDueReview: false,
        blossomOpened: false,
      },
      {
        signId: 'old-removed-id',
        outcome: 'deferred' as const,
        observed: false,
        eligibleForScoring: false,
        deferredReason: 'catalog-removed' as const,
        firstOutcome: null,
        wrongAttempts: 0,
        hintUsed: false,
        wasDueReview: false,
        blossomOpened: false,
      },
    ];

    await act(async () => {
      root.render(
        <SessionReceipt
          kind="lesson"
          system="thsl"
          uiLanguage="th"
          reducedMotion={false}
          receipt={receipt}
          signMap={signMap}
          celebrationSkipped={false}
          onSkipCelebration={() => {}}
          unlockedIds={[]}
          blossomSignLabels={[]}
          worldBackdropId={null}
          worldCompletedLevel={null}
          dueReviewCount={0}
          onClose={() => {}}
        />
      );
    });
    expect(container.querySelector('[data-receipt-sign="old-removed-id"]')).not.toBeNull();
    expect(container.textContent).toContain('รายการคำศัพท์ที่ถูกนำออกแล้ว');
    expect(container.textContent).not.toContain('old-removed-id');

    await act(async () => {
      root.render(
        <SessionReceipt
          kind="lesson"
          system="thsl"
          uiLanguage="en"
          reducedMotion={false}
          receipt={receipt}
          signMap={signMap}
          celebrationSkipped={false}
          onSkipCelebration={() => {}}
          unlockedIds={[]}
          blossomSignLabels={[]}
          worldBackdropId={null}
          worldCompletedLevel={null}
          dueReviewCount={0}
          onClose={() => {}}
        />
      );
    });
    expect(container.querySelector('[data-receipt-sign="old-removed-id"]')).not.toBeNull();
    expect(container.textContent).toContain('Removed sign item');
    expect(container.textContent).not.toContain('old-removed-id');
  });
});
