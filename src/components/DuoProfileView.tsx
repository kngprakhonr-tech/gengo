import React, { useState } from 'react';
import {
  Check,
  ChevronRight,
  Flame,
  Gem,
  LogIn,
  Settings,
  Trophy,
  Zap,
} from 'lucide-react';
import { UserProfile } from '../services/api';
import { SignSystem } from '../types/sign';
import { playTap } from '../utils/soundFx';
import { TOTAL_LESSONS_COUNT } from './DuoLearnView';
import { FrogSticker, FrogStickerName } from './FrogSticker';

interface DuoProfileViewProps {
  user: UserProfile;
  signSystem: SignSystem;
  xp: number;
  gems: number;
  streak: number;
  completedLessons: string[];
  hasSwitchedSystem: boolean;
  claimedQuests: string[];
  onClaimQuest: (questId: string, xpReward: number, gemReward: number) => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
}

export const DuoProfileView: React.FC<DuoProfileViewProps> = ({
  user,
  signSystem,
  xp,
  gems,
  streak,
  completedLessons,
  hasSwitchedSystem,
  claimedQuests,
  onClaimQuest,
  onOpenAuth,
  onOpenSettings,
}) => {
  const isEn = signSystem === 'isl';
  const displayName =
    isEn && user.name === 'น้องกบฝึกหัด' ? 'Frog Learner' : user.name;
  const currentLevel = Math.min(6, Math.floor(completedLessons.length / 4) + 1);

  const dailyCards: {
    id: string;
    sticker: FrogStickerName;
    topLabel: string;
    bottomLabel: string;
    xpReward: number;
    gemReward: number;
    done: boolean;
  }[] = [
    {
      id: 'q-checkin',
      sticker: 'hero',
      topLabel: '+15💎',
      bottomLabel: isEn ? 'Check-in' : 'เช็คอิน',
      xpReward: 20,
      gemReward: 15,
      done: true,
    },
    {
      id: 'q-lv1',
      sticker: 'peace',
      topLabel: '+25💎',
      bottomLabel: 'LV 1',
      xpReward: 40,
      gemReward: 25,
      done: completedLessons.includes('1.1'),
    },
    {
      id: 'q-dual',
      sticker: 'pair-heart',
      topLabel: '+20💎',
      bottomLabel: isEn ? 'TH / ISL' : 'ไทย/สากล',
      xpReward: 30,
      gemReward: 20,
      done: hasSwitchedSystem,
    },
    {
      id: 'q-streak7',
      sticker: 'fire',
      topLabel: '+35💎',
      bottomLabel: isEn ? '7 Days' : '7 วัน',
      xpReward: 50,
      gemReward: 35,
      done: streak >= 7,
    },
  ];

  const defaultSelected =
    dailyCards.find((q) => q.done && !claimedQuests.includes(q.id))?.id ??
    dailyCards[1].id;
  const [selectedCardId, setSelectedCardId] = useState<string>(defaultSelected);

  const selectedQuest =
    dailyCards.find((q) => q.id === selectedCardId) ?? dailyCards[0];
  const selectedClaimed = claimedQuests.includes(selectedQuest.id);

  return (
    <div className="relative flex min-h-full w-full flex-col overflow-hidden bg-[radial-gradient(ellipse_at_50%_14%,#DFF2C2_0%,#F3FAEA_44%,#FFFDF8_100%)] px-5 pt-4 pb-28 text-[#2C3424]">
      {/* Soft Warm Pastel Sun Glow behind Hero Mascot */}
      <div className="pointer-events-none absolute top-16 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#FDE8A6]/55 blur-[56px]" />

      {/* TOP BAR (Centered Name + Status Pill | Settings Gear) */}
      <div className="relative z-10 flex items-start justify-between">
        <div className="h-10 w-10" aria-hidden="true" />

        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1.5 text-lg font-black tracking-tight text-[#243018]">
            <span className="max-w-[180px] truncate">{displayName}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              if (user.isGuest) onOpenAuth();
            }}
            className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#DCE6CE] bg-white/85 px-3 py-0.5 text-[11px] font-extrabold text-[#536443] shadow-sm backdrop-blur-md transition active:scale-95"
          >
            <span className="h-2 w-2 rounded-full bg-[#95C459] shadow-[0_0_8px_#95C459]" />
            <span>
              {user.isGuest
                ? isEn
                  ? `LV ${currentLevel} • Tap to Sign In`
                  : `LV ${currentLevel} • แตะล็อกอิน`
                : isEn
                  ? `Learning • LV ${currentLevel}`
                  : `กำลังฝึก • LV ${currentLevel}`}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenSettings();
          }}
          aria-label="ตั้งค่า"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#4E5E3E] shadow-sm ring-1 ring-[#DCE6CE] backdrop-blur-md transition hover:bg-white active:scale-90"
        >
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* HERO MASCOT + GIANT STREAK NUMBER */}
      <div className="relative z-10 mt-4 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center">
          <div className="pointer-events-none absolute h-28 w-28 rounded-full bg-[#FDE8A6]/70 blur-2xl" />
          <FrogSticker
            name={user.avatar}
            size={128}
            alt={user.name}
            className="animate-frog-bounce relative z-10 drop-shadow-[0_12px_18px_rgba(78,138,49,0.2)]"
          />
        </div>

        <div className="mt-2 flex items-start justify-center leading-none">
          <span className="text-[64px] font-black tracking-tight text-[#243018]">
            {streak}
          </span>
          <Flame className="mt-2 ml-1 h-7 w-7 fill-[#F59E0B] text-[#EA580C] drop-shadow-[0_4px_10px_rgba(234,88,12,0.35)]" />
        </div>

        <p className="mt-1.5 text-sm font-bold text-[#6E7D5E]">
          {isEn
            ? `Day Streak • ${completedLessons.length}/${TOTAL_LESSONS_COUNT} Lessons`
            : `วันต่อเนื่อง • ผ่านแล้ว ${completedLessons.length}/${TOTAL_LESSONS_COUNT} บท`}
        </p>
      </div>

      {/* 3-COLUMN PASTEL GLASS STAT PILL */}
      <div className="relative z-10 mt-6 grid grid-cols-3 divide-x divide-[#E6EFE0] rounded-[24px] bg-white/90 py-3.5 shadow-[0_8px_24px_rgba(78,138,49,0.08)] ring-1 ring-[#DCE6CE] backdrop-blur-xl">
        <div className="flex flex-col items-center justify-center px-2">
          <Zap className="h-5 w-5 fill-[#95C459] text-[#6E9938]" />
          <span className="mt-1.5 text-sm font-black text-[#243018]">{xp}</span>
          <span className="text-[11px] font-bold text-[#7A886B]">XP</span>
        </div>

        <div className="flex flex-col items-center justify-center px-2">
          <Gem className="h-5 w-5 fill-[#FCE8E7] text-[#D96B74]" />
          <span className="mt-1.5 text-sm font-black text-[#243018]">{gems}</span>
          <span className="text-[11px] font-bold text-[#7A886B]">
            {isEn ? 'Gems' : 'อัญมณี'}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center px-2">
          <Trophy className="h-5 w-5 fill-[#FDE8A6] text-[#C49110]" />
          <span className="mt-1.5 text-sm font-black text-[#243018]">
            {Math.round((completedLessons.length / TOTAL_LESSONS_COUNT) * 100)}%
          </span>
          <span className="text-[11px] font-bold text-[#7A886B]">
            {isEn ? 'Progress' : 'คืบหน้า'}
          </span>
        </div>
      </div>

      {/* TODAY / DAILY QUESTS SECTION */}
      <div className="relative z-10 mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-black text-[#243018]">
            {isEn ? 'Today' : 'วันนี้'}
          </h2>
          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenSettings();
            }}
            className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#6E7D5E] transition hover:text-[#243018]"
          >
            <span>{isEn ? 'Settings' : 'ตั้งค่า'}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2.5">
          {dailyCards.map((card) => {
            const active = selectedCardId === card.id;
            const claimed = claimedQuests.includes(card.id);
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  playTap();
                  setSelectedCardId(card.id);
                  if (card.done && !claimed) {
                    onClaimQuest(card.id, card.xpReward, card.gemReward);
                  }
                }}
                className={`flex flex-col items-center justify-between rounded-[22px] px-1.5 py-3 transition-all duration-200 active:scale-95 ${
                  active
                    ? 'scale-[1.03] bg-gradient-to-b from-[#95C459] to-[#659E2F] text-white shadow-[0_10px_24px_rgba(101,158,47,0.38)] ring-2 ring-[#C5E39B]'
                    : 'bg-white/90 text-[#2C3424] shadow-sm ring-1 ring-[#DCE6CE] hover:bg-white'
                }`}
              >
                <span className="text-[11px] font-black">
                  {claimed ? (
                    <span
                      className={`inline-flex items-center gap-0.5 ${
                        active ? 'text-[#ECFCCB]' : 'text-[#5E992D]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  ) : (
                    card.topLabel
                  )}
                </span>

                <div className="my-1.5 flex h-10 w-10 items-center justify-center">
                  <FrogSticker
                    name={card.sticker}
                    size={36}
                    alt={card.bottomLabel}
                  />
                </div>

                <span
                  className={`text-[10px] font-extrabold ${
                    active ? 'text-white' : 'text-[#7A886B]'
                  }`}
                >
                  {card.bottomLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Action Hint Pill for Selected Quest or Guest Login */}
        <div className="mt-3.5 flex items-center justify-between gap-2 rounded-2xl bg-white/90 px-3.5 py-2.5 shadow-sm ring-1 ring-[#DCE6CE]">
          <div className="min-w-0 text-xs font-extrabold text-[#4E5E3E]">
            {selectedClaimed
              ? isEn
                ? `Claimed "${selectedQuest.bottomLabel}" ✓`
                : `รับรางวัล "${selectedQuest.bottomLabel}" แล้ว ✓`
              : selectedQuest.done
                ? isEn
                  ? `Ready to claim ${selectedQuest.topLabel} +${selectedQuest.xpReward} XP!`
                  : `พร้อมรับ ${selectedQuest.topLabel} +${selectedQuest.xpReward} XP!`
                : isEn
                  ? `Complete "${selectedQuest.bottomLabel}" to unlock`
                  : `ทำภารกิจ "${selectedQuest.bottomLabel}" เพื่อปลดล็อก`}
          </div>

          {!selectedClaimed && selectedQuest.done ? (
            <button
              type="button"
              onClick={() =>
                onClaimQuest(
                  selectedQuest.id,
                  selectedQuest.xpReward,
                  selectedQuest.gemReward
                )
              }
              className="duo-btn-green shrink-0 rounded-xl px-3 py-1.5 text-xs font-black"
            >
              {isEn ? 'Claim' : 'รับรางวัล'}
            </button>
          ) : user.isGuest ? (
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenAuth();
              }}
              className="duo-btn-green inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{isEn ? 'Sign In' : 'ล็อกอิน'}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
