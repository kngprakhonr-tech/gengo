import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Cookie, Droplets, Flower2, Sparkles, Trash2 } from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { CompanionState, WARDROBE_ITEMS } from '../state/companionStore';
import { SignEntry, SignSystem, UiLanguage } from '../types/sign';
import { getUiCopy } from '../utils/i18n';
import { getSignPrimaryLabel } from '../utils/signMedia';
import { playTap } from '../utils/soundFx';
import { ActionButton } from './ActionButton';

type PondPose = 'happy' | 'snack' | 'cheer';

interface KeroPondProps {
  companion: CompanionState;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  onFeedKero: () => void;
  onWaterPond: () => void;
  onOpenSign: (signId: string, system: SignSystem) => void;
  onRemoveSavedSign: (system: SignSystem, signId: string) => void;
  onOpenWardrobe: () => void;
}

const BLOSSOM_SPOTS = [
  { x: 92, y: 158 },
  { x: 325, y: 156 },
  { x: 145, y: 192 },
  { x: 274, y: 194 },
  { x: 64, y: 190 },
  { x: 356, y: 186 },
];

export const KeroPond: React.FC<KeroPondProps> = ({
  companion,
  uiLanguage,
  reducedMotion,
  onFeedKero,
  onWaterPond,
  onOpenSign,
  onRemoveSavedSign,
  onOpenWardrobe,
}) => {
  const copy = getUiCopy(uiLanguage);
  const [carePose, setCarePose] = useState<PondPose>('happy');
  const pondSticker =
    carePose === 'snack' ? 'eat' : carePose === 'cheer' ? 'heart-beam' : 'peace';
  const [careNote, setCareNote] = useState<string | null>(null);
  const [rippleTick, setRippleTick] = useState(0);
  const poseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (poseTimerRef.current !== null) {
        window.clearTimeout(poseTimerRef.current);
      }
    };
  }, []);

  const schedulePoseReset = () => {
    if (poseTimerRef.current !== null) {
      window.clearTimeout(poseTimerRef.current);
    }
    poseTimerRef.current = window.setTimeout(() => {
      setCarePose('happy');
      poseTimerRef.current = null;
    }, 3200);
  };

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    SIGN_ENTRIES.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  const bgItem = WARDROBE_ITEMS.find((i) => i.id === companion.equipped.background);

  // First saved sign becomes the clickable pond seed
  const firstSavedInfo = useMemo(() => {
    const firstKey = companion.saved[0];
    if (!firstKey) return null;
    const [sysRaw, signId] = firstKey.split(':');
    const system: SignSystem = sysRaw === 'isl' ? 'isl' : 'thsl';
    const entry = signMap.get(signId);
    if (!entry) return null;
    return { key: firstKey, system, entry };
  }, [companion.saved, signMap]);

  const handleFeed = () => {
    playTap();
    setCarePose('snack');
    setCareNote(copy.profile.fedMessage);
    schedulePoseReset();
    onFeedKero();
  };

  const handleWater = () => {
    playTap();
    setCarePose('cheer');
    setRippleTick((n) => n + 1);
    setCareNote(copy.profile.wateredMessage);
    schedulePoseReset();
    onWaterPond();
  };

  const worldBgStyle: React.CSSProperties = bgItem?.worldMapImage
    ? {
        backgroundImage: `linear-gradient(to bottom, rgba(255,253,248,0.35), rgba(242,247,234,0.65)), url(${bgItem.worldMapImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        background: 'linear-gradient(180deg, #E8F5D4 0%, #D9EFC3 48%, #CBE5EE 100%)',
      };

  return (
    <section
      aria-label={copy.profile.pondTitle}
      className="space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-4 md600:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-ks-ink">{copy.profile.pondTitle}</h2>
          <p className="text-xs font-medium text-ks-ink-secondary">
            {uiLanguage === 'en'
              ? `${companion.blossoms.length} blossom(s) · ${companion.saved.length} saved seed(s)`
              : `ดอกบัวที่บานแล้ว ${companion.blossoms.length} ดอก · เมล็ดคำที่บันทึก ${companion.saved.length} คำ`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenWardrobe();
          }}
          className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-3 py-1.5 text-sm font-bold text-ks-reward-ink hover:bg-ks-reward"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>{copy.profile.wardrobeBtn}</span>
        </button>
      </div>

      {/* Layered Diorama Scene */}
      <div
        className="relative overflow-hidden rounded-panel border-2 border-ks-border"
        style={worldBgStyle}
      >
        <svg
          viewBox="0 0 420 225"
          className="block h-auto w-full"
          role="img"
          aria-label={
            uiLanguage === 'en'
              ? `Kero sitting on a lily pad with ${companion.blossoms.length} blossoms`
              : `เคโระนั่งอยู่บนใบบัวกลางสระ พร้อมดอกบัว ${companion.blossoms.length} ดอก`
          }
        >
          {/* Distant horizon bank */}
          <defs>
            <clipPath id="ks-pond-kero-clip">
              <rect x="148" y="66" width="124" height="124" />
            </clipPath>
          </defs>
          <path
            d="M0 112 Q110 92 220 108 T420 102 L420 225 L0 225 Z"
            fill="#CFE6B3"
            fillOpacity="0.85"
          />

          {/* Pond water basin */}
          <ellipse cx="210" cy="172" rx="196" ry="52" fill="#A9DCE3" stroke="#7FB8C2" strokeWidth="2.5" />
          <ellipse cx="210" cy="170" rx="166" ry="38" fill="#BCE7ED" fillOpacity="0.65" />

          {/* Ambient landing ripple synced to Kero's bounce */}
          {!reducedMotion && carePose === 'happy' && (
            <ellipse
              cx="210"
              cy="166"
              rx="70"
              ry="21"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              className="ks-pond-ambient-ripple"
            />
          )}

          {/* Pond ripple (from watering) */}
          {rippleTick > 0 && !reducedMotion && (
            <ellipse
              key={rippleTick}
              cx="210"
              cy="168"
              rx="74"
              ry="20"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3"
              className="ks-pond-ripple"
            />
          )}

          {/* Central lily pad + pin charm (bobs gently on Kero landing) */}
          <g className={!reducedMotion && carePose === 'happy' ? 'ks-pond-pad-bob' : undefined}>
            <ellipse cx="210" cy="166" rx="68" ry="20" fill="#7AC143" stroke="#558E29" strokeWidth="2.5" />
            <path d="M210 166 L266 154 L254 176 Z" fill="#A9DCE3" />
            {companion.equipped.pin === 'leaf-pin' && (
              <g transform="translate(248, 152)">
                <circle cx="0" cy="0" r="8" fill="#FFFDF8" stroke="#6E9938" strokeWidth="2" />
                <path d="M-4 3 C-4 -3 3 -5 4 -4 C5 1 2 4 -4 3 Z" fill="#6E9938" />
              </g>
            )}
            {companion.equipped.pin === 'star-pin' && (
              <g transform="translate(248, 152)">
                <circle cx="0" cy="0" r="8.5" fill="#FFE394" stroke="#B68B1E" strokeWidth="2" />
                <path
                  d="M0 -5 L1.6 -1.5 L5.2 -1 L2.5 1.5 L3.2 5 L0 3.2 L-3.2 5 L-2.5 1.5 L-5.2 -1 L-1.6 -1.5 Z"
                  fill="#4A3406"
                />
              </g>
            )}
          </g>

          {/* Ground shadow + Real 24-frame Frog Artwork anchored onto central lily pad */}
          <ellipse
            cx="204"
            cy="164"
            rx="34"
            ry="7"
            fill="#2C3424"
            fillOpacity="0.16"
            className={!reducedMotion && carePose === 'happy' ? 'ks-kero-shadow-pond' : undefined}
          />
          {!reducedMotion && carePose === 'happy' ? (
            <g clipPath="url(#ks-pond-kero-clip)">
              <g className="ks-kero-sprite-track ks-kero-sprite-pond">
                <image
                  href="/frogs/sprites/peace-sheet.webp"
                  x="148"
                  y="66"
                  width={124 * 24}
                  height="124"
                />
              </g>
            </g>
          ) : (
            <image
              href={reducedMotion ? `/frogs/static/${pondSticker}.webp` : `/frogs/${pondSticker}.gif`}
              x="148"
              y="66"
              width="124"
              height="124"
              preserveAspectRatio="xMidYMid meet"
            />
          )}

          {/* Equipped Accessories (frame-locked to Kero's 1.92s bounce) */}
          {carePose === 'happy' && companion.equipped.scarf === 'pink-scarf' && (
            <g transform="translate(202, 148)">
              <g className={reducedMotion ? undefined : 'ks-kero-scarf-pond'}>
                <path
                  d="M-22 0 Q0 9 22 0 Q24 7 0 13 Q-24 7 -22 0 Z"
                  fill="#F5A7AC"
                  stroke="#D67D84"
                  strokeWidth="2"
                />
                <path
                  d="M8 6 L17 20 L8 23 L2 8 Z"
                  fill="#F5A7AC"
                  stroke="#D67D84"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          )}
          {carePose === 'happy' && companion.equipped.scarf === 'leaf-scarf' && (
            <g transform="translate(202, 148)">
              <g className={reducedMotion ? undefined : 'ks-kero-scarf-pond'}>
                <path
                  d="M-21 0 Q0 8 21 0 Q22 6 0 12 Q-22 6 -21 0 Z"
                  fill="#6E9938"
                  stroke="#46681F"
                  strokeWidth="1.8"
                />
                <ellipse
                  cx="11"
                  cy="15"
                  rx="5.5"
                  ry="8"
                  transform="rotate(-18 11 15)"
                  fill="#95C459"
                  stroke="#46681F"
                  strokeWidth="1.8"
                />
              </g>
            </g>
          )}
          {carePose === 'happy' && companion.equipped.headwear === 'hat-lily' && (
            <g transform="translate(200, 96)">
              <g className={reducedMotion ? undefined : 'ks-kero-hat-pond'}>
                <ellipse cx="0" cy="3" rx="18" ry="6" fill="#6E9938" stroke="#46681F" strokeWidth="1.8" />
                <path d="M0 3 L10 -2 L3 6 Z" fill="#FFFDF8" />
              </g>
            </g>
          )}
          {carePose === 'happy' && companion.equipped.headwear === 'hat-sun' && (
            <g transform="translate(200, 94)">
              <g className={reducedMotion ? undefined : 'ks-kero-hat-pond'}>
                <ellipse cx="0" cy="6" rx="24" ry="6" fill="#FFE394" stroke="#B68B1E" strokeWidth="1.8" />
                <path d="M-13 5 C-12 -5 12 -5 13 5 Z" fill="#FDE8A6" stroke="#B68B1E" strokeWidth="1.8" />
                <path d="M-12 2 Q0 5 12 2" stroke="#F5A7AC" strokeWidth="3" fill="none" />
              </g>
            </g>
          )}
          {carePose === 'happy' && companion.equipped.headwear === 'hat-lotus' && (
            <g transform="translate(200, 95)">
              <g className={reducedMotion ? undefined : 'ks-kero-hat-pond'}>
                <path
                  d="M-10 6 C-13 -4 -4 -7 0 2 C4 -7 13 -4 10 6 Z"
                  fill="#F5A7AC"
                  stroke="#C55C65"
                  strokeWidth="1.8"
                />
                <path d="M-5 6 C-5 -6 5 -6 5 6 Z" fill="#FCE8E7" stroke="#C55C65" strokeWidth="1.8" />
              </g>
            </g>
          )}

          {/* Saved-sign seed beside pond */}
          {firstSavedInfo && (
            <g transform="translate(56, 132)">
              <ellipse cx="0" cy="12" rx="16" ry="6" fill="#82B643" fillOpacity="0.6" />
              <g className={reducedMotion ? undefined : 'ks-reed-sway-2'}>
                <path d="M0 10 Q-2 -2 -10 -5 Q0 -10 2 2" fill="#6E9938" />
                <path d="M0 10 Q3 -3 11 -6 Q2 -12 -1 2" fill="#95C459" />
              </g>
              <circle cx="0" cy="10" r="5" fill="#7C5632" />
            </g>
          )}

          {/* Earned Blossoms rendered in SVG */}
          {companion.blossoms.slice(0, BLOSSOM_SPOTS.length).map((b, idx) => {
            const spot = BLOSSOM_SPOTS[idx];
            const entry = signMap.get(b.signId);
            const label = entry ? getSignPrimaryLabel(entry, b.system) : b.signId;
            return (
              <g key={b.key} transform={`translate(${spot.x}, ${spot.y})`}>
                <g className={reducedMotion ? undefined : 'ks-blossom-float'}>
                  <g className={reducedMotion ? undefined : 'ks-blossom-open'}>
                    <ellipse cx="0" cy="6" rx="22" ry="8" fill="#6E9938" stroke="#4D7421" strokeWidth="1.5" />
                    <ellipse cx="-7" cy="-3" rx="6" ry="9" transform="rotate(-24 -7 -3)" fill="#F5A7AC" stroke="#D67D84" strokeWidth="1.5" />
                    <ellipse cx="7" cy="-3" rx="6" ry="9" transform="rotate(24 7 -3)" fill="#F5A7AC" stroke="#D67D84" strokeWidth="1.5" />
                    <ellipse cx="0" cy="-5" rx="6.5" ry="10" fill="#FCE8E7" stroke="#D67D84" strokeWidth="1.5" />
                    <circle cx="0" cy="-2" r="3" fill="#FFE394" />
                  </g>
                  <rect x="-30" y="13" width="60" height="16" rx="8" fill="#FFFDF8" fillOpacity="0.95" stroke="#DCE6CE" />
                  <text
                    x="0"
                    y="24"
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#2C3424"
                  >
                    {label.slice(0, 10)}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Foreground reeds */}
          <path
            d="M16 225 Q22 182 14 152"
            stroke="#5A8C33"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
            className={reducedMotion ? undefined : 'ks-reed-sway-1'}
          />
          <path
            d="M26 225 Q32 192 38 164"
            stroke="#6E9938"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            className={reducedMotion ? undefined : 'ks-reed-sway-2'}
          />
          <path
            d="M400 225 Q394 185 402 154"
            stroke="#5A8C33"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
            className={reducedMotion ? undefined : 'ks-reed-sway-3'}
          />
        </svg>
      </div>

      {/* Free Care Controls (No countdowns or penalties) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ActionButton variant="secondary" onClick={handleFeed}>
          <Cookie className="h-4 w-4 text-ks-reward-ink" aria-hidden="true" />
          <span>{copy.profile.feedKero}</span>
        </ActionButton>
        <ActionButton variant="secondary" onClick={handleWater}>
          <Droplets className="h-4 w-4 text-ks-primary-depth" aria-hidden="true" />
          <span>{copy.profile.waterBlossom}</span>
        </ActionButton>
      </div>

      <div aria-live="polite">
        {careNote && (
          <p className="rounded-control border border-ks-border bg-ks-primary-soft px-3.5 py-2 text-sm font-semibold text-ks-ink">
            {careNote}
          </p>
        )}
      </div>

      {/* Accessible Pond History & Saved Seeds List */}
      <div className="space-y-3 border-t border-ks-border pt-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ks-ink">
            <Flower2 className="h-4 w-4 text-ks-correction-ink" aria-hidden="true" />
            <span>
              {uiLanguage === 'en'
                ? 'Blossoms (Recovered signs)'
                : 'ดอกบัวคำศัพท์ที่ทบทวนผ่านแล้ว'}
            </span>
          </h3>
          {companion.blossoms.length === 0 ? (
            <p className="mt-1 text-xs font-medium text-ks-ink-secondary">
              {uiLanguage === 'en'
                ? 'Complete a scheduled due review of a missed sign to bloom your first flower.'
                : 'เมื่อกลับมาทบทวนคำที่เคยพลาดตามกำหนดและตอบถูก ดอกบัวคำนั้นจะบานที่นี่'}
            </p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {companion.blossoms.map((b) => {
                const entry = signMap.get(b.signId);
                if (!entry) return null;
                return (
                  <li key={b.key}>
                    <button
                      type="button"
                      onClick={() => onOpenSign(b.signId, b.system)}
                      className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 border-ks-correction-depth bg-ks-correction-soft px-3 py-1.5 text-sm font-bold text-ks-correction-ink hover:bg-ks-correction"
                    >
                      <Flower2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{getSignPrimaryLabel(entry, b.system)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {firstSavedInfo && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-ks-border bg-ks-surface-subtle px-3 py-2">
            <button
              type="button"
              onClick={() => onOpenSign(firstSavedInfo.entry.id, firstSavedInfo.system)}
              className="ks-focus-ring inline-flex min-h-[40px] items-center gap-2 rounded-lg px-1 text-left text-sm font-bold text-ks-ink hover:underline"
            >
              <Bookmark className="h-4 w-4 text-ks-primary-depth" aria-hidden="true" />
              <span>
                {uiLanguage === 'en'
                  ? `Pond seed: ${getSignPrimaryLabel(firstSavedInfo.entry, firstSavedInfo.system)}`
                  : `เมล็ดริมสระ: ${getSignPrimaryLabel(firstSavedInfo.entry, firstSavedInfo.system)}`}
              </span>
            </button>
            <button
              type="button"
              aria-label={uiLanguage === 'en' ? 'Remove pond seed' : 'เอาเมล็ดคำนี้ออก'}
              onClick={() => {
                playTap();
                onRemoveSavedSign(firstSavedInfo.system, firstSavedInfo.entry.id);
              }}
              className="ks-focus-ring inline-flex min-h-[40px] items-center gap-1 rounded-control px-2.5 text-xs font-bold text-ks-ink-secondary hover:bg-ks-border"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uiLanguage === 'en' ? 'Remove' : 'เอาออก'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
