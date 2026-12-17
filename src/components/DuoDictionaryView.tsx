import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  GitCompare,
  Play,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, SIGN_ENTRIES } from '../data/signData';
import { SignCategory, SignEntry, SignSystem } from '../types/sign';
import { FrogSticker } from './FrogSticker';

interface DuoDictionaryViewProps {
  signSystem: SignSystem;
  initialSignId?: string | null;
  isSimulator?: boolean;
  onPracticeInCamera: (signId: string) => void;
}

export const DuoDictionaryView: React.FC<DuoDictionaryViewProps> = ({
  signSystem,
  initialSignId,
  isSimulator = false,
  onPracticeInCamera,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SignCategory | 'all'>('all');
  const [videoOnly, setVideoOnly] = useState(true);
  const [activeSign, setActiveSign] = useState<SignEntry | null>(() => {
    if (!initialSignId) return null;
    return SIGN_ENTRIES.find((s) => s.id === initialSignId) ?? null;
  });
  const [modalLang, setModalLang] = useState<SignSystem>(signSystem);
  const [slowMode, setSlowMode] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showSpeller, setShowSpeller] = useState(false);
  const [spellText, setSpellText] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setModalLang(signSystem);
  }, [signSystem]);

  useEffect(() => {
    if (initialSignId) {
      const found = SIGN_ENTRIES.find((s) => s.id === initialSignId);
      if (found) {
        setActiveSign(found);
        setModalLang(signSystem);
      }
    }
  }, [initialSignId, signSystem]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = slowMode ? 0.5 : 1.0;
    }
  }, [slowMode, activeSign, modalLang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SIGN_ENTRIES.filter((s) => {
      const okCat = category === 'all' || s.category === category;
      const hasVideo = Boolean(
        signSystem === 'thsl' ? s.thsl.videoUrl : s.isl.videoUrl
      );
      const okVideo = signSystem === 'isl' ? true : !videoOnly || hasVideo;
      const okQ =
        !q ||
        s.wordTh.toLowerCase().includes(q) ||
        s.wordEn.toLowerCase().includes(q) ||
        s.phoneticTh.toLowerCase().includes(q);
      return okCat && okQ && okVideo;
    });
  }, [query, category, videoOnly, signSystem]);

  const speakWord = (sign: SignEntry, lang: SignSystem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(
      lang === 'thsl' ? sign.wordTh.split(' / ')[0] : sign.wordEn.split(' / ')[0]
    );
    u.lang = lang === 'thsl' ? 'th-TH' : 'en-US';
    window.speechSynthesis.speak(u);
  };

  const activeVideoSrc = activeSign
    ? modalLang === 'thsl'
      ? activeSign.thsl.videoUrl
      : activeSign.isl.videoUrl
    : undefined;

  const activeSourceUrl = activeSign
    ? modalLang === 'thsl'
      ? activeSign.thsl.sourcePageUrl
      : activeSign.isl.sourcePageUrl
    : undefined;

  return (
    <div className="space-y-4 pb-6">
      {/* Search Bar + 1-Tap Fingerspelling Button */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#7B8B6C]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              signSystem === 'thsl'
                ? 'ค้นหาคำศัพท์ภาษามือไทย...'
                : 'Search international signs (ISL)...'
            }
            className="w-full rounded-2xl border-2 border-[#E2ECD5] bg-white py-3 pr-10 pl-11 text-sm font-bold text-[#2C3424] outline-none focus:border-[#95C459]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-[#F2F6EC] p-1 text-[#6C7A5D]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowSpeller((v) => !v)}
          title="ฝึกสะกดนิ้วมือ (ก–ฮ / A–Z)"
          aria-label="ฝึกสะกดนิ้วมือ"
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl transition ${
            showSpeller ? 'duo-btn-yellow' : 'duo-btn-white'
          }`}
        >
          ✋
        </button>
      </div>

      {/* Compact Fingerspelling Name Speller */}
      {showSpeller && (
        <div className="duo-card space-y-3 rounded-3xl bg-[#FFFDF2] p-4">
          <input
            type="text"
            value={spellText}
            onChange={(e) => setSpellText(e.target.value)}
            placeholder="พิมพ์ชื่อเพื่อสะกดนิ้ว... เช่น มินท์ / KERO"
            className="w-full rounded-2xl border-2 border-[#FDE8A6] bg-white px-3.5 py-2.5 text-sm font-bold text-[#2C3424] outline-none"
          />
          {spellText.trim() && (
            <div className="flex flex-wrap gap-2">
              {Array.from(spellText.trim()).map((ch, idx) =>
                ch === ' ' ? (
                  <div key={idx} className="w-3" />
                ) : (
                  <div
                    key={idx}
                    className="flex h-12 min-w-[44px] flex-col items-center justify-center rounded-2xl border-2 border-[#E4ECD8] bg-white px-2"
                  >
                    <span className="text-lg font-black text-[#588126]">{ch}</span>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Icon-Only Category Pills */}
      <div className="no-scrollbar flex justify-between gap-2 overflow-x-auto pb-1">
        {(Object.keys(CATEGORY_LABELS) as (SignCategory | 'all')[]).map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              title={CATEGORY_LABELS[cat].th}
              aria-label={CATEGORY_LABELS[cat].th}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl transition ${
                active
                  ? 'bg-[#95C459] shadow-sm ring-2 ring-[#95C459]/40'
                  : 'border-2 border-[#E4ECD8] bg-white'
              }`}
            >
              {CATEGORY_LABELS[cat].emoji}
            </button>
          );
        })}
      </div>

      {/* Compact Category Name + Video Filter Toggle */}
      <div className="flex items-center justify-between gap-2 px-1 text-xs font-black text-[#6E7D5E]">
        <span>
          {CATEGORY_LABELS[category].emoji}{' '}
          {signSystem === 'thsl'
            ? CATEGORY_LABELS[category].th
            : CATEGORY_LABELS[category].en}{' '}
          ({filtered.length})
        </span>
        {signSystem === 'thsl' ? (
          <button
            type="button"
            onClick={() => setVideoOnly((v) => !v)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-black transition active:scale-95 ${
              videoOnly
                ? 'bg-[#95C459] text-white'
                : 'bg-[#EEF6E3] text-[#4F781E]'
            }`}
          >
            {videoOnly ? '🎥 เฉพาะที่มีคลิป' : '📚 ดูทั้งหมด 60 คำ'}
          </button>
        ) : (
          <span className="rounded-full bg-[#FFF8DC] px-2.5 py-0.5 text-[10px] text-[#7A5608]">
            Text Guide (Videos coming soon)
          </span>
        )}
      </div>

      {/* Clean Minimal Word List with Empty State */}
      {filtered.length === 0 ? (
        <div className="duo-card flex flex-col items-center rounded-3xl p-8 text-center">
          <FrogSticker name="sorry" size={64} />
          <p className="mt-2 text-sm font-black text-[#5A684C]">ไม่พบคำศัพท์ที่ค้นหา</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
            className="duo-btn-green mt-3 rounded-2xl px-4 py-2 text-xs font-black"
          >
            แสดงทั้งหมด
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((sign) => (
            <div
              key={sign.id}
              onClick={() => {
                setActiveSign(sign);
                setModalLang(signSystem);
                setShowCompare(false);
              }}
              className="duo-card flex cursor-pointer items-center justify-between gap-3 rounded-3xl px-4 py-3 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <FrogSticker name={sign.sticker} size={38} alt={sign.wordTh} />
                <span className="truncate text-base font-black text-[#2C3424]">
                  {signSystem === 'thsl'
                    ? sign.wordTh.split(' / ')[0]
                    : sign.wordEn.split(' / ')[0]}
                </span>
              </div>

              <button
                type="button"
                aria-label="เล่นวิดีโอ"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSign(sign);
                  setModalLang(signSystem);
                }}
                className="duo-btn-pink flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              >
                <Play className="h-4 w-4 fill-[#5C1F25]" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Clean Video Sheet */}
      {activeSign && (
        <div
          className={`${
            isSimulator ? 'absolute' : 'fixed'
          } inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4`}
          onClick={() => setActiveSign(null)}
        >
          <div
            className={`flex w-full flex-col overflow-hidden rounded-t-[32px] bg-[#FFFDF8] shadow-2xl ${
              isSimulator ? 'max-h-[86%]' : 'max-h-[88dvh] max-w-xl sm:rounded-[32px]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E8EFE0] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-lg font-black text-[#2C3424]">
                <FrogSticker name={activeSign.sticker} size={32} />
                <span>
                  {modalLang === 'thsl'
                    ? activeSign.wordTh.split(' / ')[0]
                    : activeSign.wordEn.split(' / ')[0]}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveSign(null)}
                className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F2F6EC] text-[#5B674E]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5">
              {/* Icon-first Control Row */}
              <div className="flex items-center justify-between">
                <div className="flex rounded-2xl bg-[#EFF5E6] p-1 text-sm font-black">
                  <button
                    type="button"
                    onClick={() => setModalLang('thsl')}
                    className={`rounded-xl px-3 py-1 ${
                      modalLang === 'thsl' ? 'bg-[#95C459] text-white' : 'text-[#5A684C]'
                    }`}
                  >
                    🇹🇭
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalLang('isl')}
                    className={`rounded-xl px-3 py-1 ${
                      modalLang === 'isl' ? 'bg-[#95C459] text-white' : 'text-[#5A684C]'
                    }`}
                  >
                    🌐
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSlowMode((s) => !s)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-black ${
                      slowMode
                        ? 'bg-[#FDE8A6] text-[#6B4C08]'
                        : 'bg-[#F2F6EC] text-[#5A684C]'
                    }`}
                  >
                    🐢 {slowMode ? '0.5x' : '1x'}
                  </button>
                  <button
                    type="button"
                    onClick={() => speakWord(activeSign, modalLang)}
                    aria-label="พูด"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FCE8E7] text-[#8F2E37]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCompare((v) => !v)}
                    aria-label="เทียบ 2 ระบบ"
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      showCompare
                        ? 'bg-[#95C459] text-white'
                        : 'bg-[#F2F6EC] text-[#4E6334]'
                    }`}
                  >
                    <GitCompare className="h-4 w-4" />
                  </button>
                  {activeSourceUrl && (
                    <a
                      href={activeSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="เปิด TH-SL"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2F6EC] text-[#4E6334]"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>

              {/* Video — Square crop without black sidebars */}
              <div className="mx-auto aspect-square w-full max-w-[270px] overflow-hidden rounded-3xl border-2 border-[#E2ECD5] bg-[#8E938F]">
                {activeVideoSrc ? (
                  <video
                    ref={videoRef}
                    key={activeVideoSrc}
                    src={activeVideoSrc}
                    controls
                    autoPlay
                    loop
                    playsInline
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4FAE9] to-[#FFFDF8] p-5 text-center">
                    <FrogSticker name={activeSign.sticker} size={76} />
                    <span className="mt-2.5 rounded-full bg-[#FFF8DC] px-3 py-1 text-[11px] font-black text-[#7A5608]">
                      {modalLang === 'thsl'
                        ? 'กำลังเพิ่มวิดีโอจริง'
                        : 'International Sign — Video coming soon'}
                    </span>
                    <p className="mt-2 text-xs font-bold text-[#4E5E3E]">
                      ✋{' '}
                      {modalLang === 'thsl'
                        ? activeSign.thsl.handshape
                        : activeSign.isl.handshape}
                    </p>
                  </div>
                )}
              </div>

              {showCompare ? (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-2xl bg-[#F3F9E8] p-3 font-bold text-[#2C3424]">
                    <div className="mb-1 text-base">🇹🇭</div>
                    {activeSign.thsl.movement}
                  </div>
                  <div className="rounded-2xl bg-[#FCE8E7] p-3 font-bold text-[#2C3424]">
                    <div className="mb-1 text-base">🌐</div>
                    {activeSign.isl.movement}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FFF8DC] p-3 text-center text-xs font-extrabold text-[#6B4C08]">
                  💡 {(modalLang === 'thsl' ? activeSign.thsl : activeSign.isl).memoryTip}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const id = activeSign.id;
                  setActiveSign(null);
                  onPracticeInCamera(id);
                }}
                className="duo-btn-green flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black"
              >
                <Camera className="h-4 w-4" />
                <span>ลองทำท่านี้</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
