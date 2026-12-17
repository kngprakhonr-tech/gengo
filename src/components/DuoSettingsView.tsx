import React, { useState } from 'react';
import {
  Bell,
  ChevronLeft,
  Gauge,
  Globe,
  LogIn,
  LogOut,
  RotateCcw,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UserProfile } from '../services/api';
import { SignSystem } from '../types/sign';
import { playTap, playWin } from '../utils/soundFx';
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
  dailyGoalMinutes: 2 | 5 | 10;
  defaultSlowVideo: boolean;
  largeText: boolean;
  dailyReminder: boolean;
}

interface DuoSettingsViewProps {
  user: UserProfile;
  signSystem: SignSystem;
  muted: boolean;
  settings: AppSettings;
  isSimulator?: boolean;
  onClose: () => void;
  onUpdateUser: (user: UserProfile) => void;
  onToggleSignSystem: () => void;
  onToggleMute: () => void;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenAuth: () => void;
  onOpenOnboarding: () => void;
  onLogout: () => void;
  onResetProgress: () => void;
}

export const DuoSettingsView: React.FC<DuoSettingsViewProps> = ({
  user,
  signSystem,
  muted,
  settings,
  isSimulator = false,
  onClose,
  onUpdateUser,
  onToggleSignSystem,
  onToggleMute,
  onUpdateSettings,
  onOpenAuth,
  onOpenOnboarding,
  onLogout,
  onResetProgress,
}) => {
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState<FrogStickerName>(user.avatar);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    playWin();
    onUpdateUser({
      ...user,
      name: name.trim() || user.name,
      avatar,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1600);
  };

  const TogglePill: React.FC<{ on: boolean; onClick: () => void; label: string }> = ({
    on,
    onClick,
    label,
  }) => (
    <button
      type="button"
      onClick={() => {
        playTap();
        onClick();
      }}
      aria-label={label}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        on ? 'bg-[#95C459]' : 'bg-[#D9E2CC]'
      }`}
    >
      <span
        className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          on ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );

  return (
    <div
      className={`${
        isSimulator ? 'absolute inset-0' : 'fixed inset-0 h-[100dvh]'
      } z-50 flex flex-col bg-[#FFFDF8]`}
    >
      <div
        className={`mx-auto flex h-full w-full max-w-2xl flex-col ${
          isSimulator ? 'pt-11' : ''
        }`}
      >
        {/* Settings Top Bar */}
        <header className="flex shrink-0 items-center justify-between border-b-2 border-[#EDF3E4] px-4 py-3">
          <button
            type="button"
            onClick={() => {
              playTap();
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F2F6EC] text-[#4F5D42]"
            aria-label="ย้อนกลับ"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-base font-black text-[#2C3424]">ตั้งค่า</h2>
          <div className="w-9" />
        </header>

        {/* Scrollable Settings Content */}
        <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-4 pt-4 pb-10">
          {/* 1. Profile & Avatar */}
          <form onSubmit={handleSaveProfile} className="duo-card space-y-3.5 rounded-3xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#6E9938]">โปรไฟล์ของฉัน</span>
              {savedToast && (
                <span className="rounded-full bg-[#ECF7DC] px-2.5 py-0.5 text-[11px] font-black text-[#4F781E]">
                  บันทึกแล้ว ✓
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EEF6E3]">
                <FrogSticker name={avatar} size={42} />
              </div>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ชื่อเล่น"
                className="w-full rounded-2xl border-2 border-[#E2ECD5] bg-white px-3.5 py-2.5 text-sm font-bold text-[#2C3424] outline-none focus:border-[#95C459]"
              />
            </div>

            <div className="grid grid-cols-4 gap-2">
              {AVATAR_CHOICES.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => {
                    playTap();
                    setAvatar(av);
                  }}
                  className={`flex h-12 items-center justify-center rounded-2xl border-2 transition ${
                    avatar === av
                      ? 'border-[#95C459] bg-[#F1F9E4]'
                      : 'border-[#E4ECD8] bg-white'
                  }`}
                >
                  <FrogSticker name={av} size={32} />
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="duo-btn-green w-full rounded-2xl py-2.5 text-sm font-black"
            >
              บันทึกชื่อ & รูปน้องกบ
            </button>
          </form>

          {/* 2. Learning Preferences */}
          <section className="duo-card divide-y divide-[#EFF4E7] rounded-3xl px-4">
            <div className="flex items-center justify-between py-3.5">
              <div className="flex items-center gap-3">
                <Globe className="h-5 w-5 text-[#6E9938]" />
                <span className="text-sm font-black text-[#2C3424]">ระบบภาษามือ</span>
              </div>
              <button
                type="button"
                onClick={onToggleSignSystem}
                className="rounded-xl bg-[#F1F9E4] px-3 py-1.5 text-xs font-black text-[#4F781E]"
              >
                {signSystem === 'thsl' ? 'ไทย (ThSL)' : '🌐 สากล (ISL)'}
              </button>
            </div>

            <div className="flex items-center justify-between py-3.5">
              <div className="flex items-center gap-3">
                <span className="text-lg">⏱️</span>
                <span className="text-sm font-black text-[#2C3424]">เป้าหมายรายวัน</span>
              </div>
              <div className="flex gap-1">
                {([2, 5, 10] as const).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      playTap();
                      onUpdateSettings({ ...settings, dailyGoalMinutes: mins });
                    }}
                    className={`rounded-xl px-2.5 py-1 text-xs font-black transition ${
                      settings.dailyGoalMinutes === mins
                        ? 'bg-[#95C459] text-white'
                        : 'bg-[#F2F6EC] text-[#5B674E]'
                    }`}
                  >
                    {mins} น.
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between py-3.5">
              <div className="flex items-center gap-3">
                <Gauge className="h-5 w-5 text-[#C48B0A]" />
                <span className="text-sm font-black text-[#2C3424]">เล่นวิดีโอช้า (0.5x)</span>
              </div>
              <TogglePill
                on={settings.defaultSlowVideo}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    defaultSlowVideo: !settings.defaultSlowVideo,
                  })
                }
                label="เล่นวิดีโอช้า"
              />
            </div>
          </section>

          {/* 3. Sound, Display & Reminder */}
          <section className="duo-card divide-y divide-[#EFF4E7] rounded-3xl px-4">
            <div className="flex items-center justify-between py-3.5">
              <div className="flex items-center gap-3">
                {muted ? (
                  <VolumeX className="h-5 w-5 text-[#8B987D]" />
                ) : (
                  <Volume2 className="h-5 w-5 text-[#6E9938]" />
                )}
                <span className="text-sm font-black text-[#2C3424]">เสียงเอฟเฟกต์</span>
              </div>
              <TogglePill on={!muted} onClick={onToggleMute} label="เสียงเอฟเฟกต์" />
            </div>

            <div className="flex items-center justify-between py-3.5">
              <div className="flex items-center gap-3">
                <Type className="h-5 w-5 text-[#0E94A8]" />
                <span className="text-sm font-black text-[#2C3424]">ตัวอักษรใหญ่ (A+)</span>
              </div>
              <TogglePill
                on={settings.largeText}
                onClick={() =>
                  onUpdateSettings({ ...settings, largeText: !settings.largeText })
                }
                label="ตัวอักษรใหญ่"
              />
            </div>

            <div className="flex items-center justify-between py-3.5">
              <div className="flex items-center gap-3">
                <Bell className="h-5 w-5 text-[#D96B74]" />
                <span className="text-sm font-black text-[#2C3424]">แจ้งเตือนฝึกทุกวัน</span>
              </div>
              <TogglePill
                on={settings.dailyReminder}
                onClick={() =>
                  onUpdateSettings({ ...settings, dailyReminder: !settings.dailyReminder })
                }
                label="แจ้งเตือนฝึกทุกวัน"
              />
            </div>
          </section>

          {/* 4. Account & Reset */}
          <section className="space-y-2.5">
            {user.isGuest ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="duo-btn-green flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black"
              >
                <LogIn className="h-4 w-4" />
                <span>เข้าสู่ระบบ / สมัครสมาชิก</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="duo-btn-pink flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black"
              >
                <LogOut className="h-4 w-4" />
                <span>ออกจากระบบ ({user.email})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenOnboarding}
              className="duo-btn-yellow w-full rounded-2xl py-3 text-xs font-black"
            >
              🐸 ทำแบบสอบถามก่อนเรียนใหม่
            </button>

            {confirmReset ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="duo-btn-pink flex-1 rounded-2xl py-3 text-xs font-black"
                >
                  ยืนยันรีเซ็ตข้อมูลทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="duo-btn-white rounded-2xl px-4 py-3 text-xs font-black"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="duo-btn-white flex w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-black text-[#9E3B44]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>รีเซ็ตความคืบหน้าการเรียน</span>
              </button>
            )}

            <p className="pt-2 text-center text-[11px] font-bold text-[#9AA68D]">
              KeroSign v1.0 • ภาษามือไทย & สากล
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
