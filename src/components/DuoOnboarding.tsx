import React, { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { SignSystem } from '../types/sign';
import { playTap, playWin } from '../utils/soundFx';
import { FrogSticker, FrogStickerName } from './FrogSticker';

export interface OnboardingResult {
  signSystem: SignSystem;
  startLevel: 1 | 2 | 3;
  dailyGoalMinutes: 2 | 5 | 10;
  name: string;
  avatar: FrogStickerName;
}

interface DuoOnboardingProps {
  isSimulator?: boolean;
  onComplete: (result: OnboardingResult) => void;
  onSkip: () => void;
}

export const DuoOnboarding: React.FC<DuoOnboardingProps> = ({
  isSimulator = false,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<number>(0);
  const [signSystem, setSignSystem] = useState<SignSystem>('thsl');
  const [startLevel, setStartLevel] = useState<1 | 2 | 3>(1);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<2 | 5 | 10>(5);
  const [name, setName] = useState<string>('');
  const [avatar, setAvatar] = useState<FrogStickerName>('peace');

  const totalSteps = 4;
  const progress = Math.round(((step + 1) / totalSteps) * 100);

  const handleNext = () => {
    if (step < totalSteps - 1) {
      playTap();
      setStep((s) => s + 1);
    } else {
      playWin();
      onComplete({
        signSystem,
        startLevel,
        dailyGoalMinutes,
        name: name.trim() || 'น้องกบฝึกหัด',
        avatar,
      });
    }
  };

  return (
    <div
      className={`${
        isSimulator ? 'absolute inset-0' : 'fixed inset-0 h-[100dvh]'
      } z-50 flex flex-col bg-[#FFFDF8]`}
    >
      <div
        className={`mx-auto flex h-full w-full max-w-md flex-col px-5 pb-6 ${
          isSimulator ? 'pt-12' : 'pt-5'
        }`}
      >
        {/* Top Progress Bar + Back + Skip */}
        <div className="flex items-center gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => {
                playTap();
                setStep((s) => s - 1);
              }}
              aria-label="ย้อนกลับ"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#F2F6EC] text-[#4F5D42]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : (
            <div className="w-9 shrink-0" />
          )}

          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[#E8EFE0]">
            <div
              className="h-full rounded-full bg-[#95C459] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              onSkip();
            }}
            className="shrink-0 text-xs font-black text-[#8B987D] hover:text-[#4F5D42]"
          >
            ข้าม
          </button>
        </div>

        {/* Step Content */}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto pt-6 pb-2">
          {step === 0 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <FrogSticker name="hero" size={68} className="animate-frog-bounce" />
                <div className="duo-card rounded-3xl px-4 py-3 text-base font-black text-[#2C3424]">
                  อยากเริ่มเรียนภาษามือแบบไหนดี?
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {[
                  {
                    id: 'thsl' as SignSystem,
                    title: 'ภาษามือไทย (ThSL)',
                    sub: 'ใช้สื่อสารในไทย + วิดีโอ TH-SL',
                    sticker: 'peace' as FrogStickerName,
                  },
                  {
                    id: 'isl' as SignSystem,
                    title: 'ภาษามือสากล (ISL / ASL)',
                    sub: 'ใช้สื่อสารกับเพื่อนต่างชาติ',
                    sticker: 'pair-heart' as FrogStickerName,
                  },
                ].map((opt) => {
                  const selected = signSystem === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        setSignSystem(opt.id);
                      }}
                      className={`flex w-full items-center gap-3.5 rounded-3xl border-2 p-4 text-left transition active:scale-[0.99] ${
                        selected
                          ? 'border-[#95C459] bg-[#F1F9E4] ring-2 ring-[#95C459]/30'
                          : 'border-[#E4ECD8] bg-white'
                      }`}
                    >
                      <FrogSticker name={opt.sticker} size={46} />
                      <div>
                        <div className="text-base font-black text-[#2C3424]">{opt.title}</div>
                        <div className="text-xs font-bold text-[#7A886B]">{opt.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <FrogSticker name="mirror" size={68} className="animate-frog-bounce" />
                <div className="duo-card rounded-3xl px-4 py-3 text-base font-black text-[#2C3424]">
                  พื้นฐานภาษามือของคุณตอนนี้?
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {[
                  {
                    lvl: 1 as const,
                    title: 'เริ่มต้นไม่เคยเลย',
                    sub: 'เริ่มปูพื้นฐานตั้งแต่ LV 1',
                    sticker: 'peace' as FrogStickerName,
                  },
                  {
                    lvl: 2 as const,
                    title: 'พอรู้คำพื้นฐานบ้าง',
                    sub: 'ลุยคำศัพท์ชีวิตประจำวัน LV 2',
                    sticker: 'eat' as FrogStickerName,
                  },
                  {
                    lvl: 3 as const,
                    title: 'อยากฝึกคุยเป็นประโยค',
                    sub: 'เริ่ม Conversation ที่ LV 3',
                    sticker: 'dj' as FrogStickerName,
                  },
                ].map((opt) => {
                  const selected = startLevel === opt.lvl;
                  return (
                    <button
                      key={opt.lvl}
                      type="button"
                      onClick={() => {
                        playTap();
                        setStartLevel(opt.lvl);
                      }}
                      className={`flex w-full items-center gap-3.5 rounded-3xl border-2 p-4 text-left transition active:scale-[0.99] ${
                        selected
                          ? 'border-[#95C459] bg-[#F1F9E4] ring-2 ring-[#95C459]/30'
                          : 'border-[#E4ECD8] bg-white'
                      }`}
                    >
                      <FrogSticker name={opt.sticker} size={44} />
                      <div>
                        <div className="text-base font-black text-[#2C3424]">{opt.title}</div>
                        <div className="text-xs font-bold text-[#7A886B]">{opt.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <FrogSticker name="fire" size={68} className="animate-frog-bounce" />
                <div className="duo-card rounded-3xl px-4 py-3 text-base font-black text-[#2C3424]">
                  วันหนึ่งอยากฝึกวันละกี่นาที?
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {[
                  {
                    mins: 2 as const,
                    title: '2 นาที / วัน',
                    sub: 'สายชิล ไวๆ ไม่เบื่อ',
                    sticker: 'skate' as FrogStickerName,
                  },
                  {
                    mins: 5 as const,
                    title: '5 นาที / วัน',
                    sub: 'กำลังดี แนะนำเลย!',
                    sticker: 'flex' as FrogStickerName,
                  },
                  {
                    mins: 10 as const,
                    title: '10 นาที / วัน',
                    sub: 'สายลุย เก่งไวสุดๆ',
                    sticker: 'fire' as FrogStickerName,
                  },
                ].map((opt) => {
                  const selected = dailyGoalMinutes === opt.mins;
                  return (
                    <button
                      key={opt.mins}
                      type="button"
                      onClick={() => {
                        playTap();
                        setDailyGoalMinutes(opt.mins);
                      }}
                      className={`flex w-full items-center gap-3.5 rounded-3xl border-2 p-4 text-left transition active:scale-[0.99] ${
                        selected
                          ? 'border-[#95C459] bg-[#F1F9E4] ring-2 ring-[#95C459]/30'
                          : 'border-[#E4ECD8] bg-white'
                      }`}
                    >
                      <FrogSticker name={opt.sticker} size={44} />
                      <div>
                        <div className="text-base font-black text-[#2C3424]">{opt.title}</div>
                        <div className="text-xs font-bold text-[#7A886B]">{opt.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <FrogSticker name={avatar} size={96} className="animate-frog-bounce" />
                <h2 className="mt-3 text-xl font-black text-[#2C3424]">
                  ตั้งชื่อเล่น & เลือกน้องกบ!
                </h2>
              </div>

              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ชื่อเล่นของคุณ..."
                className="w-full rounded-2xl border-2 border-[#E2ECD5] bg-white px-4 py-3.5 text-center text-base font-black text-[#2C3424] outline-none focus:border-[#95C459]"
              />

              <div className="grid grid-cols-4 gap-2.5">
                {(['peace', 'hero', 'ily', 'dj'] as FrogStickerName[]).map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => {
                      playTap();
                      setAvatar(av);
                    }}
                    className={`flex h-16 items-center justify-center rounded-2xl border-2 transition ${
                      avatar === av
                        ? 'border-[#95C459] bg-[#F1F9E4]'
                        : 'border-[#E4ECD8] bg-white'
                    }`}
                  >
                    <FrogSticker name={av} size={42} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Continue CTA */}
          <div className="pt-4">
            <button
              type="button"
              onClick={handleNext}
              className="duo-btn-green w-full rounded-2xl py-3.5 text-base font-black"
            >
              {step === totalSteps - 1 ? 'เริ่มเรียนเลย! 🐸' : 'ต่อไป →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
