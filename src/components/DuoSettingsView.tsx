import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  EyeOff,
  Gauge,
  Globe,
  Languages,
  LogIn,
  LogOut,
  RotateCcw,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isBackendAuthConfigured, UserProfile } from '../services/api';
import { ResetScopes } from '../state/companionStore';
import { SignSystem, UiLanguage } from '../types/sign';
import { playTap, playWin } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { acquireBackgroundInert, BottomSheet } from './BottomSheet';
import { FrogSticker, FrogStickerName } from './FrogSticker';

const AVATAR_CHOICES: FrogStickerName[] = [
  'peace',
  'hero',
  'ily',
  'dj',
  'skate',
  'fire',
  'angel',
  'eat',
];

export interface AppSettings {
  uiLanguage: UiLanguage;
  dailyGoalMinutes: 2 | 5 | 10;
  defaultSlowVideo: boolean;
  largeText: boolean;
  reducedMotionOverride: boolean;
  compactCompanion: boolean;
  dailyReminder: boolean;
}

interface DuoSettingsViewProps {
  user: UserProfile;
  signSystem: SignSystem;
  muted: boolean;
  settings: AppSettings;
  storageWarning: boolean;
  onClose: () => void;
  onUpdateUser: (user: UserProfile) => boolean;
  onToggleSignSystem: () => void;
  onToggleMute: () => void;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenAuth: () => void;
  onOpenOnboarding: () => void;
  onLogout: () => void;
  onResetScoped: (scopes: ResetScopes) => void;
}

export const DuoSettingsView: React.FC<DuoSettingsViewProps> = ({
  user,
  signSystem,
  muted,
  settings,
  storageWarning,
  onClose,
  onUpdateUser,
  onToggleSignSystem,
  onToggleMute,
  onUpdateSettings,
  onOpenAuth,
  onOpenOnboarding,
  onLogout,
  onResetScoped,
}) => {
  const isEn = settings.uiLanguage === 'en';
  const authConfigured = isBackendAuthConfigured();

  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState<FrogStickerName>(user.avatar);
  const [profileFeedback, setProfileFeedback] = useState<{
    kind: 'error' | 'saved';
    text: string;
  } | null>(null);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [scopes, setScopes] = useState<ResetScopes>({
    progress: true,
    companion: true,
    settings: false,
    onboarding: false,
  });

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const backBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseInert = acquireBackgroundInert();
    const tid = window.setTimeout(() => backBtnRef.current?.focus(), 10);
    return () => {
      window.clearTimeout(tid);
      releaseInert();
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === 'function') {
        window.requestAnimationFrame(() => prev.focus());
      }
    };
  }, []);

  useEffect(() => {
    const el = dialogRef.current as (HTMLDivElement & { inert: boolean }) | null;
    if (el) el.inert = resetModalOpen;
  }, [resetModalOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (resetModalOpen) return;
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [resetModalOpen]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setProfileFeedback({
        kind: 'error',
        text: isEn ? 'Please enter a display name before saving.' : 'กรุณากรอกชื่อเล่นก่อนบันทึก',
      });
      return;
    }

    const ok = onUpdateUser({
      ...user,
      name: trimmed,
      avatar,
    });
    if (!ok) {
      setProfileFeedback({
        kind: 'error',
        text: isEn
          ? 'Could not write to local storage; active for this session only.'
          : 'บันทึกบนเครื่องไม่ได้ ชื่อนี้จะแสดงเฉพาะระหว่างเปิดหน้านี้',
      });
      return;
    }
    playWin();
    setProfileFeedback({
      kind: 'saved',
      text: isEn ? 'Saved to this device' : 'บันทึกชื่อและรูปประจำตัวแล้ว',
    });
  };

  const ToggleSwitch: React.FC<{
    checked: boolean;
    onToggle: () => void;
    label: string;
  }> = ({ checked, onToggle, label }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        playTap();
        onToggle();
      }}
      className={`ks-focus-ring relative h-8 w-14 shrink-0 rounded-full border-2 transition-colors ${
        checked
          ? 'border-ks-primary-depth bg-ks-primary'
          : 'border-ks-border-strong bg-ks-surface-subtle'
      }`}
    >
      <span
        aria-hidden="true"
        className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-7' : 'translate-x-1'
        }`}
      />
    </button>
  );

  const anyScopeChecked = Boolean(
    scopes.progress || scopes.companion || scopes.settings || scopes.onboarding
  );

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Settings' : 'ตั้งค่า'}
      className="fixed inset-0 z-50 flex h-full flex-col bg-ks-canvas text-ks-ink"
    >
      <div className="mx-auto flex h-full w-full flex-col">
        <header className="flex shrink-0 items-center justify-between border-b-2 border-ks-border bg-ks-surface px-4 py-3">
          <button
            ref={backBtnRef}
            type="button"
            onClick={() => {
              playTap();
              onClose();
            }}
            aria-label={isEn ? 'Back' : 'ย้อนกลับ'}
            className="ks-focus-ring flex h-12 w-12 items-center justify-center rounded-control border-2 border-ks-border bg-ks-surface-subtle text-ks-ink"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="text-lg font-bold text-ks-ink">
            {isEn ? 'Settings' : 'ตั้งค่า'}
          </h1>
          <div className="w-12" aria-hidden="true" />
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-4 pb-10">
          {storageWarning && (
            <div
              role="alert"
              className="rounded-panel border-2 border-ks-correction-depth bg-ks-correction-soft p-3 text-sm font-bold text-ks-correction-ink"
            >
              {isEn
                ? 'Device storage is restricted or full. Changes stay active in memory only.'
                : 'พื้นที่จัดเก็บบนเครื่องไม่พร้อมใช้งาน การเปลี่ยนแปลงจะอยู่ในหน่วยความจำชั่วคราวเท่านั้น'}
            </div>
          )}

          {/* 1. Local Profile */}
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-4"
          >
            <h2 className="text-base font-bold text-ks-ink">
              {isEn ? 'Local profile' : 'โปรไฟล์บนเครื่อง'}
            </h2>

            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-panel border border-ks-border bg-ks-primary-soft">
                <FrogSticker name={avatar} size={42} reducedMotion={settings.reducedMotionOverride} decorative />
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="ks-settings-name" className="mb-1 block text-xs font-bold text-ks-ink-secondary">
                  {isEn ? 'Display name' : 'ชื่อเล่น'}
                </label>
                <input
                  id="ks-settings-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (profileFeedback) setProfileFeedback(null);
                  }}
                  placeholder={isEn ? 'Your nickname…' : 'ชื่อเล่นของคุณ…'}
                  className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border-control bg-white px-3.5 py-2 text-base font-medium text-ks-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {AVATAR_CHOICES.map((av) => {
                const active = avatar === av;
                return (
                  <button
                    key={av}
                    type="button"
                    aria-pressed={active}
                    aria-label={av}
                    onClick={() => {
                      playTap();
                      setAvatar(av);
                      if (profileFeedback) setProfileFeedback(null);
                    }}
                    className={`ks-focus-ring flex h-14 items-center justify-center rounded-control border-2 ${
                      active
                        ? 'border-ks-primary-depth bg-ks-primary-soft'
                        : 'border-ks-border bg-white hover:bg-ks-surface-subtle'
                    }`}
                  >
                    <FrogSticker name={av} size={36} preferStatic decorative />
                  </button>
                );
              })}
            </div>

            <div aria-live="polite">
              {profileFeedback && (
                <div
                  className={`rounded-control border px-3 py-2 text-sm font-bold ${
                    profileFeedback.kind === 'error'
                      ? 'border-ks-correction-depth bg-ks-correction-soft text-ks-correction-ink'
                      : 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                  }`}
                >
                  {profileFeedback.text}
                </div>
              )}
            </div>

            <ActionButton type="submit" variant="primary" fullWidth>
              {isEn ? 'Save profile' : 'บันทึกชื่อและรูปประจำตัว'}
            </ActionButton>
          </form>

          {/* 2. Language & Study Track (strictly decoupled) */}
          <section className="divide-y divide-ks-border rounded-panel border-2 border-ks-border bg-ks-surface px-4">
            <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <Languages className="h-5 w-5 text-ks-primary-depth" aria-hidden="true" />
                <div>
                  <div className="text-sm font-bold text-ks-ink">
                    {isEn ? 'Interface language' : 'ภาษาหน้าจอ (UI)'}
                  </div>
                  <div className="text-xs text-ks-ink-secondary">
                    {isEn ? 'Independent of sign system' : 'แยกอิสระจากภาษามือที่ฝึก'}
                  </div>
                </div>
              </div>
              <div className="flex gap-1.5">
                {(['th', 'en'] as UiLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={settings.uiLanguage === lang}
                    onClick={() => {
                      playTap();
                      onUpdateSettings({ ...settings, uiLanguage: lang });
                    }}
                    className={`ks-focus-ring min-h-[44px] rounded-control border-2 px-3 text-xs font-bold ${
                      settings.uiLanguage === lang
                        ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                        : 'border-ks-border bg-white text-ks-ink-secondary'
                    }`}
                  >
                    {lang === 'th' ? 'ไทย' : 'English'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <Globe className="h-5 w-5 text-ks-primary-depth" aria-hidden="true" />
                <div>
                  <div className="text-sm font-bold text-ks-ink">
                    {isEn ? 'Pending draft reference shelf' : 'คลังบันทึกร่างรอตรวจทาน'}
                  </div>
                  <div className="text-xs text-ks-ink-secondary">
                    {isEn
                      ? 'Reference only — unscored, separate from ThSL'
                      : 'ดูประกอบเท่านั้น · ไม่นับคะแนนและแยกจากภาษามือไทย'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-pressed={signSystem === 'isl'}
                onClick={onToggleSignSystem}
                className="ks-focus-ring min-h-[44px] rounded-control border-2 border-ks-border bg-ks-primary-soft px-3.5 py-1.5 text-xs font-bold text-ks-ink"
              >
                {signSystem === 'isl'
                  ? isEn
                    ? 'Return to ThSL'
                    : 'กลับสู่ภาษามือไทย (ThSL)'
                  : isEn
                    ? 'Browse draft notes'
                    : 'เปิดดูบันทึกร่าง'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <span className="text-sm font-bold text-ks-ink">
                {isEn ? 'Daily study goal' : 'เป้าหมายเวลาต่อวัน'}
              </span>
              <div className="flex gap-1.5">
                {([2, 5, 10] as const).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={settings.dailyGoalMinutes === mins}
                    onClick={() => {
                      playTap();
                      onUpdateSettings({ ...settings, dailyGoalMinutes: mins });
                    }}
                    className={`ks-focus-ring min-h-[44px] rounded-control border-2 px-3 text-xs font-bold tabular-nums ${
                      settings.dailyGoalMinutes === mins
                        ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                        : 'border-ks-border bg-white text-ks-ink-secondary'
                    }`}
                  >
                    {isEn ? `${mins} min` : `${mins} นาที`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <Gauge className="h-5 w-5 text-ks-reward-ink" aria-hidden="true" />
                <span className="text-sm font-bold text-ks-ink">
                  {isEn ? 'Start clips at 0.5× speed' : 'เริ่มเล่นคลิปช้า (0.5×) เป็นค่าเริ่มต้น'}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.defaultSlowVideo}
                onToggle={() =>
                  onUpdateSettings({
                    ...settings,
                    defaultSlowVideo: !settings.defaultSlowVideo,
                  })
                }
                label={isEn ? 'Start clips at 0.5x speed' : 'เริ่มเล่นคลิปช้า'}
              />
            </div>
          </section>

          {/* 3. Accessibility & Companion */}
          <section className="divide-y divide-ks-border rounded-panel border-2 border-ks-border bg-ks-surface px-4">
            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                {muted ? (
                  <VolumeX className="h-5 w-5 text-ks-ink-secondary" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-5 w-5 text-ks-primary-depth" aria-hidden="true" />
                )}
                <span className="text-sm font-bold text-ks-ink">
                  {isEn ? 'Sound effects' : 'เสียงเอฟเฟกต์'}
                </span>
              </div>
              <ToggleSwitch
                checked={!muted}
                onToggle={onToggleMute}
                label={isEn ? 'Sound effects' : 'เสียงเอฟเฟกต์'}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <Type className="h-5 w-5 text-ks-ink" aria-hidden="true" />
                <span className="text-sm font-bold text-ks-ink">
                  {isEn ? 'Large text (A+)' : 'ขนาดตัวอักษรใหญ่ (A+)'}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.largeText}
                onToggle={() =>
                  onUpdateSettings({ ...settings, largeText: !settings.largeText })
                }
                label={isEn ? 'Large text' : 'ขนาดตัวอักษรใหญ่'}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <EyeOff className="h-5 w-5 text-ks-ink" aria-hidden="true" />
                <span className="text-sm font-bold text-ks-ink">
                  {isEn ? 'Reduce motion' : 'ลดการเคลื่อนไหว (Reduced Motion)'}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.reducedMotionOverride}
                onToggle={() =>
                  onUpdateSettings({
                    ...settings,
                    reducedMotionOverride: !settings.reducedMotionOverride,
                  })
                }
                label={isEn ? 'Reduce motion' : 'ลดการเคลื่อนไหว'}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-ks-reward-ink" aria-hidden="true" />
                <span className="text-sm font-bold text-ks-ink">
                  {isEn ? 'Compact companion mode' : 'แสดงเคโระแบบกะทัดรัด'}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.compactCompanion}
                onToggle={() =>
                  onUpdateSettings({
                    ...settings,
                    compactCompanion: !settings.compactCompanion,
                  })
                }
                label={isEn ? 'Compact companion mode' : 'แสดงเคโระแบบกะทัดรัด'}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="flex items-center gap-2.5">
                <Bell className="h-5 w-5 text-ks-correction-ink" aria-hidden="true" />
                <span className="text-sm font-bold text-ks-ink">
                  {isEn ? 'Daily practice reminder flag' : 'เตือนความจำฝึกทุกวัน (บนเครื่อง)'}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.dailyReminder}
                onToggle={() =>
                  onUpdateSettings({
                    ...settings,
                    dailyReminder: !settings.dailyReminder,
                  })
                }
                label={isEn ? 'Daily reminder' : 'เตือนความจำฝึกทุกวัน'}
              />
            </div>
          </section>

          {/* 4. Account & Scoped Reset */}
          <section className="space-y-2.5">
            {authConfigured && !user.isGuest ? (
              <ActionButton
                variant="correction"
                fullWidth
                onClick={() => {
                  onLogout();
                  onClose();
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? `Sign out (${user.email})` : `ออกจากระบบ (${user.email})`}</span>
              </ActionButton>
            ) : (
              <ActionButton
                variant="secondary"
                fullWidth
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>
                  {authConfigured
                    ? isEn
                      ? 'Sign in / Register'
                      : 'เข้าสู่ระบบ / สมัครสมาชิก'
                    : isEn
                      ? 'Edit local profile / Guest info'
                      : 'ตั้งค่าโปรไฟล์บนเครื่อง (ผู้เยี่ยมชม)'}
                </span>
              </ActionButton>
            )}

            <ActionButton variant="reward" fullWidth onClick={onOpenOnboarding}>
              {isEn ? 'Reopen starter guide' : 'เปิดหน้าแนะนำเริ่มต้นอีกครั้ง'}
            </ActionButton>

            <ActionButton
              variant="secondary"
              fullWidth
              onClick={() => {
                playTap();
                setResetModalOpen(true);
              }}
              className="text-ks-correction-ink"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{isEn ? 'Reset local KeroSign data…' : 'เลือกล้างข้อมูลบนเครื่อง…'}</span>
            </ActionButton>
          </section>
        </div>
      </div>

      {/* Explicit Scoped Reset Confirmation Dialog */}
      <BottomSheet
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title={isEn ? 'Choose local data to reset' : 'เลือกข้อมูลบนเครื่องที่ต้องการล้าง'}
        closeLabel={isEn ? 'Cancel' : 'ยกเลิก'}
      >
        <div className="space-y-4">
          <p className="text-sm text-ks-ink-secondary">
            {isEn
              ? 'Only the checked KeroSign browser keys below will be cleared. Other site data is untouched.'
              : 'ระบบจะลบเฉพาะข้อมูลของ KeroSign ที่คุณเลือกด้านล่างเท่านั้น ไม่กระทบข้อมูลเว็บไซต์อื่น'}
          </p>

          <div className="space-y-2.5">
            {(
              [
                {
                  key: 'progress' as const,
                  label: isEn
                    ? 'Lesson activity, per-sign checks, active attempts, XP & gems'
                    : 'ประวัติกิจกรรมบทเรียน ผลการจำคำศัพท์ แบบฝึกที่ค้างไว้ XP และอัญมณี',
                },
                {
                  key: 'companion' as const,
                  label: isEn
                    ? 'Pond blossoms, wardrobe, saved signs & review queue'
                    : 'สระเคโระ ดอกบัว ชุดที่ปลดล็อก คำที่บันทึก และตารางทบทวน',
                },
                {
                  key: 'settings' as const,
                  label: isEn
                    ? 'Display, language & study goal preferences'
                    : 'การตั้งค่าภาษา เป้าหมาย และขนาดอักษร',
                },
                {
                  key: 'onboarding' as const,
                  label: isEn
                    ? 'Welcome guide completion status'
                    : 'สถานะการเปิดหน้าแนะนำครั้งแรก',
                },
              ] as const
            ).map((row) => (
              <label
                key={row.key}
                className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-control border-2 border-ks-border bg-white p-3"
              >
                <input
                  type="checkbox"
                  checked={Boolean(scopes[row.key])}
                  onChange={(e) =>
                    setScopes((prev) => ({ ...prev, [row.key]: e.target.checked }))
                  }
                  className="mt-1 h-5 w-5 shrink-0 accent-ks-primary-depth"
                />
                <span className="text-sm font-semibold text-ks-ink">{row.label}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <ActionButton
              variant="secondary"
              onClick={() => setResetModalOpen(false)}
            >
              {isEn ? 'Cancel' : 'ยกเลิก'}
            </ActionButton>
            <ActionButton
              variant="correction"
              disabled={!anyScopeChecked}
              onClick={() => {
                onResetScoped(scopes);
                setResetModalOpen(false);
                onClose();
              }}
            >
              {isEn ? 'Confirm reset' : 'ยืนยันล้างข้อมูลที่เลือก'}
            </ActionButton>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
